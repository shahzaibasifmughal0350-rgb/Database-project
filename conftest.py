"""Shared test setup: every test gets its own fresh copy of the data in a temporary folder."""
import pytest

from app import create_app
from config import TestConfig


@pytest.fixture()
def client(tmp_path):
    class Config(TestConfig):
        DATA_DIR = str(tmp_path)

    app = create_app(Config)
    return app.test_client()
