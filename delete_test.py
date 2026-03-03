import requests
import sys
from datetime import datetime, timezone

class DeleteFunctionalityTester:
    def __init__(self, base_url="https://employee-shifts-3.preview.emergentagent.com"):
        self.base_url = base_url
        self.api_url = f"{base_url}/api"
        self.admin_token = None
        self.worker_token = None
        self.admin_user = None
        self.worker_user = None
        self.tests_run = 0
        self.tests_passed = 0
        self.created_items = {
            'tasks': [],
            'errors': [],
            'messages': [],
            'users': []
        }

    def log_test(self, name, success, details=""):
        """Log test result"""
        self.tests_run += 1
        if success:
            self.tests_passed += 1
        
        status = "✅ PASS" if success else "❌ FAIL"
        print(f"{status} - {name}")
        if details and not success:
            print(f"    Details: {details}")

    def setup_auth(self):
        """Setup authentication tokens"""
        print("🔐 Setting up authentication...")
        
        # Admin login
        try:
            response = requests.post(f"{self.api_url}/auth/login", json={
                "email": "admin@test.com", 
                "password": "admin123"
            })
            if response.status_code == 200:
                data = response.json()
                self.admin_token = data['token']
                self.admin_user = data['user']
                print("✅ Admin login successful")
            else:
                print(f"❌ Admin login failed: {response.status_code}")
                return False
        except Exception as e:
            print(f"❌ Admin login error: {e}")
            return False

        # Worker login
        try:
            response = requests.post(f"{self.api_url}/auth/login", json={
                "email": "worker@test.com", 
                "password": "worker123"
            })
            if response.status_code == 200:
                data = response.json()
                self.worker_token = data['token']
                self.worker_user = data['user']
                print("✅ Worker login successful")
            else:
                print(f"❌ Worker login failed: {response.status_code}")
        except Exception as e:
            print(f"❌ Worker login error: {e}")

        return True

    def create_test_data(self):
        """Create test data for deletion tests"""
        print("\n📝 Creating test data...")
        
        admin_headers = {'Authorization': f'Bearer {self.admin_token}', 'Content-Type': 'application/json'}
        
        # Create test task
        try:
            response = requests.post(f"{self.api_url}/tasks", json={
                "assigned_to": self.worker_user['id'],
                "title": "Test Task for Deletion",
                "description": "This task will be deleted in testing"
            }, headers=admin_headers)
            
            if response.status_code == 200:
                task_data = response.json()
                self.created_items['tasks'].append(task_data['id'])
                print(f"✅ Created test task: {task_data['id']}")
            else:
                print(f"❌ Failed to create test task: {response.status_code}")
        except Exception as e:
            print(f"❌ Error creating test task: {e}")

        # Create test error
        try:
            response = requests.post(f"{self.api_url}/errors", json={
                "user_id": self.worker_user['id'],
                "description": "Test error for deletion",
                "severity": "low"
            }, headers=admin_headers)
            
            if response.status_code == 200:
                error_data = response.json()
                self.created_items['errors'].append(error_data['id'])
                print(f"✅ Created test error: {error_data['id']}")
            else:
                print(f"❌ Failed to create test error: {response.status_code}")
        except Exception as e:
            print(f"❌ Error creating test error: {e}")

        # Create test message
        try:
            response = requests.post(f"{self.api_url}/messages", json={
                "content": "Test broadcast message for deletion"
            }, headers=admin_headers)
            
            if response.status_code == 200:
                message_data = response.json()
                self.created_items['messages'].append(message_data['id'])
                print(f"✅ Created test message: {message_data['id']}")
            else:
                print(f"❌ Failed to create test message: {response.status_code}")
        except Exception as e:
            print(f"❌ Error creating test message: {e}")

        # Create test user
        try:
            timestamp = datetime.now().strftime("%H%M%S")
            response = requests.post(f"{self.api_url}/admin/users", json={
                "email": f"testuser{timestamp}@delete.com",
                "password": "testpass123",
                "name": f"Test User {timestamp}",
                "role": "worker"
            }, headers=admin_headers)
            
            if response.status_code == 200:
                user_data = response.json()
                self.created_items['users'].append(user_data['id'])
                print(f"✅ Created test user: {user_data['id']}")
            else:
                print(f"❌ Failed to create test user: {response.status_code}")
        except Exception as e:
            print(f"❌ Error creating test user: {e}")

    def test_delete_operations(self):
        """Test all delete operations"""
        print("\n🗑️ Testing Delete Operations...")
        
        admin_headers = {'Authorization': f'Bearer {self.admin_token}'}
        
        # Test delete task
        if self.created_items['tasks']:
            task_id = self.created_items['tasks'][0]
            try:
                response = requests.delete(f"{self.api_url}/tasks/{task_id}", headers=admin_headers)
                success = response.status_code == 200
                details = f"Status: {response.status_code}"
                if success:
                    details += f", Response: {response.json()}"
                else:
                    details += f", Error: {response.text}"
                self.log_test("Delete Task", success, details)
            except Exception as e:
                self.log_test("Delete Task", False, f"Exception: {e}")

        # Test delete error
        if self.created_items['errors']:
            error_id = self.created_items['errors'][0]
            try:
                response = requests.delete(f"{self.api_url}/errors/{error_id}", headers=admin_headers)
                success = response.status_code == 200
                details = f"Status: {response.status_code}"
                if success:
                    details += f", Response: {response.json()}"
                else:
                    details += f", Error: {response.text}"
                self.log_test("Delete Error", success, details)
            except Exception as e:
                self.log_test("Delete Error", False, f"Exception: {e}")

        # Test delete message
        if self.created_items['messages']:
            message_id = self.created_items['messages'][0]
            try:
                response = requests.delete(f"{self.api_url}/messages/{message_id}", headers=admin_headers)
                success = response.status_code == 200
                details = f"Status: {response.status_code}"
                if success:
                    details += f", Response: {response.json()}"
                else:
                    details += f", Error: {response.text}"
                self.log_test("Delete Message", success, details)
            except Exception as e:
                self.log_test("Delete Message", False, f"Exception: {e}")

        # Test delete user
        if self.created_items['users']:
            user_id = self.created_items['users'][0]
            try:
                response = requests.delete(f"{self.api_url}/users/{user_id}", headers=admin_headers)
                success = response.status_code == 200
                details = f"Status: {response.status_code}"
                if success:
                    details += f", Response: {response.json()}"
                else:
                    details += f", Error: {response.text}"
                self.log_test("Delete User", success, details)
            except Exception as e:
                self.log_test("Delete User", False, f"Exception: {e}")

    def verify_deletions(self):
        """Verify that items were actually deleted"""
        print("\n🔍 Verifying deletions...")
        
        admin_headers = {'Authorization': f'Bearer {self.admin_token}'}
        
        # Verify task deletion
        if self.created_items['tasks']:
            try:
                response = requests.get(f"{self.api_url}/tasks", headers=admin_headers)
                if response.status_code == 200:
                    tasks = response.json()
                    deleted_task_id = self.created_items['tasks'][0]
                    task_exists = any(task['id'] == deleted_task_id for task in tasks)
                    self.log_test("Verify Task Deletion", not task_exists, 
                                f"Task {'still exists' if task_exists else 'successfully deleted'}")
                else:
                    self.log_test("Verify Task Deletion", False, f"Failed to get tasks: {response.status_code}")
            except Exception as e:
                self.log_test("Verify Task Deletion", False, f"Exception: {e}")

        # Verify error deletion
        if self.created_items['errors']:
            try:
                response = requests.get(f"{self.api_url}/errors", headers=admin_headers)
                if response.status_code == 200:
                    errors = response.json()
                    deleted_error_id = self.created_items['errors'][0]
                    error_exists = any(error['id'] == deleted_error_id for error in errors)
                    self.log_test("Verify Error Deletion", not error_exists, 
                                f"Error {'still exists' if error_exists else 'successfully deleted'}")
                else:
                    self.log_test("Verify Error Deletion", False, f"Failed to get errors: {response.status_code}")
            except Exception as e:
                self.log_test("Verify Error Deletion", False, f"Exception: {e}")

        # Verify message deletion
        if self.created_items['messages']:
            try:
                response = requests.get(f"{self.api_url}/messages", headers=admin_headers)
                if response.status_code == 200:
                    messages = response.json()
                    deleted_message_id = self.created_items['messages'][0]
                    message_exists = any(msg['id'] == deleted_message_id for msg in messages)
                    self.log_test("Verify Message Deletion", not message_exists, 
                                f"Message {'still exists' if message_exists else 'successfully deleted'}")
                else:
                    self.log_test("Verify Message Deletion", False, f"Failed to get messages: {response.status_code}")
            except Exception as e:
                self.log_test("Verify Message Deletion", False, f"Exception: {e}")

        # Verify user deletion
        if self.created_items['users']:
            try:
                response = requests.get(f"{self.api_url}/users", headers=admin_headers)
                if response.status_code == 200:
                    users = response.json()
                    deleted_user_id = self.created_items['users'][0]
                    user_exists = any(user['id'] == deleted_user_id for user in users)
                    self.log_test("Verify User Deletion", not user_exists, 
                                f"User {'still exists' if user_exists else 'successfully deleted'}")
                else:
                    self.log_test("Verify User Deletion", False, f"Failed to get users: {response.status_code}")
            except Exception as e:
                self.log_test("Verify User Deletion", False, f"Exception: {e}")

    def run_all_tests(self):
        """Run all delete functionality tests"""
        print("🚀 Starting Delete Functionality Tests...")
        print(f"Testing against: {self.base_url}")
        
        if not self.setup_auth():
            print("❌ Authentication setup failed")
            return False
        
        self.create_test_data()
        self.test_delete_operations()
        self.verify_deletions()
        
        # Print summary
        print(f"\n📊 Test Summary:")
        print(f"Tests Run: {self.tests_run}")
        print(f"Tests Passed: {self.tests_passed}")
        print(f"Tests Failed: {self.tests_run - self.tests_passed}")
        print(f"Success Rate: {(self.tests_passed/self.tests_run*100):.1f}%")
        
        return self.tests_passed == self.tests_run

def main():
    tester = DeleteFunctionalityTester()
    success = tester.run_all_tests()
    return 0 if success else 1

if __name__ == "__main__":
    sys.exit(main())