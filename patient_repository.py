from .base_repository import JsonRepository


class PatientRepository(JsonRepository):
    filename = "patients.json"
    id_prefix = "P"
    id_width = 3
