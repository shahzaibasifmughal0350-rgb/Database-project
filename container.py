"""
container.py - builds all repositories and services ONE time and wires them together.

This is the "composition root". To switch from JSON files to a database later,
you only change the repository classes created here - nothing else.
"""
from dataclasses import dataclass

from flask import current_app

from .repositories.activity_repository import ActivityRepository
from .repositories.appointment_repository import AppointmentRepository
from .repositories.billing_repository import BillingRepository
from .repositories.mock_data_repository import MockDataRepository
from .repositories.patient_repository import PatientRepository
from .repositories.treatment_repository import TreatmentRepository
from .services.appointment_service import AppointmentService
from .services.billing_service import BillingService
from .services.overview_service import OverviewService
from .services.patient_service import PatientService
from .services.report_service import ReportService
from .services.treatment_service import TreatmentService


@dataclass
class Services:
    patients: PatientService
    appointments: AppointmentService
    treatments: TreatmentService
    billing: BillingService
    reports: ReportService
    overview: OverviewService


def build_services(config):
    data_dir = config["DATA_DIR"]
    mock = MockDataRepository(data_dir)
    mock.ensure_seed_data()          # creates the JSON files the first time

    patient_repo = PatientRepository(data_dir)
    appointment_repo = AppointmentRepository(data_dir)
    treatment_repo = TreatmentRepository(data_dir)
    billing_repo = BillingRepository(data_dir)
    activity_repo = ActivityRepository(data_dir)

    patients = PatientService(patient_repo, activity_repo, mock.baseline())
    appointments = AppointmentService(appointment_repo, patient_repo, treatment_repo, activity_repo)
    treatments = TreatmentService(treatment_repo, appointment_repo, activity_repo)
    billing = BillingService(billing_repo, patient_repo, treatment_repo, activity_repo, config["CLINIC"])
    reports = ReportService(patient_repo, appointment_repo, treatment_repo, billing_repo, patients)
    overview = OverviewService(patients, appointments, billing, billing_repo, activity_repo)
    return Services(patients, appointments, treatments, billing, reports, overview)


def get_services():
    """Used inside route functions to get the services of the running app."""
    return current_app.extensions["dentalpro"]
