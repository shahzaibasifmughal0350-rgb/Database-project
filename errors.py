"""
errors.py - our own exception types.

Services raise these; a single error handler in app/__init__.py turns them
into JSON responses, so route functions stay short and clean.
"""


class AppError(Exception):
    status_code = 400

    def __init__(self, message, details=None):
        super().__init__(message)
        self.message = message
        # `details` maps a form field name to an error message, e.g. {"age": "Age must be a number"}
        self.details = details or {}


class ValidationError(AppError):
    status_code = 422


class NotFoundError(AppError):
    status_code = 404


class ConflictError(AppError):
    status_code = 409
