from flask import Blueprint, jsonify, request

from app.container import get_services
from app.utils import csv_response

bp = Blueprint("reports", __name__, url_prefix="/api/reports")


@bp.get("/summary")
def summary():
    return jsonify(get_services().reports.summary(request.args.to_dict()))


@bp.get("/export")
def export():
    headers, rows = get_services().reports.export_rows(request.args.to_dict())
    return csv_response("dentalpro_report.csv", headers, rows)
