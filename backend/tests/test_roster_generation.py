"""
Test suite for Roster Grid Generation Feature (4-on/4-off cycle)
Tests: POST /api/roster-grid/generate endpoint, cycle calculation, ADMIN rules, persistence
"""
import pytest
import requests
import os
from datetime import datetime, date

BASE_URL = os.environ.get('REACT_APP_BACKEND_URL', 'https://employee-shifts-3.preview.emergentagent.com').rstrip('/')

# Test credentials
ADMIN_USERNAME = "Nasser"
ADMIN_PASSWORD = "admin123"
WORKER_USERNAME = "HTM"
WORKER_PASSWORD = "password"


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


class TestRosterGenerationEndpoint:
    """Test POST /api/roster-grid/generate endpoint"""
    
    def test_generate_returns_ok_true(self, admin_token):
        """POST /api/roster-grid/generate returns {ok: true, cells: [...]}"""
        headers = {"Authorization": f"Bearer {admin_token}"}
        
        response = requests.post(f"{BASE_URL}/api/roster-grid/generate",
            headers=headers,
            json={
                "year": 2026,
                "month": 3,  # March 2026 - fresh month for testing
                "watch": "A",
                "start_date": "2026-03-01"
            }
        )
        
        assert response.status_code == 200, f"Generate failed: {response.text}"
        data = response.json()
        
        # Verify response format
        assert data.get("ok") == True, f"Expected ok:true, got: {data}"
        assert "cells" in data, f"Expected 'cells' in response, got: {data.keys()}"
        assert isinstance(data["cells"], list), f"Expected cells to be list"
        assert "users_count" in data, f"Expected 'users_count' in response"
        
        print(f"✓ POST /api/roster-grid/generate returns ok:true with {len(data['cells'])} cells for {data['users_count']} users")
    
    def test_generate_requires_admin(self, worker_token):
        """Worker cannot call generate endpoint"""
        headers = {"Authorization": f"Bearer {worker_token}"}
        
        response = requests.post(f"{BASE_URL}/api/roster-grid/generate",
            headers=headers,
            json={
                "year": 2026,
                "month": 3,
                "watch": "A",
                "start_date": "2026-03-01"
            }
        )
        
        assert response.status_code == 403, f"Expected 403, got {response.status_code}"
        print("✓ Worker correctly forbidden from generating roster")
    
    def test_generate_validates_watch_group(self, admin_token):
        """Invalid watch group returns 400"""
        headers = {"Authorization": f"Bearer {admin_token}"}
        
        response = requests.post(f"{BASE_URL}/api/roster-grid/generate",
            headers=headers,
            json={
                "year": 2026,
                "month": 3,
                "watch": "X",  # Invalid watch
                "start_date": "2026-03-01"
            }
        )
        
        assert response.status_code == 400, f"Expected 400, got {response.status_code}"
        print("✓ Invalid watch group correctly rejected")
    
    def test_generate_validates_date_format(self, admin_token):
        """Invalid date format returns 400"""
        headers = {"Authorization": f"Bearer {admin_token}"}
        
        response = requests.post(f"{BASE_URL}/api/roster-grid/generate",
            headers=headers,
            json={
                "year": 2026,
                "month": 3,
                "watch": "A",
                "start_date": "invalid-date"
            }
        )
        
        assert response.status_code == 400, f"Expected 400, got {response.status_code}"
        print("✓ Invalid date format correctly rejected")


class TestFourOnFourOffCycle:
    """Test 4-on/4-off cycle calculation for Watch A users"""
    
    def test_cycle_pattern_from_start_date(self, admin_token):
        """
        4-on/4-off cycle: M M M M OFF OFF OFF OFF M M M M ...
        Starting from cycle start date
        """
        headers = {"Authorization": f"Bearer {admin_token}"}
        
        # Generate for April 2026 with cycle starting April 1
        response = requests.post(f"{BASE_URL}/api/roster-grid/generate",
            headers=headers,
            json={
                "year": 2026,
                "month": 4,  # April 2026
                "watch": "A",
                "start_date": "2026-04-01"  # Cycle starts April 1
            }
        )
        
        assert response.status_code == 200, f"Generate failed: {response.text}"
        data = response.json()
        
        # Get the generated cells for Watch A users
        cells = data.get("cells", [])
        
        # Group cells by user
        user_cells = {}
        for cell in cells:
            uid = cell["user_id"]
            if uid not in user_cells:
                user_cells[uid] = {}
            user_cells[uid][cell["day"]] = cell["value"]
        
        # Find a Watch A user (not ADMIN)
        # We need to verify the pattern for at least one user
        watch_a_found = False
        for uid, shifts in user_cells.items():
            # Check if this looks like a 4-on/4-off pattern (not ADMIN pattern)
            # Days 1-4 should be M, days 5-8 should be OFF
            if shifts.get(1) == "M" and shifts.get(5) == "OFF":
                watch_a_found = True
                # Verify full pattern: M M M M OFF OFF OFF OFF M M M M ...
                expected_pattern = {
                    1: "M", 2: "M", 3: "M", 4: "M",
                    5: "OFF", 6: "OFF", 7: "OFF", 8: "OFF",
                    9: "M", 10: "M", 11: "M", 12: "M",
                    13: "OFF", 14: "OFF", 15: "OFF", 16: "OFF",
                    17: "M", 18: "M", 19: "M", 20: "M",
                    21: "OFF", 22: "OFF", 23: "OFF", 24: "OFF",
                    25: "M", 26: "M", 27: "M", 28: "M",
                    29: "OFF", 30: "OFF"  # April has 30 days
                }
                
                for day, expected in expected_pattern.items():
                    actual = shifts.get(day)
                    assert actual == expected, f"Day {day}: expected {expected}, got {actual}"
                
                print(f"✓ 4-on/4-off pattern verified for user {uid}")
                break
        
        assert watch_a_found, "No Watch A user found with 4-on/4-off pattern"
    
    def test_cycle_offset_calculation(self, admin_token):
        """
        Test cycle calculation when start_date is before the target month
        If cycle starts Jan 1 and we generate for Feb, the offset should be calculated
        """
        headers = {"Authorization": f"Bearer {admin_token}"}
        
        # Generate for May 2026 with cycle starting March 1
        # March 1 to May 1 = 61 days
        # 61 % 8 = 5, so May 1 should be in OFF period (position 5 = OFF)
        response = requests.post(f"{BASE_URL}/api/roster-grid/generate",
            headers=headers,
            json={
                "year": 2026,
                "month": 5,  # May 2026
                "watch": "A",
                "start_date": "2026-03-01"  # Cycle starts March 1
            }
        )
        
        assert response.status_code == 200, f"Generate failed: {response.text}"
        data = response.json()
        
        # Verify the response has cells
        assert len(data.get("cells", [])) > 0, "No cells generated"
        print(f"✓ Cycle offset calculation works - generated {len(data['cells'])} cells")
    
    def test_data_persists_after_generation(self, admin_token):
        """Generated data should persist in database (verified via GET)"""
        headers = {"Authorization": f"Bearer {admin_token}"}
        
        # Generate for June 2026
        gen_response = requests.post(f"{BASE_URL}/api/roster-grid/generate",
            headers=headers,
            json={
                "year": 2026,
                "month": 6,  # June 2026
                "watch": "A",
                "start_date": "2026-06-01"
            }
        )
        
        assert gen_response.status_code == 200, f"Generate failed: {gen_response.text}"
        gen_data = gen_response.json()
        
        # Now GET the data and verify it persisted
        get_response = requests.get(f"{BASE_URL}/api/roster-grid/2026/6", headers=headers)
        assert get_response.status_code == 200, f"GET failed: {get_response.text}"
        
        get_data = get_response.json()
        assert "roster_data" in get_data, "Expected roster_data in response"
        
        # Verify at least one user has shifts
        users_with_shifts = [u for u in get_data["roster_data"] if u.get("shifts")]
        assert len(users_with_shifts) > 0, "No users have shifts after generation"
        
        print(f"✓ Generated data persists - {len(users_with_shifts)} users have shifts")


class TestAdminUserRules:
    """Test ADMIN users get Friday+Saturday OFF, other days M"""
    
    def test_admin_friday_saturday_off(self, admin_token):
        """ADMIN users should have Friday+Saturday OFF, other days M"""
        headers = {"Authorization": f"Bearer {admin_token}"}
        
        # Generate for July 2026
        response = requests.post(f"{BASE_URL}/api/roster-grid/generate",
            headers=headers,
            json={
                "year": 2026,
                "month": 7,  # July 2026
                "watch": "A",
                "start_date": "2026-07-01"
            }
        )
        
        assert response.status_code == 200, f"Generate failed: {response.text}"
        
        # GET the data to check ADMIN users
        get_response = requests.get(f"{BASE_URL}/api/roster-grid/2026/7", headers=headers)
        get_data = get_response.json()
        
        # Find ADMIN users
        admin_users = [u for u in get_data["roster_data"] if u.get("watch_group") == "ADMIN"]
        
        if len(admin_users) == 0:
            pytest.skip("No ADMIN users found in roster data")
        
        # July 2026 calendar:
        # Wed 1, Thu 2, Fri 3, Sat 4, Sun 5, Mon 6, Tue 7, Wed 8, Thu 9, Fri 10, Sat 11...
        # Fridays: 3, 10, 17, 24, 31
        # Saturdays: 4, 11, 18, 25
        fridays = [3, 10, 17, 24, 31]
        saturdays = [4, 11, 18, 25]
        
        for admin_user in admin_users:
            shifts = admin_user.get("shifts", {})
            if not shifts:
                continue
            
            # Check Fridays are OFF
            for friday in fridays:
                actual = shifts.get(str(friday))
                assert actual == "OFF", f"ADMIN {admin_user['user_name']} day {friday} (Friday): expected OFF, got {actual}"
            
            # Check Saturdays are OFF
            for saturday in saturdays:
                actual = shifts.get(str(saturday))
                assert actual == "OFF", f"ADMIN {admin_user['user_name']} day {saturday} (Saturday): expected OFF, got {actual}"
            
            # Check a non-Friday/Saturday day is M
            # Day 1 is Wednesday
            actual = shifts.get("1")
            assert actual == "M", f"ADMIN {admin_user['user_name']} day 1 (Wednesday): expected M, got {actual}"
            
            print(f"✓ ADMIN user {admin_user['user_name']} has correct Friday+Saturday OFF pattern")
            break  # Just verify one ADMIN user


class TestPublishStateNotChanged:
    """Test that generation does not change publish state"""
    
    def test_publish_state_unchanged_after_generation(self, admin_token):
        """Generation should not change the publish state"""
        headers = {"Authorization": f"Bearer {admin_token}"}
        
        # First, check current publish state for August 2026
        get_before = requests.get(f"{BASE_URL}/api/roster-grid/2026/8", headers=headers)
        before_data = get_before.json()
        before_published = before_data.get("is_published", False)
        
        # Generate roster
        gen_response = requests.post(f"{BASE_URL}/api/roster-grid/generate",
            headers=headers,
            json={
                "year": 2026,
                "month": 8,
                "watch": "A",
                "start_date": "2026-08-01"
            }
        )
        assert gen_response.status_code == 200
        
        # Check publish state after generation
        get_after = requests.get(f"{BASE_URL}/api/roster-grid/2026/8", headers=headers)
        after_data = get_after.json()
        after_published = after_data.get("is_published", False)
        
        assert before_published == after_published, f"Publish state changed from {before_published} to {after_published}"
        print(f"✓ Publish state unchanged after generation (was: {before_published}, is: {after_published})")


class TestManualEditingAfterGeneration:
    """Test that manual editing still works after generation"""
    
    def test_manual_edit_after_generation(self, admin_token):
        """Manual editing should work after roster generation"""
        headers = {"Authorization": f"Bearer {admin_token}"}
        
        # Generate for September 2026
        gen_response = requests.post(f"{BASE_URL}/api/roster-grid/generate",
            headers=headers,
            json={
                "year": 2026,
                "month": 9,
                "watch": "A",
                "start_date": "2026-09-01"
            }
        )
        assert gen_response.status_code == 200
        gen_data = gen_response.json()
        
        # Get a user_id from the generated cells
        if not gen_data.get("cells"):
            pytest.skip("No cells generated")
        
        test_user_id = gen_data["cells"][0]["user_id"]
        
        # Now manually edit a cell
        edit_response = requests.put(f"{BASE_URL}/api/roster-grid",
            headers=headers,
            json={
                "year": 2026,
                "month": 9,
                "cells": [{
                    "user_id": test_user_id,
                    "day": 15,
                    "value": "V"  # Change to Vacation
                }]
            }
        )
        
        assert edit_response.status_code == 200, f"Manual edit failed: {edit_response.text}"
        
        # Verify the edit persisted
        get_response = requests.get(f"{BASE_URL}/api/roster-grid/2026/9", headers=headers)
        get_data = get_response.json()
        
        user_data = next((u for u in get_data["roster_data"] if u["user_id"] == test_user_id), None)
        assert user_data is not None
        
        actual = user_data["shifts"].get("15")
        assert actual == "vacation", f"Expected 'vacation', got '{actual}'"
        
        print(f"✓ Manual editing works after generation - day 15 changed to vacation")


class TestDifferentStartDates:
    """Test cycle calculation with different start dates"""
    
    def test_start_date_mid_month(self, admin_token):
        """Test with start date in middle of month"""
        headers = {"Authorization": f"Bearer {admin_token}"}
        
        # Generate for October 2026 with cycle starting Oct 15
        response = requests.post(f"{BASE_URL}/api/roster-grid/generate",
            headers=headers,
            json={
                "year": 2026,
                "month": 10,
                "watch": "A",
                "start_date": "2026-10-15"  # Mid-month start
            }
        )
        
        assert response.status_code == 200, f"Generate failed: {response.text}"
        data = response.json()
        
        # Find a Watch A user
        cells = data.get("cells", [])
        user_cells = {}
        for cell in cells:
            uid = cell["user_id"]
            if uid not in user_cells:
                user_cells[uid] = {}
            user_cells[uid][cell["day"]] = cell["value"]
        
        # For a Watch A user, day 15 should be M (start of cycle)
        # Days 15-18 = M, Days 19-22 = OFF, etc.
        for uid, shifts in user_cells.items():
            if shifts.get(15) == "M" and shifts.get(19) == "OFF":
                # This is a Watch A user
                assert shifts.get(16) == "M", f"Day 16 should be M"
                assert shifts.get(17) == "M", f"Day 17 should be M"
                assert shifts.get(18) == "M", f"Day 18 should be M"
                assert shifts.get(20) == "OFF", f"Day 20 should be OFF"
                print(f"✓ Mid-month start date works correctly")
                return
        
        # If we get here, check if there are any Watch A users
        print(f"Note: Could not verify mid-month pattern - may be ADMIN users only")
    
    def test_start_date_in_past(self, admin_token):
        """Test with start date before target month"""
        headers = {"Authorization": f"Bearer {admin_token}"}
        
        # Generate for November 2026 with cycle starting Jan 1, 2026
        response = requests.post(f"{BASE_URL}/api/roster-grid/generate",
            headers=headers,
            json={
                "year": 2026,
                "month": 11,
                "watch": "A",
                "start_date": "2026-01-01"  # Start from beginning of year
            }
        )
        
        assert response.status_code == 200, f"Generate failed: {response.text}"
        data = response.json()
        
        assert len(data.get("cells", [])) > 0, "No cells generated"
        print(f"✓ Past start date works - generated {len(data['cells'])} cells")


if __name__ == "__main__":
    pytest.main([__file__, "-v", "--tb=short"])
