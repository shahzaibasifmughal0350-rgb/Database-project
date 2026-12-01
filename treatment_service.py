"""treatment_service.py - business rules for the treatment catalogue."""
from collections import Counter

from app.constants import CURRENCIES, TREATMENT_CATEGORIES, TREATMENT_STATUSES
from app.errors import NotFoundError, ValidationError
from app.utils import money, paginate, to_float, to_int


class TreatmentService:
    def __init__(self, treatments, appointments, activities):
        self.treatments = treatments
        self.appointments = appointments
        self.activities = activities

    @staticmethod
    def present(t):
        item = dict(t)
        item["price_label"] = money(t["price"], CURRENCIES.get(t["currency"], "€"))
        item["duration_label"] = f"{t['duration']} min"
        return item

    @staticmethod
    def _matches(t, f):
        q = (f.get("q") or "").strip().lower()
        if q and q not in " ".join([t["id"], t["name"], t["category"], t["description"], t["status"]]).lower():
            return False
        if f.get("category") in TREATMENT_CATEGORIES and t["category"] != f["category"]:
            return False
        if f.get("status") in TREATMENT_STATUSES and t["status"] != f["status"]:
            return False
        return True

    def _filtered(self, filters):
        return [t for t in self.treatments.all() if self._matches(t, filters)]

    def list_treatments(self, filters):
        page_size = min(max(to_int(filters.get("page_size"), 7), 1), 100)
        result = paginate(self._filtered(filters), to_int(filters.get("page"), 1), page_size)
        result["items"] = [self.present(t) for t in result["items"]]
        return result

    def export_rows(self, filters):
        headers = ["Treatment ID", "Treatment Name", "Category", "Description", "Price", "Currency",
                   "Duration (min)", "Status"]
        rows = [[t["id"], t["name"], t["category"], t["description"], t["price"], t["currency"],
                 t["duration"], t["status"]] for t in self._filtered(filters)]
        return headers, rows

    def options(self):
        return {"categories": TREATMENT_CATEGORIES, "statuses": TREATMENT_STATUSES}

    def stats(self):
        treatments = self.treatments.all()
        usage = Counter(a["treatment"] for a in self.appointments.all() if a["status"] != "Cancelled")
        top_name, top_count = (usage.most_common(1)[0] if usage else ("-", 0))
        average = sum(t["price"] for t in treatments) / len(treatments) if treatments else 0
        return {
            "total": len(treatments),
            "active": sum(1 for t in treatments if t["status"] == "Active"),
            "most_popular": {"name": top_name, "count": top_count},
            "average_price": {"amount": round(average, 2), "symbol": "€", "label": money(average, "€")},
        }

    def get(self, treatment_id):
        t = self.treatments.get(treatment_id)
        if not t:
            raise NotFoundError(f"Treatment {treatment_id} was not found.")
        item = self.present(t)
        item["times_booked"] = sum(1 for a in self.appointments.all() if a["treatment"] == t["name"])
        return item

    def _validate(self, data, current_id=None):
        errors, clean = {}, {}
        name = (data.get("name") or "").strip()
        if len(name) < 2:
            errors["name"] = "Enter the treatment name."
        elif any(t["name"].lower() == name.lower() and t["id"] != current_id for t in self.treatments.all()):
            errors["name"] = "A treatment with this name already exists."
        clean["name"] = name

        category = data.get("category")
        if category not in TREATMENT_CATEGORIES:
            errors["category"] = "Choose a category."
        clean["category"] = category

        clean["description"] = (data.get("description") or "").strip()
        if not clean["description"]:
            errors["description"] = "Add a short description."

        price = to_float(data.get("price"))
        if price is None or price < 0:
            errors["price"] = "Enter a price of 0 or more."
        clean["price"] = price
        clean["currency"] = "EUR"

        duration = to_int(data.get("duration"))
        if duration is None or not 5 <= duration <= 480:
            errors["duration"] = "Duration must be between 5 and 480 minutes."
        clean["duration"] = duration

        status = data.get("status") or "Active"
        if status not in TREATMENT_STATUSES:
            errors["status"] = "Choose Active or Inactive."
        clean["status"] = status

        if errors:
            raise ValidationError("Please correct the highlighted fields.", errors)
        return clean

    def create(self, data):
        clean = self._validate(data)
        record = self.treatments.add({"id": self.treatments.next_id(), **clean})
        self.activities.log("treatment", f"Treatment added: {record['name']}")
        return self.present(record)

    def update(self, treatment_id, data):
        if not self.treatments.get(treatment_id):
            raise NotFoundError(f"Treatment {treatment_id} was not found.")
        clean = self._validate(data, current_id=treatment_id)
        record = self.treatments.update(treatment_id, clean)
        self.activities.log("treatment", f"Treatment updated: {record['name']}")
        return self.present(record)

    def delete(self, treatment_id):
        t = self.treatments.get(treatment_id)
        if not t:
            raise NotFoundError(f"Treatment {treatment_id} was not found.")
        self.treatments.delete(treatment_id)
        self.activities.log("treatment", f"Treatment removed: {t['name']}")
