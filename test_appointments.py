def _payload(**changes):
    base = {"patient_id": "P001", "dentist": "Dr. Elena Rossi", "date": "2030-01-10", "time": "10:00",
            "duration": 30, "treatment": "Dental Cleaning", "status": "Scheduled"}
    base.update(changes)
    return base


def test_create_and_conflict(client):
    assert client.post("/api/appointments", json=_payload()).status_code == 201
    clash = client.post("/api/appointments", json=_payload(time="10:15"))
    assert clash.status_code == 409
    assert client.post("/api/appointments", json=_payload(dentist="Dr. Luca Bianchi", time="10:15")).status_code == 201


def test_validation(client):
    r = client.post("/api/appointments", json=_payload(patient_id="P999", time="23:00", duration=1))
    assert r.status_code == 422 and {"patient_id", "time", "duration"} <= set(r.get_json()["details"])


def test_reschedule_and_cancel(client):
    appt = client.post("/api/appointments", json=_payload()).get_json()
    moved = client.put(f"/api/appointments/{appt['id']}/reschedule", json={"date": "2030-01-11", "time": "11:00"})
    assert moved.get_json()["date"] == "2030-01-11"
    cancelled = client.post(f"/api/appointments/{appt['id']}/cancel").get_json()
    assert cancelled["status"] == "Cancelled"


def test_schedule_and_filters(client):
    week = client.get("/api/appointments/schedule?view=week").get_json()
    assert len(week["days"]) == 7
    done = client.get("/api/appointments?status=Completed&page_size=100").get_json()["items"]
    assert done and all(a["status"] == "Completed" for a in done)
