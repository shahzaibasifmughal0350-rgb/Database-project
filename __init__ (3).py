"""Registers every blueprint (group of routes) on the Flask app."""
from .appointment_routes import bp as appointments_bp
from .billing_routes import bp as billing_bp
from .main_routes import bp as main_bp
from .overview_routes import bp as overview_bp
from .patient_routes import bp as patients_bp
from .report_routes import bp as reports_bp
from .treatment_routes import bp as treatments_bp


def register_blueprints(app):
    for blueprint in (main_bp, overview_bp, patients_bp, appointments_bp, treatments_bp, billing_bp, reports_bp):
        app.register_blueprint(blueprint)
