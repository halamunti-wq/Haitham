import requests
import sys
from datetime import datetime, timezone
import json

class ShiftWorkerAPITester:
    def __init__(self, base_url="https://workforce-manager-21.preview.emergentagent.com"):
        self.base_url = base_url
        self.api_url = f"{base_url}/api"
        self.admin_token = None
        self.worker_token = None
        self.admin_user = None
        self.worker_user = None
        self.tests_run = 0
        self.tests_passed = 0
        self.test_results = []

    def log_test(self, name, success, details=""):
        """Log test result"""
        self.tests_run += 1
        if success:
            self.tests_passed += 1
        
        result = {
            "test": name,
            "success": success,
            "details": details
        }
        self.test_results.append(result)
        
        status = "✅ PASS" if success else "❌ FAIL"
        print(f"{status} - {name}")
        if details and not success:
            print(f"    Details: {details}")

    def run_test(self, name, method, endpoint, expected_status, data=None, headers=None):
        """Run a single API test"""
        url = f"{self.api_url}/{endpoint}"
        test_headers = {'Content-Type': 'application/json'}
        if headers:
            test_headers.update(headers)

        try:
            if method == 'GET':
                response = requests.get(url, headers=test_headers)
            elif method == 'POST':
                response = requests.post(url, json=data, headers=test_headers)
            elif method == 'PUT':
                response = requests.put(url, json=data, headers=test_headers)

            success = response.status_code == expected_status
            details = f"Status: {response.status_code}, Expected: {expected_status}"
            
            if not success:
                try:
                    error_detail = response.json()
                    details += f", Response: {error_detail}"
                except:
                    details += f", Response: {response.text[:200]}"
            
            self.log_test(name, success, details)
            return success, response.json() if success and response.content else {}

        except Exception as e:
            self.log_test(name, False, f"Exception: {str(e)}")
            return False, {}

    def test_auth_endpoints(self):
        """Test authentication endpoints"""
        print("\n🔐 Testing Authentication Endpoints...")
        
        # Test admin login with provided credentials
        success, response = self.run_test(
            "Admin Login",
            "POST",
            "auth/login",
            200,
            data={"email": "admin@test.com", "password": "admin123"}
        )
        if success and 'token' in response:
            self.admin_token = response['token']
            self.admin_user = response['user']
        
        # Test worker login with provided credentials
        success, response = self.run_test(
            "Worker Login",
            "POST",
            "auth/login",
            200,
            data={"email": "worker@test.com", "password": "worker123"}
        )
        if success and 'token' in response:
            self.worker_token = response['token']
            self.worker_user = response['user']

        # Test invalid login
        self.run_test(
            "Invalid Login",
            "POST",
            "auth/login",
            401,
            data={"email": "invalid@test.com", "password": "wrong"}
        )

        # Test registration
        timestamp = datetime.now().strftime("%H%M%S")
        self.run_test(
            "New User Registration",
            "POST",
            "auth/register",
            200,
            data={
                "email": f"newuser{timestamp}@test.com",
                "password": "testpass123",
                "name": f"Test User {timestamp}",
                "role": "worker"
            }
        )

    def test_user_endpoints(self):
        """Test user management endpoints"""
        print("\n👤 Testing User Endpoints...")
        
        if not self.admin_token:
            print("❌ Skipping user tests - no admin token")
            return

        admin_headers = {'Authorization': f'Bearer {self.admin_token}'}
        worker_headers = {'Authorization': f'Bearer {self.worker_token}'}

        # Test get current user (admin)
        self.run_test(
            "Get Current User (Admin)",
            "GET",
            "users/me",
            200,
            headers=admin_headers
        )

        # Test get current user (worker)
        if self.worker_token:
            self.run_test(
                "Get Current User (Worker)",
                "GET",
                "users/me",
                200,
                headers=worker_headers
            )

        # Test get all users (admin only)
        self.run_test(
            "Get All Users (Admin)",
            "GET",
            "users",
            200,
            headers=admin_headers
        )

        # Test get all users (worker - should fail)
        if self.worker_token:
            self.run_test(
                "Get All Users (Worker - Should Fail)",
                "GET",
                "users",
                403,
                headers=worker_headers
            )

        # Test update preferences
        self.run_test(
            "Update User Preferences",
            "PUT",
            "users/preferences",
            200,
            data={"notifications": True, "theme": "dark"},
            headers=admin_headers
        )

    def test_shift_endpoints(self):
        """Test shift management endpoints"""
        print("\n⏰ Testing Shift Endpoints...")
        
        if not self.worker_token:
            print("❌ Skipping shift tests - no worker token")
            return

        worker_headers = {'Authorization': f'Bearer {self.worker_token}'}
        admin_headers = {'Authorization': f'Bearer {self.admin_token}'}

        # Test clock in
        success, response = self.run_test(
            "Clock In",
            "POST",
            "shifts/clock-in",
            200,
            headers=worker_headers
        )

        # Test get active shift
        self.run_test(
            "Get Active Shift",
            "GET",
            "shifts/active",
            200,
            headers=worker_headers
        )

        # Test clock in again (should fail - already clocked in)
        self.run_test(
            "Clock In Again (Should Fail)",
            "POST",
            "shifts/clock-in",
            400,
            headers=worker_headers
        )

        # Test clock out
        self.run_test(
            "Clock Out",
            "POST",
            "shifts/clock-out",
            200,
            headers=worker_headers
        )

        # Test get my shifts
        self.run_test(
            "Get My Shifts",
            "GET",
            "shifts/my-shifts",
            200,
            headers=worker_headers
        )

        # Test get all shifts (admin only)
        if self.admin_token:
            self.run_test(
                "Get All Shifts (Admin)",
                "GET",
                "shifts/all",
                200,
                headers=admin_headers
            )

    def test_task_endpoints(self):
        """Test task management endpoints"""
        print("\n📋 Testing Task Endpoints...")
        
        if not self.admin_token or not self.worker_user:
            print("❌ Skipping task tests - missing tokens/users")
            return

        admin_headers = {'Authorization': f'Bearer {self.admin_token}'}
        worker_headers = {'Authorization': f'Bearer {self.worker_token}'}

        # Test create task (admin)
        success, response = self.run_test(
            "Create Task (Admin)",
            "POST",
            "tasks",
            200,
            data={
                "assigned_to": self.worker_user['id'],
                "title": "Test Task",
                "description": "This is a test task",
                "due_date": None
            },
            headers=admin_headers
        )
        
        task_id = response.get('id') if success else None

        # Test get all tasks (admin)
        self.run_test(
            "Get All Tasks (Admin)",
            "GET",
            "tasks",
            200,
            headers=admin_headers
        )

        # Test get my tasks (worker)
        if self.worker_token:
            self.run_test(
                "Get My Tasks (Worker)",
                "GET",
                "tasks/my-tasks",
                200,
                headers=worker_headers
            )

        # Test update task status
        if task_id and self.worker_token:
            self.run_test(
                "Update Task Status",
                "PUT",
                f"tasks/{task_id}",
                200,
                data={"status": "in_progress"},
                headers=worker_headers
            )

    def test_error_endpoints(self):
        """Test error management endpoints"""
        print("\n⚠️ Testing Error Endpoints...")
        
        if not self.admin_token or not self.worker_user:
            print("❌ Skipping error tests - missing tokens/users")
            return

        admin_headers = {'Authorization': f'Bearer {self.admin_token}'}
        worker_headers = {'Authorization': f'Bearer {self.worker_token}'}

        # Test create error (admin)
        self.run_test(
            "Create Error Record (Admin)",
            "POST",
            "errors",
            200,
            data={
                "user_id": self.worker_user['id'],
                "description": "Test error description",
                "severity": "medium"
            },
            headers=admin_headers
        )

        # Test get all errors (admin)
        self.run_test(
            "Get All Errors (Admin)",
            "GET",
            "errors",
            200,
            headers=admin_headers
        )

        # Test get user errors (worker - own errors)
        if self.worker_token:
            self.run_test(
                "Get User Errors (Worker)",
                "GET",
                f"errors/user/{self.worker_user['id']}",
                200,
                headers=worker_headers
            )

    def test_message_endpoints(self):
        """Test message broadcasting endpoints"""
        print("\n💬 Testing Message Endpoints...")
        
        if not self.admin_token:
            print("❌ Skipping message tests - no admin token")
            return

        admin_headers = {'Authorization': f'Bearer {self.admin_token}'}
        worker_headers = {'Authorization': f'Bearer {self.worker_token}'}

        # Test broadcast message (admin)
        self.run_test(
            "Broadcast Message (Admin)",
            "POST",
            "messages",
            200,
            data={"content": "This is a test broadcast message"},
            headers=admin_headers
        )

        # Test get messages (admin)
        self.run_test(
            "Get Messages (Admin)",
            "GET",
            "messages",
            200,
            headers=admin_headers
        )

        # Test get messages (worker)
        if self.worker_token:
            self.run_test(
                "Get Messages (Worker)",
                "GET",
                "messages",
                200,
                headers=worker_headers
            )

    def test_shift_swap_endpoints(self):
        """Test shift swap endpoints"""
        print("\n🔄 Testing Shift Swap Endpoints...")
        
        if not self.worker_token or not self.admin_user:
            print("❌ Skipping shift swap tests - missing tokens/users")
            return

        worker_headers = {'Authorization': f'Bearer {self.worker_token}'}
        admin_headers = {'Authorization': f'Bearer {self.admin_token}'}

        # Test request shift swap
        success, response = self.run_test(
            "Request Shift Swap",
            "POST",
            "shift-swaps",
            200,
            data={
                "target_id": self.admin_user['id'],  # Using admin as target for test
                "shift_date": "2024-12-25T09:00:00Z",
                "reason": "Need to swap for personal reasons"
            },
            headers=worker_headers
        )
        
        swap_id = response.get('id') if success else None

        # Test get shift swaps (worker)
        self.run_test(
            "Get Shift Swaps (Worker)",
            "GET",
            "shift-swaps",
            200,
            headers=worker_headers
        )

        # Test get shift swaps (admin)
        if self.admin_token:
            self.run_test(
                "Get Shift Swaps (Admin)",
                "GET",
                "shift-swaps",
                200,
                headers=admin_headers
            )

        # Test approve shift swap (admin)
        if swap_id and self.admin_token:
            self.run_test(
                "Approve Shift Swap (Admin)",
                "PUT",
                f"shift-swaps/{swap_id}/approve",
                200,
                data={"status": "approved", "admin_notes": "Approved for testing"},
                headers=admin_headers
            )

    def test_performance_endpoints(self):
        """Test performance tracking endpoints"""
        print("\n🏆 Testing Performance Endpoints...")
        
        if not self.admin_token:
            print("❌ Skipping performance tests - no admin token")
            return

        admin_headers = {'Authorization': f'Bearer {self.admin_token}'}
        worker_headers = {'Authorization': f'Bearer {self.worker_token}'}

        # Test calculate performance (admin)
        self.run_test(
            "Calculate Performance (Admin)",
            "GET",
            "performance/calculate",
            200,
            headers=admin_headers
        )

        # Test get all performance (admin)
        self.run_test(
            "Get All Performance (Admin)",
            "GET",
            "performance",
            200,
            headers=admin_headers
        )

        # Test get performance (worker - own performance)
        if self.worker_token:
            self.run_test(
                "Get Performance (Worker)",
                "GET",
                "performance",
                200,
                headers=worker_headers
            )

        # Test get employee of the month
        self.run_test(
            "Get Employee of the Month",
            "GET",
            "performance/employee-of-month",
            200,
            headers=admin_headers
        )

    def run_all_tests(self):
        """Run all API tests"""
        print("🚀 Starting Shift Worker Management API Tests...")
        print(f"Testing against: {self.base_url}")
        
        # Run all test suites
        self.test_auth_endpoints()
        self.test_user_endpoints()
        self.test_shift_endpoints()
        self.test_task_endpoints()
        self.test_error_endpoints()
        self.test_message_endpoints()
        self.test_shift_swap_endpoints()
        self.test_performance_endpoints()
        
        # Print summary
        print(f"\n📊 Test Summary:")
        print(f"Tests Run: {self.tests_run}")
        print(f"Tests Passed: {self.tests_passed}")
        print(f"Tests Failed: {self.tests_run - self.tests_passed}")
        print(f"Success Rate: {(self.tests_passed/self.tests_run*100):.1f}%")
        
        # Print failed tests
        failed_tests = [t for t in self.test_results if not t['success']]
        if failed_tests:
            print(f"\n❌ Failed Tests:")
            for test in failed_tests:
                print(f"  - {test['test']}: {test['details']}")
        
        return self.tests_passed == self.tests_run

def main():
    tester = ShiftWorkerAPITester()
    success = tester.run_all_tests()
    return 0 if success else 1

if __name__ == "__main__":
    sys.exit(main())