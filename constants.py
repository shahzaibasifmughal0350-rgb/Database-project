"""
constants.py - fixed lists of allowed values used by services and validation.
Keeping them in one file means the frontend dropdowns and the backend rules
always agree with each other.
"""

DENTISTS = [
    "Dr. Elena Rossi",
    "Dr. Luca Bianchi",
    "Dr. Sara Moretti",
    "Dr. Andrea Gallo",
    "Dr. Chiara Fontana",
]

PATIENT_STATUSES = ["Active", "Inactive"]

APPOINTMENT_STATUSES = ["Scheduled", "Confirmed", "Completed", "Cancelled", "No Show"]
# Appointments with these statuses do not occupy the dentist's calendar.
FREE_SLOT_STATUSES = ["Cancelled", "No Show"]

TREATMENT_CATEGORIES = [
    "Preventive Dentistry",
    "Restorative Dentistry",
    "Cosmetic Dentistry",
    "Orthodontics",
    "Oral Surgery",
    "Endodontics",
]
TREATMENT_STATUSES = ["Active", "Inactive"]

PAYMENT_STATUSES = ["Paid", "Pending", "Partially Paid", "Overdue"]
PAYMENT_METHODS = ["Cash", "Card", "Bank Transfer"]

# Currency code -> symbol. Amounts are NEVER converted between currencies.
CURRENCIES = {"EUR": "€", "USD": "$"}

# Opening hours used to validate appointment times (minutes are checked too).
CLINIC_OPEN = "08:00"
CLINIC_CLOSE = "19:00"
