"""main_routes.py - serves the single HTML page (the frontend is a one-page app)."""
from flask import Blueprint, current_app, jsonify, render_template

bp = Blueprint("main", __name__)


@bp.get("/")
def index():
    return render_template("index.html", clinic=current_app.config["CLINIC"])


@bp.get("/api/health")
def health():
    return jsonify({"status": "ok"})
