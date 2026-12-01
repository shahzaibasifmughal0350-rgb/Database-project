from flask import Blueprint, jsonify, request

from app.container import get_services
from app.utils import csv_response

bp = Blueprint("appointments", __name__, url_prefix="/api/appointments")


def svc():
    return get_services().appointments


@bp.get("")
def list_appointments():
    return jsonify(svc().list_appointments(request.args.to_dict()))


@bp.get("/stats")
def stats():
    return jsonify(svc().stats())


@bp.get("/options")
def options():
    return jsonify(svc().options())


@bp.get("/schedule")
def schedule():
    return jsonify(svc().schedule(request.args.to_dict()))


@bp.get("/export")
def export():
    headers, rows = svc().export_rows(request.args.to_dict())
    return csv_response("dentalpro_appointments.csv", headers, rows)


@bp.get("/<appointment_id>")
def get_appointment(appointment_id):
    return jsonify(svc().get(appointment_id))


@bp.post("")
def create_appointment():
    return jsonify(svc().create(request.get_json(silent=True) or {})), 201


@bp.put("/<appointment_id>")
def update_appointment(appointment_id):
    return jsonify(svc().update(appointment_id, request.get_json(silent=True) or {}))


@bp.put("/<appointment_id>/reschedule")
def reschedule_appointment(appointment_id):
    return jsonify(svc().reschedule(appointment_id, request.get_json(silent=True) or {}))


@bp.post("/<appointment_id>/cancel")
def cancel_appointment(appointment_id):
    return jsonify(svc().cancel(appointment_id))


@bp.delete("/<appointment_id>")
def delete_appointment(appointment_id):
    svc().delete(appointment_id)
    return jsonify({"deleted": appointment_id})
