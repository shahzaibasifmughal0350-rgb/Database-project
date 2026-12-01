from .base_repository import JsonRepository


class TreatmentRepository(JsonRepository):
    filename = "treatments.json"
    id_prefix = "T"
    id_width = 3
