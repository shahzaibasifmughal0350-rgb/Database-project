"""
utils.py - small helper functions shared by many parts of the backend.
"""
import csv
import io
import math
from datetime import date, datetime

from flask import Response

CURRENCY_SYMBOLS = {"EUR": "€", "USD": "$"}


# ---------------------------------------------------------------- dates / numbers
def today():
    return date.today()


def parse_date(value):
    """Turn '2026-03-22' into a date object. Returns None when the text is not a valid date."""
    if not value:
        return None
    try:
        return datetime.strptime(str(value), "%Y-%m-%d").date()
    except ValueError:
        return None


def format_date(value):
    """'2026-03-22' -> '22/03/2026' (the format used in the screenshot)."""
    parsed = parse_date(value)
    return parsed.strftime("%d/%m/%Y") if parsed else ""


def to_int(value, default=None):
    try:
        return int(value)
    except (TypeError, ValueError):
        return default


def to_float(value, default=None):
    try:
        return float(value)
    except (TypeError, ValueError):
        return default


def money(amount, symbol="€"):
    """Format a number with its currency symbol: 250 -> '$250', 12.5 -> '€12.50'."""
    amount = round(float(amount), 2)
    text = f"{amount:,.0f}" if amount == int(amount) else f"{amount:,.2f}"
    return f"{symbol}{text}"


def sum_by_currency(pairs, currencies=("EUR", "USD")):
    """Add up (currency, amount) pairs separately for each currency - no conversion."""
    totals = {code: 0.0 for code in currencies}
    for code, amount in pairs:
        totals[code] = totals.get(code, 0.0) + amount
    return {code: round(value, 2) for code, value in totals.items()}


# ---------------------------------------------------------------- times
def to_minutes(hhmm):
    """'09:30' -> 570 (minutes since midnight)."""
    hours, minutes = hhmm.split(":")
    return int(hours) * 60 + int(minutes)


def to_hhmm(total_minutes):
    return f"{total_minutes // 60:02d}:{total_minutes % 60:02d}"


def is_valid_time(value):
    try:
        datetime.strptime(str(value), "%H:%M")
        return True
    except ValueError:
        return False


def overlaps(start_a, duration_a, start_b, duration_b):
    """True when two time ranges (in minutes) overlap."""
    return start_a < start_b + duration_b and start_b < start_a + duration_a


# ---------------------------------------------------------------- pagination
def paginate(items, page=1, page_size=7):
    """Cut a list into one page and return the page plus paging information."""
    total = len(items)
    pages = max(1, math.ceil(total / page_size))
    page = min(max(1, page), pages)  # keep the page number inside the valid range
    start = (page - 1) * page_size
    return {
        "items": items[start:start + page_size],
        "total": total,
        "page": page,
        "pages": pages,
        "page_size": page_size,
    }


# ---------------------------------------------------------------- invoices
def invoice_totals(invoice, on_date=None):
    """
    Work out paid amount, remaining balance and payment status of an invoice.
    The status is *calculated* (never stored), so it can't get out of date.
    """
    on_date = on_date or today()
    paid = round(sum(p["amount"] for p in invoice.get("payments", [])), 2)
    total = round(invoice["total"], 2)
    remaining = round(max(total - paid, 0), 2)
    due = parse_date(invoice.get("due_date"))
    if remaining <= 0:
        status = "Paid"
    elif due and due < on_date:
        status = "Overdue"
    elif paid > 0:
        status = "Partially Paid"
    else:
        status = "Pending"
    return paid, remaining, status


# ---------------------------------------------------------------- CSV download
def csv_response(filename, headers, rows):
    """Build a downloadable CSV file. 'utf-8-sig' lets Excel show € correctly."""
    buffer = io.StringIO()
    writer = csv.writer(buffer)
    writer.writerow(headers)
    writer.writerows(rows)
    response = Response(buffer.getvalue().encode("utf-8-sig"), mimetype="text/csv")
    response.headers["Content-Disposition"] = f'attachment; filename="{filename}"'
    return response
