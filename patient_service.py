"""
patient_service.py - business rules for patients.

Services contain the "thinking": validation, searching, filtering, statistics.
They never touch files directly - they only talk to repositories.
"""
import re

from app.constants import PATIENT_STATUSES
from app.errors import NotFoundError, ValidationError
from app.utils import format_date, money, paginate, parse_date, to_int, today

PHONE_RE = re.compile(r"^\+?[0-9][0-9 ()\-]{5,19}$")
EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")

# Clinic-wide reference numbers from the design (they are NOT counted from the 120 sample rows).
REFERENCE_KPIS = {"total": 1847, "active": 1654, "new": 42}


class PatientService:
    def __init__(self, patients, activities, baseline):
        self.patients = patients
        self.activities = activities
        self.baseline = baseline  # info about the original sample data

    # ------------------------------------------------------------ presentation
    @staticmethod
    def present(patient):
        """Add display-ready text fields to a patient record."""
        item = dict(patient)
        balance = patient.get("balance") or {"amount": 0, "currency": "EUR", "symbol": "€"}
        item["due_label"] = f"{money(balance['amount'], balance['symbol'])} Due" if balance["amount"] > 0 else "-"
        item["next_appointment_display"] = format_date(patient.get("next_appointment")) or "-"
        return item

    # ------------------------------------------------------------ searching & filtering
    @staticmethod
    def _matches(patient, f):
        q = (f.get("q") or "").strip().lower()
        if q:
            if q in ("active", "inactive"):
                # "active" must not also match "inactive"
                if patient["status"].lower() != q:
                    return False
            else:
                text = " ".join([patient["id"], patient["name"], patient["phone"], patient["status"]]).lower()
                digits = re.sub(r"\D", "", q)
                phone_digits = re.sub(r"\D", "", patient["phone"])
                if q not in text and not (len(digits) >= 3 and digits in phone_digits):
                    return False
        if f.get("status") in PATIENT_STATUSES and patient["status"] != f["status"]:
            return False
        has_balance = patient["balance"]["amount"] > 0
        if f.get("balance") == "has" and not has_balance:
            return False
        if f.get("balance") == "none" and has_balance:
            return False
        age_min, age_max = to_int(f.get("age_min")), to_int(f.get("age_max"))
        if age_min is not None and patient["age"] < age_min:
            return False
        if age_max is not None and patient["age"] > age_max:
            return False
        return True

    def _filtered(self, filters):
        return [p for p in self.patients.all() if self._matches(p, filters)]

    def list_patients(self, filters):
        page_size = min(max(to_int(filters.get("page_size"), 7), 1), 100)
        result = paginate(self._filtered(filters), to_int(filters.get("page"), 1), page_size)
        result["items"] = [self.present(p) for p in result["items"]]
        return result

    def export_rows(self, filters):
        headers = ["ID No.", "Patient Name", "Status", "Due", "Phone", "Age", "Next Appointment"]
        rows = []
        for p in map(self.present, self._filtered(filters)):
            rows.append([p["id"], p["name"], p["status"], p["due_label"], p["phone"], p["age"],
                         p["next_appointment_display"]])
        return headers, rows

    def options(self):
        """Small list used by dropdowns in other modules."""
        return [{"id": p["id"], "name": p["name"]} for p in sorted(self.patients.all(), key=lambda p: p["name"])]

    # ------------------------------------------------------------ statistics
    def stats(self):
        all_patients = self.patients.all()
        total_change = len(all_patients) - self.baseline["patients_seed_total"]
        active_now = sum(1 for p in all_patients if p["status"] == "Active")
        active_change = active_now - self.baseline["patients_seed_active"]
        return {
            "total_patients": {"value": REFERENCE_KPIS["total"] + total_change, "change": "12%",
                               "label": "From Last Month"},
            "active_patients": {"value": REFERENCE_KPIS["active"] + active_change, "change": "89.5%",
                                "label": "10 Total Patients"},
            "new_this_month": {"value": REFERENCE_KPIS["new"] + max(total_change, 0), "change": "8%",
                               "label": "From Last Month"},
            "pending_balances": {"value": "$8,240", "label": "12 Patients With Balance"},
        }

    # ------------------------------------------------------------ CRUD
    def get(self, patient_id):
        patient = self.patients.get(patient_id)
        if not patient:
            raise NotFoundError(f"Patient {patient_id} was not found.")
        return self.present(patient)

    def _validate(self, data):
        errors, clean = {}, {}
        name = (data.get("name") or "").strip()
        if len(name) < 2:
            errors["name"] = "Enter the patient's full name."
        clean["name"] = name

        phone = (data.get("phone") or "").strip()
        if not PHONE_RE.match(phone):
            errors["phone"] = "Enter a valid phone number, e.g. +39 333 1234567."
        clean["phone"] = phone

        email = (data.get("email") or "").strip()
        if email and not EMAIL_RE.match(email):
            errors["email"] = "Enter a valid email address."
        clean["email"] = email

        age = to_int(data.get("age"))
        if age is None or not 0 <= age <= 120:
            errors["age"] = "Age must be a whole number between 0 and 120."
        clean["age"] = age

        status = data.get("status") or "Active"
        if status not in PATIENT_STATUSES:
            errors["status"] = "Choose Active or Inactive."
        clean["status"] = status

        next_appointment = (data.get("next_appointment") or "").strip() or None
        if next_appointment and not parse_date(next_appointment):
            errors["next_appointment"] = "Enter a valid date."
        clean["next_appointment"] = next_appointment

        if errors:
            raise ValidationError("Please correct the highlighted fields.", errors)
        return clean

    def create(self, data):
        clean = self._validate(data)
        record = {
            "id": self.patients.next_id(), **clean,
            "registered_on": today().isoformat(),
            "balance": {"amount": 0, "currency": "EUR", "symbol": "€"},
        }
        self.patients.add(record)
        self.activities.log("patient", f"New patient registered: {record['name']}")
        return self.present(record)

    def update(self, patient_id, data):
        if not self.patients.get(patient_id):
            raise NotFoundError(f"Patient {patient_id} was not found.")
        clean = self._validate(data)
        record = self.patients.update(patient_id, clean)
        self.activities.log("patient", f"Patient record updated: {record['name']}")
        return self.present(record)

    def delete(self, patient_id):
        patient = self.patients.get(patient_id)
        if not patient:
            raise NotFoundError(f"Patient {patient_id} was not found.")
        self.patients.delete(patient_id)
        self.activities.log("patient", f"Patient removed: {patient['name']}")
