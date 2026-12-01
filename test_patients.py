def test_reference_page_two_matches_screenshot(client):
    data = client.get("/api/patients?page=2&page_size=7").get_json()
    assert data["total"] == 120 and data["pages"] == 18 and data["page"] == 2
    assert [p["id"] for p in data["items"]] == ["P001", "P002", "P003", "P004", "P005", "P006", "P008"]
    by_id = {p["id"]: p for p in data["items"]}
    assert by_id["P002"]["due_label"] == "$250 Due"
    assert by_id["P005"]["due_label"] == "€180 Due" and by_id["P005"]["status"] == "Inactive"
    assert by_id["P008"]["due_label"] == "€90 Due"
    assert by_id["P001"]["next_appointment_display"] == "22/03/2026"


def test_p007_exists_on_another_page(client):
    assert client.get("/api/patients/P007").status_code == 200
    first = client.get("/api/patients?page=1").get_json()["items"]
    assert "P007" in [p["id"] for p in first]


def test_kpis_match_reference(client):
    stats = client.get("/api/patients/stats").get_json()
    assert stats["total_patients"]["value"] == 1847
    assert stats["active_patients"]["value"] == 1654
    assert stats["active_patients"]["label"] == "10 Total Patients"
    assert stats["pending_balances"]["value"] == "$8,240"


def test_search_filter_and_export(client):
    assert client.get("/api/patients?q=giovanni").get_json()["total"] >= 1
    inactive = client.get("/api/patients?q=inactive").get_json()["items"]
    assert inactive and all(p["status"] == "Inactive" for p in inactive)
    young = client.get("/api/patients?age_max=16&page_size=100").get_json()["items"]
    assert all(p["age"] <= 16 for p in young)
    csv = client.get("/api/patients/export?status=Inactive")
    assert "dentalpro_patients.csv" in csv.headers["Content-Disposition"]
    assert csv.data.decode("utf-8-sig").startswith("ID No.,Patient Name")


def test_create_update_delete(client):
    bad = client.post("/api/patients", json={"name": "A", "phone": "x", "age": 500})
    assert bad.status_code == 422 and {"name", "phone", "age"} <= set(bad.get_json()["details"])
    created = client.post("/api/patients", json={"name": "Test Person", "phone": "+39 333 0000000", "age": 30})
    assert created.status_code == 201
    pid = created.get_json()["id"]
    assert pid == "P121"
    assert client.get("/api/patients/stats").get_json()["total_patients"]["value"] == 1848
    upd = client.put(f"/api/patients/{pid}", json={"name": "Test Person", "phone": "+39 333 0000000", "age": 31, "status": "Inactive"})
    assert upd.get_json()["age"] == 31
    assert client.delete(f"/api/patients/{pid}").status_code == 200
    assert client.get(f"/api/patients/{pid}").status_code == 404
