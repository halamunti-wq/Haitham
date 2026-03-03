"""
Test suite for Roster Grid Data Persistence and API functionality
Tests: Login, PUT/GET roster-grid, value mapping (V/C), publishing
"""
import pytest
import requests
import os
import time

BASE_URL = os.environ.get('REACT_APP_BACKEND_URL', 'https://employee-shifts-3.preview.emergentagent.com').rstrip('/')

# Test credentials
ADMIN_USERNAME = "Nasser"
ADMIN_PASSWORD = "admin123"
WORKER_USERNAME = "HTM"
WORKER_PASSWORD = "password"
HTM_USER_ID = "32d964ea-1273-4a65-97ad-a4acb6558d72"


class TestLogin:
    """Test login functionality"""
    
    def test_admin_login_success(self):
        """Admin can login with username/password"""
        response = requests.post(f"{BASE_URL}/api/auth/login", json={
            "username": ADMIN_USERNAME,
            "password": ADMIN_PASSWORD
        })
        assert response.status_code == 200, f"Login failed: {response.text}"
        data = response.json()
        assert "token" in data, "No token in response"
        assert "user" in data, "No user in response"
        assert data["user"]["name"] == ADMIN_USERNAME
        assert data["user"]["role"] == "admin"
        print(f"✓ Admin login successful: {data['user']['name']} ({data['user']['role']})")
    
    def test_worker_login_success(self):
        """Worker can login with username/password"""
        response = requests.post(f"{BASE_URL}/api/auth/login", json={
            "username": WORKER_USERNAME,
            "password": WORKER_PASSWORD
        })
        assert response.status_code == 200, f"Login failed: {response.text}"
        data = response.json()
        assert "token" in data
        assert data["user"]["name"] == WORKER_USERNAME
        print(f"✓ Worker login successful: {data['user']['name']}")
    
    def test_login_invalid_password(self):
        """Login fails with wrong password"""
        response = requests.post(f"{BASE_URL}/api/auth/login", json={
            "username": ADMIN_USERNAME,
            "password": "wrongpassword"
        })
        assert response.status_code == 401, f"Expected 401, got {response.status_code}"
        print("✓ Invalid password correctly rejected")


@pytest.fixture
def admin_token():
    """Get admin auth token"""
    response = requests.post(f"{BASE_URL}/api/auth/login", json={
        "username": ADMIN_USERNAME,
        "password": ADMIN_PASSWORD
    })
    if response.status_code != 200:
        pytest.skip("Admin login failed")
    return response.json()["token"]


@pytest.fixture
def worker_token():
    """Get worker auth token"""
    response = requests.post(f"{BASE_URL}/api/auth/login", json={
        "username": WORKER_USERNAME,
        "password": WORKER_PASSWORD
    })
    if response.status_code != 200:
        pytest.skip("Worker login failed")
    return response.json()["token"]


class TestRosterGridPersistence:
    """Test roster grid data persistence - the main focus"""
    
    def test_put_roster_grid_returns_ok_true(self, admin_token):
        """PUT /api/roster-grid returns {ok: true, cells: [...]} format"""
        headers = {"Authorization": f"Bearer {admin_token}"}
        
        # Create a unique test value
        test_value = "E"  # Evening shift
        
        response = requests.put(f"{BASE_URL}/api/roster-grid", 
            headers=headers,
            json={
                "year": 2026,
                "month": 1,
                "cells": [{
                    "user_id": HTM_USER_ID,
                    "day": 15,
                    "value": test_value
                }]
            }
        )
        
        assert response.status_code == 200, f"PUT failed: {response.text}"
        data = response.json()
        
        # Verify response format
        assert data.get("ok") == True, f"Expected ok:true, got: {data}"
        assert "cells" in data, f"Expected 'cells' in response, got: {data.keys()}"
        assert isinstance(data["cells"], list), f"Expected cells to be list, got: {type(data['cells'])}"
        
        print(f"✓ PUT /api/roster-grid returns ok:true with {len(data['cells'])} cells")
    
    def test_data_persists_after_save(self, admin_token):
        """Change a cell value, save, verify it persists"""
        headers = {"Authorization": f"Bearer {admin_token}"}
        
        # Step 1: Set a specific value
        test_day = 20
        test_value = "N"  # Night shift
        
        put_response = requests.put(f"{BASE_URL}/api/roster-grid",
            headers=headers,
            json={
                "year": 2026,
                "month": 1,
                "cells": [{
                    "user_id": HTM_USER_ID,
                    "day": test_day,
                    "value": test_value
                }]
            }
        )
        assert put_response.status_code == 200, f"PUT failed: {put_response.text}"
        
        # Step 2: GET the data and verify it persisted
        get_response = requests.get(f"{BASE_URL}/api/roster-grid/2026/1", headers=headers)
        assert get_response.status_code == 200, f"GET failed: {get_response.text}"
        
        data = get_response.json()
        assert "roster_data" in data, f"Expected roster_data in response"
        
        # Find HTM's data
        htm_data = None
        for user_data in data["roster_data"]:
            if user_data["user_id"] == HTM_USER_ID:
                htm_data = user_data
                break
        
        assert htm_data is not None, f"HTM user data not found in response"
        assert str(test_day) in htm_data.get("shifts", {}), f"Day {test_day} not in shifts: {htm_data.get('shifts', {})}"
        
        actual_value = htm_data["shifts"][str(test_day)]
        assert actual_value == test_value, f"Expected {test_value}, got {actual_value}"
        
        print(f"✓ Data persists: Day {test_day} = {actual_value}")
    
    def test_value_mapping_vacation(self, admin_token):
        """UI sends 'V', backend stores 'vacation', UI displays 'V'"""
        headers = {"Authorization": f"Bearer {admin_token}"}
        
        # Send 'V' (display value)
        put_response = requests.put(f"{BASE_URL}/api/roster-grid",
            headers=headers,
            json={
                "year": 2026,
                "month": 1,
                "cells": [{
                    "user_id": HTM_USER_ID,
                    "day": 21,
                    "value": "V"  # Display value
                }]
            }
        )
        assert put_response.status_code == 200, f"PUT failed: {put_response.text}"
        
        # GET and verify stored as 'vacation'
        get_response = requests.get(f"{BASE_URL}/api/roster-grid/2026/1", headers=headers)
        data = get_response.json()
        
        htm_data = next((u for u in data["roster_data"] if u["user_id"] == HTM_USER_ID), None)
        assert htm_data is not None
        
        stored_value = htm_data["shifts"].get("21")
        # Backend should store as 'vacation' and return 'vacation' (frontend maps to 'V')
        assert stored_value == "vacation", f"Expected 'vacation', got '{stored_value}'"
        
        print(f"✓ Value mapping: V -> vacation (stored) -> V (display)")
    
    def test_value_mapping_compensation(self, admin_token):
        """UI sends 'C', backend stores 'compensation', UI displays 'C'"""
        headers = {"Authorization": f"Bearer {admin_token}"}
        
        # Send 'C' (display value)
        put_response = requests.put(f"{BASE_URL}/api/roster-grid",
            headers=headers,
            json={
                "year": 2026,
                "month": 1,
                "cells": [{
                    "user_id": HTM_USER_ID,
                    "day": 22,
                    "value": "C"  # Display value
                }]
            }
        )
        assert put_response.status_code == 200, f"PUT failed: {put_response.text}"
        
        # GET and verify stored as 'compensation'
        get_response = requests.get(f"{BASE_URL}/api/roster-grid/2026/1", headers=headers)
        data = get_response.json()
        
        htm_data = next((u for u in data["roster_data"] if u["user_id"] == HTM_USER_ID), None)
        assert htm_data is not None
        
        stored_value = htm_data["shifts"].get("22")
        assert stored_value == "compensation", f"Expected 'compensation', got '{stored_value}'"
        
        print(f"✓ Value mapping: C -> compensation (stored) -> C (display)")
    
    def test_get_roster_grid_format(self, admin_token):
        """GET /api/roster-grid/{year}/{month} returns {roster_data: [...]} format"""
        headers = {"Authorization": f"Bearer {admin_token}"}
        
        response = requests.get(f"{BASE_URL}/api/roster-grid/2026/1", headers=headers)
        assert response.status_code == 200, f"GET failed: {response.text}"
        
        data = response.json()
        
        # Verify response structure
        assert "roster_data" in data, f"Expected 'roster_data' key, got: {data.keys()}"
        assert "year" in data, "Expected 'year' in response"
        assert "month" in data, "Expected 'month' in response"
        assert "is_published" in data, "Expected 'is_published' in response"
        
        assert isinstance(data["roster_data"], list), "roster_data should be a list"
        
        if len(data["roster_data"]) > 0:
            user_entry = data["roster_data"][0]
            assert "user_id" in user_entry, "Each entry should have user_id"
            assert "user_name" in user_entry, "Each entry should have user_name"
            assert "shifts" in user_entry, "Each entry should have shifts"
        
        print(f"✓ GET /api/roster-grid returns correct format with {len(data['roster_data'])} users")


class TestRosterPublishing:
    """Test roster publishing functionality"""
    
    def test_publish_roster(self, admin_token):
        """Admin can publish a month"""
        headers = {"Authorization": f"Bearer {admin_token}"}
        
        response = requests.post(f"{BASE_URL}/api/roster/publish",
            headers=headers,
            json={
                "month": 1,
                "year": 2026
            }
        )
        
        # Should succeed (200) or already published
        assert response.status_code in [200, 400], f"Unexpected status: {response.status_code}, {response.text}"
        
        # Verify publication status
        get_response = requests.get(f"{BASE_URL}/api/roster-grid/2026/1", headers=headers)
        data = get_response.json()
        
        assert data.get("is_published") == True, f"Expected is_published=True, got: {data.get('is_published')}"
        print(f"✓ Roster published successfully")
    
    def test_unpublish_roster(self, admin_token):
        """Admin can unpublish a month"""
        headers = {"Authorization": f"Bearer {admin_token}"}
        
        # First ensure it's published
        requests.post(f"{BASE_URL}/api/roster/publish",
            headers=headers,
            json={"month": 2, "year": 2026}
        )
        
        # Now unpublish
        response = requests.post(f"{BASE_URL}/api/roster/unpublish",
            headers=headers,
            json={
                "month": 2,
                "year": 2026
            }
        )
        
        assert response.status_code == 200, f"Unpublish failed: {response.text}"
        
        # Verify unpublished
        get_response = requests.get(f"{BASE_URL}/api/roster-grid/2026/2", headers=headers)
        data = get_response.json()
        
        assert data.get("is_published") == False, f"Expected is_published=False, got: {data.get('is_published')}"
        print(f"✓ Roster unpublished successfully")


class TestAllShiftTypes:
    """Test all shift type values work correctly"""
    
    def test_all_shift_types(self, admin_token):
        """All shift types M, E, N, OFF, V, C can be saved and retrieved"""
        headers = {"Authorization": f"Bearer {admin_token}"}
        
        shift_types = {
            23: "M",    # Morning
            24: "E",    # Evening
            25: "N",    # Night
            26: "OFF",  # Off
            27: "V",    # Vacation (stored as 'vacation')
            28: "C",    # Compensation (stored as 'compensation')
        }
        
        # Save all shift types
        cells = [{"user_id": HTM_USER_ID, "day": day, "value": value} 
                 for day, value in shift_types.items()]
        
        put_response = requests.put(f"{BASE_URL}/api/roster-grid",
            headers=headers,
            json={
                "year": 2026,
                "month": 1,
                "cells": cells
            }
        )
        assert put_response.status_code == 200, f"PUT failed: {put_response.text}"
        
        # Verify all were saved
        get_response = requests.get(f"{BASE_URL}/api/roster-grid/2026/1", headers=headers)
        data = get_response.json()
        
        htm_data = next((u for u in data["roster_data"] if u["user_id"] == HTM_USER_ID), None)
        assert htm_data is not None
        
        expected_stored = {
            "23": "M",
            "24": "E",
            "25": "N",
            "26": "OFF",
            "27": "vacation",      # V -> vacation
            "28": "compensation",  # C -> compensation
        }
        
        for day, expected in expected_stored.items():
            actual = htm_data["shifts"].get(day)
            assert actual == expected, f"Day {day}: expected '{expected}', got '{actual}'"
        
        print(f"✓ All shift types saved and retrieved correctly")


class TestWorkerAccess:
    """Test worker access restrictions"""
    
    def test_worker_cannot_edit_roster(self, worker_token):
        """Worker cannot PUT to roster-grid"""
        headers = {"Authorization": f"Bearer {worker_token}"}
        
        response = requests.put(f"{BASE_URL}/api/roster-grid",
            headers=headers,
            json={
                "year": 2026,
                "month": 1,
                "cells": [{
                    "user_id": HTM_USER_ID,
                    "day": 1,
                    "value": "M"
                }]
            }
        )
        
        assert response.status_code == 403, f"Expected 403, got {response.status_code}"
        print(f"✓ Worker correctly forbidden from editing roster")
    
    def test_worker_can_view_published_roster(self, worker_token, admin_token):
        """Worker can view published roster"""
        # First ensure January 2026 is published
        admin_headers = {"Authorization": f"Bearer {admin_token}"}
        requests.post(f"{BASE_URL}/api/roster/publish",
            headers=admin_headers,
            json={"month": 1, "year": 2026}
        )
        
        # Now worker should be able to view
        worker_headers = {"Authorization": f"Bearer {worker_token}"}
        response = requests.get(f"{BASE_URL}/api/roster-grid/2026/1", headers=worker_headers)
        
        assert response.status_code == 200, f"GET failed: {response.text}"
        data = response.json()
        
        assert data.get("is_published") == True
        assert len(data.get("roster_data", [])) > 0, "Worker should see roster data when published"
        
        print(f"✓ Worker can view published roster")


if __name__ == "__main__":
    pytest.main([__file__, "-v", "--tb=short"])
