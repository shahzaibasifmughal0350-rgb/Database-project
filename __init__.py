"""
Application factory.

`create_app()` builds a Flask app. Tests can call it with a different config
(for example a temporary data folder) without touching real data.
"""
from flask import Flask, jsonify, request

from config import Config

from .container import build_services
from .errors import AppError
from .routes import register_blueprints


def create_app(config_class=Config):
    app = Flask(__name__)
    app.config.from_object(config_class)

    # Build repositories + services once and store them on the app.
    app.extensions["dentalpro"] = build_services(app.config)
    register_blueprints(app)

    # ---- JSON error handling for the API
    @app.errorhandler(AppError)
    def handle_app_error(error):
        return jsonify({"error": error.message, "details": error.details}), error.status_code

    @app.errorhandler(404)
    def handle_404(error):
        if request.path.startswith("/api/"):
            return jsonify({"error": "The requested resource was not found."}), 404
        return error

    @app.errorhandler(500)
    def handle_500(error):
        if request.path.startswith("/api/"):
            return jsonify({"error": "Something went wrong on the server."}), 500
        return error

    return app
