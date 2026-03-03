"""
Test cases for ShiftFlow Logs Feature Refinement
- Roster-driven history showing ALL employees from roster
- History grouped by DATE (desc) then SHIFT (M, E, N) with UTC times
- Auto-generated records from roster with optional nested notes
- Year filter for history
- Admin export as Word document with date range picker
"""

import pytest
import requests
import os
from datetime import datetime, timedelta

BASE_URL = os.environ.get('REACT_APP_BACKEND_URL', '').rstrip('/')

# Test credentials
ADMIN_USERNAME = "Nasser"
ADMIN_PASSWORD = "admin123"
WORKER_USERNAME = "HTM"
WORKER_PASSWORD = "password"


class TestLogsEndpoints:
    """Test logs-related API endpoints"""
    
    @pytest.fixture(autouse=True)
    def setup(self):
        """Setup - login as admin"""
        self.session = requests.Session()
        
        # Login as admin
        login_resp = self.session.post(
            f"{BASE_URL}/api/auth/login",
            json={"username": ADMIN_USERNAME, "password": ADMIN_PASSWORD}
        )
        assert login_resp.status_code == 200, f"Admin login failed: {login_resp.text}"
        
        self.token = login_resp.json().get("token")
        self.headers = {"Authorization": f"Bearer {self.token}"}
        self.user = login_resp.json().get("user")
    
    # === GET /api/logs/years ===
    def test_logs_years_returns_list(self):
        """GET /api/logs/years should return list of available years"""
        response = self.session.get(
            f"{BASE_URL}/api/logs/years",
            headers=self.headers
        )
        
        assert response.status_code == 200, f"Expected 200, got {response.status_code}"
        
        data = response.json()
        assert "years" in data, "Response should have 'years' key"
        assert isinstance(data["years"], list), "Years should be a list"
        assert len(data["years"]) > 0, "Should have at least one year"
        
        # Years should be integers
        for year in data["years"]:
            assert isinstance(year, int), f"Year {year} should be an integer"
        
        # 2026 should be in the list (test data year)
        assert 2026 in data["years"], "2026 should be in available years"
    
    def test_logs_years_sorted_descending(self):
        """GET /api/logs/years should return years in descending order"""
        response = self.session.get(
            f"{BASE_URL}/api/logs/years",
            headers=self.headers
        )
        
        assert response.status_code == 200
        
        years = response.json().get("years", [])
        if len(years) > 1:
            # Check descending order
            for i in range(len(years) - 1):
                assert years[i] >= years[i + 1], f"Years not in descending order: {years}"
    
    # === GET /api/logs/history ===
    def test_logs_history_returns_structure(self):
        """GET /api/logs/history should return proper structure"""
        response = self.session.get(
            f"{BASE_URL}/api/logs/history?year=2026",
            headers=self.headers
        )
        
        assert response.status_code == 200, f"Expected 200, got {response.status_code}: {response.text}"
        
        data = response.json()
        
        # Check required top-level keys
        assert "year" in data, "Response should have 'year' key"
        assert "total_dates" in data, "Response should have 'total_dates' key"
        assert "history" in data, "Response should have 'history' key"
        
        # Year should match request
        assert data["year"] == 2026, f"Year should be 2026, got {data['year']}"
        
        # History should be a list
        assert isinstance(data["history"], list), "History should be a list"
    
    def test_logs_history_dates_descending_order(self):
        """GET /api/logs/history should return dates in descending order"""
        response = self.session.get(
            f"{BASE_URL}/api/logs/history?year=2026",
            headers=self.headers
        )
        
        assert response.status_code == 200
        
        history = response.json().get("history", [])
        
        if len(history) > 1:
            dates = [entry["date"] for entry in history]
            # Check descending order
            for i in range(len(dates) - 1):
                assert dates[i] >= dates[i + 1], f"Dates not in descending order at index {i}: {dates[i]} vs {dates[i+1]}"
    
    def test_logs_history_date_entry_structure(self):
        """Each history date entry should have proper structure"""
        response = self.session.get(
            f"{BASE_URL}/api/logs/history?year=2026",
            headers=self.headers
        )
        
        assert response.status_code == 200
        
        history = response.json().get("history", [])
        
        assert len(history) > 0, "Should have at least one date entry"
        
        # Check first date entry structure
        date_entry = history[0]
        assert "date" in date_entry, "Date entry should have 'date' key"
        assert "shifts" in date_entry, "Date entry should have 'shifts' key"
        assert isinstance(date_entry["shifts"], list), "Shifts should be a list"
    
    def test_logs_history_shift_structure(self):
        """Each shift entry should have proper structure with UTC windows"""
        response = self.session.get(
            f"{BASE_URL}/api/logs/history?year=2026",
            headers=self.headers
        )
        
        assert response.status_code == 200
        
        history = response.json().get("history", [])
        
        # Find a date with multiple shifts
        for date_entry in history:
            if len(date_entry.get("shifts", [])) > 0:
                shift = date_entry["shifts"][0]
                
                # Check shift structure
                assert "shift_type" in shift, "Shift should have 'shift_type'"
                assert "shift_name" in shift, "Shift should have 'shift_name'"
                assert "utc_window" in shift, "Shift should have 'utc_window' (UTC times)"
                assert "employees" in shift, "Shift should have 'employees'"
                
                # Validate shift type values
                assert shift["shift_type"] in ["M", "E", "N"], f"Invalid shift type: {shift['shift_type']}"
                
                # Validate shift name
                expected_names = {"M": "Morning", "E": "Evening", "N": "Night"}
                assert shift["shift_name"] == expected_names.get(shift["shift_type"]), \
                    f"Shift name mismatch: {shift['shift_name']}"
                
                # Validate UTC window format
                assert " - " in shift["utc_window"], f"UTC window should have time range: {shift['utc_window']}"
                
                break
    
    def test_logs_history_employee_structure(self):
        """Each employee entry should have proper structure with notes array"""
        response = self.session.get(
            f"{BASE_URL}/api/logs/history?year=2026",
            headers=self.headers
        )
        
        assert response.status_code == 200
        
        history = response.json().get("history", [])
        
        # Find an employee entry
        for date_entry in history:
            for shift in date_entry.get("shifts", []):
                if len(shift.get("employees", [])) > 0:
                    employee = shift["employees"][0]
                    
                    # Check employee structure
                    assert "user_id" in employee, "Employee should have 'user_id'"
                    assert "username" in employee, "Employee should have 'username'"
                    assert "display_name" in employee, "Employee should have 'display_name'"
                    assert "watch_group" in employee, "Employee should have 'watch_group'"
                    assert "notes" in employee, "Employee should have 'notes' array"
                    
                    # Notes should be a list
                    assert isinstance(employee["notes"], list), "Notes should be a list"
                    
                    return  # Test passed
        
        pytest.fail("No employee entries found in history")
    
    def test_logs_history_march_2026_has_data(self):
        """March 2026 should have roster data with HTM employee"""
        response = self.session.get(
            f"{BASE_URL}/api/logs/history?year=2026",
            headers=self.headers
        )
        
        assert response.status_code == 200
        
        history = response.json().get("history", [])
        
        # Find March 2026 data
        march_entries = [e for e in history if e["date"].startswith("2026-03")]
        assert len(march_entries) > 0, "Should have March 2026 entries"
        
        # Find HTM in any March entry
        found_htm = False
        for entry in march_entries:
            for shift in entry.get("shifts", []):
                for emp in shift.get("employees", []):
                    if emp.get("username") == "HTM":
                        found_htm = True
                        break
        
        assert found_htm, "HTM should be found in March 2026 roster data"
    
    def test_logs_history_htm_has_note_on_march_3(self):
        """HTM should have a note on 2026-03-03 Morning shift"""
        response = self.session.get(
            f"{BASE_URL}/api/logs/history?year=2026",
            headers=self.headers
        )
        
        assert response.status_code == 200
        
        history = response.json().get("history", [])
        
        # Find 2026-03-03
        march_3 = None
        for entry in history:
            if entry["date"] == "2026-03-03":
                march_3 = entry
                break
        
        assert march_3 is not None, "2026-03-03 should exist in history"
        
        # Find Morning shift
        morning_shift = None
        for shift in march_3.get("shifts", []):
            if shift["shift_type"] == "M":
                morning_shift = shift
                break
        
        assert morning_shift is not None, "Morning shift should exist on 2026-03-03"
        
        # Find HTM with notes
        for emp in morning_shift.get("employees", []):
            if emp.get("username") == "HTM":
                assert len(emp.get("notes", [])) > 0, "HTM should have at least 1 note on 2026-03-03"
                return
        
        pytest.fail("HTM not found in Morning shift on 2026-03-03")
    
    def test_logs_history_default_year_is_current(self):
        """GET /api/logs/history without year param should use current year"""
        response = self.session.get(
            f"{BASE_URL}/api/logs/history",
            headers=self.headers
        )
        
        assert response.status_code == 200
        
        data = response.json()
        current_year = datetime.now().year
        
        assert data.get("year") == current_year, f"Default year should be {current_year}"
    
    # === GET /api/logs/export ===
    def test_logs_export_returns_docx(self):
        """GET /api/logs/export should return a Word document"""
        response = self.session.get(
            f"{BASE_URL}/api/logs/export?start_date=2026-03-01&end_date=2026-03-05",
            headers=self.headers
        )
        
        assert response.status_code == 200, f"Expected 200, got {response.status_code}: {response.text}"
        
        # Check content type
        content_type = response.headers.get("content-type", "")
        assert "application/vnd.openxmlformats-officedocument.wordprocessingml.document" in content_type, \
            f"Expected Word document content type, got: {content_type}"
        
        # Check content-disposition header for filename
        content_disp = response.headers.get("content-disposition", "")
        assert "attachment" in content_disp, "Should have attachment disposition"
        assert ".docx" in content_disp, "Filename should have .docx extension"
    
    def test_logs_export_requires_both_dates(self):
        """GET /api/logs/export should require both start and end dates"""
        # Missing end_date
        response = self.session.get(
            f"{BASE_URL}/api/logs/export?start_date=2026-03-01",
            headers=self.headers
        )
        
        # Should return 422 (validation error)
        assert response.status_code == 422, f"Expected 422, got {response.status_code}"
    
    def test_logs_export_validates_date_range(self):
        """GET /api/logs/export should validate start_date < end_date"""
        # start_date > end_date
        response = self.session.get(
            f"{BASE_URL}/api/logs/export?start_date=2026-03-10&end_date=2026-03-01",
            headers=self.headers
        )
        
        assert response.status_code == 400, f"Expected 400 for invalid date range, got {response.status_code}"
    
    def test_logs_export_validates_date_format(self):
        """GET /api/logs/export should validate date format"""
        # Invalid date format
        response = self.session.get(
            f"{BASE_URL}/api/logs/export?start_date=03-01-2026&end_date=03-05-2026",
            headers=self.headers
        )
        
        assert response.status_code == 400, f"Expected 400 for invalid date format, got {response.status_code}"


class TestLogsExportWorkerAccess:
    """Test that export is admin-only"""
    
    @pytest.fixture(autouse=True)
    def setup(self):
        """Setup - login as worker"""
        self.session = requests.Session()
        
        # Login as worker
        login_resp = self.session.post(
            f"{BASE_URL}/api/auth/login",
            json={"username": WORKER_USERNAME, "password": WORKER_PASSWORD}
        )
        
        if login_resp.status_code == 200:
            self.token = login_resp.json().get("token")
            self.headers = {"Authorization": f"Bearer {self.token}"}
            self.worker_available = True
        else:
            self.worker_available = False
            pytest.skip("Worker login failed - skipping worker access tests")
    
    def test_logs_export_requires_admin(self):
        """GET /api/logs/export should require admin role"""
        if not self.worker_available:
            pytest.skip("Worker not available")
        
        response = self.session.get(
            f"{BASE_URL}/api/logs/export?start_date=2026-03-01&end_date=2026-03-05",
            headers=self.headers
        )
        
        assert response.status_code == 403, f"Expected 403 for worker access, got {response.status_code}"
    
    def test_logs_history_accessible_to_worker(self):
        """GET /api/logs/history should be accessible to workers"""
        if not self.worker_available:
            pytest.skip("Worker not available")
        
        response = self.session.get(
            f"{BASE_URL}/api/logs/history?year=2026",
            headers=self.headers
        )
        
        assert response.status_code == 200, f"Workers should access history, got {response.status_code}"
    
    def test_logs_years_accessible_to_worker(self):
        """GET /api/logs/years should be accessible to workers"""
        if not self.worker_available:
            pytest.skip("Worker not available")
        
        response = self.session.get(
            f"{BASE_URL}/api/logs/years",
            headers=self.headers
        )
        
        assert response.status_code == 200, f"Workers should access years, got {response.status_code}"


class TestNotebookAccess:
    """Test notebook/note related endpoints"""
    
    @pytest.fixture(autouse=True)
    def setup(self):
        """Setup - login as admin"""
        self.session = requests.Session()
        
        login_resp = self.session.post(
            f"{BASE_URL}/api/auth/login",
            json={"username": ADMIN_USERNAME, "password": ADMIN_PASSWORD}
        )
        
        assert login_resp.status_code == 200
        self.token = login_resp.json().get("token")
        self.headers = {"Authorization": f"Bearer {self.token}"}
    
    def test_notebook_access_admin_has_full_access(self):
        """Admin should have full access to logs"""
        response = self.session.get(
            f"{BASE_URL}/api/notebook/access",
            headers=self.headers
        )
        
        assert response.status_code == 200
        
        data = response.json()
        assert data.get("can_add_logs") is True, "Admin should have can_add_logs=True"
        assert data.get("is_admin") is True, "Admin should have is_admin=True"
    
    def test_today_logs_returns_shift_records(self):
        """GET /api/notebook/notes/today should return shift records with notes"""
        response = self.session.get(
            f"{BASE_URL}/api/notebook/notes/today",
            headers=self.headers
        )
        
        assert response.status_code == 200
        
        data = response.json()
        
        # Check structure
        assert "date" in data, "Should have 'date'"
        assert "current_shift" in data, "Should have 'current_shift'"
        assert "shift_records" in data, "Should have 'shift_records'"
        assert "admin_notes" in data, "Should have 'admin_notes'"
        
        # shift_records should be a list
        assert isinstance(data["shift_records"], list), "shift_records should be a list"
    
    def test_create_note_as_admin(self):
        """Admin should be able to create notes"""
        note_data = {
            "title": "Test Admin Note",
            "body": "This is a test note from pytest",
            "color_theme": "default"
        }
        
        response = self.session.post(
            f"{BASE_URL}/api/notebook/notes",
            headers=self.headers,
            json=note_data
        )
        
        assert response.status_code == 200, f"Expected 200, got {response.status_code}: {response.text}"
        
        data = response.json()
        assert "id" in data, "Response should have note 'id'"
        assert "message" in data, "Response should have 'message'"
        
        # Cleanup - delete the test note
        note_id = data.get("id")
        if note_id:
            self.session.delete(
                f"{BASE_URL}/api/notebook/notes/{note_id}",
                headers=self.headers
            )


if __name__ == "__main__":
    pytest.main([__file__, "-v", "--tb=short"])
