from datetime import datetime

from .base_repository import JsonRepository


class ActivityRepository(JsonRepository):
    """Stores the 'Recent Activities' feed shown on the Overview tab."""

    filename = "activities.json"
    id_prefix = "ACT-"
    id_width = 5

    def log(self, kind, message):
        """Add a new activity. kind is one of: patient, appointment, treatment, payment."""
        return self.add({
            "kind": kind,
            "message": message,
            "timestamp": datetime.now().isoformat(timespec="seconds"),
        })

    def recent(self, limit=8):
        items = sorted(self.all(), key=lambda a: a["timestamp"], reverse=True)
        return items[:limit]
