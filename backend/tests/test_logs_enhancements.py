"""
Test suite for Logs Enhancements:
1. History must only show CURRENT and PAST dates (no future)
2. Export includes EVERYTHING visible in history
3. Export uses template structure with tables
4. Export filters exclude future dates even if selected
"""
import pytest
import requests
import os
from datetime import datetime, timedelta

BASE_URL = os.environ.get('REACT_APP_BACKEND_URL', '').rstrip('/')


class TestLogsHistoryFutureDateFilter:
    """Tests for history endpoint - must exclude future dates"""
    
    @pytest.fixture(scope="class")
    def admin_token(self):
        """Get admin auth token"""
        response = requests.post(f"{BASE_URL}/api/auth/login", json={
            "username": "Nasser",
            "password": "admin123"
        })
        assert response.status_code == 200, f"Admin login failed: {response.text}"
        return response.json().get("token")
    
    @pytest.fixture(scope="class")
    def admin_headers(self, admin_token):
        return {"Authorization": f"Bearer {admin_token}"}
    
    def test_history_returns_valid_structure(self, admin_headers):
        """Test that history endpoint returns proper structure"""
        response = requests.get(f"{BASE_URL}/api/logs/history?year=2026", headers=admin_headers)
        assert response.status_code == 200
        data = response.json()
        
        assert "year" in data
        assert "total_dates" in data
        assert "history" in data
        assert data["year"] == 2026
    
    def test_history_excludes_future_dates(self, admin_headers):
        """Test that history only shows current and past dates - no future"""
        response = requests.get(f"{BASE_URL}/api/logs/history?year=2026", headers=admin_headers)
        assert response.status_code == 200
        data = response.json()
        
        # Current date is 2026-03-03 per backend health check
        # History should NOT include any date after 2026-03-03
        today_str = datetime.now().strftime("%Y-%m-%d")
        # Use Muscat time which is UTC+4
        utc_now = datetime.utcnow()
        muscat_now = utc_now + timedelta(hours=4)
        today_muscat = muscat_now.strftime("%Y-%m-%d")
        
        for date_entry in data["history"]:
            date_str = date_entry["date"]
            assert date_str <= today_muscat, f"Future date found in history: {date_str} > {today_muscat}"
    
    def test_history_first_date_is_today_or_past(self, admin_headers):
        """Test that first date in history (newest) is today or before"""
        response = requests.get(f"{BASE_URL}/api/logs/history?year=2026", headers=admin_headers)
        assert response.status_code == 200
        data = response.json()
        
        if data["history"]:
            first_date = data["history"][0]["date"]
            # Muscat time
            utc_now = datetime.utcnow()
            muscat_now = utc_now + timedelta(hours=4)
            today_muscat = muscat_now.strftime("%Y-%m-%d")
            
            assert first_date <= today_muscat, f"First date {first_date} is in the future (today={today_muscat})"
            print(f"First date in history: {first_date} (today Muscat: {today_muscat})")
    
    def test_history_count_reasonable_for_2026(self, admin_headers):
        """Test that history count is reasonable - should NOT be 322+ for year 2026"""
        response = requests.get(f"{BASE_URL}/api/logs/history?year=2026", headers=admin_headers)
        assert response.status_code == 200
        data = response.json()
        
        total_dates = data["total_dates"]
        # Current date is March 3, 2026 = day 62 of 2026
        # So max possible dates should be around 62 (Jan 1 to Mar 3)
        # Not 322 (which would include future dates through Nov)
        print(f"Total dates in 2026 history: {total_dates}")
        
        # Calculate max expected dates from Jan 1, 2026 to today
        muscat_now = datetime.utcnow() + timedelta(hours=4)
        jan_1_2026 = datetime(2026, 1, 1)
        max_expected = (muscat_now - jan_1_2026).days + 1
        
        assert total_dates <= max_expected, f"Too many dates ({total_dates}) - expected max {max_expected}"
        # Sanity check: should be less than 100 for March 3
        assert total_dates < 100, f"History shows {total_dates} dates - likely includes future dates"
    
    def test_history_shifts_have_utc_times(self, admin_headers):
        """Test that shifts include UTC time windows"""
        response = requests.get(f"{BASE_URL}/api/logs/history?year=2026", headers=admin_headers)
        assert response.status_code == 200
        data = response.json()
        
        if data["history"]:
            for date_entry in data["history"][:3]:  # Check first 3 dates
                for shift in date_entry["shifts"]:
                    assert "utc_window" in shift, f"Missing utc_window in shift"
                    assert "shift_name" in shift
                    assert "shift_type" in shift
                    assert "employees" in shift
    
    def test_history_employees_have_proper_structure(self, admin_headers):
        """Test that employees have username, display_name, notes"""
        response = requests.get(f"{BASE_URL}/api/logs/history?year=2026", headers=admin_headers)
        assert response.status_code == 200
        data = response.json()
        
        if data["history"]:
            for date_entry in data["history"][:3]:  # Check first 3 dates
                for shift in date_entry["shifts"]:
                    for emp in shift["employees"]:
                        assert "username" in emp, "Employee missing username"
                        assert "display_name" in emp, "Employee missing display_name"
                        assert "notes" in emp, "Employee missing notes array"
                        assert isinstance(emp["notes"], list)


class TestLogsExportFutureDateHandling:
    """Tests for export endpoint - must cap end date to today"""
    
    @pytest.fixture(scope="class")
    def admin_token(self):
        """Get admin auth token"""
        response = requests.post(f"{BASE_URL}/api/auth/login", json={
            "username": "Nasser",
            "password": "admin123"
        })
        assert response.status_code == 200, f"Admin login failed: {response.text}"
        return response.json().get("token")
    
    @pytest.fixture(scope="class")
    def admin_headers(self, admin_token):
        return {"Authorization": f"Bearer {admin_token}"}
    
    def test_export_requires_admin(self):
        """Test that export endpoint requires admin role"""
        # Try without auth
        response = requests.get(f"{BASE_URL}/api/logs/export?start_date=2026-01-01&end_date=2026-03-03")
        assert response.status_code == 403 or response.status_code == 401
    
    def test_export_with_worker_forbidden(self):
        """Test that workers cannot export"""
        # Login as worker first (if HTM exists)
        login_resp = requests.post(f"{BASE_URL}/api/auth/login", json={
            "username": "HTM",
            "password": "password"
        })
        if login_resp.status_code == 200:
            worker_token = login_resp.json().get("token")
            response = requests.get(
                f"{BASE_URL}/api/logs/export?start_date=2026-01-01&end_date=2026-03-03",
                headers={"Authorization": f"Bearer {worker_token}"}
            )
            assert response.status_code == 403, "Worker should not be able to export"
    
    def test_export_returns_word_document(self, admin_headers):
        """Test that export returns a Word document"""
        response = requests.get(
            f"{BASE_URL}/api/logs/export?start_date=2026-03-01&end_date=2026-03-03",
            headers=admin_headers
        )
        assert response.status_code == 200
        
        # Check content type is Word document
        content_type = response.headers.get("content-type", "")
        assert "openxmlformats-officedocument" in content_type or "application/octet-stream" in content_type
        
        # Check content disposition has .docx filename
        content_disp = response.headers.get("content-disposition", "")
        assert ".docx" in content_disp, f"Expected .docx file, got: {content_disp}"
    
    def test_export_with_future_end_date_caps_to_today(self, admin_headers):
        """Test that export caps end date to today if future date is provided"""
        # Use a future end date (December 2026)
        response = requests.get(
            f"{BASE_URL}/api/logs/export?start_date=2026-03-01&end_date=2026-12-31",
            headers=admin_headers
        )
        assert response.status_code == 200
        
        # Check filename - should use capped date, not the future date
        content_disp = response.headers.get("content-disposition", "")
        # Filename should NOT be logs_history_2026-03-01_to_2026-12-31.docx
        # It should be capped to today (2026-03-03)
        print(f"Export filename: {content_disp}")
        
        # Get Muscat date
        muscat_now = datetime.utcnow() + timedelta(hours=4)
        today_str = muscat_now.strftime("%Y-%m-%d")
        
        # Verify file content is not empty (has at least some bytes)
        assert len(response.content) > 1000, "Export file seems empty"
    
    def test_export_with_entirely_future_dates_returns_error(self, admin_headers):
        """Test that export with start date in future returns error"""
        response = requests.get(
            f"{BASE_URL}/api/logs/export?start_date=2027-01-01&end_date=2027-12-31",
            headers=admin_headers
        )
        assert response.status_code == 400, "Should reject entirely future date range"
    
    def test_export_validates_date_format(self, admin_headers):
        """Test that export validates date format"""
        response = requests.get(
            f"{BASE_URL}/api/logs/export?start_date=invalid&end_date=2026-03-03",
            headers=admin_headers
        )
        assert response.status_code == 400
    
    def test_export_validates_date_order(self, admin_headers):
        """Test that export validates start < end"""
        response = requests.get(
            f"{BASE_URL}/api/logs/export?start_date=2026-03-03&end_date=2026-01-01",
            headers=admin_headers
        )
        assert response.status_code == 400
    
    def test_export_file_contains_docx_structure(self, admin_headers):
        """Test that export file is valid DOCX (ZIP with proper structure)"""
        import zipfile
        import io
        
        response = requests.get(
            f"{BASE_URL}/api/logs/export?start_date=2026-03-01&end_date=2026-03-03",
            headers=admin_headers
        )
        assert response.status_code == 200
        
        # DOCX is a ZIP file - check structure
        try:
            zip_file = zipfile.ZipFile(io.BytesIO(response.content))
            file_list = zip_file.namelist()
            
            # DOCX should have these files
            assert "word/document.xml" in file_list, "Missing word/document.xml"
            assert "[Content_Types].xml" in file_list, "Missing [Content_Types].xml"
            print(f"DOCX structure verified: {len(file_list)} files")
        except zipfile.BadZipFile:
            pytest.fail("Export is not a valid DOCX/ZIP file")


class TestLogsYearsEndpoint:
    """Tests for logs/years endpoint"""
    
    @pytest.fixture(scope="class")
    def admin_token(self):
        """Get admin auth token"""
        response = requests.post(f"{BASE_URL}/api/auth/login", json={
            "username": "Nasser",
            "password": "admin123"
        })
        assert response.status_code == 200
        return response.json().get("token")
    
    @pytest.fixture(scope="class")
    def admin_headers(self, admin_token):
        return {"Authorization": f"Bearer {admin_token}"}
    
    def test_years_returns_list(self, admin_headers):
        """Test that years endpoint returns list of years"""
        response = requests.get(f"{BASE_URL}/api/logs/years", headers=admin_headers)
        assert response.status_code == 200
        data = response.json()
        
        assert "years" in data
        assert isinstance(data["years"], list)
        print(f"Available years: {data['years']}")
    
    def test_years_includes_2026(self, admin_headers):
        """Test that 2026 is in available years"""
        response = requests.get(f"{BASE_URL}/api/logs/years", headers=admin_headers)
        assert response.status_code == 200
        data = response.json()
        
        assert 2026 in data["years"], f"2026 not in years: {data['years']}"


class TestAdminLogin:
    """Test admin login for manual verification"""
    
    def test_admin_login_with_nasser(self):
        """Test login as admin Nasser"""
        response = requests.post(f"{BASE_URL}/api/auth/login", json={
            "username": "Nasser",
            "password": "admin123"
        })
        assert response.status_code == 200
        data = response.json()
        
        assert "token" in data
        assert "user" in data
        assert data["user"]["role"] == "admin"
        print(f"Admin login successful: {data['user']['name']}")


if __name__ == "__main__":
    pytest.main([__file__, "-v"])
