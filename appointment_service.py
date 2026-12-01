"""appointment_service.py - business rules for appointments and the schedule."""
from datetime import datetime, timedelta

from app.constants import (APPOINTMENT_STATUSES, CLINIC_CLOSE, CLINIC_OPEN, DENTISTS, FREE_SLOT_STATUSES)
from app.errors import ConflictError, NotFoundError, ValidationError
from app.utils import (format_date, is_valid_time, overlaps, paginate, parse_date, to_hhmm, to_int,
                       to_minutes, today)


class AppointmentService:
    def __init__(self, appointments, patients, treatments, activities):
        self.appointments = appointments
        self.patients = patients
        self.treatments = treatments
        self.activities = activities

    # ------------------------------------------------------------ presentation
    def _present_all(self, items):
        names = {p["id"]: p["name"] for p in self.patients.all()}
        result = []
        for a in items:
            item = dict(a)
            item["patient_name"] = names.get(a["patient_id"], a.get("patient_name", "Unknown patient"))
            item["end_time"] = to_hhmm(to_minutes(a["time"]) + a["duration"])
            item["date_display"] = format_date(a["date"])
            item["duration_label"] = f"{a['duration']} min"
            result.append(item)
        return result

    # ------------------------------------------------------------ filtering
    def _filtered(self, f):
        items = self._present_all(self.appointments.all())
        q = (f.get("q") or "").strip().lower()
        out = []
        for a in items:
            if q and q not in " ".join([a["id"], a["patient_name"], a["dentist"], a["treatment"],
                                        a["status"], a["date_display"]]).lower():
                continue
            if f.get("status") in APPOINTMENT_STATUSES and a["status"] != f["status"]:
                continue
            if f.get("dentist") in DENTISTS and a["dentist"] != f["dentist"]:
                continue
            if f.get("date") and a["date"] != f["date"]:
                continue
            if f.get("patient_id") and a["patient_id"] != f["patient_id"]:
                continue
            out.append(a)
        # newest dates first, and earliest time first inside one day
        out.sort(key=lambda a: a["time"])
        out.sort(key=lambda a: a["date"], reverse=True)
        return out

    def list_appointments(self, filters):
        page_size = min(max(to_int(filters.get("page_size"), 7), 1), 100)
        return paginate(self._filtered(filters), to_int(filters.get("page"), 1), page_size)

    def export_rows(self, filters):
        headers = ["Appointment ID", "Patient Name", "Dentist", "Date", "Time", "Treatment",
                   "Duration (min)", "Status", "Notes"]
        rows = [[a["id"], a["patient_name"], a["dentist"], a["date_display"], a["time"], a["treatment"],
                 a["duration"], a["status"], a.get("notes", "")] for a in self._filtered(filters)]
        return headers, rows

    def schedule(self, args):
        """Appointments grouped by day for the 'Day' and 'Week' views."""
        anchor = parse_date(args.get("date")) or today()
        if args.get("view") == "week":
            start = anchor - timedelta(days=anchor.weekday())  # Monday
            days = [start + timedelta(days=i) for i in range(7)]
        else:
            days = [anchor]
        items = self._present_all(self.appointments.all())
        result = []
        for day in days:
            iso = day.isoformat()
            todays = sorted((a for a in items if a["date"] == iso), key=lambda a: a["time"])
            result.append({"date": iso, "weekday": day.strftime("%A"), "label": day.strftime("%d %b"),
                           "appointments": todays})
        return {"start": days[0].isoformat(), "end": days[-1].isoformat(), "days": result}

    def options(self):
        return {
            "dentists": DENTISTS,
            "statuses": APPOINTMENT_STATUSES,
            "treatments": [{"name": t["name"], "duration": t["duration"]}
                           for t in self.treatments.all() if t["status"] == "Active"],
            "patients": [{"id": p["id"], "name": p["name"]}
                         for p in sorted(self.patients.all(), key=lambda p: p["name"])],
        }

    def stats(self):
        items = self.appointments.all()
        iso_today = today().isoformat()
        return {
            "total": len(items),
            "today": sum(1 for a in items if a["date"] == iso_today),
            "completed": sum(1 for a in items if a["status"] == "Completed"),
            "cancelled": sum(1 for a in items if a["status"] == "Cancelled"),
            "upcoming": sum(1 for a in items if a["date"] > iso_today and a["status"] in ("Scheduled", "Confirmed")),
        }

    # ------------------------------------------------------------ CRUD
    def get(self, appointment_id):
        a = self.appointments.get(appointment_id)
        if not a:
            raise NotFoundError(f"Appointment {appointment_id} was not found.")
        return self._present_all([a])[0]

    def _check_conflict(self, dentist, date_iso, time, duration, status, ignore_id=None):
        """A dentist cannot have two overlapping active appointments."""
        if status in FREE_SLOT_STATUSES:
            return
        start = to_minutes(time)
        for other in self.appointments.all():
            if other["id"] == ignore_id or other["dentist"] != dentist or other["date"] != date_iso:
                continue
            if other["status"] in FREE_SLOT_STATUSES:
                continue
            if overlaps(start, duration, to_minutes(other["time"]), other["duration"]):
                raise ConflictError(
                    f"{dentist} already has an appointment at {other['time']} on {format_date(date_iso)}.",
                    {"time": "This time overlaps another appointment for the same dentist."})

    def _validate(self, data, ignore_id=None):
        errors, clean = {}, {}
        patient = self.patients.get(data.get("patient_id") or "")
        if not patient:
            errors["patient_id"] = "Choose an existing patient."
        clean["patient_id"] = data.get("patient_id")
        clean["patient_name"] = patient["name"] if patient else ""

        clean["dentist"] = data.get("dentist")
        if clean["dentist"] not in DENTISTS:
            errors["dentist"] = "Choose a dentist."

        clean["date"] = (data.get("date") or "").strip()
        if not parse_date(clean["date"]):
            errors["date"] = "Choose a valid date."

        clean["time"] = (data.get("time") or "").strip()
        if not is_valid_time(clean["time"]):
            errors["time"] = "Choose a valid start time."
        elif not to_minutes(CLINIC_OPEN) <= to_minutes(clean["time"]) <= to_minutes(CLINIC_CLOSE):
            errors["time"] = f"The clinic is open from {CLINIC_OPEN} to {CLINIC_CLOSE}."

        clean["duration"] = to_int(data.get("duration"))
        if clean["duration"] is None or not 10 <= clean["duration"] <= 240:
            errors["duration"] = "Duration must be between 10 and 240 minutes."

        clean["treatment"] = data.get("treatment")
        if clean["treatment"] not in [t["name"] for t in self.treatments.all()]:
            errors["treatment"] = "Choose a treatment."

        clean["status"] = data.get("status") or "Scheduled"
        if clean["status"] not in APPOINTMENT_STATUSES:
            errors["status"] = "Choose a valid status."
        clean["notes"] = (data.get("notes") or "").strip()

        if errors:
            raise ValidationError("Please correct the highlighted fields.", errors)
        self._check_conflict(clean["dentist"], clean["date"], clean["time"], clean["duration"],
                             clean["status"], ignore_id)
        return clean

    def create(self, data):
        clean = self._validate(data)
        record = self.appointments.add({
            "id": self.appointments.next_id(), **clean,
            "created_at": datetime.now().isoformat(timespec="seconds"),
        })
        self.activities.log("appointment", f"Appointment booked for {record['patient_name']} with {record['dentist']}")
        return self._present_all([record])[0]

    def update(self, appointment_id, data):
        if not self.appointments.get(appointment_id):
            raise NotFoundError(f"Appointment {appointment_id} was not found.")
        clean = self._validate(data, ignore_id=appointment_id)
        record = self.appointments.update(appointment_id, clean)
        self.activities.log("appointment", f"Appointment {appointment_id} updated for {record['patient_name']}")
        return self._present_all([record])[0]

    def reschedule(self, appointment_id, data):
        current = self.appointments.get(appointment_id)
        if not current:
            raise NotFoundError(f"Appointment {appointment_id} was not found.")
        if current["status"] == "Completed":
            raise ValidationError("Completed appointments cannot be rescheduled.")
        merged = {**current, "date": data.get("date"), "time": data.get("time")}
        if data.get("duration"):
            merged["duration"] = data["duration"]
        # a cancelled / no-show appointment becomes active again when it gets a new time
        if merged["status"] in FREE_SLOT_STATUSES:
            merged["status"] = "Scheduled"
        clean = self._validate(merged, ignore_id=appointment_id)
        record = self.appointments.update(appointment_id, clean)
        self.activities.log("appointment",
                            f"Appointment rescheduled for {record['patient_name']} to {format_date(record['date'])} {record['time']}")
        return self._present_all([record])[0]

    def cancel(self, appointment_id):
        current = self.appointments.get(appointment_id)
        if not current:
            raise NotFoundError(f"Appointment {appointment_id} was not found.")
        if current["status"] == "Completed":
            raise ValidationError("Completed appointments cannot be cancelled.")
        record = self.appointments.update(appointment_id, {"status": "Cancelled"})
        self.activities.log("appointment", f"Appointment cancelled for {record['patient_name']}")
        return self._present_all([record])[0]

    def delete(self, appointment_id):
        if not self.appointments.delete(appointment_id):
            raise NotFoundError(f"Appointment {appointment_id} was not found.")
