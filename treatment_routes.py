from flask import Blueprint, jsonify, request

from app.container import get_services
from app.utils import csv_response

bp = Blueprint("treatments", __name__, url_prefix="/api/treatments")


def svc():
    return get_services().treatments


@bp.get("")
def list_treatments():
    return jsonify(svc().list_treatments(request.args.to_dict()))


@bp.get("/stats")
def stats():
    return jsonify(svc().stats())


@bp.get("/options")
def options():
    return jsonify(svc().options())


@bp.get("/export")
def export():
    headers, rows = svc().export_rows(request.args.to_dict())
    return csv_response("dentalpro_treatments.csv", headers, rows)


@bp.get("/<treatment_id>")
def get_treatment(treatment_id):
    return jsonify(svc().get(treatment_id))


@bp.post("")
def create_treatment():
    return jsonify(svc().create(request.get_json(silent=True) or {})), 201


@bp.put("/<treatment_id>")
def update_treatment(treatment_id):
    return jsonify(svc().update(treatment_id, request.get_json(silent=True) or {}))


@bp.delete("/<treatment_id>")
def delete_treatment(treatment_id):
    svc().delete(treatment_id)
    return jsonify({"deleted": treatment_id})
