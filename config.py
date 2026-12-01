"""
config.py - central place for application settings.

Why a config file?
  Instead of hard-coding values (like where the JSON files live) all over the
  project, we keep them here. When you move to a real database later you will
  add the database URL here (for example SQLALCHEMY_DATABASE_URI).
"""
import os

# Folder that contains this file (the project root).
BASE_DIR = os.path.abspath(os.path.dirname(__file__))


class Config:
    """Default settings used when you run `python run.py`."""

    SECRET_KEY = os.environ.get("SECRET_KEY", "change-me-in-production")

    # Folder where the JSON "mock database" files are stored.
    DATA_DIR = os.path.join(BASE_DIR, "app", "data")

    # Default number of table rows per page (the screenshot shows 7).
    DEFAULT_PAGE_SIZE = 7

    # Clinic information shown on invoices.
    CLINIC = {
        "name": "DentalPro Clinic",
        "address": "Via Roma 24, 20121 Milano, Italy",
        "phone": "+39 02 1234 5678",
        "email": "billing@dentalpro.be",
        "vat": "IT01234567890",
    }


class TestConfig(Config):
    """Settings used by the automated tests (a temporary data folder is set in the tests)."""

    TESTING = True
