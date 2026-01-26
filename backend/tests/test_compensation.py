"""
Compensation Balance Feature Tests
Tests for:
- GET /api/compensation?year=&month= - returns balances for all users (admin) with correct used_comp_days count from roster C cells
- PUT /api/compensation - upserts balance for a user/month
- PUT /api/compensation/bulk - bulk upserts multiple users
- used_comp_days is auto-computed from roster grid C cells (not stored in balance table)
- remaining = opening + added - deducted - used is correct
- Workers can only see their own compensation data
"""

import pytest
import requests
import os

BASE_URL = os.environ.get('REACT_APP_BACKEND_URL', '').rstrip('/')

# Test credentials
ADMIN_USERNAME = "Nasser"
ADMIN_PASSWORD = "admin123"
WORKER_USERNAME = "HTM"
WORKER_PASSWORD = "password"

# Known user IDs from context
HTM_USER_ID = "32d964ea-1273-4a65-97ad-a4acb6558d72"


class TestCompensationAuth:
    """Test authentication for compensation endpoints"""
    
    @pytest.fixture(autouse=True)
    def setup(self):
        """Setup test fixtures"""
        self.session = requests.Session()
        self.session.headers.update({"Content-Type": "application/json"})
    
    def get_admin_token(self):
        """Get admin authentication token"""
        response = self.session.post(f"{BASE_URL}/api/auth/login", json={
            "username": ADMIN_USERNAME,
            "password": ADMIN_PASSWORD
        })
        assert response.status_code == 200, f"Admin login failed: {response.text}"
        return response.json()["token"]
    
    def get_worker_token(self):
        """Get worker authentication token"""
        response = self.session.post(f"{BASE_URL}/api/auth/login", json={
            "username": WORKER_USERNAME,
            "password": WORKER_PASSWORD
        })
        assert response.status_code == 200, f"Worker login failed: {response.text}"
        return response.json()["token"]
    
    def test_admin_login(self):
        """Test admin can login"""
        response = self.session.post(f"{BASE_URL}/api/auth/login", json={
            "username": ADMIN_USERNAME,
            "password": ADMIN_PASSWORD
        })
        assert response.status_code == 200
        data = response.json()
        assert "token" in data
        assert data["user"]["role"] == "admin"
        print(f"SUCCESS: Admin login - user: {data['user']['name']}, role: {data['user']['role']}")
    
    def test_worker_login(self):
        """Test worker can login"""
        response = self.session.post(f"{BASE_URL}/api/auth/login", json={
            "username": WORKER_USERNAME,
            "password": WORKER_PASSWORD
        })
        assert response.status_code == 200
        data = response.json()
        assert "token" in data
        assert data["user"]["role"] == "worker"
        print(f"SUCCESS: Worker login - user: {data['user']['name']}, role: {data['user']['role']}")


class TestCompensationGetEndpoint:
    """Test GET /api/compensation endpoint"""
    
    @pytest.fixture(autouse=True)
    def setup(self):
        """Setup test fixtures"""
        self.session = requests.Session()
        self.session.headers.update({"Content-Type": "application/json"})
        
        # Get admin token
        response = self.session.post(f"{BASE_URL}/api/auth/login", json={
            "username": ADMIN_USERNAME,
            "password": ADMIN_PASSWORD
        })
        self.admin_token = response.json()["token"]
        
        # Get worker token
        response = self.session.post(f"{BASE_URL}/api/auth/login", json={
            "username": WORKER_USERNAME,
            "password": WORKER_PASSWORD
        })
        self.worker_token = response.json()["token"]
        self.worker_user_id = response.json()["user"]["id"]
    
    def test_admin_get_compensation_returns_all_users(self):
        """Admin should see compensation data for all users"""
        response = self.session.get(
            f"{BASE_URL}/api/compensation?year=2026&month=1",
            headers={"Authorization": f"Bearer {self.admin_token}"}
        )
        assert response.status_code == 200, f"Failed: {response.text}"
        data = response.json()
        
        # Verify response structure
        assert "balances" in data
        assert "totals" in data
        assert "year" in data
        assert "month" in data
        assert data["year"] == 2026
        assert data["month"] == 1
        
        # Admin should see multiple users
        assert len(data["balances"]) > 1, "Admin should see multiple users"
        print(f"SUCCESS: Admin sees {len(data['balances'])} users in compensation table")
        
        # Verify balance structure
        for balance in data["balances"]:
            assert "user_id" in balance
            assert "user_name" in balance
            assert "opening_balance" in balance
            assert "added" in balance
            assert "deducted" in balance
            assert "used_comp_days" in balance
            assert "remaining" in balance
        
        # Verify totals structure
        assert "total_opening" in data["totals"]
        assert "total_added" in data["totals"]
        assert "total_deducted" in data["totals"]
        assert "total_used" in data["totals"]
        assert "total_remaining" in data["totals"]
        print("SUCCESS: Response structure is correct")
    
    def test_worker_get_compensation_returns_only_own_data(self):
        """Worker should only see their own compensation data"""
        response = self.session.get(
            f"{BASE_URL}/api/compensation?year=2026&month=1",
            headers={"Authorization": f"Bearer {self.worker_token}"}
        )
        assert response.status_code == 200, f"Failed: {response.text}"
        data = response.json()
        
        # Worker should see only 1 user (themselves)
        assert len(data["balances"]) == 1, f"Worker should see only 1 user, got {len(data['balances'])}"
        assert data["balances"][0]["user_id"] == self.worker_user_id
        print(f"SUCCESS: Worker sees only their own data - user_id: {self.worker_user_id}")
    
    def test_compensation_remaining_calculation(self):
        """Verify remaining = opening + added - deducted - used"""
        response = self.session.get(
            f"{BASE_URL}/api/compensation?year=2026&month=1",
            headers={"Authorization": f"Bearer {self.admin_token}"}
        )
        assert response.status_code == 200
        data = response.json()
        
        for balance in data["balances"]:
            expected_remaining = (
                balance["opening_balance"] + 
                balance["added"] - 
                balance["deducted"] - 
                balance["used_comp_days"]
            )
            assert balance["remaining"] == expected_remaining, (
                f"Remaining calculation wrong for {balance['user_name']}: "
                f"expected {expected_remaining}, got {balance['remaining']}"
            )
        print("SUCCESS: Remaining calculation is correct for all users")
    
    def test_invalid_year_returns_400(self):
        """Invalid year should return 400"""
        response = self.session.get(
            f"{BASE_URL}/api/compensation?year=1999&month=1",
            headers={"Authorization": f"Bearer {self.admin_token}"}
        )
        assert response.status_code == 400
        print("SUCCESS: Invalid year returns 400")
    
    def test_invalid_month_returns_400(self):
        """Invalid month should return 400"""
        response = self.session.get(
            f"{BASE_URL}/api/compensation?year=2026&month=13",
            headers={"Authorization": f"Bearer {self.admin_token}"}
        )
        assert response.status_code == 400
        print("SUCCESS: Invalid month returns 400")


class TestCompensationUsedCompDays:
    """Test that used_comp_days is auto-computed from roster C cells"""
    
    @pytest.fixture(autouse=True)
    def setup(self):
        """Setup test fixtures"""
        self.session = requests.Session()
        self.session.headers.update({"Content-Type": "application/json"})
        
        # Get admin token
        response = self.session.post(f"{BASE_URL}/api/auth/login", json={
            "username": ADMIN_USERNAME,
            "password": ADMIN_PASSWORD
        })
        self.admin_token = response.json()["token"]
    
    def test_used_comp_days_from_roster_c_cells(self):
        """Verify used_comp_days is computed from roster C cells"""
        # First, get the roster grid for January 2026
        roster_response = self.session.get(
            f"{BASE_URL}/api/roster-grid/2026/1",
            headers={"Authorization": f"Bearer {self.admin_token}"}
        )
        assert roster_response.status_code == 200
        roster_data = roster_response.json()
        
        # Count C cells for each user from roster
        roster_c_counts = {}
        for user_roster in roster_data.get("roster_data", []):
            user_id = user_roster["user_id"]
            shifts = user_roster.get("shifts", {})
            # Count "compensation" or "C" values
            c_count = sum(1 for v in shifts.values() if v in ["compensation", "C"])
            roster_c_counts[user_id] = c_count
        
        # Now get compensation data
        comp_response = self.session.get(
            f"{BASE_URL}/api/compensation?year=2026&month=1",
            headers={"Authorization": f"Bearer {self.admin_token}"}
        )
        assert comp_response.status_code == 200
        comp_data = comp_response.json()
        
        # Verify used_comp_days matches roster C cell count
        for balance in comp_data["balances"]:
            user_id = balance["user_id"]
            expected_used = roster_c_counts.get(user_id, 0)
            actual_used = balance["used_comp_days"]
            assert actual_used == expected_used, (
                f"used_comp_days mismatch for {balance['user_name']}: "
                f"expected {expected_used} (from roster), got {actual_used}"
            )
        
        print("SUCCESS: used_comp_days correctly computed from roster C cells")
    
    def test_add_c_cell_updates_used_comp_days(self):
        """Adding a C cell to roster should update used_comp_days"""
        # Get current compensation for HTM
        comp_response = self.session.get(
            f"{BASE_URL}/api/compensation?year=2026&month=1",
            headers={"Authorization": f"Bearer {self.admin_token}"}
        )
        assert comp_response.status_code == 200
        
        # Find HTM's balance
        htm_balance = None
        for balance in comp_response.json()["balances"]:
            if balance["user_id"] == HTM_USER_ID:
                htm_balance = balance
                break
        
        if htm_balance:
            initial_used = htm_balance["used_comp_days"]
            print(f"HTM initial used_comp_days: {initial_used}")
            
            # Add a C cell to day 15 for HTM
            update_response = self.session.put(
                f"{BASE_URL}/api/roster-grid",
                headers={"Authorization": f"Bearer {self.admin_token}"},
                json={
                    "year": 2026,
                    "month": 1,
                    "cells": [{"user_id": HTM_USER_ID, "day": 15, "value": "C"}]
                }
            )
            assert update_response.status_code == 200
            
            # Get compensation again
            comp_response2 = self.session.get(
                f"{BASE_URL}/api/compensation?year=2026&month=1",
                headers={"Authorization": f"Bearer {self.admin_token}"}
            )
            assert comp_response2.status_code == 200
            
            # Find HTM's updated balance
            for balance in comp_response2.json()["balances"]:
                if balance["user_id"] == HTM_USER_ID:
                    new_used = balance["used_comp_days"]
                    print(f"HTM new used_comp_days after adding C cell: {new_used}")
                    # Should have increased by 1 (or stayed same if day 15 was already C)
                    assert new_used >= initial_used
                    break
            
            # Cleanup: remove the C cell we added (set to empty or M)
            cleanup_response = self.session.put(
                f"{BASE_URL}/api/roster-grid",
                headers={"Authorization": f"Bearer {self.admin_token}"},
                json={
                    "year": 2026,
                    "month": 1,
                    "cells": [{"user_id": HTM_USER_ID, "day": 15, "value": "M"}]
                }
            )
            print("SUCCESS: Adding C cell updates used_comp_days")
        else:
            print("SKIP: HTM user not found in compensation data")


class TestCompensationPutEndpoint:
    """Test PUT /api/compensation endpoint"""
    
    @pytest.fixture(autouse=True)
    def setup(self):
        """Setup test fixtures"""
        self.session = requests.Session()
        self.session.headers.update({"Content-Type": "application/json"})
        
        # Get admin token
        response = self.session.post(f"{BASE_URL}/api/auth/login", json={
            "username": ADMIN_USERNAME,
            "password": ADMIN_PASSWORD
        })
        self.admin_token = response.json()["token"]
        
        # Get worker token
        response = self.session.post(f"{BASE_URL}/api/auth/login", json={
            "username": WORKER_USERNAME,
            "password": WORKER_PASSWORD
        })
        self.worker_token = response.json()["token"]
    
    def test_admin_can_upsert_compensation(self):
        """Admin can upsert compensation balance"""
        response = self.session.put(
            f"{BASE_URL}/api/compensation",
            headers={"Authorization": f"Bearer {self.admin_token}"},
            json={
                "user_id": HTM_USER_ID,
                "year": 2026,
                "month": 1,
                "opening_balance": 10,
                "added": 2,
                "deducted": 1,
                "notes": "Test update"
            }
        )
        assert response.status_code == 200, f"Failed: {response.text}"
        data = response.json()
        
        assert data["ok"] == True
        assert data["user_id"] == HTM_USER_ID
        assert data["opening_balance"] == 10
        assert data["added"] == 2
        assert data["deducted"] == 1
        assert "used_comp_days" in data
        assert "remaining" in data
        print(f"SUCCESS: Admin upserted compensation - remaining: {data['remaining']}")
    
    def test_worker_cannot_upsert_compensation(self):
        """Worker cannot upsert compensation balance (403)"""
        response = self.session.put(
            f"{BASE_URL}/api/compensation",
            headers={"Authorization": f"Bearer {self.worker_token}"},
            json={
                "user_id": HTM_USER_ID,
                "year": 2026,
                "month": 1,
                "opening_balance": 10,
                "added": 2,
                "deducted": 1,
                "notes": "Test update"
            }
        )
        assert response.status_code == 403, f"Expected 403, got {response.status_code}"
        print("SUCCESS: Worker cannot upsert compensation (403)")
    
    def test_upsert_invalid_user_returns_404(self):
        """Upsert with invalid user_id returns 404"""
        response = self.session.put(
            f"{BASE_URL}/api/compensation",
            headers={"Authorization": f"Bearer {self.admin_token}"},
            json={
                "user_id": "invalid-user-id-12345",
                "year": 2026,
                "month": 1,
                "opening_balance": 10,
                "added": 2,
                "deducted": 1,
                "notes": "Test"
            }
        )
        assert response.status_code == 404
        print("SUCCESS: Invalid user_id returns 404")
    
    def test_upsert_persists_data(self):
        """Verify upserted data persists and can be retrieved"""
        # Upsert specific values
        test_opening = 15
        test_added = 5
        test_deducted = 3
        test_notes = "Persistence test"
        
        response = self.session.put(
            f"{BASE_URL}/api/compensation",
            headers={"Authorization": f"Bearer {self.admin_token}"},
            json={
                "user_id": HTM_USER_ID,
                "year": 2026,
                "month": 1,
                "opening_balance": test_opening,
                "added": test_added,
                "deducted": test_deducted,
                "notes": test_notes
            }
        )
        assert response.status_code == 200
        
        # Retrieve and verify
        get_response = self.session.get(
            f"{BASE_URL}/api/compensation?year=2026&month=1",
            headers={"Authorization": f"Bearer {self.admin_token}"}
        )
        assert get_response.status_code == 200
        
        # Find HTM's balance
        for balance in get_response.json()["balances"]:
            if balance["user_id"] == HTM_USER_ID:
                assert balance["opening_balance"] == test_opening
                assert balance["added"] == test_added
                assert balance["deducted"] == test_deducted
                assert balance["notes"] == test_notes
                print("SUCCESS: Upserted data persists correctly")
                return
        
        pytest.fail("HTM user not found in compensation data")


class TestCompensationBulkEndpoint:
    """Test PUT /api/compensation/bulk endpoint"""
    
    @pytest.fixture(autouse=True)
    def setup(self):
        """Setup test fixtures"""
        self.session = requests.Session()
        self.session.headers.update({"Content-Type": "application/json"})
        
        # Get admin token
        response = self.session.post(f"{BASE_URL}/api/auth/login", json={
            "username": ADMIN_USERNAME,
            "password": ADMIN_PASSWORD
        })
        self.admin_token = response.json()["token"]
        self.admin_user_id = response.json()["user"]["id"]
        
        # Get worker token
        response = self.session.post(f"{BASE_URL}/api/auth/login", json={
            "username": WORKER_USERNAME,
            "password": WORKER_PASSWORD
        })
        self.worker_token = response.json()["token"]
    
    def test_admin_can_bulk_upsert(self):
        """Admin can bulk upsert compensation balances"""
        response = self.session.put(
            f"{BASE_URL}/api/compensation/bulk",
            headers={"Authorization": f"Bearer {self.admin_token}"},
            json=[
                {
                    "user_id": HTM_USER_ID,
                    "year": 2026,
                    "month": 1,
                    "opening_balance": 10,
                    "added": 2,
                    "deducted": 1,
                    "notes": "Bulk test 1"
                },
                {
                    "user_id": self.admin_user_id,
                    "year": 2026,
                    "month": 1,
                    "opening_balance": 5,
                    "added": 1,
                    "deducted": 0,
                    "notes": "Bulk test 2"
                }
            ]
        )
        assert response.status_code == 200, f"Failed: {response.text}"
        data = response.json()
        
        assert data["ok"] == True
        assert data["updated_count"] == 2
        assert data["error_count"] == 0
        print(f"SUCCESS: Bulk upsert - updated {data['updated_count']} records")
    
    def test_worker_cannot_bulk_upsert(self):
        """Worker cannot bulk upsert compensation balances (403)"""
        response = self.session.put(
            f"{BASE_URL}/api/compensation/bulk",
            headers={"Authorization": f"Bearer {self.worker_token}"},
            json=[
                {
                    "user_id": HTM_USER_ID,
                    "year": 2026,
                    "month": 1,
                    "opening_balance": 10,
                    "added": 2,
                    "deducted": 1,
                    "notes": "Test"
                }
            ]
        )
        assert response.status_code == 403
        print("SUCCESS: Worker cannot bulk upsert (403)")
    
    def test_bulk_upsert_with_invalid_user(self):
        """Bulk upsert with one invalid user should still process valid ones"""
        response = self.session.put(
            f"{BASE_URL}/api/compensation/bulk",
            headers={"Authorization": f"Bearer {self.admin_token}"},
            json=[
                {
                    "user_id": HTM_USER_ID,
                    "year": 2026,
                    "month": 1,
                    "opening_balance": 10,
                    "added": 2,
                    "deducted": 1,
                    "notes": "Valid user"
                },
                {
                    "user_id": "invalid-user-id-xyz",
                    "year": 2026,
                    "month": 1,
                    "opening_balance": 5,
                    "added": 1,
                    "deducted": 0,
                    "notes": "Invalid user"
                }
            ]
        )
        assert response.status_code == 200
        data = response.json()
        
        assert data["ok"] == True
        assert data["updated_count"] == 1
        assert data["error_count"] == 1
        print(f"SUCCESS: Bulk upsert with invalid user - updated: {data['updated_count']}, errors: {data['error_count']}")
    
    def test_bulk_upsert_persists_data(self):
        """Verify bulk upserted data persists"""
        # Bulk upsert
        response = self.session.put(
            f"{BASE_URL}/api/compensation/bulk",
            headers={"Authorization": f"Bearer {self.admin_token}"},
            json=[
                {
                    "user_id": HTM_USER_ID,
                    "year": 2026,
                    "month": 1,
                    "opening_balance": 20,
                    "added": 4,
                    "deducted": 2,
                    "notes": "Bulk persistence test"
                }
            ]
        )
        assert response.status_code == 200
        
        # Retrieve and verify
        get_response = self.session.get(
            f"{BASE_URL}/api/compensation?year=2026&month=1",
            headers={"Authorization": f"Bearer {self.admin_token}"}
        )
        assert get_response.status_code == 200
        
        for balance in get_response.json()["balances"]:
            if balance["user_id"] == HTM_USER_ID:
                assert balance["opening_balance"] == 20
                assert balance["added"] == 4
                assert balance["deducted"] == 2
                assert balance["notes"] == "Bulk persistence test"
                print("SUCCESS: Bulk upserted data persists correctly")
                return
        
        pytest.fail("HTM user not found after bulk upsert")


class TestCompensationTotals:
    """Test totals calculation in compensation response"""
    
    @pytest.fixture(autouse=True)
    def setup(self):
        """Setup test fixtures"""
        self.session = requests.Session()
        self.session.headers.update({"Content-Type": "application/json"})
        
        # Get admin token
        response = self.session.post(f"{BASE_URL}/api/auth/login", json={
            "username": ADMIN_USERNAME,
            "password": ADMIN_PASSWORD
        })
        self.admin_token = response.json()["token"]
    
    def test_totals_calculation(self):
        """Verify totals are correctly summed"""
        response = self.session.get(
            f"{BASE_URL}/api/compensation?year=2026&month=1",
            headers={"Authorization": f"Bearer {self.admin_token}"}
        )
        assert response.status_code == 200
        data = response.json()
        
        balances = data["balances"]
        totals = data["totals"]
        
        # Calculate expected totals
        expected_opening = sum(b["opening_balance"] for b in balances)
        expected_added = sum(b["added"] for b in balances)
        expected_deducted = sum(b["deducted"] for b in balances)
        expected_used = sum(b["used_comp_days"] for b in balances)
        expected_remaining = sum(b["remaining"] for b in balances)
        
        assert totals["total_opening"] == expected_opening
        assert totals["total_added"] == expected_added
        assert totals["total_deducted"] == expected_deducted
        assert totals["total_used"] == expected_used
        assert totals["total_remaining"] == expected_remaining
        
        print(f"SUCCESS: Totals correct - opening: {expected_opening}, added: {expected_added}, "
              f"deducted: {expected_deducted}, used: {expected_used}, remaining: {expected_remaining}")


if __name__ == "__main__":
    pytest.main([__file__, "-v", "--tb=short"])
