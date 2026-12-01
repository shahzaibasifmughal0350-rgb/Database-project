from .base_repository import JsonRepository


class AppointmentRepository(JsonRepository):
    filename = "appointments.json"
    id_prefix = "A"
    id_width = 3
