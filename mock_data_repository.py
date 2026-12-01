"""
mock_data_repository.py - creates the starting ("seed") data.

The first time the app starts and the JSON files do not exist, this file
generates them. The data is generated with a fixed random seed, so every
install gets the same patients.

IMPORTANT - how the 120 patients are ordered
    The screenshot shows page 2 (7 rows per page) containing P001-P006 and P008.
    So the first 7 stored records (page 1) are other patients (P007, P009...P014)
    and the 7 reference patients come right after them (page 2).
"""
import json
import os
import random
from datetime import datetime, timedelta

from app.constants import APPOINTMENT_STATUSES, DENTISTS, FREE_SLOT_STATUSES
from app.utils import CURRENCY_SYMBOLS, invoice_totals, overlaps, to_hhmm, to_minutes, today

FIRST_NAMES = [
    "Giulia", "Francesco", "Alessandro", "Martina", "Lorenzo", "Matteo", "Elisa", "Davide",
    "Federica", "Simone", "Valentina", "Riccardo", "Silvia", "Stefano", "Elena", "Andrea",
    "Francesca", "Luca", "Anna", "Gabriele", "Sara", "Tommaso", "Ilaria", "Nicola", "Beatrice",
    "Fabio", "Claudia", "Emanuele", "Roberta", "Daniele", "Veronica", "Antonio", "Monica",
    "Pietro", "Camilla", "Salvatore", "Eleonora", "Vincenzo", "Greta", "Michele", "Alice",
    "Enrico", "Noemi", "Cristian", "Serena", "Filippo", "Marta", "Diego", "Irene", "Bruno",
]
LAST_NAMES = [
    "Rossi", "Russo", "Ferri", "Bianchi", "Colombo", "Ricci", "Gallo", "Greco", "Bruno",
    "De Luca", "Costa", "Giordano", "Mancini", "Rizzo", "Lombardi", "Barbieri", "Moretti",
    "Fontana", "Santoro", "Mariani", "Rinaldi", "Caruso", "Gatti", "Pellegrini", "Palumbo",
    "Sanna", "Farina", "Parisi", "Villa", "Leone", "Longo", "Martini", "Serra", "Valentini",
    "Bernardi", "Testa", "Sala", "Piras", "Amato", "Fabbri",
]

# The seven rows visible in the reference screenshot (never change these!).
# (id, name, status, age, phone, next_appointment, billing currency)
REFERENCE_PATIENTS = [
    ("P001", "Marin Jabri", "Active", 39, "+39 333 1234567", "2026-03-22", "EUR"),
    ("P002", "Giovanni Verdi", "Active", 45, "+39 347 9876543", "2026-03-25", "USD"),
    ("P003", "Laura Ferrara", "Active", 31, "+39 320 4567890", "2026-03-26", "EUR"),
    ("P004", "Paolo Esposito", "Active", 58, "+39 338 7654321", "2026-03-28", "EUR"),
    ("P005", "Sofia Romano", "Inactive", 23, "+39 351 2468013", "2026-03-29", "EUR"),
    ("P006", "Marco Conti", "Active", 16, "+39 345 1357924", "2026-04-01", "EUR"),
    ("P008", "Alessia Conti", "Active", 41, "+39 352 9753186", "2026-04-03", "EUR"),
]

# (name, category, description, price in EUR, duration in minutes, status)
TREATMENTS = [
    ("Dental Cleaning", "Preventive Dentistry", "Professional scaling and polishing to remove plaque and tartar.", 60, 45, "Active"),
    ("Dental Check-up", "Preventive Dentistry", "Full oral examination with digital X-rays when needed.", 40, 30, "Active"),
    ("Fluoride Treatment", "Preventive Dentistry", "Topical fluoride application to strengthen enamel.", 35, 20, "Active"),
    ("Dental Filling", "Restorative Dentistry", "Tooth-coloured composite filling to repair cavities.", 90, 45, "Active"),
    ("Dental Crown", "Restorative Dentistry", "Custom ceramic crown that restores a damaged tooth.", 650, 90, "Active"),
    ("Dental Bridge", "Restorative Dentistry", "Fixed bridge that replaces one or more missing teeth.", 900, 120, "Inactive"),
    ("Teeth Whitening", "Cosmetic Dentistry", "In-clinic whitening for a brighter smile.", 280, 60, "Active"),
    ("Porcelain Veneers", "Cosmetic Dentistry", "Thin porcelain shells that improve shape and colour.", 450, 90, "Active"),
    ("Braces Consultation", "Orthodontics", "Assessment and treatment plan for braces.", 50, 30, "Active"),
    ("Clear Aligners", "Orthodontics", "Removable transparent aligners (full treatment plan).", 2400, 60, "Active"),
    ("Retainer Fitting", "Orthodontics", "Fitting of a custom retainer after orthodontic treatment.", 150, 30, "Active"),
    ("Tooth Extraction", "Oral Surgery", "Simple extraction under local anaesthetic.", 120, 40, "Active"),
    ("Wisdom Tooth Removal", "Oral Surgery", "Surgical removal of an impacted wisdom tooth.", 250, 60, "Active"),
    ("Dental Implant", "Oral Surgery", "Titanium implant with abutment placement.", 1400, 120, "Active"),
    ("Root Canal", "Endodontics", "Removal of infected pulp and sealing of the root canals.", 380, 75, "Active"),
    ("Root Canal Retreatment", "Endodontics", "Repeat root canal treatment for a previously treated tooth.", 480, 90, "Inactive"),
]

PAYMENT_METHODS = ["Cash", "Card", "Bank Transfer"]


def _email(name):
    clean = name.lower().replace(" ", ".").replace("'", "")
    return f"{clean}@example.com"


class MockDataRepository:
    """Creates the JSON files on first start and exposes the clinic-wide baseline numbers."""

    FILES = ["patients.json", "appointments.json", "treatments.json", "invoices.json",
             "activities.json", "meta.json"]

    def __init__(self, data_dir):
        self.data_dir = data_dir

    def _path(self, name):
        return os.path.join(self.data_dir, name)

    def _dump(self, name, data):
        with open(self._path(name), "w", encoding="utf-8") as handle:
            json.dump(data, handle, indent=2, ensure_ascii=False)

    def ensure_seed_data(self):
        os.makedirs(self.data_dir, exist_ok=True)
        if all(os.path.exists(self._path(name)) for name in self.FILES):
            return
        self.generate()

    def baseline(self):
        """Numbers describing the original sample data (used to adjust clinic-wide KPIs)."""
        with open(self._path("meta.json"), "r", encoding="utf-8") as handle:
            return json.load(handle)

    # ------------------------------------------------------------ generation
    def generate(self):
        rng = random.Random(2026)  # fixed seed -> same data every time
        treatments = self._build_treatments()
        patients = self._build_patients(rng)
        invoices = self._build_invoices(rng, patients, treatments)
        self._apply_balances(patients, invoices)
        appointments = self._build_appointments(rng, patients, treatments)
        activities = self._build_activities(patients, appointments, invoices)

        self._dump("treatments.json", treatments)
        self._dump("patients.json", patients)
        self._dump("invoices.json", invoices)
        self._dump("appointments.json", appointments)
        self._dump("activities.json", activities)
        self._dump("meta.json", {
            "patients_seed_total": len(patients),
            "patients_seed_active": sum(1 for p in patients if p["status"] == "Active"),
        })

    def _build_treatments(self):
        return [
            {"id": f"T{i:03d}", "name": n, "category": c, "description": d,
             "price": p, "currency": "EUR", "duration": dur, "status": s}
            for i, (n, c, d, p, dur, s) in enumerate(TREATMENTS, start=1)
        ]

    def _build_patients(self, rng):
        used_names = {r[1] for r in REFERENCE_PATIENTS} | {"Chiara Marino"}
        used_phones = {r[4] for r in REFERENCE_PATIENTS} | {"+39 346 8024681"}
        base_day = today()

        def make(pid):
            # pick a name / phone that is not used yet
            while True:
                name = f"{rng.choice(FIRST_NAMES)} {rng.choice(LAST_NAMES)}"
                if name not in used_names:
                    used_names.add(name)
                    break
            while True:
                phone = f"+39 3{rng.randint(20, 52)} {rng.randint(1000000, 9999999)}"
                if phone not in used_phones:
                    used_phones.add(phone)
                    break
            currency = "USD" if rng.random() < 0.2 else "EUR"
            has_next = rng.random() > 0.1
            next_day = base_day + timedelta(days=rng.randint(-60, 120))
            return {
                "id": pid, "name": name, "email": _email(name), "phone": phone,
                "age": rng.randint(8, 82),
                "status": "Active" if rng.random() < 0.85 else "Inactive",
                "next_appointment": next_day.isoformat() if has_next else None,
                "registered_on": (base_day - timedelta(days=rng.randint(0, 540))).isoformat(),
                "balance": {"amount": 0, "currency": currency, "symbol": CURRENCY_SYMBOLS[currency]},
            }

        # P007 is NOT part of the screenshot rows, so it lives on page 1.
        p007 = {
            "id": "P007", "name": "Chiara Marino", "email": _email("Chiara Marino"),
            "phone": "+39 346 8024681", "age": 34, "status": "Active",
            "next_appointment": (base_day + timedelta(days=9)).isoformat(),
            "registered_on": (base_day - timedelta(days=200)).isoformat(),
            "balance": {"amount": 0, "currency": "EUR", "symbol": "€"},
        }
        page_one = [p007] + [make(f"P{n:03d}") for n in range(9, 15)]          # P007, P009..P014
        reference = []
        for pid, name, status, age, phone, nxt, currency in REFERENCE_PATIENTS:  # page 2
            reference.append({
                "id": pid, "name": name, "email": _email(name), "phone": phone, "age": age,
                "status": status, "next_appointment": nxt,
                "registered_on": (base_day - timedelta(days=rng.randint(300, 700))).isoformat(),
                "balance": {"amount": 0, "currency": currency, "symbol": CURRENCY_SYMBOLS[currency]},
            })
        rest = [make(f"P{n:03d}") for n in range(15, 121)]                      # P015..P120
        return page_one + reference + rest

    def _build_invoices(self, rng, patients, treatments):
        day = today()
        price = {t["name"]: t["price"] for t in treatments}
        active_treatments = [t["name"] for t in treatments if t["status"] == "Active"]
        invoices = []
        payment_counter = [0]

        def payment(inv_date, amount, method=None):
            payment_counter[0] += 1
            return {"id": f"PAY-{payment_counter[0]:04d}", "date": inv_date.isoformat(),
                    "amount": amount, "method": method or rng.choice(PAYMENT_METHODS)}

        def add(patient, treatment, total, inv_date, due_days, payments):
            currency = patient["balance"]["currency"]
            invoices.append({
                "patient_id": patient["id"], "patient_name": patient["name"], "treatment": treatment,
                "total": total, "currency": currency,
                "invoice_date": inv_date.isoformat(),
                "due_date": (inv_date + timedelta(days=due_days)).isoformat(),
                "payments": payments, "notes": "",
            })

        by_id = {p["id"]: p for p in patients}
        reference_ids = {r[0] for r in REFERENCE_PATIENTS}

        # Hand-made invoices so the reference rows show exactly the balances in the screenshot.
        d = day - timedelta(days=60)
        add(by_id["P001"], "Dental Cleaning", 60, d, 30, [payment(d + timedelta(days=2), 60, "Card")])
        d = day - timedelta(days=12)
        add(by_id["P002"], "Dental Filling", 250, d, 30, [])                 # $250 due
        d = day - timedelta(days=35)
        add(by_id["P003"], "Dental Check-up", 40, d, 30, [payment(d, 40, "Cash")])
        d = day - timedelta(days=50)
        add(by_id["P005"], "Dental Filling", 180, d, 30, [])                 # €180 due (overdue)
        d = day - timedelta(days=8)
        add(by_id["P008"], "Dental Cleaning", 90, d, 30, [])                 # €90 due

        # Random invoices for the other patients.
        for patient in patients:
            if patient["id"] in reference_ids or rng.random() > 0.5:
                continue
            for _ in range(rng.choice([1, 1, 2])):
                treatment = rng.choice(active_treatments)
                total = price[treatment]
                due_days = rng.choice([14, 30])
                roll = rng.random()
                # unpaid / partly paid invoices are mostly recent, so only a few become overdue
                inv_date = day - timedelta(days=rng.randint(5, 170) if roll < 0.45 else rng.randint(1, 40))
                if roll < 0.45:        # fully paid (one or two payments)
                    if rng.random() < 0.5 and total >= 100:
                        first = round(total / 2)
                        pays = [payment(inv_date, first), payment(inv_date + timedelta(days=7), total - first)]
                    else:
                        pays = [payment(inv_date + timedelta(days=rng.randint(0, 5)), total)]
                elif roll < 0.65:      # partially paid
                    pays = [payment(inv_date + timedelta(days=2), round(total * rng.choice([0.3, 0.4, 0.5, 0.6])))]
                else:                  # unpaid
                    pays = []
                add(patient, treatment, total, inv_date, due_days, pays)

        invoices.sort(key=lambda i: i["invoice_date"])
        for number, invoice in enumerate(invoices, start=1):
            invoice["id"] = f"INV-{number:04d}"
        return invoices

    def _apply_balances(self, patients, invoices):
        """Patient 'Due' = unpaid part of the invoices in the patient's billing currency."""
        for patient in patients:
            currency = patient["balance"]["currency"]
            due = sum(invoice_totals(i)[1] for i in invoices
                      if i["patient_id"] == patient["id"] and i["currency"] == currency)
            patient["balance"]["amount"] = round(due, 2)

    def _build_appointments(self, rng, patients, treatments):
        day = today()
        durations = {t["name"]: t["duration"] for t in treatments}
        names = [t["name"] for t in treatments if t["status"] == "Active"]
        appointments = []

        def is_free(dentist, date_iso, start, duration):
            for other in appointments:
                if other["dentist"] == dentist and other["date"] == date_iso and \
                        other["status"] not in FREE_SLOT_STATUSES and \
                        overlaps(start, duration, to_minutes(other["time"]), other["duration"]):
                    return False
            return True

        for index in range(76):
            offset = 0 if index < 6 else rng.randint(-45, 30)       # the first 6 are today
            date_iso = (day + timedelta(days=offset)).isoformat()
            treatment = rng.choice(names)
            duration = durations[treatment]
            dentist = rng.choice(DENTISTS)
            for _ in range(60):                                      # look for a free time slot
                start = rng.randrange(9 * 60, 17 * 60 + 1, 30)
                if is_free(dentist, date_iso, start, duration):
                    break
            else:
                continue
            if offset < 0:
                status = rng.choices(["Completed", "Cancelled", "No Show"], [72, 12, 16])[0]
            elif offset == 0:
                status = rng.choice(["Scheduled", "Confirmed", "Confirmed", "Completed"])
            else:
                status = rng.choices(["Scheduled", "Confirmed"], [60, 40])[0]
            patient = rng.choice(patients)
            created = datetime.now() - timedelta(days=abs(offset) + rng.randint(1, 10),
                                                 hours=rng.randint(0, 20))
            appointments.append({
                "patient_id": patient["id"], "patient_name": patient["name"], "dentist": dentist,
                "date": date_iso, "time": to_hhmm(start), "duration": duration,
                "treatment": treatment, "status": status, "notes": "",
                "created_at": created.isoformat(timespec="seconds"),
            })

        appointments.sort(key=lambda a: (a["date"], a["time"]))
        for number, appointment in enumerate(appointments, start=1):
            appointment["id"] = f"A{number:03d}"
        return appointments

    def _build_activities(self, patients, appointments, invoices):
        now = datetime.now()
        items = []
        newest = sorted(patients, key=lambda p: p["registered_on"], reverse=True)[:3]
        for i, p in enumerate(newest):
            items.append(("patient", f"New patient registered: {p['name']}", now - timedelta(hours=2 + i * 5)))
        recent_appts = sorted(appointments, key=lambda a: a["created_at"], reverse=True)[:3]
        for i, a in enumerate(recent_appts):
            items.append(("appointment", f"Appointment booked for {a['patient_name']} with {a['dentist']}",
                          now - timedelta(hours=1 + i * 6)))
        payments = [(p, i) for i in invoices for p in i["payments"]]
        payments.sort(key=lambda pair: pair[0]["date"], reverse=True)
        for k, (pay, inv) in enumerate(payments[:3]):
            symbol = CURRENCY_SYMBOLS[inv["currency"]]
            amount = f"{pay['amount']:,.0f}"
            items.append(("payment", f"Payment received: {symbol}{amount} from {inv['patient_name']}",
                          now - timedelta(hours=3 + k * 7)))
        items.append(("treatment", "Treatment updated: Teeth Whitening price reviewed", now - timedelta(hours=26)))
        items.append(("treatment", "Treatment added: Fluoride Treatment", now - timedelta(hours=50)))
        items.sort(key=lambda t: t[2])
        return [{"id": f"ACT-{n:05d}", "kind": k, "message": m, "timestamp": t.isoformat(timespec="seconds")}
                for n, (k, m, t) in enumerate(items, start=1)]
