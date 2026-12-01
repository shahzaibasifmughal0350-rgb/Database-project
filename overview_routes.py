from flask import Blueprint, jsonify, request

from app.container import get_services
from app.utils import to_int

bp = Blueprint("overview", __name__, url_prefix="/api/overview")


@bp.get("/stats")
def stats():
    return jsonify(get_services().overview.stats())


@bp.get("/activities")
def activities():
    return jsonify(get_services().overview.activities_feed(to_int(request.args.get("limit"), 8)))


@bp.get("/notifications")
def notifications():
    return jsonify(get_services().overview.notifications())
