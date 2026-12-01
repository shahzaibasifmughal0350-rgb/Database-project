"""overview_service.py - combines numbers from the other services for the Overview tab."""
from app.utils import invoice_totals, parse_date, sum_by_currency, today


class OverviewService:
    def __init__(self, patient_service, appointment_service, billing_service, invoices, activities):
        self.patient_service = patient_service
        self.appointment_service = appointment_service
        self.billing_service = billing_service
        self.invoices = invoices
        self.activities = activities

    def stats(self):
        appts = self.appointment_service.stats()
        billing = self.billing_service.stats()
        first_of_month = today().replace(day=1)
        monthly = sum_by_currency(
            (inv["currency"], pay["amount"]) for inv in self.invoices.all() for pay in inv["payments"]
            if parse_date(pay["date"]) >= first_of_month)
        outstanding = sum_by_currency(
            (inv["currency"], invoice_totals(inv)[1]) for inv in self.invoices.all())
        return {
            "total_patients": self.patient_service.stats()["total_patients"]["value"],
            "todays_appointments": appts["today"],
            "total_revenue": billing["total_revenue"]["amounts"],
            "pending_payments": {"amounts": outstanding, "count": billing["pending_payments"]["count"]
                                 + billing["overdue_amount"]["count"]},
            "appointment_summary": {"today": appts["today"], "upcoming": appts["upcoming"],
                                    "completed": appts["completed"], "cancelled": appts["cancelled"]},
            "revenue_summary": {"total": billing["total_revenue"]["amounts"], "monthly": monthly,
                                "outstanding": outstanding},
        }

    def activities_feed(self, limit=8):
        return self.activities.recent(limit)

    @staticmethod
    def notifications():
        """Sample clinic notifications for the bell dropdown (the first two are 'unread')."""
        return [
            {"id": 1, "title": "Overdue invoice", "text": "Sofia Romano has an invoice past its due date.", "time": "10 min ago", "unread": True},
            {"id": 2, "title": "Appointment confirmed", "text": "Laura Ferrara confirmed her visit for tomorrow.", "time": "1 hour ago", "unread": True},
            {"id": 3, "title": "New patient registered", "text": "Chiara Marino completed online registration.", "time": "Yesterday", "unread": False},
            {"id": 4, "title": "Treatment price updated", "text": "Teeth Whitening price was reviewed by Dr. Rossi.", "time": "2 days ago", "unread": False},
        ]
