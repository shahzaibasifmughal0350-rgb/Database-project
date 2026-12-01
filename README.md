# DentalPro - Dental Clinic Management System

A complete clinic dashboard built with **Flask (Python)** and **plain HTML / CSS / JavaScript** (no frontend framework).
The Patients tab reproduces the reference screenshot; the other five tabs (Overview, Appointments, Treatments,
Billing, Reports) use the same design system.

There is **no real database yet**. Data lives in JSON files and every read/write goes through a *repository*
class, so you can add SQLite / PostgreSQL later without rewriting the UI or the business rules.

---

## 1. How to run

You need Python 3.9 or newer.

```bash
cd dentalpro

# (recommended) create a virtual environment
python -m venv venv
venv\Scripts\activate          # Windows
source venv/bin/activate       # macOS / Linux

pip install -r requirements.txt
python run.py
```

Open **http://127.0.0.1:5000** in your browser. The app opens on the **Patients** tab.

Run the automated tests:

```bash
python -m pytest
```

**Reset the sample data:** stop the server, delete all `*.json` files inside `app/data/`, start the server again.
They are regenerated automatically. (Sample dates are created relative to the day they are generated.)

---

## 2. Project structure (what each part does)

```
dentalpro/
├── run.py                  Starts the server
├── config.py               Settings (data folder, clinic info shown on invoices)
├── requirements.txt
├── app/
│   ├── __init__.py         create_app(): builds the Flask app + JSON error handling
│   ├── container.py        Creates repositories and services and connects them together
│   ├── constants.py        Allowed values (dentists, statuses, categories, currencies)
│   ├── errors.py           ValidationError / NotFoundError / ConflictError
│   ├── utils.py            Helpers: dates, money, pagination, CSV download, invoice status
│   ├── routes/             HTTP layer - read the request, call a service, return JSON
│   ├── services/           Business rules - validation, search, filters, statistics
│   ├── repositories/       Data access - the ONLY code that knows data is stored in JSON
│   │   └── mock_data_repository.py   Generates the 120 sample patients etc.
│   ├── data/               JSON "mock database" files
│   ├── templates/          base.html, index.html and one partial per tab
│   └── static/
│       ├── css/            style, components, tables, modals, responsive (+print)
│       ├── js/             one file per tab + shared components
│       └── assets/         logo.svg, avatars/ (avatars are drawn with initials)
└── tests/                  pytest tests
```

**The three layers (the idea to remember):**

```
Browser (JS)  ->  routes  ->  services  ->  repositories  ->  JSON files
                (HTTP)     (rules)       (storage)
```

### Frontend files
| File | Purpose |
|---|---|
| `app.js` | Entry point. Quick Action menu, notifications, settings, profile menu |
| `navigation.js` | Switches tabs, keeps `#patients` style URL hash |
| `api.js` | All `fetch()` calls and CSV downloads |
| `components.js` | Icons, toasts, popovers/menus, modals, confirm dialog, form dialog, KPI cards |
| `datatable.js` | Reusable table: search, filter popover, export, pagination |
| `patients.js` `appointments.js` `treatments.js` `billing.js` `overview.js` `reports.js` | One file per tab |

---

## 3. API endpoints

| Area | Endpoints |
|---|---|
| Overview | `GET /api/overview/stats` · `/activities` · `/notifications` |
| Patients | `GET /api/patients` (query: `q, status, balance, age_min, age_max, page, page_size`) · `GET /api/patients/stats` · `/options` · `/export` · `GET/PUT/DELETE /api/patients/<id>` · `POST /api/patients` |
| Appointments | `GET /api/appointments` (query: `q, status, dentist, date, patient_id, page`) · `/stats` · `/options` · `/schedule?view=day\|week&date=` · `/export` · `GET/PUT/DELETE /<id>` · `POST` · `PUT /<id>/reschedule` · `POST /<id>/cancel` |
| Treatments | `GET /api/treatments` (query: `q, category, status, page`) · `/stats` · `/options` · `/export` · `GET/PUT/DELETE /<id>` · `POST` |
| Billing | `GET /api/billing` (query: `q, status, patient_id, date_from, date_to, page`) · `/stats` · `/options` · `/export` · `GET/PUT/DELETE /<id>` · `POST` · `POST /<id>/payments` · `GET /patients/<id>/history` |
| Reports | `GET /api/reports/summary?start=&end=&period=monthly\|weekly` · `GET /api/reports/export` |

Errors are always JSON: `{"error": "message", "details": {"field": "message"}}` with status 404 / 409 / 422.

---

## 4. Design decisions (from the clarifications)

- **KPI 1,847 vs 120 table rows:** the KPI cards are clinic-wide *reference* numbers (1,847 / 1,654 / 42 / $8,240).
  The table holds the 120 sample records. Adding or deleting a patient moves the Total / Active / New KPIs by the same amount.
  The wording "89.5% - 10 Total Patients" is kept exactly as in the design.
- **Page 2 on first load:** page size 7, page 2 active, showing exactly P001-P006 and P008 (P007 is on page 1).
  120 records / 7 per page = **18 pages**, so the pager shows `1 2 3 4 5 ... 18`.
  To make that possible the first 7 stored records are the "page 1" patients and the 7 reference patients come next.
  New patients are added at the end of the list (the table jumps to the last page to show them).
- **Currencies:** every amount stores its own currency (EUR or USD) and is **never converted**. Totals are listed per currency, e.g. `€4,507 · $2,753`.
- **Patient "Due"** is calculated from the patient's unpaid invoices in the patient's billing currency (so it always agrees with Billing).
- **Invoice status** (Paid / Pending / Partially Paid / Overdue) is calculated, never stored.
- **Avatars** are initials on soft coloured circles - no external images.
- **No browser frame:** only the DentalPro app itself is built.

## 5. Features checklist

- Search (live, case-insensitive), filters (multiple at once, Apply / Reset), CSV export of the *filtered* data on every table
- Pagination with Previous / Next disabled at the ends, empty and "no results" states, loading and error states
- Row menus with working actions and confirmation dialogs for every delete / cancel
- Forms with required-field + server validation messages, toast notifications, Escape closes dialogs, focus kept inside dialogs
- Appointments: list, **Day / Week schedule view**, reschedule, cancel, double-booking protection per dentist
- Billing: create / edit / delete invoices, record payments, invoice detail with print and CSV, patient payment history
- Reports: date range, weekly / monthly grouping, CSV export, print layout, SVG / CSS charts
- Header: notification dropdown, settings (rows per page), profile menu (My Profile, Account Settings, Clinic Settings, Logout)

## 6. Moving to a real database later

1. Write a new repository class with the same methods as `JsonRepository`
   (`all, get, add, update, delete, next_id`) - for example using SQLAlchemy.
2. Swap the repository classes created in `app/container.py`.
3. Routes, services and the whole frontend stay unchanged.
(Services currently filter in Python; with a database you would move filtering/paging into queries for speed.)

## 7. Notes

- Account Settings (password) and Logout are UI demos - there is no login system yet.
- Settings and Clinic name are saved in the browser (`localStorage`).
- This is a development server (`debug=True`). Do not expose it to the internet as is.
