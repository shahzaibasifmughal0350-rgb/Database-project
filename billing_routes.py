from flask import Blueprint, jsonify, request

from app.container import get_services
from app.utils import csv_response

bp = Blueprint("billing", __name__, url_prefix="/api/billing")


def svc():
    return get_services().billing


@bp.get("")
def list_invoices():
    return jsonify(svc().list_invoices(request.args.to_dict()))


@bp.get("/stats")
def stats():
    return jsonify(svc().stats())


@bp.get("/options")
def options():
    return jsonify(svc().options())


@bp.get("/export")
def export():
    headers, rows = svc().export_rows(request.args.to_dict())
    return csv_response("dentalpro_invoices.csv", headers, rows)


@bp.get("/patients/<patient_id>/history")
def patient_history(patient_id):
    return jsonify(svc().patient_history(patient_id))


@bp.get("/<invoice_id>")
def get_invoice(invoice_id):
    return jsonify(svc().get(invoice_id))


@bp.post("")
def create_invoice():
    return jsonify(svc().create(request.get_json(silent=True) or {})), 201


@bp.put("/<invoice_id>")
def update_invoice(invoice_id):
    return jsonify(svc().update(invoice_id, request.get_json(silent=True) or {}))


@bp.post("/<invoice_id>/payments")
def record_payment(invoice_id):
    return jsonify(svc().record_payment(invoice_id, request.get_json(silent=True) or {})), 201


@bp.delete("/<invoice_id>")
def delete_invoice(invoice_id):
    svc().delete(invoice_id)
    return jsonify({"deleted": invoice_id})
