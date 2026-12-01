"""report_service.py - numbers and chart data for the Reports tab."""
from collections import Counter, defaultdict
from datetime import date, timedelta

from app.constants import APPOINTMENT_STATUSES, CURRENCIES
from app.errors import ValidationError
from app.utils import invoice_totals, parse_date, sum_by_currency, today


class ReportService:
    def __init__(self, patients, appointments, treatments, invoices, patient_service):
        self.patients = patients
        self.appointments = appointments
        self.treatments = treatments
        self.invoices = invoices
        self.patient_service = patient_service

    # ------------------------------------------------------------ time buckets (weeks or months)
    @staticmethod
    def _bucket_start(day, period):
        return date(day.year, day.month, 1) if period == "monthly" else day - timedelta(days=day.weekday())

    @staticmethod
    def _next_bucket(day, period):
        if period == "monthly":
            return date(day.year + (day.month == 12), day.month % 12 + 1, 1)
        return day + timedelta(days=7)

    def _buckets(self, start, end, period):
        buckets, current = [], self._bucket_start(start, period)
        while current <= end:
            buckets.append(current)
            current = self._next_bucket(current, period)
        return buckets

    # ------------------------------------------------------------ main report
    def summary(self, args):
        end = parse_date(args.get("end")) or today()
        start = parse_date(args.get("start")) or end - timedelta(days=180)
        if start > end:
            raise ValidationError("The start date must be before the end date.", {"start": "Start is after end."})
        if (end - start).days > 800:
            raise ValidationError("Please choose a range of at most 800 days.", {"end": "Range is too long."})
        period = args.get("period") if args.get("period") in ("monthly", "weekly") else "monthly"

        buckets = self._buckets(start, end, period)
        position = {b: i for i, b in enumerate(buckets)}
        fmt = "%b %Y" if period == "monthly" else "%d %b"
        labels = [b.strftime(fmt) for b in buckets]

        def slot(day):
            return position.get(self._bucket_start(day, period))

        # ---- patients
        patients = self.patients.all()
        new_per_bucket = [0] * len(buckets)
        before_start = 0
        for p in patients:
            reg = parse_date(p["registered_on"])
            if reg < start:
                before_start += 1
            elif reg <= end and slot(reg) is not None:
                new_per_bucket[slot(reg)] += 1
        growth, running = [], before_start
        for n in new_per_bucket:
            running += n
            growth.append(running)
        active = sum(1 for p in patients if p["status"] == "Active")
        patient_report = {
            "total_registered": self.patient_service.stats()["total_patients"]["value"],
            "sample_total": len(patients), "active": active, "inactive": len(patients) - active,
            "new_in_range": sum(new_per_bucket), "new_per_bucket": new_per_bucket, "growth": growth,
        }

        # ---- appointments in range
        appts = [a for a in self.appointments.all() if start <= parse_date(a["date"]) <= end]
        by_status = Counter(a["status"] for a in appts)
        per_bucket = [0] * len(buckets)
        for a in appts:
            if slot(parse_date(a["date"])) is not None:
                per_bucket[slot(parse_date(a["date"]))] += 1
        total_appts = len(appts)
        appointment_report = {
            "total": total_appts,
            "by_status": {s: by_status.get(s, 0) for s in APPOINTMENT_STATUSES},
            "completed": by_status.get("Completed", 0), "cancelled": by_status.get("Cancelled", 0),
            "no_show": by_status.get("No Show", 0),
            "no_show_rate": round(100 * by_status.get("No Show", 0) / total_appts, 1) if total_appts else 0,
            "per_bucket": per_bucket,
        }

        # ---- finance
        revenue = {code: [0.0] * len(buckets) for code in CURRENCIES}
        revenue_by_treatment = defaultdict(lambda: defaultdict(float))
        invoices_in_range = []
        for inv in self.invoices.all():
            if start <= parse_date(inv["invoice_date"]) <= end:
                invoices_in_range.append(inv)
            for pay in inv["payments"]:
                pay_day = parse_date(pay["date"])
                if start <= pay_day <= end and slot(pay_day) is not None:
                    revenue[inv["currency"]][slot(pay_day)] += pay["amount"]
                    revenue_by_treatment[inv["currency"]][inv["treatment"]] += pay["amount"]
        statuses = [invoice_totals(i) for i in invoices_in_range]
        financial_report = {
            "total_revenue": {c: round(sum(v), 2) for c, v in revenue.items()},
            "monthly_revenue": {c: [round(x, 2) for x in v] for c, v in revenue.items()},
            "paid_invoices": sum(1 for _, _, s in statuses if s == "Paid"),
            "invoice_count": len(invoices_in_range),
            "outstanding": sum_by_currency((i["currency"], t[1]) for i, t in zip(invoices_in_range, statuses)),
        }

        # ---- treatments
        category_of = {t["name"]: t["category"] for t in self.treatments.all()}
        active_appts = [a for a in appts if a["status"] != "Cancelled"]
        popular = Counter(a["treatment"] for a in active_appts).most_common(6)
        categories = Counter(category_of.get(a["treatment"], "Other") for a in active_appts)
        treatment_report = {
            "popular": [{"name": n, "count": c} for n, c in popular],
            "revenue": {code: [{"name": n, "amount": round(v, 2)} for n, v in
                               sorted(revenue_by_treatment[code].items(), key=lambda kv: kv[1], reverse=True)[:6]]
                        for code in CURRENCIES},
            "categories": [{"name": n, "count": c} for n, c in categories.most_common()],
        }

        top = popular[0] if popular else ("-", 0)
        return {
            "range": {"start": start.isoformat(), "end": end.isoformat(), "period": period},
            "labels": labels,
            "kpis": {
                "total_patients": patient_report["total_registered"],
                "total_revenue": financial_report["total_revenue"],
                "completed_appointments": appointment_report["completed"],
                "treatment_performance": {"name": top[0], "count": top[1]},
            },
            "patients": patient_report, "appointments": appointment_report,
            "financial": financial_report, "treatments": treatment_report,
        }

    def export_rows(self, args):
        """Flatten the report into section / metric / value rows for CSV."""
        data = self.summary(args)
        rows = [["Range", "Start", data["range"]["start"]], ["Range", "End", data["range"]["end"]]]
        p, a, f, t = data["patients"], data["appointments"], data["financial"], data["treatments"]
        rows += [["Patients", "Total registered (clinic-wide)", p["total_registered"]],
                 ["Patients", "Active (sample data)", p["active"]], ["Patients", "Inactive (sample data)", p["inactive"]],
                 ["Patients", "New registrations in range", p["new_in_range"]]]
        rows += [["Appointments", "Total", a["total"]]] + [["Appointments", s, n] for s, n in a["by_status"].items()]
        rows += [["Appointments", "No-show rate (%)", a["no_show_rate"]]]
        for code in CURRENCIES:
            rows.append(["Financial", f"Revenue received ({code})", f["total_revenue"][code]])
            rows.append(["Financial", f"Outstanding ({code})", f["outstanding"][code]])
        rows.append(["Financial", "Paid invoices", f["paid_invoices"]])
        for index, label in enumerate(data["labels"]):
            for code in CURRENCIES:
                rows.append(["Revenue by period", f"{label} ({code})", f["monthly_revenue"][code][index]])
        rows += [["Popular treatments", i["name"], i["count"]] for i in t["popular"]]
        rows += [["Treatment categories", i["name"], i["count"]] for i in t["categories"]]
        return ["Section", "Metric", "Value"], rows
