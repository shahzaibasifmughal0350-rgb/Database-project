def test_every_tab_endpoint_responds(client):
    for url in ["/api/overview/stats", "/api/overview/activities", "/api/overview/notifications",
                "/api/treatments", "/api/treatments/stats", "/api/billing", "/api/billing/stats",
                "/api/appointments/stats", "/api/reports/summary", "/api/health"]:
        assert client.get(url).status_code == 200, url


def test_index_page_renders(client):
    html = client.get("/").get_data(as_text=True)
    assert "DentalPro" in html and 'data-tab="patients"' in html


def test_unknown_api_is_json_404(client):
    r = client.get("/api/nothing")
    assert r.status_code == 404 and "error" in r.get_json()


def test_treatment_crud(client):
    created = client.post("/api/treatments", json={"name": "Test Whitening", "category": "Cosmetic Dentistry",
                                                   "description": "x", "price": 99, "duration": 30})
    assert created.status_code == 201
    dup = client.post("/api/treatments", json={"name": "test whitening", "category": "Cosmetic Dentistry",
                                               "description": "x", "price": 99, "duration": 30})
    assert dup.status_code == 422
    tid = created.get_json()["id"]
    assert client.delete(f"/api/treatments/{tid}").status_code == 200


def test_billing_payment_updates_patient_balance(client):
    inv = client.get("/api/billing?patient_id=P002").get_json()["items"][0]
    assert inv["remaining"] == 250 and inv["status"] == "Pending" and inv["currency"] == "USD"
    too_much = client.post(f"/api/billing/{inv['id']}/payments", json={"amount": 999, "method": "Cash"})
    assert too_much.status_code == 422
    paid = client.post(f"/api/billing/{inv['id']}/payments", json={"amount": 250, "method": "Cash"}).get_json()
    assert paid["status"] == "Paid"
    assert client.get("/api/patients/P002").get_json()["due_label"] == "-"


def test_create_invoice_and_reports(client):
    r = client.post("/api/billing", json={"patient_id": "P001", "treatment": "Root Canal", "total": 380,
                                          "currency": "EUR", "invoice_date": "2026-01-01", "due_date": "2026-01-31"})
    assert r.status_code == 201 and r.get_json()["status"] == "Overdue"
    report = client.get("/api/reports/summary?period=weekly").get_json()
    assert report["range"]["period"] == "weekly" and report["labels"]
    assert client.get("/api/reports/export").status_code == 200
    assert client.get("/api/reports/summary?start=2026-05-01&end=2026-01-01").status_code == 422
