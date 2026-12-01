"""
patient_routes.py - HTTP layer for patients.
Routes only read the request, call a service, and return JSON. No business logic here.
"""
from flask import Blueprint, jsonify, request

from app.container import get_services
from app.utils import csv_response

bp = Blueprint("patients", __name__, url_prefix="/api/patients")


@bp.get("")
def list_patients():
    return jsonify(get_services().patients.list_patients(request.args.to_dict()))


@bp.get("/stats")
def stats():
    return jsonify(get_services().patients.stats())


@bp.get("/options")
def options():
    return jsonify(get_services().patients.options())


@bp.get("/export")
def export():
    headers, rows = get_services().patients.export_rows(request.args.to_dict())
    return csv_response("dentalpro_patients.csv", headers, rows)


@bp.get("/<patient_id>")
def get_patient(patient_id):
    return jsonify(get_services().patients.get(patient_id))


@bp.post("")
def create_patient():
    return jsonify(get_services().patients.create(request.get_json(silent=True) or {})), 201


@bp.put("/<patient_id>")
def update_patient(patient_id):
    return jsonify(get_services().patients.update(patient_id, request.get_json(silent=True) or {}))


@bp.delete("/<patient_id>")
def delete_patient(patient_id):
    get_services().patients.delete(patient_id)
    return jsonify({"deleted": patient_id})
