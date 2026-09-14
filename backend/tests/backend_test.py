"""VLD Engine backend API tests"""
import os
import pytest
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL", "https://distance-lens-3.preview.emergentagent.com").rstrip("/")
TOKEN = "test_vld_token"
HEADERS = {"Authorization": f"Bearer {TOKEN}", "Content-Type": "application/json"}


# ── Auth ─────────────────────────────────────────────
class TestAuth:
    def test_auth_me_ok(self):
        r = requests.get(f"{BASE_URL}/api/auth/me", headers=HEADERS, timeout=15)
        assert r.status_code == 200
        d = r.json()
        assert d["user_id"] == "user_testvld001"
        assert d["email"] == "test.vld@example.com"

    def test_auth_me_no_token(self):
        r = requests.get(f"{BASE_URL}/api/auth/me", timeout=15)
        assert r.status_code == 401

    def test_spots_no_token(self):
        r = requests.get(f"{BASE_URL}/api/spots", timeout=15)
        assert r.status_code == 401


# ── Spots CRUD ───────────────────────────────────────
class TestSpots:
    def test_list_seeded_spots(self):
        r = requests.get(f"{BASE_URL}/api/spots", headers=HEADERS, timeout=15)
        assert r.status_code == 200
        spots = r.json()
        assert isinstance(spots, list)
        assert len(spots) >= 6, f"Expected >=6 seeded spots, got {len(spots)}"

    def test_spot_crud(self):
        payload = {
            "name": "TEST_Spot_VLD",
            "target": "TEST target",
            "country": "fr",
            "color": "#00ff00",
            "obs": {"lat": 45.0, "lon": 2.0, "alt": 1000},
            "tgt": {"lat": 46.0, "lon": 3.0, "alt": 2000},
            "dist_km": 100.0,
            "type": "montagne_pyrenees",
            "particularites": {},
        }
        # Create
        r = requests.post(f"{BASE_URL}/api/spots", headers=HEADERS, json=payload, timeout=15)
        assert r.status_code == 200, r.text
        created = r.json()
        spot_id = created["id"]
        assert created["name"] == "TEST_Spot_VLD"

        # Verify in list
        r = requests.get(f"{BASE_URL}/api/spots", headers=HEADERS, timeout=15)
        ids = [s["id"] for s in r.json()]
        assert spot_id in ids

        # Update
        payload["id"] = spot_id
        payload["name"] = "TEST_Spot_VLD_Updated"
        r = requests.put(f"{BASE_URL}/api/spots/{spot_id}", headers=HEADERS, json=payload, timeout=15)
        assert r.status_code == 200
        assert r.json()["name"] == "TEST_Spot_VLD_Updated"

        # Verify update
        r = requests.get(f"{BASE_URL}/api/spots", headers=HEADERS, timeout=15)
        match = [s for s in r.json() if s["id"] == spot_id]
        assert match and match[0]["name"] == "TEST_Spot_VLD_Updated"

        # Delete
        r = requests.delete(f"{BASE_URL}/api/spots/{spot_id}", headers=HEADERS, timeout=15)
        assert r.status_code == 200

        # Verify gone
        r = requests.get(f"{BASE_URL}/api/spots", headers=HEADERS, timeout=15)
        assert spot_id not in [s["id"] for s in r.json()]


# ── Journal ──────────────────────────────────────────
class TestJournal:
    def test_journal_list_and_create(self):
        r = requests.get(f"{BASE_URL}/api/journal", headers=HEADERS, timeout=15)
        assert r.status_code == 200
        assert isinstance(r.json(), list)

        entry = {
            "spot_id": "test",
            "spot_name": "TEST_Spot",
            "date": "2026-01-15",
            "result": "vu",
            "score": 88,
            "comment": "TEST_backend journal entry",
        }
        r = requests.post(f"{BASE_URL}/api/journal", headers=HEADERS, json=entry, timeout=15)
        assert r.status_code == 200, r.text
        created = r.json()
        assert created["comment"] == "TEST_backend journal entry"
        entry_id = created["id"]

        r = requests.get(f"{BASE_URL}/api/journal", headers=HEADERS, timeout=15)
        ids = [e["id"] for e in r.json()]
        assert entry_id in ids
