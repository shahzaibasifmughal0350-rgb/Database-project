from .base_repository import JsonRepository


class BillingRepository(JsonRepository):
    """Stores invoices. Each invoice contains its own list of payments."""

    filename = "invoices.json"
    id_prefix = "INV-"
    id_width = 4
