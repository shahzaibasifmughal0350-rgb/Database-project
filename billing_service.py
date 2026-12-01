"""billing_service.py - invoices, payments and patient balances."""
from app.constants import CURRENCIES, PAYMENT_METHODS, PAYMENT_STATUSES
from app.errors import NotFoundError, ValidationError
from app.utils import (format_date, invoice_totals, paginate, parse_date, sum_by_currency, to_float, to_int,
                       today)


class BillingService:
    def __init__(self, invoices, patients, treatments, activities, clinic):
        self.invoices = invoices
        self.patients = patients
        self.treatments = treatments
        self.activities = activities
        self.clinic = clinic

    # ------------------------------------------------------------ presentation
    def _present_all(self, items):
        names = {p["id"]: p["name"] for p in self.patients.all()}
        result = []
        for inv in items:
            paid, remaining, status = invoice_totals(inv)
            item = dict(inv)
            item.update({
                "patient_name": names.get(inv["patient_id"], inv.get("patient_name", "Unknown patient")),
                "symbol": CURRENCIES.get(inv["currency"], inv["currency"]),
                "paid": paid, "remaining": remaining, "status": status,
                "invoice_date_display": format_date(inv["invoice_date"]),
                "due_date_display": format_date(inv["due_date"]),
            })
            result.append(item)
        return result

    # ------------------------------------------------------------ filtering
    def _filtered(self, f):
        out = []
        q = (f.get("q") or "").strip().lower()
        for inv in self._present_all(self.invoices.all()):
            if q and q not in " ".join([inv["id"], inv["patient_name"], inv["treatment"], inv["status"],
                                        inv["invoice_date_display"]]).lower():
                continue
            if f.get("status") in PAYMENT_STATUSES and inv["status"] != f["status"]:
                continue
            if f.get("patient_id") and inv["patient_id"] != f["patient_id"]:
                continue
            if f.get("date_from") and inv["invoice_date"] < f["date_from"]:
                continue
            if f.get("date_to") and inv["invoice_date"] > f["date_to"]:
                continue
            out.append(inv)
        out.sort(key=lambda i: (i["invoice_date"], i["id"]), reverse=True)
        return out

    def list_invoices(self, filters):
        page_size = min(max(to_int(filters.get("page_size"), 7), 1), 100)
        return paginate(self._filtered(filters), to_int(filters.get("page"), 1), page_size)

    def export_rows(self, filters):
        headers = ["Invoice ID", "Patient Name", "Invoice Date", "Due Date", "Treatment", "Currency",
                   "Total Amount", "Paid Amount", "Remaining Balance", "Payment Status"]
        rows = [[i["id"], i["patient_name"], i["invoice_date_display"], i["due_date_display"], i["treatment"],
                 i["currency"], i["total"], i["paid"], i["remaining"], i["status"]]
                for i in self._filtered(filters)]
        return headers, rows

    def options(self):
        return {
            "statuses": PAYMENT_STATUSES, "methods": PAYMENT_METHODS,
            "currencies": [{"code": c, "symbol": s} for c, s in CURRENCIES.items()],
            "patients": [{"id": p["id"], "name": p["name"]}
                         for p in sorted(self.patients.all(), key=lambda p: p["name"])],
            "treatments": [{"name": t["name"], "price": t["price"]}
                           for t in self.treatments.all() if t["status"] == "Active"],
        }

    # ------------------------------------------------------------ statistics (one total per currency)
    def stats(self):
        items = self._present_all(self.invoices.all())

        def total(rows, key):
            return sum_by_currency((i["currency"], i[key]) for i in rows)

        paid_inv = [i for i in items if i["status"] == "Paid"]
        pending = [i for i in items if i["status"] in ("Pending", "Partially Paid")]
        overdue = [i for i in items if i["status"] == "Overdue"]
        return {
            "total_revenue": {"count": sum(1 for i in items if i["paid"] > 0), "amounts": total(items, "paid")},
            "paid_invoices": {"count": len(paid_inv), "amounts": total(paid_inv, "total")},
            "pending_payments": {"count": len(pending), "amounts": total(pending, "remaining")},
            "overdue_amount": {"count": len(overdue), "amounts": total(overdue, "remaining")},
        }

    # ------------------------------------------------------------ details
    def get(self, invoice_id):
        raw = self.invoices.get(invoice_id)
        if not raw:
            raise NotFoundError(f"Invoice {invoice_id} was not found.")
        invoice = self._present_all([raw])[0]
        patient = self.patients.get(raw["patient_id"]) or {}
        invoice["patient"] = {"id": raw["patient_id"], "name": invoice["patient_name"],
                              "phone": patient.get("phone", ""), "email": patient.get("email", "")}
        invoice["clinic"] = self.clinic
        for p in invoice["payments"]:
            p["date_display"] = format_date(p["date"])
        return invoice

    def patient_history(self, patient_id):
        patient = self.patients.get(patient_id)
        if not patient:
            raise NotFoundError(f"Patient {patient_id} was not found.")
        invoices = [i for i in self._present_all(self.invoices.all()) if i["patient_id"] == patient_id]
        invoices.sort(key=lambda i: i["invoice_date"], reverse=True)
        payments = []
        for inv in invoices:
            for p in inv["payments"]:
                payments.append({**p, "date_display": format_date(p["date"]), "invoice_id": inv["id"],
                                 "currency": inv["currency"], "symbol": inv["symbol"],
                                 "treatment": inv["treatment"]})
        payments.sort(key=lambda p: p["date"], reverse=True)
        return {
            "patient": {"id": patient["id"], "name": patient["name"]},
            "invoices": invoices, "payments": payments,
            "totals": {"billed": sum_by_currency((i["currency"], i["total"]) for i in invoices),
                       "paid": sum_by_currency((i["currency"], i["paid"]) for i in invoices),
                       "outstanding": sum_by_currency((i["currency"], i["remaining"]) for i in invoices)},
        }

    # ------------------------------------------------------------ patient balance
    def recalculate_balance(self, patient_id):
        """
        Keep the patient's 'Due' column in sync with their invoices.
        The balance is shown in ONE currency (the patient's billing currency) - nothing is converted.
        """
        patient = self.patients.get(patient_id)
        if not patient:
            return
        owed = sum_by_currency((i["currency"], invoice_totals(i)[1])
                               for i in self.invoices.all() if i["patient_id"] == patient_id)
        currency = patient["balance"]["currency"]
        if owed.get(currency, 0) <= 0:
            # nothing owed in the current currency: switch to another currency that has a debt
            currency = next((c for c, v in owed.items() if v > 0), currency)
        self.patients.update(patient_id, {"balance": {
            "amount": owed.get(currency, 0), "currency": currency, "symbol": CURRENCIES[currency]}})

    # ------------------------------------------------------------ CRUD
    def _validate(self, data, existing=None):
        errors, clean = {}, {}
        if existing:
            clean["patient_id"] = existing["patient_id"]
        else:
            patient = self.patients.get(data.get("patient_id") or "")
            if not patient:
                errors["patient_id"] = "Choose an existing patient."
            clean["patient_id"] = data.get("patient_id")
            clean["patient_name"] = patient["name"] if patient else ""

        invoice_date, due_date = (data.get("invoice_date") or ""), (data.get("due_date") or "")
        if not parse_date(invoice_date):
            errors["invoice_date"] = "Choose the invoice date."
        if not parse_date(due_date):
            errors["due_date"] = "Choose the due date."
        elif parse_date(invoice_date) and parse_date(due_date) < parse_date(invoice_date):
            errors["due_date"] = "The due date cannot be before the invoice date."
        clean["invoice_date"], clean["due_date"] = invoice_date, due_date

        clean["treatment"] = (data.get("treatment") or "").strip()
        if not clean["treatment"]:
            errors["treatment"] = "Choose or enter a treatment."

        total = to_float(data.get("total"))
        if total is None or total <= 0:
            errors["total"] = "Enter a total amount greater than 0."
        clean["total"] = total

        currency = data.get("currency") or (existing or {}).get("currency") or "EUR"
        if currency not in CURRENCIES:
            errors["currency"] = "Choose EUR or USD."
        clean["currency"] = currency

        if existing and not errors:
            paid = invoice_totals(existing)[0]
            if total < paid:
                errors["total"] = f"The total cannot be lower than the amount already paid ({paid:,.2f})."
            if currency != existing["currency"] and existing["payments"]:
                errors["currency"] = "The currency cannot change after a payment was recorded."
        clean["notes"] = (data.get("notes") or "").strip()
        if errors:
            raise ValidationError("Please correct the highlighted fields.", errors)
        return clean

    def create(self, data):
        clean = self._validate(data)
        record = self.invoices.add({"id": self.invoices.next_id(), **clean, "payments": []})
        self.recalculate_balance(record["patient_id"])
        self.activities.log("payment", f"Invoice {record['id']} created for {record['patient_name']}")
        return self.get(record["id"])

    def update(self, invoice_id, data):
        existing = self.invoices.get(invoice_id)
        if not existing:
            raise NotFoundError(f"Invoice {invoice_id} was not found.")
        clean = self._validate(data, existing)
        self.invoices.update(invoice_id, clean)
        self.recalculate_balance(existing["patient_id"])
        self.activities.log("payment", f"Invoice {invoice_id} updated")
        return self.get(invoice_id)

    def record_payment(self, invoice_id, data):
        invoice = self.invoices.get(invoice_id)
        if not invoice:
            raise NotFoundError(f"Invoice {invoice_id} was not found.")
        _, remaining, _ = invoice_totals(invoice)
        errors = {}
        amount = to_float(data.get("amount"))
        if amount is None or amount <= 0:
            errors["amount"] = "Enter an amount greater than 0."
        elif round(amount, 2) > remaining:
            errors["amount"] = f"The amount cannot be more than the remaining balance ({remaining:,.2f})."
        method = data.get("method")
        if method not in PAYMENT_METHODS:
            errors["method"] = "Choose a payment method."
        pay_date = data.get("date") or today().isoformat()
        if not parse_date(pay_date):
            errors["date"] = "Choose a valid date."
        if errors:
            raise ValidationError("Please correct the highlighted fields.", errors)

        number = sum(len(i["payments"]) for i in self.invoices.all()) + 1
        payments = invoice["payments"] + [{"id": f"PAY-{number:04d}", "date": pay_date,
                                           "amount": round(amount, 2), "method": method}]
        self.invoices.update(invoice_id, {"payments": payments})
        self.recalculate_balance(invoice["patient_id"])
        symbol = CURRENCIES[invoice["currency"]]
        self.activities.log("payment", f"Payment received: {symbol}{amount:,.0f} from {invoice['patient_name']}")
        return self.get(invoice_id)

    def delete(self, invoice_id):
        invoice = self.invoices.get(invoice_id)
        if not invoice:
            raise NotFoundError(f"Invoice {invoice_id} was not found.")
        self.invoices.delete(invoice_id)
        self.recalculate_balance(invoice["patient_id"])
        self.activities.log("payment", f"Invoice {invoice_id} deleted")
