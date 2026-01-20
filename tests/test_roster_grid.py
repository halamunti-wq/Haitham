"""
Test suite for Roster Grid feature
Tests: GET roster-grid, PUT roster-grid, PUT watch-group, users-by-watch
"""
import pytest
import requests
import os

BASE_URL = os.environ.get('REACT_APP_BACKEND_URL', '').rstrip('/')

class TestRosterGridBackend:
    """Roster Grid API endpoint tests"""
    
    @pytest.fixture(autouse=True)
    def setup(self):
        """Setup test fixtures"""
        self.admin_token = None
        self.worker_token = None
        self.admin_user_id = None
        self.worker_user_id = None
        
        # Login as admin
        response = requests.post(f"{BASE_URL}/api/auth/login", json={
            "username": "Test Admin",
            "password": "password"
        })
        assert response.status_code == 200, f"Admin login failed: {response.text}"
        data = response.json()
        self.admin_token = data["token"]
        self.admin_user_id = data["user"]["id"]
        
        # Login as worker
        response = requests.post(f"{BASE_URL}/api/auth/login", json={
            "username": "Worker One",
            "password": "password"
        })
        assert response.status_code == 200, f"Worker login failed: {response.text}"
        data = response.json()
        self.worker_token = data["token"]
        self.worker_user_id = data["user"]["id"]
    
    def admin_headers(self):
        return {"Authorization": f"Bearer {self.admin_token}", "Content-Type": "application/json"}
    
    def worker_headers(self):
        return {"Authorization": f"Bearer {self.worker_token}", "Content-Type": "application/json"}
    
    # ===== GET /roster-grid/{year}/{month} Tests =====
    
    def test_get_roster_grid_admin(self):
        """Admin can get roster grid data"""
        response = requests.get(f"{BASE_URL}/api/roster-grid/2026/1", headers=self.admin_headers())
        assert response.status_code == 200
        data = response.json()
        assert isinstance(data, list)
        # Verify structure
        if len(data) > 0:
            assert "user_id" in data[0]
            assert "user_name" in data[0]
            assert "watch_group" in data[0]
            assert "shifts" in data[0]
    
    def test_get_roster_grid_worker(self):
        """Worker can get roster grid data (read-only)"""
        response = requests.get(f"{BASE_URL}/api/roster-grid/2026/1", headers=self.worker_headers())
        assert response.status_code == 200
        data = response.json()
        assert isinstance(data, list)
    
    def test_get_roster_grid_different_months(self):
        """Test roster grid for different months"""
        for month in [1, 6, 12]:
            response = requests.get(f"{BASE_URL}/api/roster-grid/2026/{month}", headers=self.admin_headers())
            assert response.status_code == 200
    
    # ===== PUT /roster-grid Tests =====
    
    def test_put_roster_grid_admin(self):
        """Admin can update roster grid cells"""
        response = requests.put(f"{BASE_URL}/api/roster-grid", 
            headers=self.admin_headers(),
            json={
                "year": 2026,
                "month": 1,
                "cells": [
                    {"user_id": self.worker_user_id, "day": 10, "value": "M"},
                    {"user_id": self.worker_user_id, "day": 11, "value": "E"}
                ]
            }
        )
        assert response.status_code == 200
        assert response.json()["message"] == "Roster grid updated successfully"
        
        # Verify changes persisted
        get_response = requests.get(f"{BASE_URL}/api/roster-grid/2026/1", headers=self.admin_headers())
        data = get_response.json()
        worker_data = next((u for u in data if u["user_id"] == self.worker_user_id), None)
        assert worker_data is not None
        assert worker_data["shifts"].get("10") == "M"
        assert worker_data["shifts"].get("11") == "E"
    
    def test_put_roster_grid_worker_forbidden(self):
        """Worker cannot update roster grid (403)"""
        response = requests.put(f"{BASE_URL}/api/roster-grid",
            headers=self.worker_headers(),
            json={
                "year": 2026,
                "month": 1,
                "cells": [{"user_id": self.worker_user_id, "day": 15, "value": "N"}]
            }
        )
        assert response.status_code == 403
        assert "Admin access required" in response.json()["detail"]
    
    def test_put_roster_grid_all_shift_types(self):
        """Test all shift type values: M, E, N, OFF, V, C"""
        shift_types = ["M", "E", "N", "OFF", "V", "C"]
        for i, shift in enumerate(shift_types):
            response = requests.put(f"{BASE_URL}/api/roster-grid",
                headers=self.admin_headers(),
                json={
                    "year": 2026,
                    "month": 2,
                    "cells": [{"user_id": self.worker_user_id, "day": i + 1, "value": shift}]
                }
            )
            assert response.status_code == 200
        
        # Verify all shifts saved
        get_response = requests.get(f"{BASE_URL}/api/roster-grid/2026/2", headers=self.admin_headers())
        data = get_response.json()
        worker_data = next((u for u in data if u["user_id"] == self.worker_user_id), None)
        assert worker_data is not None
        for i, shift in enumerate(shift_types):
            assert worker_data["shifts"].get(str(i + 1)) == shift
    
    # ===== GET /roster-grid/users-by-watch Tests =====
    
    def test_get_users_by_watch_admin(self):
        """Admin can get users organized by watch group"""
        response = requests.get(f"{BASE_URL}/api/roster-grid/users-by-watch", headers=self.admin_headers())
        assert response.status_code == 200
        data = response.json()
        # Verify all watch groups present
        expected_groups = ["A", "B", "C", "D", "E", "F", "ADMIN"]
        for group in expected_groups:
            assert group in data
            assert isinstance(data[group], list)
    
    def test_get_users_by_watch_worker(self):
        """Worker can get users by watch group"""
        response = requests.get(f"{BASE_URL}/api/roster-grid/users-by-watch", headers=self.worker_headers())
        assert response.status_code == 200
    
    # ===== PUT /users/{user_id}/watch-group Tests =====
    
    def test_put_watch_group_admin(self):
        """Admin can update user's watch group"""
        # Update to D
        response = requests.put(f"{BASE_URL}/api/users/{self.worker_user_id}/watch-group",
            headers=self.admin_headers(),
            json={"watch_group": "D"}
        )
        assert response.status_code == 200
        
        # Verify change
        get_response = requests.get(f"{BASE_URL}/api/roster-grid/users-by-watch", headers=self.admin_headers())
        data = get_response.json()
        worker_in_d = any(u["id"] == self.worker_user_id for u in data["D"])
        assert worker_in_d, "Worker should be in D watch group"
        
        # Restore to C
        requests.put(f"{BASE_URL}/api/users/{self.worker_user_id}/watch-group",
            headers=self.admin_headers(),
            json={"watch_group": "C"}
        )
    
    def test_put_watch_group_worker_forbidden(self):
        """Worker cannot update watch group (403)"""
        response = requests.put(f"{BASE_URL}/api/users/{self.worker_user_id}/watch-group",
            headers=self.worker_headers(),
            json={"watch_group": "E"}
        )
        assert response.status_code == 403
    
    def test_put_watch_group_invalid_group(self):
        """Invalid watch group returns 400"""
        response = requests.put(f"{BASE_URL}/api/users/{self.worker_user_id}/watch-group",
            headers=self.admin_headers(),
            json={"watch_group": "INVALID"}
        )
        assert response.status_code == 400
    
    # ===== PDF Functionality Tests =====
    
    def test_get_roaster_files(self):
        """Get list of uploaded roaster PDF files"""
        response = requests.get(f"{BASE_URL}/api/roaster/files", headers=self.admin_headers())
        assert response.status_code == 200
        data = response.json()
        assert isinstance(data, list)
    
    def test_generate_roaster_pdf(self):
        """Generate roaster PDF"""
        response = requests.get(f"{BASE_URL}/api/roaster/pdf", headers=self.admin_headers())
        assert response.status_code == 200
        assert response.headers.get("content-type") == "application/pdf"


class TestMonthYearSelector:
    """Test month/year selector edge cases"""
    
    @pytest.fixture(autouse=True)
    def setup(self):
        response = requests.post(f"{BASE_URL}/api/auth/login", json={
            "username": "Test Admin",
            "password": "password"
        })
        self.token = response.json()["token"]
        self.headers = {"Authorization": f"Bearer {self.token}"}
    
    def test_january_31_days(self):
        """January has 31 days"""
        response = requests.get(f"{BASE_URL}/api/roster-grid/2026/1", headers=self.headers)
        assert response.status_code == 200
    
    def test_february_28_days(self):
        """February 2026 has 28 days (non-leap year)"""
        response = requests.get(f"{BASE_URL}/api/roster-grid/2026/2", headers=self.headers)
        assert response.status_code == 200
    
    def test_february_leap_year(self):
        """February 2024 has 29 days (leap year)"""
        response = requests.get(f"{BASE_URL}/api/roster-grid/2024/2", headers=self.headers)
        assert response.status_code == 200
    
    def test_different_years(self):
        """Test different years"""
        for year in [2024, 2025, 2026, 2027]:
            response = requests.get(f"{BASE_URL}/api/roster-grid/{year}/1", headers=self.headers)
            assert response.status_code == 200


if __name__ == "__main__":
    pytest.main([__file__, "-v"])
