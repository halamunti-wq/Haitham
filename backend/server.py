from fastapi import FastAPI, APIRouter, HTTPException, Depends, status, UploadFile, File
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from fastapi.responses import StreamingResponse, FileResponse
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
import shutil
from pathlib import Path
from pydantic import BaseModel, Field, ConfigDict, EmailStr
from typing import List, Optional, Literal
from enum import Enum
import uuid
from datetime import datetime, timezone, timedelta

# Shift Type Enum - canonical values stored in DB (semantic strings)
class ShiftType(str, Enum):
    MORNING = "M"
    EVENING = "E"
    NIGHT = "N"
    OFF = "OFF"
    VACATION = "vacation"           # Stored as "vacation" in DB
    COMPENSATION = "compensation"   # Stored as "compensation" in DB

# Valid shift type values for validation (what we store in DB)
VALID_SHIFT_TYPES = {"M", "E", "N", "OFF", "vacation", "compensation", ""}

# Legacy codes for backward compatibility (old data might have these)
LEGACY_CODES = {"V": "vacation", "C": "compensation"}

# Mapping from stored value to display letter (for UI)
SHIFT_TYPE_TO_DISPLAY = {
    "M": "M",
    "E": "E", 
    "N": "N",
    "OFF": "OFF",
    "vacation": "V",        # vacation -> V
    "compensation": "C",    # compensation -> C
    # Legacy backward compat
    "V": "V",
    "C": "C"
}

# Mapping from stored value to full name (for API metadata)
SHIFT_TYPE_DISPLAY = {
    "M": "Morning",
    "E": "Evening", 
    "N": "Night",
    "OFF": "Off",
    "vacation": "Vacation",
    "compensation": "Compensation"
}

# Compact codes for PDF/export
SHIFT_TYPE_CODES = {
    "M": "M",
    "E": "E",
    "N": "N",
    "OFF": "OFF",
    "vacation": "V",
    "compensation": "C"
}

# Mapping from any input to stored value (normalization)
# Accepts codes, full words, semantic strings -> stores semantic strings
SHIFT_TYPE_TO_STORED = {
    # Direct semantic strings
    "M": "M",
    "E": "E",
    "N": "N",
    "OFF": "OFF",
    "vacation": "vacation",
    "compensation": "compensation",
    # Legacy single-letter codes -> convert to semantic
    "V": "vacation",
    "C": "compensation",
    # Full word inputs (case variations) -> semantic
    "Compensation": "compensation",
    "COMPENSATION": "compensation",
    "Vacation": "vacation",
    "VACATION": "vacation",
    "morning": "M",
    "Morning": "M",
    "MORNING": "M",
    "evening": "E",
    "Evening": "E",
    "EVENING": "E",
    "night": "N",
    "Night": "N",
    "NIGHT": "N",
    "off": "OFF",
    "Off": "OFF",
    "": ""
}
from passlib.context import CryptContext
from jose import JWTError, jwt
from reportlab.lib.pagesizes import letter, A4
from reportlab.lib import colors
from reportlab.lib.units import inch
from reportlab.platypus import SimpleDocTemplate, Table, TableStyle, Paragraph, Spacer
from reportlab.lib.styles import getSampleStyleSheet
import io

ROOT_DIR = Path(__file__).parent
UPLOAD_DIR = ROOT_DIR / "uploads"
UPLOAD_DIR.mkdir(exist_ok=True)

load_dotenv(ROOT_DIR / '.env')

# Configure logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

# MongoDB connection
mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

# Security
pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")
SECRET_KEY = os.environ.get('JWT_SECRET_KEY', 'your-secret-key-change-in-production')
ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_MINUTES = 60 * 24 * 7  # 7 days

security = HTTPBearer()

# Create the main app
app = FastAPI()
api_router = APIRouter(prefix="/api")

# Health check endpoint - no auth required, returns fast
@app.get("/health")
async def health_check():
    """Lightweight health check for uptime monitoring"""
    return {
        "ok": True,
        "service": "shiftflow",
        "time": datetime.now(timezone.utc).isoformat()
    }

# Also expose at /api/health for consistency
@api_router.get("/health")
async def api_health_check():
    """Lightweight health check for uptime monitoring"""
    return {
        "ok": True,
        "service": "shiftflow",
        "time": datetime.now(timezone.utc).isoformat()
    }

# Startup event - seed default users if missing
@app.on_event("startup")
async def startup_event():
    """Seed default admin users if they don't exist"""
    logger.info("Starting up - checking for default users...")
    
    default_users = [
        {
            "name": "Nasser",
            "email": "nasser@admin.com",
            "password": "admin123",
            "role": "admin",
            "watch_group": "ADMIN"
        },
        {
            "name": "testadmin",
            "email": "testadmin@test.com",
            "password": "password",
            "role": "admin",
            "watch_group": "ADMIN"
        },
        {
            "name": "worker1",
            "email": "worker1@test.com",
            "password": "password",
            "role": "worker",
            "watch_group": "A"
        }
    ]
    
    for user_data in default_users:
        # Check if user exists by name (case-insensitive)
        existing = await db.users.find_one(
            {"name": {"$regex": f"^{user_data['name']}$", "$options": "i"}},
            {"_id": 0}
        )
        
        if not existing:
            # Create the user
            new_user = {
                "id": str(uuid.uuid4()),
                "email": user_data["email"],
                "name": user_data["name"],
                "role": user_data["role"],
                "watch_group": user_data["watch_group"],
                "password_hash": pwd_context.hash(user_data["password"]),
                "preferences": {},
                "created_at": datetime.now(timezone.utc).isoformat()
            }
            await db.users.insert_one(new_user)
            logger.info(f"Created default user: {user_data['name']} ({user_data['role']})")
        else:
            logger.info(f"User already exists: {user_data['name']}")
    
    # Log total users
    user_count = await db.users.count_documents({})
    logger.info(f"Total users in database: {user_count}")

# Models
class UserCreate(BaseModel):
    email: EmailStr
    password: str
    name: str
    display_name: Optional[str] = None
    role: str = "worker"  # worker or admin
    watch_group: Optional[str] = None

class UserLogin(BaseModel):
    username: str  # Can be name or email
    password: str

class User(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    email: EmailStr
    name: str
    display_name: Optional[str] = None  # Visible display name, fallback to name if empty
    role: str
    photo_url: Optional[str] = None
    preferences: dict = Field(default_factory=dict)
    watch_group: Optional[str] = None
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    
    @property
    def visible_name(self) -> str:
        """Return display_name if set, otherwise name"""
        return self.display_name if self.display_name else self.name

class UserPreferences(BaseModel):
    notifications: bool = True
    theme: str = "light"

class PasswordChange(BaseModel):
    old_password: str
    new_password: str

class AdminPasswordReset(BaseModel):
    new_password: str

class ShiftRecord(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    user_id: str
    user_name: str
    clock_in: datetime
    clock_out: Optional[datetime] = None
    status: str = "active"  # active, completed

class ErrorRecord(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    user_id: str
    user_name: str
    description: str
    severity: str  # low, medium, high
    created_by_admin: str
    admin_name: str
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class ErrorCreate(BaseModel):
    user_id: str
    description: str
    severity: str

class Task(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    assigned_to: str
    assigned_to_name: str
    title: str
    description: str
    status: str = "pending"  # pending, in_progress, completed
    due_date: Optional[datetime] = None
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class TaskCreate(BaseModel):
    assigned_to: str
    title: str
    description: str
    due_date: Optional[datetime] = None

class TaskUpdate(BaseModel):
    status: str

class Message(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    from_admin_id: str
    from_admin_name: str
    content: str
    broadcast_time: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class MessageCreate(BaseModel):
    content: str

class ShiftSwap(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    requester_id: str
    requester_name: str
    target_id: str
    target_name: str
    shift_date: str  # Date only, e.g., "2025-12-25"
    shift_type: str = "M"  # M, E, N - default to Morning
    reason: str
    status: str = "pending_worker"  # pending_worker, approved_worker, rejected_worker, pending_admin, approved, rejected
    target_approval: Optional[bool] = None
    admin_notes: Optional[str] = None
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class ShiftSwapRequest(BaseModel):
    target_id: str
    shift_date: str  # Date only
    shift_type: str  # M, E, N
    reason: str

class ShiftSwapWorkerApproval(BaseModel):
    approved: bool  # True for approve, False for reject

class ShiftSwapApproval(BaseModel):
    status: str  # approved or rejected
    admin_notes: Optional[str] = None

class Performance(BaseModel):
    model_config = ConfigDict(extra="ignore")
    user_id: str
    user_name: str
    error_count: int
    achievement_count: int = 0  # Default to 0
    total_points: float = 100.0  # Default to 100
    grade: str  # A, B, C, D, F
    attendance_rate: float
    calculated_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    month: Optional[str] = None  # Format: YYYY-MM for monthly records
    is_annual: bool = False  # True for annual summary

# New models for additional features
class PrivateMessage(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    from_user_id: str  # Changed from from_admin_id to allow any user
    from_user_name: str  # Changed from from_admin_name
    to_user_id: str
    to_user_name: str
    content: str
    read: bool = False
    sent_time: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class PrivateMessageCreate(BaseModel):
    to_user_id: str
    content: str

class EmployeeBroadcast(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    from_employee_id: str
    from_employee_name: str
    content: str
    status: str = "pending"  # pending, approved, rejected
    admin_notes: Optional[str] = None
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    approved_at: Optional[datetime] = None

class EmployeeBroadcastCreate(BaseModel):
    content: str

class EmployeeBroadcastApproval(BaseModel):
    status: str  # approved or rejected
    admin_notes: Optional[str] = None

class Achievement(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    user_id: str
    user_name: str
    title: str
    description: str
    category: str  # excellence, safety, teamwork, innovation, etc.
    importance: str  # low, medium, high
    status: str = "pending"  # pending, approved, rejected
    admin_notes: Optional[str] = None
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    approved_at: Optional[datetime] = None

class AchievementCreate(BaseModel):
    title: str
    description: str
    category: str
    importance: str = "medium"

class AchievementApproval(BaseModel):
    status: str  # approved or rejected
    admin_notes: Optional[str] = None

class RoasterShift(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    user_id: str
    user_name: str
    shift_date: datetime
    start_time: str  # e.g., "09:00"
    end_time: str    # e.g., "17:00"
    shift_type: str  # morning, afternoon, night
    notes: Optional[str] = None

class RoasterShiftCreate(BaseModel):
    user_id: str
    shift_date: datetime
    start_time: str
    end_time: str
    shift_type: str
    notes: Optional[str] = None

# Roster Publication Models
class RosterPublication(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    month: int  # 1-12
    year: int
    published_by_user_id: str
    published_by_name: str
    published_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    status: str = "published"  # "published" or "unpublished"
    unpublished_reason: Optional[str] = None

class RosterPublishRequest(BaseModel):
    month: int
    year: int

class RosterUnpublishRequest(BaseModel):
    month: int
    year: int
    reason: Optional[str] = None

class AdminUserCreate(BaseModel):
    email: EmailStr
    password: str
    name: str
    display_name: Optional[str] = None
    phone: Optional[str] = None
    role: str = "worker"
    watch_group: Optional[str] = None  # A, B, C, D, E, F, or ADMIN

class DisplayNameUpdate(BaseModel):
    display_name: str

# Roster Grid Models
class RosterGridCell(BaseModel):
    user_id: str
    day: int  # 1-31
    value: str  # M, E, N, OFF, V, C (or "compensation" which maps to "C")
    
    def get_stored_value(self) -> str:
        """Convert API value to stored DB value"""
        return SHIFT_TYPE_TO_STORED.get(self.value, self.value)

class RosterGridData(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    year: int
    month: int  # 1-12
    user_id: str
    user_name: str
    watch_group: str  # A, B, C, D, E, F, ADMIN
    shifts: dict = Field(default_factory=dict)  # {"1": "M", "2": "OFF", ...}
    updated_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class RosterGridUpdate(BaseModel):
    year: int
    month: int
    cells: List[RosterGridCell]  # List of cells to update

class UserWatchGroupUpdate(BaseModel):
    watch_group: str  # A, B, C, D, E, F, ADMIN

class RosterGenerateRequest(BaseModel):
    year: int
    month: int
    watch: str  # A, B, C, D, E, F
    start_date: str  # YYYY-MM-DD format - cycle reference start date

class CompensationBalanceYear(BaseModel):
    """Annual compensation balance per user"""
    user_id: str
    year: int
    opening_base: int = 20  # Fixed base each year
    carry_in: int = 0  # Carried from previous year's remaining

class CompensationEntry(BaseModel):
    """Entry for compensation add/deduct history"""
    user_id: str
    year: int
    type: str  # "ADD" or "DEDUCT"
    days: int
    note: str

class CompensationDeductWithDates(BaseModel):
    """Deduct compensation with specific roster dates"""
    user_id: str
    year: int
    dates: List[str]  # List of "YYYY-MM-DD" strings
    note: str

# ============== REQUEST SYSTEM MODELS ==============
class RequestType(str, Enum):
    BROADCAST = "BROADCAST"
    SWAP = "SWAP"
    COMPENSATE = "COMPENSATE"
    TASK = "TASK"

class RequestStatus(str, Enum):
    PENDING_TARGET = "PENDING_TARGET"      # Swap: waiting for target worker
    PENDING_ADMIN = "PENDING_ADMIN"        # Waiting for admin approval
    PENDING_WORKER = "PENDING_WORKER"      # Task: waiting for worker to start
    PROCESSING = "PROCESSING"              # Task: worker started
    COMPLETED = "COMPLETED"                # Approved/finished
    REJECTED = "REJECTED"                  # Rejected by target/admin/worker
    CANCELED = "CANCELED"                  # Auto-canceled (e.g., task due date passed)
    DEACTIVATED = "DEACTIVATED"            # Admin deactivated (broadcast)

class RequestCreate(BaseModel):
    """Create a new request"""
    type: RequestType
    payload: dict  # Type-specific data
    primary_target_user_id: Optional[str] = None  # For swap/task

class RequestAction(BaseModel):
    """Action on a request (approve/reject/etc)"""
    action: str  # "approve", "reject", "edit_approve", "start", "complete", "deactivate"
    reason: Optional[str] = None  # For reject/deactivate
    edited_payload: Optional[dict] = None  # For edit_approve
    comment: Optional[str] = None  # For task start/complete

class ErrorUpdate(BaseModel):
    description: Optional[str] = None
    severity: Optional[str] = None

# Auth helpers
def verify_password(plain_password, hashed_password):
    return pwd_context.verify(plain_password, hashed_password)

def get_password_hash(password):
    return pwd_context.hash(password)

def create_access_token(data: dict):
    to_encode = data.copy()
    expire = datetime.now(timezone.utc) + timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)
    to_encode.update({"exp": expire})
    encoded_jwt = jwt.encode(to_encode, SECRET_KEY, algorithm=ALGORITHM)
    return encoded_jwt

async def get_current_user(credentials: HTTPAuthorizationCredentials = Depends(security)):
    try:
        token = credentials.credentials
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        user_id: str = payload.get("sub")
        if user_id is None:
            raise HTTPException(status_code=401, detail="Invalid token")
        
        user = await db.users.find_one({"id": user_id}, {"_id": 0})
        if user is None:
            raise HTTPException(status_code=401, detail="User not found")
        return User(**user)
    except JWTError:
        raise HTTPException(status_code=401, detail="Invalid token")

async def get_current_admin(current_user: User = Depends(get_current_user)):
    if current_user.role != "admin":
        raise HTTPException(status_code=403, detail="Admin access required")
    return current_user

# Auth routes
@api_router.post("/auth/register")
async def register(user: UserCreate):
    existing = await db.users.find_one({"email": user.email}, {"_id": 0})
    if existing:
        raise HTTPException(status_code=400, detail="Email already registered")
    
    user_obj = User(
        email=user.email,
        name=user.name,
        role=user.role
    )
    doc = user_obj.model_dump()
    doc['password_hash'] = get_password_hash(user.password)
    doc['created_at'] = doc['created_at'].isoformat()
    
    await db.users.insert_one(doc)
    
    token = create_access_token({"sub": user_obj.id, "role": user_obj.role})
    return {"token": token, "user": user_obj}

@api_router.post("/auth/login")
async def login(credentials: UserLogin):
    """Login endpoint with detailed logging"""
    logger.info(f"Login attempt for username: {credentials.username}")
    
    # Search by name (case-insensitive) or email
    user = await db.users.find_one(
        {"$or": [
            {"name": {"$regex": f"^{credentials.username}$", "$options": "i"}},
            {"email": credentials.username.lower()}
        ]}, 
        {"_id": 0}
    )
    
    if not user:
        logger.warning(f"Login failed - user not found: {credentials.username}")
        raise HTTPException(status_code=401, detail="User not found")
    
    if not verify_password(credentials.password, user['password_hash']):
        logger.warning(f"Login failed - wrong password for user: {credentials.username}")
        raise HTTPException(status_code=401, detail="Invalid password")
    
    user_obj = User(**user)
    token = create_access_token({"sub": user_obj.id, "role": user_obj.role})
    logger.info(f"Login successful for user: {credentials.username} (role: {user_obj.role})")
    return {"token": token, "user": user_obj}

# User routes
@api_router.get("/users/me", response_model=User)
async def get_me(current_user: User = Depends(get_current_user)):
    return current_user

@api_router.put("/users/preferences")
async def update_preferences(prefs: UserPreferences, current_user: User = Depends(get_current_user)):
    await db.users.update_one(
        {"id": current_user.id},
        {"$set": {"preferences": prefs.model_dump()}}
    )
    return {"message": "Preferences updated"}

@api_router.put("/users/display-name")
async def update_display_name(data: DisplayNameUpdate, current_user: User = Depends(get_current_user)):
    """Update user's display name"""
    await db.users.update_one(
        {"id": current_user.id},
        {"$set": {"display_name": data.display_name}}
    )
    return {"message": "Display name updated", "display_name": data.display_name}

@api_router.get("/users/me")
async def get_current_user_full(current_user: User = Depends(get_current_user)):
    """Get current user's full profile including display_name"""
    user = await db.users.find_one({"id": current_user.id}, {"_id": 0, "password_hash": 0})
    if user:
        if isinstance(user.get('created_at'), str):
            user['created_at'] = datetime.fromisoformat(user['created_at'])
    return user

@api_router.put("/users/change-password")
async def change_password(password_data: PasswordChange, current_user: User = Depends(get_current_user)):
    # Get user with password
    user = await db.users.find_one({"id": current_user.id}, {"_id": 0})
    if not user or not verify_password(password_data.old_password, user['password_hash']):
        raise HTTPException(status_code=400, detail="Current password is incorrect")
    
    new_hash = get_password_hash(password_data.new_password)
    await db.users.update_one(
        {"id": current_user.id},
        {"$set": {"password_hash": new_hash}}
    )
    return {"message": "Password changed successfully"}

@api_router.put("/users/{user_id}/photo")
async def update_photo(user_id: str, photo_url: str, current_user: User = Depends(get_current_user)):
    # Users can only update their own photo, or admin can update any
    if current_user.role != "admin" and current_user.id != user_id:
        raise HTTPException(status_code=403, detail="Access denied")
    
    await db.users.update_one(
        {"id": user_id},
        {"$set": {"photo_url": photo_url}}
    )
    return {"message": "Photo updated"}

@api_router.get("/users", response_model=List[User])
async def get_all_users(current_admin: User = Depends(get_current_admin)):
    users = await db.users.find({}, {"_id": 0, "password_hash": 0}).to_list(1000)
    for user in users:
        if isinstance(user.get('created_at'), str):
            user['created_at'] = datetime.fromisoformat(user['created_at'])
    return users

@api_router.get("/users/workers", response_model=List[User])
async def get_all_workers(current_user: User = Depends(get_current_user)):
    """Get all workers - accessible by any authenticated user for shift swaps"""
    users = await db.users.find({"role": "worker"}, {"_id": 0, "password_hash": 0}).to_list(1000)
    for user in users:
        if isinstance(user.get('created_at'), str):
            user['created_at'] = datetime.fromisoformat(user['created_at'])
    return users

@api_router.get("/users/all", response_model=List[User])
async def get_all_users_for_messaging(current_user: User = Depends(get_current_user)):
    """Get all users (admins and workers) - accessible by any authenticated user for private messaging"""
    users = await db.users.find({}, {"_id": 0, "password_hash": 0}).to_list(1000)
    for user in users:
        if isinstance(user.get('created_at'), str):
            user['created_at'] = datetime.fromisoformat(user['created_at'])
    return users

@api_router.delete("/users/{user_id}")
async def delete_user(user_id: str, current_admin: User = Depends(get_current_admin)):
    await db.users.delete_one({"id": user_id})
    return {"message": "User deleted"}

@api_router.put("/users/{user_id}/reset-password")
async def admin_reset_password(user_id: str, password_data: AdminPasswordReset, current_admin: User = Depends(get_current_admin)):
    new_hash = get_password_hash(password_data.new_password)
    await db.users.update_one(
        {"id": user_id},
        {"$set": {"password_hash": new_hash}}
    )
    return {"message": "Password reset successfully"}

# Shift routes
@api_router.post("/shifts/clock-in", response_model=ShiftRecord)
async def clock_in(current_user: User = Depends(get_current_user)):
    # Check if already clocked in
    active_shift = await db.shifts.find_one({"user_id": current_user.id, "status": "active"}, {"_id": 0})
    if active_shift:
        raise HTTPException(status_code=400, detail="Already clocked in")
    
    shift = ShiftRecord(
        user_id=current_user.id,
        user_name=current_user.name,
        clock_in=datetime.now(timezone.utc)
    )
    doc = shift.model_dump()
    doc['clock_in'] = doc['clock_in'].isoformat()
    
    await db.shifts.insert_one(doc)
    return shift

@api_router.post("/shifts/clock-out", response_model=ShiftRecord)
async def clock_out(current_user: User = Depends(get_current_user)):
    active_shift = await db.shifts.find_one({"user_id": current_user.id, "status": "active"}, {"_id": 0})
    if not active_shift:
        raise HTTPException(status_code=400, detail="No active shift found")
    
    now = datetime.now(timezone.utc)
    await db.shifts.update_one(
        {"id": active_shift['id']},
        {"$set": {"clock_out": now.isoformat(), "status": "completed"}}
    )
    
    active_shift['clock_out'] = now
    active_shift['status'] = "completed"
    if isinstance(active_shift.get('clock_in'), str):
        active_shift['clock_in'] = datetime.fromisoformat(active_shift['clock_in'])
    
    return ShiftRecord(**active_shift)

@api_router.get("/shifts/my-shifts", response_model=List[ShiftRecord])
async def get_my_shifts(current_user: User = Depends(get_current_user)):
    shifts = await db.shifts.find({"user_id": current_user.id}, {"_id": 0}).sort("clock_in", -1).to_list(100)
    for shift in shifts:
        if isinstance(shift.get('clock_in'), str):
            shift['clock_in'] = datetime.fromisoformat(shift['clock_in'])
        if shift.get('clock_out') and isinstance(shift['clock_out'], str):
            shift['clock_out'] = datetime.fromisoformat(shift['clock_out'])
    return shifts

@api_router.get("/shifts/active")
async def get_active_shift(current_user: User = Depends(get_current_user)):
    shift = await db.shifts.find_one({"user_id": current_user.id, "status": "active"}, {"_id": 0})
    if not shift:
        return None
    if isinstance(shift.get('clock_in'), str):
        shift['clock_in'] = datetime.fromisoformat(shift['clock_in'])
    return ShiftRecord(**shift)

@api_router.get("/shifts/all", response_model=List[ShiftRecord])
async def get_all_shifts(current_admin: User = Depends(get_current_admin)):
    shifts = await db.shifts.find({}, {"_id": 0}).sort("clock_in", -1).to_list(1000)
    for shift in shifts:
        if isinstance(shift.get('clock_in'), str):
            shift['clock_in'] = datetime.fromisoformat(shift['clock_in'])
        if shift.get('clock_out') and isinstance(shift['clock_out'], str):
            shift['clock_out'] = datetime.fromisoformat(shift['clock_out'])
    return shifts


# Helper function to get current shift type based on Muscat time
def get_current_shift_type_muscat():
    """
    Determine current shift type based on Muscat time (GMT+4):
    - Morning (M): 07:00 - 15:00
    - Evening (E): 15:00 - 23:00
    - Night (N): 23:00 - 07:00
    """
    # Muscat is UTC+4
    muscat_offset = timedelta(hours=4)
    utc_now = datetime.now(timezone.utc)
    muscat_now = utc_now + muscat_offset
    current_hour = muscat_now.hour
    
    if 7 <= current_hour < 15:
        return "M", muscat_now.strftime("%Y-%m-%d")
    elif 15 <= current_hour < 23:
        return "E", muscat_now.strftime("%Y-%m-%d")
    else:
        # Night shift spans midnight
        # If after midnight (0-6), shift belongs to previous day's roster
        if current_hour < 7:
            # Get yesterday's date for the roster
            yesterday = muscat_now - timedelta(days=1)
            return "N", yesterday.strftime("%Y-%m-%d")
        else:
            # 23:00 onwards, use today's date
            return "N", muscat_now.strftime("%Y-%m-%d")

@api_router.get("/shifts/on-duty")
async def get_on_duty_workers(current_user: User = Depends(get_current_user)):
    """
    Get list of employees currently on duty based on their roster and Muscat time.
    Returns shift type and list of on-duty employee names.
    Excludes admin users from the active shift list.
    """
    shift_type, roster_date = get_current_shift_type_muscat()
    
    # Parse the date to get year, month, day
    date_parts = roster_date.split("-")
    year = int(date_parts[0])
    month = int(date_parts[1])
    day = str(int(date_parts[2]))  # Remove leading zeros for dict key
    
    # Query roster_grid for users with matching shift on this date
    roster_entries = await db.roster_grid.find(
        {"year": year, "month": month},
        {"_id": 0}
    ).to_list(1000)
    
    # Get all users to check roles and get display_name
    all_users = await db.users.find({}, {"_id": 0, "id": 1, "role": 1, "name": 1, "display_name": 1}).to_list(1000)
    user_info_map = {u["id"]: u for u in all_users}
    
    on_duty_workers = []
    for entry in roster_entries:
        shifts = entry.get("shifts", {})
        user_shift = shifts.get(day, "")
        user_id = entry.get("user_id")
        
        # Check if user's shift matches current shift type
        if user_shift == shift_type:
            user_info = user_info_map.get(user_id, {})
            # Exclude admin users from active shift list
            if user_info.get("role") == "admin":
                continue
            
            # Use display_name if available, otherwise fallback to name
            display_name = user_info.get("display_name") or entry.get("user_name")
            
            on_duty_workers.append({
                "user_id": user_id,
                "user_name": entry.get("user_name"),  # Keep username for reference
                "display_name": display_name,
                "watch_group": entry.get("watch_group", "")
            })
    
    # Get Muscat time for display
    muscat_offset = timedelta(hours=4)
    utc_now = datetime.now(timezone.utc)
    muscat_now = utc_now + muscat_offset
    
    return {
        "shift_type": shift_type,
        "shift_name": {"M": "Morning", "E": "Evening", "N": "Night"}.get(shift_type, shift_type),
        "roster_date": roster_date,
        "muscat_time": muscat_now.strftime("%H:%M"),
        "on_duty_count": len(on_duty_workers),
        "workers": on_duty_workers
    }

@api_router.get("/performance/ranking")
async def get_performance_ranking(current_user: User = Depends(get_current_user)):
    """
    Get performance ranking of all workers for the current month.
    """
    current_month = datetime.now(timezone.utc).strftime('%Y-%m')
    perfs = await db.performance.find(
        {"month": current_month, "is_annual": False},
        {"_id": 0}
    ).to_list(1000)
    
    # Sort by total_points (highest first)
    sorted_perfs = sorted(perfs, key=lambda x: x.get('total_points', 0), reverse=True)
    
    # Add rank to each performance
    ranked_perfs = []
    for i, perf in enumerate(sorted_perfs):
        ranked_perfs.append({
            "rank": i + 1,
            "user_id": perf.get("user_id"),
            "user_name": perf.get("user_name"),
            "grade": perf.get("grade", "N/A"),
            "total_points": perf.get("total_points", 0),
            "error_count": perf.get("error_count", 0),
            "achievement_count": perf.get("achievement_count", 0)
        })
    
    return {
        "month": current_month,
        "rankings": ranked_perfs
    }


# Time endpoints
@api_router.get("/time/current")
async def get_current_time():
    """
    Get current time in both Muscat (GMT+4) and UTC.
    """
    utc_now = datetime.now(timezone.utc)
    muscat_offset = timedelta(hours=4)
    muscat_now = utc_now + muscat_offset
    
    return {
        "utc": {
            "date": utc_now.strftime("%Y-%m-%d"),
            "time": utc_now.strftime("%H:%M:%S"),
            "datetime": utc_now.isoformat()
        },
        "muscat": {
            "date": muscat_now.strftime("%Y-%m-%d"),
            "time": muscat_now.strftime("%H:%M:%S"),
            "datetime": muscat_now.isoformat()
        }
    }


# Logs access helper - determines if user can add logs based on shift window
def get_logs_access_for_user(user_id: str, user_name: str, roster_entries: list, user_role: str = "worker"):
    """
    Determine if a user can add logs based on their roster shift and current Muscat time.
    Log windows (1hr before to 1hr after shift):
    - Morning: 06:00 - 16:00 Muscat
    - Evening: 14:00 - 00:00 Muscat
    - Night: 22:00 - 08:00 Muscat (crosses midnight)
    
    Only employees (not admins) with M/E/N roster assignments can add logs.
    """
    # Admins can always add
    if user_role == "admin":
        return {
            "can_add_logs": True,
            "current_shift": None,
            "today_shift": None,
            "yesterday_shift": None,
            "is_admin": True
        }
    
    muscat_offset = timedelta(hours=4)
    utc_now = datetime.now(timezone.utc)
    muscat_now = utc_now + muscat_offset
    current_hour = muscat_now.hour
    current_date = muscat_now.strftime("%Y-%m-%d")
    yesterday = (muscat_now - timedelta(days=1)).strftime("%Y-%m-%d")
    
    # Parse dates
    current_parts = current_date.split("-")
    current_year = int(current_parts[0])
    current_month = int(current_parts[1])
    current_day = str(int(current_parts[2]))
    
    yesterday_parts = yesterday.split("-")
    yesterday_year = int(yesterday_parts[0])
    yesterday_month = int(yesterday_parts[1])
    yesterday_day = str(int(yesterday_parts[2]))
    
    # Get user's shift for today and yesterday
    today_shift = None
    yesterday_shift = None
    
    for entry in roster_entries:
        if entry.get("user_id") == user_id:
            if entry.get("year") == current_year and entry.get("month") == current_month:
                shifts = entry.get("shifts", {})
                today_shift = shifts.get(current_day, "")
            if entry.get("year") == yesterday_year and entry.get("month") == yesterday_month:
                shifts = entry.get("shifts", {})
                yesterday_shift = shifts.get(yesterday_day, "")
    
    # Determine access based on shift and time window
    can_add = False
    current_shift = None
    
    # Morning shift window: 06:00 - 16:00
    if 6 <= current_hour < 16:
        if today_shift == "M":
            can_add = True
            current_shift = "M"
    
    # Evening shift window: 14:00 - 00:00
    if 14 <= current_hour < 24:
        if today_shift == "E":
            can_add = True
            current_shift = "E"
    
    # Night shift window: 22:00 - 08:00 (crosses midnight)
    if current_hour >= 22:
        # Check today's N shift
        if today_shift == "N":
            can_add = True
            current_shift = "N"
    elif current_hour < 8:
        # Check yesterday's N shift (night shift continues into today)
        if yesterday_shift == "N":
            can_add = True
            current_shift = "N"
    
    return {
        "can_add_logs": can_add,
        "current_shift": current_shift,
        "today_shift": today_shift,
        "yesterday_shift": yesterday_shift,
        "is_admin": False
    }


@api_router.get("/notebook/access")
async def check_logs_access(current_user: User = Depends(get_current_user)):
    """
    Check if current user can add logs based on their shift and time window.
    Admins always have access.
    """
    # Get user's display_name
    user_data = await db.users.find_one({"id": current_user.id}, {"_id": 0, "display_name": 1})
    display_name = user_data.get("display_name") if user_data else None
    visible_name = display_name or current_user.name
    
    if current_user.role == "admin":
        return {
            "can_add_logs": True,
            "is_admin": True,
            "current_shift": None,
            "user_name": current_user.name,
            "display_name": visible_name,
            "message": "Admin has full access"
        }
    
    # Get all roster entries for current and previous month
    now = datetime.now(timezone.utc) + timedelta(hours=4)
    year = now.year
    month = now.month
    
    roster_entries = await db.roster_grid.find(
        {"$or": [
            {"year": year, "month": month},
            {"year": year if month > 1 else year - 1, "month": month - 1 if month > 1 else 12}
        ]},
        {"_id": 0}
    ).to_list(1000)
    
    access = get_logs_access_for_user(current_user.id, current_user.name, roster_entries, current_user.role)
    
    return {
        **access,
        "user_name": current_user.name,
        "display_name": visible_name,
        "message": "Access granted for current shift window" if access["can_add_logs"] else "Outside your shift log window"
    }


# Logs models (renamed from Notebook)
class LogCreate(BaseModel):
    title: Optional[str] = None
    body: str
    color_theme: Optional[str] = "default"
    parent_record_id: Optional[str] = None  # Links to a default shift record


class ShiftLogRecord(BaseModel):
    """Default shift log record - auto-generated for each shift"""
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    user_id: str
    user_name: str  # username for internal reference
    display_name: str  # visible name
    shift_type: str  # M, E, or N
    shift_date: str  # Muscat date
    utc_time: str  # UTC timestamp when record was created
    record_type: str = "shift_record"  # "shift_record" or "user_note"
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))


class Note(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    user_id: str
    user_name: str  # username for internal reference
    display_name: str  # visible name
    username: str  # login username
    shift_code: Optional[str] = None
    title: Optional[str] = None
    body: str
    color_theme: str = "default"
    attachment_url: Optional[str] = None
    attachment_name: Optional[str] = None
    note_date: str  # Muscat date
    utc_time: str  # UTC ISO timestamp
    parent_record_id: Optional[str] = None  # Links to shift record
    record_type: str = "user_note"  # "shift_record" or "user_note"
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))


@api_router.post("/notebook/notes")
async def create_log_entry(
    note_data: LogCreate,
    current_user: User = Depends(get_current_user)
):
    """
    Create a new log entry. Only users in their shift window or admins can add logs.
    """
    # Get user's display_name
    user_data = await db.users.find_one({"id": current_user.id}, {"_id": 0, "display_name": 1})
    display_name = user_data.get("display_name") if user_data else None
    visible_name = display_name or current_user.name
    
    # Check access
    is_admin = current_user.role == "admin"
    
    if not is_admin:
        # Get roster entries to check access
        now = datetime.now(timezone.utc) + timedelta(hours=4)
        year = now.year
        month = now.month
        
        roster_entries = await db.roster_grid.find(
            {"$or": [
                {"year": year, "month": month},
                {"year": year if month > 1 else year - 1, "month": month - 1 if month > 1 else 12}
            ]},
            {"_id": 0}
        ).to_list(1000)
        
        access = get_logs_access_for_user(current_user.id, current_user.name, roster_entries, current_user.role)
        
        if not access["can_add_logs"]:
            raise HTTPException(
                status_code=403, 
                detail="You can only add logs during your shift window (1hr before to 1hr after)"
            )
        shift_code = access["current_shift"]
    else:
        shift_code = "ADMIN"
    
    # Get current times
    utc_now = datetime.now(timezone.utc)
    muscat_now = utc_now + timedelta(hours=4)
    
    note = Note(
        user_id=current_user.id,
        user_name=current_user.name,
        display_name=visible_name,
        username=current_user.email.split("@")[0] if "@" in current_user.email else current_user.email,
        shift_code=shift_code,
        title=note_data.title,
        body=note_data.body,
        color_theme=note_data.color_theme or "default",
        note_date=muscat_now.strftime("%Y-%m-%d"),
        utc_time=utc_now.isoformat(),
        parent_record_id=note_data.parent_record_id,
        record_type="user_note"
    )
    
    doc = note.model_dump()
    doc['created_at'] = doc['created_at'].isoformat()
    
    await db.notebook_notes.insert_one(doc)
    
    # Remove MongoDB's _id before returning
    doc.pop('_id', None)
    
    return {
        "id": note.id,
        "message": "Log entry created successfully",
        "note": doc
    }


@api_router.post("/notebook/notes/{note_id}/attachment")
async def upload_note_attachment(
    note_id: str,
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_user)
):
    """
    Upload an attachment to an existing note.
    """
    # Find the note
    note = await db.notebook_notes.find_one({"id": note_id}, {"_id": 0})
    if not note:
        raise HTTPException(status_code=404, detail="Note not found")
    
    # Check ownership (only note creator or admin can add attachments)
    if note["user_id"] != current_user.id and current_user.role != "admin":
        raise HTTPException(status_code=403, detail="Access denied")
    
    # Save the file
    upload_dir = Path("uploads/notebook")
    upload_dir.mkdir(parents=True, exist_ok=True)
    
    file_ext = Path(file.filename).suffix
    file_name = f"{note_id}_{uuid.uuid4()}{file_ext}"
    file_path = upload_dir / file_name
    
    with open(file_path, "wb") as buffer:
        shutil.copyfileobj(file.file, buffer)
    
    # Update the note with attachment info
    await db.notebook_notes.update_one(
        {"id": note_id},
        {"$set": {
            "attachment_url": f"/api/notebook/attachments/{file_name}",
            "attachment_name": file.filename
        }}
    )
    
    return {
        "message": "Attachment uploaded successfully",
        "attachment_url": f"/api/notebook/attachments/{file_name}",
        "attachment_name": file.filename
    }


@api_router.get("/notebook/attachments/{filename}")
async def get_note_attachment(filename: str, current_user: User = Depends(get_current_user)):
    """
    Retrieve a note attachment.
    """
    file_path = Path("uploads/notebook") / filename
    if not file_path.exists():
        raise HTTPException(status_code=404, detail="Attachment not found")
    
    return FileResponse(file_path)


@api_router.get("/notebook/notes")
async def get_notes(
    limit: int = 50,
    skip: int = 0,
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
    current_user: User = Depends(get_current_user)
):
    """
    Get notebook notes. Everyone can view notes.
    """
    query = {}
    
    if date_from:
        query["note_date"] = {"$gte": date_from}
    if date_to:
        if "note_date" in query:
            query["note_date"]["$lte"] = date_to
        else:
            query["note_date"] = {"$lte": date_to}
    
    notes = await db.notebook_notes.find(query, {"_id": 0}).sort("created_at", -1).skip(skip).limit(limit).to_list(limit)
    total = await db.notebook_notes.count_documents(query)
    
    # Parse dates
    for note in notes:
        if isinstance(note.get('created_at'), str):
            note['created_at'] = datetime.fromisoformat(note['created_at'])
    
    return {
        "notes": notes,
        "total": total,
        "limit": limit,
        "skip": skip
    }


@api_router.get("/notebook/notes/today")
async def get_today_logs(current_user: User = Depends(get_current_user)):
    """
    Get today's logs (Muscat date) including default shift records for active employees.
    Returns shift records with nested user notes.
    """
    muscat_now = datetime.now(timezone.utc) + timedelta(hours=4)
    utc_now = datetime.now(timezone.utc)
    today = muscat_now.strftime("%Y-%m-%d")
    
    # Get current shift info
    shift_type, roster_date = get_current_shift_type_muscat()
    
    # Parse date for roster lookup
    date_parts = roster_date.split("-")
    year = int(date_parts[0])
    month = int(date_parts[1])
    day = str(int(date_parts[2]))
    
    # Get roster entries for today
    roster_entries = await db.roster_grid.find(
        {"year": year, "month": month},
        {"_id": 0}
    ).to_list(1000)
    
    # Get all users (to check role and get display_name)
    all_users = await db.users.find({}, {"_id": 0, "id": 1, "role": 1, "name": 1, "display_name": 1}).to_list(1000)
    user_info_map = {u["id"]: u for u in all_users}
    
    # Build default shift records for employees on active shift
    shift_records = []
    for entry in roster_entries:
        shifts = entry.get("shifts", {})
        user_shift = shifts.get(day, "")
        user_id = entry.get("user_id")
        
        # Only include employees (not admins) with M, E, or N shifts
        if user_shift in ["M", "E", "N"]:
            user_info = user_info_map.get(user_id, {})
            if user_info.get("role") == "admin":
                continue
            
            display_name = user_info.get("display_name") or entry.get("user_name")
            
            shift_records.append({
                "id": f"shift_{user_id}_{roster_date}_{user_shift}",
                "user_id": user_id,
                "user_name": entry.get("user_name"),
                "display_name": display_name,
                "shift_type": user_shift,
                "shift_date": roster_date,
                "utc_time": utc_now.isoformat(),
                "record_type": "shift_record",
                "watch_group": entry.get("watch_group", ""),
                "child_notes": []  # Will be populated with user notes
            })
    
    # Get user notes for today
    notes = await db.notebook_notes.find(
        {"note_date": today},
        {"_id": 0}
    ).sort("created_at", -1).to_list(100)
    
    for note in notes:
        if isinstance(note.get('created_at'), str):
            note['created_at'] = datetime.fromisoformat(note['created_at'])
    
    # Group notes by user and attach to shift records
    user_notes_map = {}
    for note in notes:
        uid = note.get("user_id")
        if uid not in user_notes_map:
            user_notes_map[uid] = []
        user_notes_map[uid].append(note)
    
    # Attach notes to shift records
    for record in shift_records:
        record["child_notes"] = user_notes_map.get(record["user_id"], [])
    
    # Also include admin notes as separate entries (not tied to shift records)
    admin_notes = [n for n in notes if n.get("shift_code") == "ADMIN"]
    
    return {
        "date": today,
        "current_shift": shift_type,
        "shift_name": {"M": "Morning", "E": "Evening", "N": "Night"}.get(shift_type, shift_type),
        "shift_records": shift_records,
        "admin_notes": admin_notes,
        "total_records": len(shift_records),
        "total_notes": len(notes)
    }


@api_router.delete("/notebook/notes/{note_id}")
async def delete_note(note_id: str, current_admin: User = Depends(get_current_admin)):
    """
    Delete a note (admin only).
    """
    note = await db.notebook_notes.find_one({"id": note_id}, {"_id": 0})
    if not note:
        raise HTTPException(status_code=404, detail="Note not found")
    
    # Delete attachment if exists
    if note.get("attachment_url"):
        filename = note["attachment_url"].split("/")[-1]
        file_path = Path("uploads/notebook") / filename
        if file_path.exists():
            file_path.unlink()
    
    await db.notebook_notes.delete_one({"id": note_id})
    return {"message": "Note deleted successfully"}


@api_router.get("/logs/history")
async def get_logs_history(
    year: int = None,
    current_user: User = Depends(get_current_user)
):
    """
    Get roster-driven logs history grouped by date and shift.
    Auto-generates records from roster for ALL employees, with optional nested notes.
    Only shows CURRENT and PAST dates - no future dates.
    """
    # Get current date in Muscat timezone
    muscat_now = datetime.now(timezone.utc) + timedelta(hours=4)
    today_str = muscat_now.strftime("%Y-%m-%d")
    
    # Default to current year if not specified
    if year is None:
        year = muscat_now.year
    
    # Get all roster data for the year
    roster_data = await db.roster_grid.find(
        {"year": year},
        {"_id": 0}
    ).to_list(1000)
    
    # Get all users (exclude admins)
    all_users = await db.users.find(
        {"role": {"$ne": "admin"}},
        {"_id": 0, "id": 1, "name": 1, "display_name": 1, "watch_group": 1}
    ).to_list(1000)
    user_map = {u["id"]: u for u in all_users}
    
    # Build a map of user_id -> roster entry
    roster_map = {}
    for entry in roster_data:
        roster_map[entry["user_id"]] = entry
    
    # Get all notes for the year
    notes = await db.notebook_notes.find(
        {"note_date": {"$regex": f"^{year}"}},
        {"_id": 0}
    ).to_list(10000)
    
    # Group notes by date, shift, and user_id
    notes_map = {}  # key: "date_shift_user_id"
    for note in notes:
        key = f"{note['note_date']}_{note.get('shift_code', '')}_{note['user_id']}"
        if key not in notes_map:
            notes_map[key] = []
        notes_map[key].append(note)
    
    # Build history structure: date -> shift -> employees
    history = {}
    
    # Get all months in the year that have roster data
    months_in_year = set()
    for entry in roster_data:
        months_in_year.add(entry["month"])
    
    # Process each month
    for month in sorted(months_in_year, reverse=True):
        # Get days in month
        import calendar
        days_in_month = calendar.monthrange(year, month)[1]
        
        for day in range(days_in_month, 0, -1):
            date_str = f"{year}-{month:02d}-{day:02d}"
            
            # SKIP FUTURE DATES - only show current and past
            if date_str > today_str:
                continue
            
            # Check each shift type
            for shift_type in ["M", "E", "N"]:
                shift_employees = []
                
                for user_id, user_info in user_map.items():
                    roster_entry = roster_map.get(user_id)
                    if not roster_entry:
                        continue
                    
                    shifts = roster_entry.get("shifts", {})
                    day_shift = shifts.get(str(day), "")
                    
                    # Only include if employee is assigned to this shift
                    if day_shift == shift_type:
                        # Get notes for this employee/date/shift
                        notes_key = f"{date_str}_{shift_type}_{user_id}"
                        employee_notes = notes_map.get(notes_key, [])
                        
                        shift_employees.append({
                            "user_id": user_id,
                            "username": user_info.get("name", ""),
                            "display_name": user_info.get("display_name") or user_info.get("name", ""),
                            "watch_group": user_info.get("watch_group", ""),
                            "notes": employee_notes
                        })
                
                # Only add to history if there are employees for this shift
                if shift_employees:
                    if date_str not in history:
                        history[date_str] = {}
                    
                    history[date_str][shift_type] = {
                        "shift_type": shift_type,
                        "shift_name": {"M": "Morning", "E": "Evening", "N": "Night"}[shift_type],
                        "utc_window": {"M": "11:00 - 19:00", "E": "19:00 - 03:00", "N": "03:00 - 11:00"}[shift_type],
                        "employees": shift_employees
                    }
    
    # Convert to sorted list (newest first)
    result = []
    for date_str in sorted(history.keys(), reverse=True):
        date_entry = {
            "date": date_str,
            "shifts": []
        }
        # Order shifts: M, E, N
        for shift_type in ["M", "E", "N"]:
            if shift_type in history[date_str]:
                date_entry["shifts"].append(history[date_str][shift_type])
        
        if date_entry["shifts"]:  # Only add if there are shifts
            result.append(date_entry)
    
    return {
        "year": year,
        "total_dates": len(result),
        "history": result
    }


@api_router.get("/logs/years")
async def get_logs_years(current_user: User = Depends(get_current_user)):
    """
    Get available years for logs history from roster data.
    """
    # Get distinct years from roster_grid
    pipeline = [
        {"$group": {"_id": "$year"}},
        {"$sort": {"_id": -1}}
    ]
    years_data = await db.roster_grid.aggregate(pipeline).to_list(100)
    years = [item["_id"] for item in years_data if item["_id"]]
    
    # If no years, return current year
    if not years:
        muscat_now = datetime.now(timezone.utc) + timedelta(hours=4)
        years = [muscat_now.year]
    
    return {"years": years}


@api_router.get("/logs/export")
async def export_logs_history(
    start_date: str,
    end_date: str,
    current_admin: User = Depends(get_current_admin)
):
    """
    Export logs history as a Word document using the admin template structure.
    Includes ALL data visible in history: date, shift, UTC time, employee names, notes with timestamps, attachments.
    Excludes future dates even if selected.
    """
    from docx import Document
    from docx.shared import Pt, Inches, Cm
    from docx.enum.text import WD_ALIGN_PARAGRAPH
    from docx.enum.table import WD_TABLE_ALIGNMENT
    from docx.oxml.ns import nsdecls
    from docx.oxml import parse_xml
    import io
    
    # Get the active template
    template = await db.admin_templates.find_one({"is_active": True}, {"_id": 0})
    
    # Parse dates
    try:
        start = datetime.strptime(start_date, "%Y-%m-%d")
        end = datetime.strptime(end_date, "%Y-%m-%d")
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid date format. Use YYYY-MM-DD")
    
    if start > end:
        raise HTTPException(status_code=400, detail="Start date must be before end date")
    
    # Get current date - exclude future dates (naive datetime for comparison)
    muscat_now = datetime.now(timezone.utc) + timedelta(hours=4)
    today = datetime(muscat_now.year, muscat_now.month, muscat_now.day)
    
    # Clamp end date to today if it's in the future
    if end > today:
        end = today
    
    # If start is in the future, return empty document
    if start > today:
        raise HTTPException(status_code=400, detail="Cannot export future dates")
    
    # Create new document (we'll use template structure but build fresh)
    doc = Document()
    
    # Get all users (exclude admins)
    all_users = await db.users.find(
        {"role": {"$ne": "admin"}},
        {"_id": 0, "id": 1, "name": 1, "display_name": 1, "watch_group": 1}
    ).to_list(1000)
    user_map = {u["id"]: u for u in all_users}
    
    # Get roster data for the date range
    years = set()
    current = start
    while current <= end:
        years.add(current.year)
        current += timedelta(days=32)
        current = current.replace(day=1)
    
    roster_data = await db.roster_grid.find(
        {"year": {"$in": list(years)}},
        {"_id": 0}
    ).to_list(1000)
    
    # Build roster map with (user_id, year, month) key
    roster_map = {}
    for entry in roster_data:
        key = (entry["user_id"], entry["year"], entry["month"])
        roster_map[key] = entry
    
    # Get all notes for the date range
    notes = await db.notebook_notes.find(
        {"note_date": {"$gte": start_date, "$lte": end.strftime("%Y-%m-%d")}},
        {"_id": 0}
    ).to_list(10000)
    
    # Group notes by date, shift, and user_id
    notes_map = {}
    for note in notes:
        key = f"{note['note_date']}_{note.get('shift_code', '')}_{note['user_id']}"
        if key not in notes_map:
            notes_map[key] = []
        notes_map[key].append(note)
    
    # UTC time windows matching template format
    UTC_WINDOWS = {
        "M": "03:00 to 11:00",
        "E": "11:00 to 19:00",
        "N": "19:00 to 03:00"
    }
    
    # Generate content for each date in range (newest first)
    current = end
    while current >= start:
        date_str = current.strftime("%Y-%m-%d")
        date_display = current.strftime("%d/%m/%Y")
        year = current.year
        month = current.month
        day = current.day
        
        # Collect shifts with employees for this date
        date_shifts = []
        
        for shift_type in ["M", "E", "N"]:
            shift_employees = []
            
            for user_id, user_info in user_map.items():
                roster_key = (user_id, year, month)
                roster_entry = roster_map.get(roster_key)
                if not roster_entry:
                    continue
                
                shifts = roster_entry.get("shifts", {})
                day_shift = shifts.get(str(day), "")
                
                if day_shift == shift_type:
                    notes_key = f"{date_str}_{shift_type}_{user_id}"
                    employee_notes = notes_map.get(notes_key, [])
                    
                    shift_employees.append({
                        "username": user_info.get("name", ""),
                        "display_name": user_info.get("display_name") or user_info.get("name", ""),
                        "notes": employee_notes
                    })
            
            if shift_employees:
                date_shifts.append({
                    "shift_type": shift_type,
                    "shift_name": {"M": "MORNING", "E": "EVENING", "N": "NIGHT"}[shift_type],
                    "utc_window": UTC_WINDOWS[shift_type],
                    "employees": shift_employees
                })
        
        # Only add content if there are shifts for this date
        if date_shifts:
            # Add DATE header
            date_header = doc.add_paragraph()
            date_header.add_run(f"DATE: {date_display}").bold = True
            date_header.add_run("\n")
            
            # Process each shift
            for shift_data in date_shifts:
                # Shift section header
                shift_header = doc.add_paragraph()
                shift_run = shift_header.add_run(f"{shift_data['shift_name']} {shift_data['utc_window']}")
                shift_run.bold = True
                shift_run.font.size = Pt(12)
                
                # Create table for employees
                # Columns: OFFICERS NAME | SIGN | Display Name | Username
                table = doc.add_table(rows=1, cols=4)
                table.style = 'Table Grid'
                
                # Header row
                header_cells = table.rows[0].cells
                header_cells[0].text = "OFFICERS NAME"
                header_cells[1].text = "SIGN"
                header_cells[2].text = "Display Name"
                header_cells[3].text = "Username"
                
                # Make header bold
                for cell in header_cells:
                    for paragraph in cell.paragraphs:
                        for run in paragraph.runs:
                            run.bold = True
                
                # Add employee rows
                for emp in shift_data["employees"]:
                    row = table.add_row()
                    row.cells[0].text = emp["display_name"]
                    row.cells[1].text = ""  # Sign field (empty for export)
                    row.cells[2].text = emp["display_name"]
                    row.cells[3].text = emp["username"]
                    
                    # If employee has notes, add them as nested content below
                    if emp["notes"]:
                        for note in emp["notes"]:
                            note_row = table.add_row()
                            # Merge cells for note content
                            note_cell = note_row.cells[0]
                            note_row.cells[0].merge(note_row.cells[3])
                            
                            # Build note text with all details
                            note_text = "    📝 NOTE: "
                            if note.get("title"):
                                note_text += f"{note['title']}: "
                            note_text += note.get("body", "")
                            
                            # Add timestamp
                            created_at = note.get("created_at", "")
                            if created_at:
                                if isinstance(created_at, str):
                                    try:
                                        dt = datetime.fromisoformat(created_at.replace('Z', '+00:00'))
                                        note_text += f"\n    ⏰ Time: {dt.strftime('%Y-%m-%d %H:%M:%S UTC')}"
                                    except:
                                        note_text += f"\n    ⏰ Time: {created_at}"
                                else:
                                    note_text += f"\n    ⏰ Time: {created_at.strftime('%Y-%m-%d %H:%M:%S UTC')}"
                            
                            # Add attachment info
                            if note.get("attachment_name"):
                                note_text += f"\n    📎 Attachment: {note['attachment_name']}"
                                if note.get("attachment_url"):
                                    note_text += f" ({note['attachment_url']})"
                            
                            note_cell.text = note_text
                
                doc.add_paragraph()  # Spacer after table
            
            # Add separator between dates
            doc.add_paragraph("─" * 50)
        
        current -= timedelta(days=1)
    
    # Add footer note (matching template)
    footer = doc.add_paragraph()
    footer.add_run("\n** NOTE: BY SIGNING YOU ACCEPT TO TAKE SHIFT RESPONSIBILITY **").bold = True
    footer.alignment = WD_ALIGN_PARAGRAPH.CENTER
    
    # Save to bytes
    file_stream = io.BytesIO()
    doc.save(file_stream)
    file_stream.seek(0)
    
    # Generate filename
    export_filename = f"logs_history_{start_date}_to_{end.strftime('%Y-%m-%d')}.docx"
    
    return StreamingResponse(
        file_stream,
        media_type="application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        headers={"Content-Disposition": f"attachment; filename={export_filename}"}
    )


# Admin template routes
@api_router.post("/admin/template/upload")
async def upload_admin_template(
    file: UploadFile = File(...),
    current_admin: User = Depends(get_current_admin)
):
    """
    Upload a template file that will be used as the default template for exports.
    """
    upload_dir = Path("uploads/templates")
    upload_dir.mkdir(parents=True, exist_ok=True)
    
    file_ext = Path(file.filename).suffix
    file_name = f"admin_template_{current_admin.id}{file_ext}"
    file_path = upload_dir / file_name
    
    with open(file_path, "wb") as buffer:
        shutil.copyfileobj(file.file, buffer)
    
    # Store template info in database
    template_doc = {
        "id": str(uuid.uuid4()),
        "uploaded_by": current_admin.id,
        "uploaded_by_name": current_admin.name,
        "filename": file.filename,
        "stored_filename": file_name,
        "file_path": str(file_path),
        "uploaded_at": datetime.now(timezone.utc).isoformat(),
        "is_active": True
    }
    
    # Deactivate previous templates
    await db.admin_templates.update_many({}, {"$set": {"is_active": False}})
    
    # Insert new template
    await db.admin_templates.insert_one(template_doc)
    
    return {
        "message": "Template uploaded successfully",
        "template": {
            "id": template_doc["id"],
            "filename": file.filename,
            "uploaded_at": template_doc["uploaded_at"]
        }
    }


@api_router.get("/admin/template/current")
async def get_current_template(current_user: User = Depends(get_current_user)):
    """
    Get the current active template info.
    """
    template = await db.admin_templates.find_one({"is_active": True}, {"_id": 0})
    if not template:
        return {"has_template": False, "template": None}
    
    return {
        "has_template": True,
        "template": {
            "id": template["id"],
            "filename": template["filename"],
            "uploaded_by_name": template["uploaded_by_name"],
            "uploaded_at": template["uploaded_at"]
        }
    }


@api_router.get("/admin/template/download")
async def download_template(current_user: User = Depends(get_current_user)):
    """
    Download the current active template.
    """
    template = await db.admin_templates.find_one({"is_active": True}, {"_id": 0})
    if not template:
        raise HTTPException(status_code=404, detail="No template found")
    
    file_path = Path(template["file_path"])
    if not file_path.exists():
        raise HTTPException(status_code=404, detail="Template file not found")
    
    return FileResponse(
        file_path,
        filename=template["filename"],
        media_type="application/octet-stream"
    )


@api_router.delete("/admin/template")
async def delete_template(current_admin: User = Depends(get_current_admin)):
    """
    Delete the current active template.
    """
    template = await db.admin_templates.find_one({"is_active": True}, {"_id": 0})
    if not template:
        raise HTTPException(status_code=404, detail="No template found")
    
    # Delete file
    file_path = Path(template["file_path"])
    if file_path.exists():
        file_path.unlink()
    
    # Delete from database
    await db.admin_templates.delete_one({"id": template["id"]})
    
    return {"message": "Template deleted successfully"}


# Error routes
@api_router.post("/errors", response_model=ErrorRecord)
async def create_error(error: ErrorCreate, current_admin: User = Depends(get_current_admin)):
    # Get user name
    user = await db.users.find_one({"id": error.user_id}, {"_id": 0})
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    
    error_obj = ErrorRecord(
        user_id=error.user_id,
        user_name=user['name'],
        description=error.description,
        severity=error.severity,
        created_by_admin=current_admin.id,
        admin_name=current_admin.name
    )
    doc = error_obj.model_dump()
    doc['created_at'] = doc['created_at'].isoformat()
    
    await db.errors.insert_one(doc)
    return error_obj

@api_router.get("/errors", response_model=List[ErrorRecord])
async def get_all_errors(current_admin: User = Depends(get_current_admin)):
    errors = await db.errors.find({}, {"_id": 0}).sort("created_at", -1).to_list(1000)
    for error in errors:
        if isinstance(error.get('created_at'), str):
            error['created_at'] = datetime.fromisoformat(error['created_at'])
    return errors

@api_router.get("/errors/user/{user_id}", response_model=List[ErrorRecord])
async def get_user_errors(user_id: str, current_user: User = Depends(get_current_user)):
    # Workers can only see their own errors
    if current_user.role != "admin" and current_user.id != user_id:
        raise HTTPException(status_code=403, detail="Access denied")
    
    errors = await db.errors.find({"user_id": user_id}, {"_id": 0}).sort("created_at", -1).to_list(1000)
    for error in errors:
        if isinstance(error.get('created_at'), str):
            error['created_at'] = datetime.fromisoformat(error['created_at'])
    return errors

# Task routes
@api_router.post("/tasks", response_model=Task)
async def create_task(task: TaskCreate, current_admin: User = Depends(get_current_admin)):
    # Get user name
    user = await db.users.find_one({"id": task.assigned_to}, {"_id": 0})
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    
    task_obj = Task(
        assigned_to=task.assigned_to,
        assigned_to_name=user['name'],
        title=task.title,
        description=task.description,
        due_date=task.due_date
    )
    doc = task_obj.model_dump()
    doc['created_at'] = doc['created_at'].isoformat()
    if doc.get('due_date'):
        doc['due_date'] = doc['due_date'].isoformat()
    
    await db.tasks.insert_one(doc)
    return task_obj

@api_router.get("/tasks/my-tasks", response_model=List[Task])
async def get_my_tasks(current_user: User = Depends(get_current_user)):
    tasks = await db.tasks.find({"assigned_to": current_user.id}, {"_id": 0}).sort("created_at", -1).to_list(1000)
    for task in tasks:
        if isinstance(task.get('created_at'), str):
            task['created_at'] = datetime.fromisoformat(task['created_at'])
        if task.get('due_date') and isinstance(task['due_date'], str):
            task['due_date'] = datetime.fromisoformat(task['due_date'])
    return tasks

@api_router.get("/tasks", response_model=List[Task])
async def get_all_tasks(current_admin: User = Depends(get_current_admin)):
    tasks = await db.tasks.find({}, {"_id": 0}).sort("created_at", -1).to_list(1000)
    for task in tasks:
        if isinstance(task.get('created_at'), str):
            task['created_at'] = datetime.fromisoformat(task['created_at'])
        if task.get('due_date') and isinstance(task['due_date'], str):
            task['due_date'] = datetime.fromisoformat(task['due_date'])
    return tasks

@api_router.put("/tasks/{task_id}")
async def update_task_status(task_id: str, update: TaskUpdate, current_user: User = Depends(get_current_user)):
    task = await db.tasks.find_one({"id": task_id}, {"_id": 0})
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")
    
    # Only assigned user or admin can update
    if current_user.role != "admin" and task['assigned_to'] != current_user.id:
        raise HTTPException(status_code=403, detail="Access denied")
    
    await db.tasks.update_one({"id": task_id}, {"$set": {"status": update.status}})
    return {"message": "Task updated"}

@api_router.delete("/tasks/{task_id}")
async def delete_task(task_id: str, current_admin: User = Depends(get_current_admin)):
    await db.tasks.delete_one({"id": task_id})
    return {"message": "Task deleted"}

# Message routes
@api_router.post("/messages", response_model=Message)
async def broadcast_message(message: MessageCreate, current_admin: User = Depends(get_current_admin)):
    msg_obj = Message(
        from_admin_id=current_admin.id,
        from_admin_name=current_admin.name,
        content=message.content
    )
    doc = msg_obj.model_dump()
    doc['broadcast_time'] = doc['broadcast_time'].isoformat()
    
    await db.messages.insert_one(doc)
    return msg_obj

@api_router.get("/messages", response_model=List[Message])
async def get_messages(current_user: User = Depends(get_current_user)):
    messages = await db.messages.find({}, {"_id": 0}).sort("broadcast_time", -1).to_list(100)
    for msg in messages:
        if isinstance(msg.get('broadcast_time'), str):
            msg['broadcast_time'] = datetime.fromisoformat(msg['broadcast_time'])
    return messages

@api_router.delete("/messages/{message_id}")
async def delete_message(message_id: str, current_admin: User = Depends(get_current_admin)):
    await db.messages.delete_one({"id": message_id})
    return {"message": "Message deleted"}

# Shift swap routes
@api_router.post("/shift-swaps", response_model=ShiftSwap)
async def request_shift_swap(swap: ShiftSwapRequest, current_user: User = Depends(get_current_user)):
    # Get target user name
    target_user = await db.users.find_one({"id": swap.target_id}, {"_id": 0})
    if not target_user:
        raise HTTPException(status_code=404, detail="Target user not found")
    
    swap_obj = ShiftSwap(
        requester_id=current_user.id,
        requester_name=current_user.name,
        target_id=swap.target_id,
        target_name=target_user['name'],
        shift_date=swap.shift_date,
        shift_type=swap.shift_type,
        reason=swap.reason,
        status="pending_worker"
    )
    doc = swap_obj.model_dump()
    doc['created_at'] = doc['created_at'].isoformat()
    
    await db.shift_swaps.insert_one(doc)
    return swap_obj

@api_router.get("/shift-swaps", response_model=List[ShiftSwap])
async def get_shift_swaps(current_user: User = Depends(get_current_user)):
    if current_user.role == "admin":
        swaps = await db.shift_swaps.find({}, {"_id": 0}).sort("created_at", -1).to_list(1000)
    else:
        swaps = await db.shift_swaps.find(
            {"$or": [{"requester_id": current_user.id}, {"target_id": current_user.id}]},
            {"_id": 0}
        ).sort("created_at", -1).to_list(1000)
    
    for swap in swaps:
        if isinstance(swap.get('created_at'), str):
            swap['created_at'] = datetime.fromisoformat(swap['created_at'])
    return swaps

@api_router.put("/shift-swaps/{swap_id}/worker-approve")
async def worker_approve_shift_swap(swap_id: str, approval: ShiftSwapWorkerApproval, current_user: User = Depends(get_current_user)):
    # Get the swap
    swap = await db.shift_swaps.find_one({"id": swap_id}, {"_id": 0})
    if not swap:
        raise HTTPException(status_code=404, detail="Swap not found")
    
    # Only target worker can approve
    if swap['target_id'] != current_user.id:
        raise HTTPException(status_code=403, detail="Only the target worker can approve")
    
    if approval.approved:
        await db.shift_swaps.update_one(
            {"id": swap_id},
            {"$set": {"status": "pending_admin", "target_approval": True}}
        )
        return {"message": "Swap approved by worker, now pending admin approval"}
    else:
        await db.shift_swaps.update_one(
            {"id": swap_id},
            {"$set": {"status": "rejected_worker", "target_approval": False}}
        )
        return {"message": "Swap rejected by worker"}

@api_router.put("/shift-swaps/{swap_id}/admin-approve")
async def admin_approve_shift_swap(swap_id: str, approval: ShiftSwapApproval, current_admin: User = Depends(get_current_admin)):
    await db.shift_swaps.update_one(
        {"id": swap_id},
        {"$set": {"status": approval.status, "admin_notes": approval.admin_notes}}
    )
    return {"message": "Shift swap updated by admin"}

@api_router.delete("/shift-swaps/{swap_id}")
async def delete_shift_swap(swap_id: str, current_admin: User = Depends(get_current_admin)):
    result = await db.shift_swaps.delete_one({"id": swap_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Shift swap not found")
    return {"message": "Shift swap deleted"}

class ShiftSwapUpdate(BaseModel):
    shift_date: Optional[str] = None
    shift_type: Optional[str] = None
    reason: Optional[str] = None
    status: Optional[str] = None
    admin_notes: Optional[str] = None

@api_router.put("/shift-swaps/{swap_id}")
async def update_shift_swap(swap_id: str, update: ShiftSwapUpdate, current_admin: User = Depends(get_current_admin)):
    update_data = {k: v for k, v in update.dict().items() if v is not None}
    if not update_data:
        raise HTTPException(status_code=400, detail="No update data provided")
    
    result = await db.shift_swaps.update_one(
        {"id": swap_id},
        {"$set": update_data}
    )
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Shift swap not found")
    return {"message": "Shift swap updated"}

# Performance routes
@api_router.get("/performance/calculate")
async def calculate_performance(current_admin: User = Depends(get_current_admin)):
    users = await db.users.find({"role": "worker"}, {"_id": 0}).to_list(1000)
    current_month = datetime.now(timezone.utc).strftime('%Y-%m')
    
    performances = []
    for user in users:
        # Get errors for current month
        errors = await db.errors.find({"user_id": user['id']}, {"_id": 0}).to_list(1000)
        monthly_errors = [e for e in errors if datetime.fromisoformat(e['created_at']).strftime('%Y-%m') == current_month]
        
        # Get approved achievements for current month
        achievements = await db.achievements.find(
            {"user_id": user['id'], "status": "approved"}, 
            {"_id": 0}
        ).to_list(1000)
        monthly_achievements = [a for a in achievements if datetime.fromisoformat(a['created_at']).strftime('%Y-%m') == current_month]
        
        # Calculate points
        total_points = 100  # Start with base 100 points
        
        # Deduct points for errors
        for error in monthly_errors:
            severity = error['severity']
            if severity == 'high':
                total_points -= 5
            elif severity == 'medium':
                total_points -= 3
            elif severity == 'low':
                total_points -= 2
        
        # Add points for achievements
        for achievement in monthly_achievements:
            category = achievement['category']
            importance = achievement['importance']
            
            if category == 'safety':
                if importance == 'high':
                    total_points += 10
                elif importance == 'medium':
                    total_points += 8
                elif importance == 'low':
                    total_points += 5
            elif category == 'teamwork':
                if importance == 'high':
                    total_points += 8
                elif importance == 'medium':
                    total_points += 5
                elif importance == 'low':
                    total_points += 3
            elif category == 'excellence':
                if importance == 'high':
                    total_points += 10
                elif importance == 'medium':
                    total_points += 7
                elif importance == 'low':
                    total_points += 4
            elif category == 'innovation':
                if importance == 'high':
                    total_points += 15
                elif importance == 'medium':
                    total_points += 10
                elif importance == 'low':
                    total_points += 8
        
        # Calculate grade based on points
        if total_points >= 90:
            grade = "A"
        elif total_points >= 80:
            grade = "B"
        elif total_points >= 70:
            grade = "C"
        elif total_points >= 60:
            grade = "D"
        else:
            grade = "F"
        
        # Calculate attendance rate
        total_shifts = await db.shifts.count_documents({"user_id": user['id']})
        completed_shifts = await db.shifts.count_documents({"user_id": user['id'], "status": "completed"})
        attendance_rate = (completed_shifts / total_shifts * 100) if total_shifts > 0 else 100
        
        perf = Performance(
            user_id=user['id'],
            user_name=user['name'],
            error_count=len(monthly_errors),
            achievement_count=len(monthly_achievements),
            total_points=total_points,
            grade=grade,
            attendance_rate=attendance_rate,
            month=current_month,
            is_annual=False
        )
        
        doc = perf.model_dump()
        doc['calculated_at'] = doc['calculated_at'].isoformat()
        
        # Upsert monthly performance
        await db.performance.update_one(
            {"user_id": user['id'], "month": current_month, "is_annual": False},
            {"$set": doc},
            upsert=True
        )
        
        # Calculate annual performance (mean of all monthly performances)
        all_monthly_perfs = await db.performance.find(
            {"user_id": user['id'], "is_annual": False},
            {"_id": 0}
        ).to_list(1000)
        
        if all_monthly_perfs:
            avg_points = sum(p['total_points'] for p in all_monthly_perfs) / len(all_monthly_perfs)
            avg_errors = sum(p['error_count'] for p in all_monthly_perfs) / len(all_monthly_perfs)
            avg_achievements = sum(p['achievement_count'] for p in all_monthly_perfs) / len(all_monthly_perfs)
            
            if avg_points >= 90:
                annual_grade = "A"
            elif avg_points >= 80:
                annual_grade = "B"
            elif avg_points >= 70:
                annual_grade = "C"
            elif avg_points >= 60:
                annual_grade = "D"
            else:
                annual_grade = "F"
            
            annual_perf = Performance(
                user_id=user['id'],
                user_name=user['name'],
                error_count=int(avg_errors),
                achievement_count=int(avg_achievements),
                total_points=avg_points,
                grade=annual_grade,
                attendance_rate=attendance_rate,
                is_annual=True
            )
            
            annual_doc = annual_perf.model_dump()
            annual_doc['calculated_at'] = annual_doc['calculated_at'].isoformat()
            
            await db.performance.update_one(
                {"user_id": user['id'], "is_annual": True},
                {"$set": annual_doc},
                upsert=True
            )
        
        performances.append(perf)
    
    return performances

@api_router.get("/performance", response_model=List[Performance])
async def get_all_performance(current_user: User = Depends(get_current_user)):
    if current_user.role == "admin":
        perfs = await db.performance.find({}, {"_id": 0}).to_list(1000)
    else:
        perfs = await db.performance.find({"user_id": current_user.id}, {"_id": 0}).to_list(1000)
    
    for perf in perfs:
        if isinstance(perf.get('calculated_at'), str):
            perf['calculated_at'] = datetime.fromisoformat(perf['calculated_at'])
    return perfs

@api_router.get("/performance/employee-of-month")
async def get_employee_of_month(current_user: User = Depends(get_current_user)):
    # Get current month performances
    current_month = datetime.now(timezone.utc).strftime('%Y-%m')
    perfs = await db.performance.find({"month": current_month, "is_annual": False}, {"_id": 0}).to_list(1000)
    
    if not perfs:
        return None
    
    # Sort by total_points (highest first)
    sorted_perfs = sorted(perfs, key=lambda x: x['total_points'], reverse=True)
    
    best = sorted_perfs[0]
    if isinstance(best.get('calculated_at'), str):
        best['calculated_at'] = datetime.fromisoformat(best['calculated_at'])
    
    return Performance(**best)

# Private messaging routes
@api_router.post("/messages/private", response_model=PrivateMessage)
async def send_private_message(message: PrivateMessageCreate, current_user: User = Depends(get_current_user)):
    # Any authenticated user can send private messages
    # Get recipient user
    recipient = await db.users.find_one({"id": message.to_user_id}, {"_id": 0})
    if not recipient:
        raise HTTPException(status_code=404, detail="Recipient not found")
    
    msg_obj = PrivateMessage(
        from_user_id=current_user.id,
        from_user_name=current_user.name,
        to_user_id=message.to_user_id,
        to_user_name=recipient['name'],
        content=message.content
    )
    doc = msg_obj.model_dump()
    doc['sent_time'] = doc['sent_time'].isoformat()
    
    await db.private_messages.insert_one(doc)
    return msg_obj

@api_router.get("/messages/private/my-messages", response_model=List[PrivateMessage])
async def get_my_private_messages(current_user: User = Depends(get_current_user)):
    messages = await db.private_messages.find(
        {"to_user_id": current_user.id},
        {"_id": 0}
    ).sort("sent_time", -1).to_list(1000)
    
    for msg in messages:
        if isinstance(msg.get('sent_time'), str):
            msg['sent_time'] = datetime.fromisoformat(msg['sent_time'])
    return messages

@api_router.put("/messages/private/{message_id}/read")
async def mark_message_read(message_id: str, current_user: User = Depends(get_current_user)):
    await db.private_messages.update_one(
        {"id": message_id, "to_user_id": current_user.id},
        {"$set": {"read": True}}
    )
    return {"message": "Message marked as read"}

@api_router.get("/messages/private/sent", response_model=List[PrivateMessage])
async def get_sent_private_messages(current_user: User = Depends(get_current_user)):
    # Any authenticated user can get their sent messages
    messages = await db.private_messages.find(
        {"from_user_id": current_user.id},
        {"_id": 0}
    ).sort("sent_time", -1).to_list(1000)
    
    for msg in messages:
        if isinstance(msg.get('sent_time'), str):
            msg['sent_time'] = datetime.fromisoformat(msg['sent_time'])
    return messages

# Employee broadcast routes
@api_router.post("/broadcasts/employee", response_model=EmployeeBroadcast)
async def create_employee_broadcast(broadcast: EmployeeBroadcastCreate, current_user: User = Depends(get_current_user)):
    if current_user.role == "admin":
        raise HTTPException(status_code=400, detail="Admins should use regular broadcast")
    
    broadcast_obj = EmployeeBroadcast(
        from_employee_id=current_user.id,
        from_employee_name=current_user.name,
        content=broadcast.content
    )
    doc = broadcast_obj.model_dump()
    doc['created_at'] = doc['created_at'].isoformat()
    
    await db.employee_broadcasts.insert_one(doc)
    return broadcast_obj

@api_router.get("/broadcasts/employee", response_model=List[EmployeeBroadcast])
async def get_employee_broadcasts(current_user: User = Depends(get_current_user)):
    if current_user.role == "admin":
        broadcasts = await db.employee_broadcasts.find({}, {"_id": 0}).sort("created_at", -1).to_list(1000)
    else:
        broadcasts = await db.employee_broadcasts.find(
            {"from_employee_id": current_user.id},
            {"_id": 0}
        ).sort("created_at", -1).to_list(1000)
    
    for broadcast in broadcasts:
        if isinstance(broadcast.get('created_at'), str):
            broadcast['created_at'] = datetime.fromisoformat(broadcast['created_at'])
        if broadcast.get('approved_at') and isinstance(broadcast['approved_at'], str):
            broadcast['approved_at'] = datetime.fromisoformat(broadcast['approved_at'])
    return broadcasts

@api_router.put("/broadcasts/employee/{broadcast_id}/approve")
async def approve_employee_broadcast(
    broadcast_id: str,
    approval: EmployeeBroadcastApproval,
    current_admin: User = Depends(get_current_admin)
):
    update_data = {
        "status": approval.status,
        "admin_notes": approval.admin_notes
    }
    if approval.status == "approved":
        update_data["approved_at"] = datetime.now(timezone.utc).isoformat()
    
    await db.employee_broadcasts.update_one(
        {"id": broadcast_id},
        {"$set": update_data}
    )
    
    # If approved, create a regular broadcast message
    if approval.status == "approved":
        broadcast = await db.employee_broadcasts.find_one({"id": broadcast_id}, {"_id": 0})
        if broadcast:
            msg_doc = {
                "id": str(uuid.uuid4()),
                "from_admin_id": current_admin.id,
                "from_admin_name": f"{broadcast['from_employee_name']} (via admin approval)",
                "content": broadcast['content'],
                "broadcast_time": datetime.now(timezone.utc).isoformat()
            }
            await db.messages.insert_one(msg_doc)
    
    return {"message": "Broadcast request updated"}

# Achievement routes
@api_router.post("/achievements", response_model=Achievement)
async def create_achievement(achievement: AchievementCreate, current_user: User = Depends(get_current_user)):
    if current_user.role == "admin":
        # Admin can create pre-approved achievements
        status = "approved"
        approved_at = datetime.now(timezone.utc)
    else:
        # Workers need approval
        status = "pending"
        approved_at = None
    
    achievement_obj = Achievement(
        user_id=current_user.id,
        user_name=current_user.name,
        title=achievement.title,
        description=achievement.description,
        category=achievement.category,
        importance=achievement.importance,
        status=status,
        approved_at=approved_at
    )
    doc = achievement_obj.model_dump()
    doc['created_at'] = doc['created_at'].isoformat()
    if doc.get('approved_at'):
        doc['approved_at'] = doc['approved_at'].isoformat()
    
    await db.achievements.insert_one(doc)
    return achievement_obj

@api_router.get("/achievements", response_model=List[Achievement])
async def get_achievements(current_user: User = Depends(get_current_user)):
    if current_user.role == "admin":
        achievements = await db.achievements.find({}, {"_id": 0}).sort("created_at", -1).to_list(1000)
    else:
        achievements = await db.achievements.find(
            {"user_id": current_user.id},
            {"_id": 0}
        ).sort("created_at", -1).to_list(1000)
    
    for achievement in achievements:
        if isinstance(achievement.get('created_at'), str):
            achievement['created_at'] = datetime.fromisoformat(achievement['created_at'])
        if achievement.get('approved_at') and isinstance(achievement['approved_at'], str):
            achievement['approved_at'] = datetime.fromisoformat(achievement['approved_at'])
    return achievements

@api_router.put("/achievements/{achievement_id}/approve")
async def approve_achievement(
    achievement_id: str,
    approval: AchievementApproval,
    current_admin: User = Depends(get_current_admin)
):
    update_data = {
        "status": approval.status,
        "admin_notes": approval.admin_notes
    }
    if approval.status == "approved":
        update_data["approved_at"] = datetime.now(timezone.utc).isoformat()
    
    await db.achievements.update_one(
        {"id": achievement_id},
        {"$set": update_data}
    )
    return {"message": "Achievement updated"}

# Roaster routes
@api_router.post("/roaster", response_model=RoasterShift)
async def create_roaster_shift(shift: RoasterShiftCreate, current_admin: User = Depends(get_current_admin)):
    # Get user name
    user = await db.users.find_one({"id": shift.user_id}, {"_id": 0})
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    
    shift_obj = RoasterShift(
        user_id=shift.user_id,
        user_name=user['name'],
        shift_date=shift.shift_date,
        start_time=shift.start_time,
        end_time=shift.end_time,
        shift_type=shift.shift_type,
        notes=shift.notes
    )
    doc = shift_obj.model_dump()
    doc['shift_date'] = doc['shift_date'].isoformat()
    
    await db.roaster.insert_one(doc)
    return shift_obj

@api_router.get("/roaster", response_model=List[RoasterShift])
async def get_roaster(current_user: User = Depends(get_current_user)):
    if current_user.role == "admin":
        shifts = await db.roaster.find({}, {"_id": 0}).sort("shift_date", 1).to_list(1000)
    else:
        shifts = await db.roaster.find(
            {"user_id": current_user.id},
            {"_id": 0}
        ).sort("shift_date", 1).to_list(1000)
    
    for shift in shifts:
        if isinstance(shift.get('shift_date'), str):
            shift['shift_date'] = datetime.fromisoformat(shift['shift_date'])
    return shifts

@api_router.put("/roaster/{shift_id}")
async def update_roaster_shift(
    shift_id: str,
    shift: RoasterShiftCreate,
    current_admin: User = Depends(get_current_admin)
):
    user = await db.users.find_one({"id": shift.user_id}, {"_id": 0})
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    
    update_data = {
        "user_id": shift.user_id,
        "user_name": user['name'],
        "shift_date": shift.shift_date.isoformat(),
        "start_time": shift.start_time,
        "end_time": shift.end_time,
        "shift_type": shift.shift_type,
        "notes": shift.notes
    }
    
    await db.roaster.update_one({"id": shift_id}, {"$set": update_data})
    return {"message": "Roaster shift updated"}

@api_router.delete("/roaster/{shift_id}")
async def delete_roaster_shift(shift_id: str, current_admin: User = Depends(get_current_admin)):
    await db.roaster.delete_one({"id": shift_id})
    return {"message": "Roaster shift deleted"}

@api_router.get("/roaster/pdf")
async def generate_roaster_pdf(current_admin: User = Depends(get_current_admin)):
    # Get all roaster shifts
    shifts = await db.roaster.find({}, {"_id": 0}).sort("shift_date", 1).to_list(1000)
    
    # Create PDF in memory
    buffer = io.BytesIO()
    doc = SimpleDocTemplate(buffer, pagesize=A4)
    elements = []
    
    # Add title
    styles = getSampleStyleSheet()
    title = Paragraph("Work Roaster Schedule", styles['Title'])
    elements.append(title)
    elements.append(Spacer(1, 0.3 * inch))
    
    # Prepare table data
    data = [['Date', 'Employee', 'Start Time', 'End Time', 'Shift Type', 'Notes']]
    
    for shift in shifts:
        shift_date = shift['shift_date']
        if isinstance(shift_date, str):
            shift_date = datetime.fromisoformat(shift_date)
        
        data.append([
            shift_date.strftime('%Y-%m-%d'),
            shift['user_name'],
            shift['start_time'],
            shift['end_time'],
            shift['shift_type'],
            shift.get('notes', '') or ''
        ])
    
    # Create table
    table = Table(data)
    table.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (-1, 0), colors.grey),
        ('TEXTCOLOR', (0, 0), (-1, 0), colors.whitesmoke),
        ('ALIGN', (0, 0), (-1, -1), 'CENTER'),
        ('FONTNAME', (0, 0), (-1, 0), 'Helvetica-Bold'),
        ('FONTSIZE', (0, 0), (-1, 0), 12),
        ('BOTTOMPADDING', (0, 0), (-1, 0), 12),
        ('BACKGROUND', (0, 1), (-1, -1), colors.beige),
        ('GRID', (0, 0), (-1, -1), 1, colors.black)
    ]))
    
    elements.append(table)
    doc.build(elements)
    
    buffer.seek(0)
    return StreamingResponse(
        buffer,
        media_type="application/pdf",
        headers={"Content-Disposition": "attachment; filename=roaster.pdf"}
    )

# Roaster PDF file upload (Admin only)
@api_router.post("/roaster/upload-pdf")
async def upload_roaster_pdf(file: UploadFile = File(...), current_admin: User = Depends(get_current_admin)):
    if not file.filename.lower().endswith('.pdf'):
        raise HTTPException(status_code=400, detail="Only PDF files are allowed")
    
    # Save file with unique name
    file_id = str(uuid.uuid4())
    filename = f"roaster_{file_id}.pdf"
    file_path = UPLOAD_DIR / filename
    
    try:
        with open(file_path, "wb") as buffer:
            shutil.copyfileobj(file.file, buffer)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to save file: {str(e)}")
    
    # Store file info in database
    doc = {
        "id": file_id,
        "filename": file.filename,
        "stored_filename": filename,
        "uploaded_by": current_admin.id,
        "uploaded_by_name": current_admin.name,
        "uploaded_at": datetime.now(timezone.utc).isoformat(),
        "file_size": os.path.getsize(file_path)
    }
    await db.roaster_files.insert_one(doc)
    
    return {"message": "File uploaded successfully", "file_id": file_id, "filename": file.filename}

# Get list of uploaded roaster PDFs (All users)
@api_router.get("/roaster/files")
async def get_roaster_files(current_user: User = Depends(get_current_user)):
    files = await db.roaster_files.find({}, {"_id": 0}).sort("uploaded_at", -1).to_list(100)
    return files

# Download uploaded roaster PDF (All users)
@api_router.get("/roaster/files/{file_id}")
async def download_roaster_file(file_id: str, current_user: User = Depends(get_current_user)):
    file_doc = await db.roaster_files.find_one({"id": file_id}, {"_id": 0})
    if not file_doc:
        raise HTTPException(status_code=404, detail="File not found")
    
    file_path = UPLOAD_DIR / file_doc["stored_filename"]
    if not file_path.exists():
        raise HTTPException(status_code=404, detail="File not found on server")
    
    return FileResponse(
        path=str(file_path),
        filename=file_doc["filename"],
        media_type="application/pdf",
        headers={"Content-Disposition": f"attachment; filename={file_doc['filename']}"}  # Force download
    )

# Preview/Download roaster PDF with token in query param (for opening in new tab)
@api_router.get("/roaster/preview/{file_id}")
async def preview_roaster_file(file_id: str, token: str = None):
    # Verify token
    if not token:
        raise HTTPException(status_code=401, detail="Token required")
    
    try:
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        user_id = payload.get("sub")
        if not user_id:
            raise HTTPException(status_code=401, detail="Invalid token")
    except JWTError:
        raise HTTPException(status_code=401, detail="Invalid token")
    
    file_doc = await db.roaster_files.find_one({"id": file_id}, {"_id": 0})
    if not file_doc:
        raise HTTPException(status_code=404, detail="File not found")
    
    file_path = UPLOAD_DIR / file_doc["stored_filename"]
    if not file_path.exists():
        raise HTTPException(status_code=404, detail="File not found on server")
    
    return FileResponse(
        path=str(file_path),
        media_type="application/pdf",
        headers={"Content-Disposition": "inline"}  # Inline display, not download
    )

# Delete uploaded roaster PDF (Admin only)
@api_router.delete("/roaster/files/{file_id}")
async def delete_roaster_file(file_id: str, current_admin: User = Depends(get_current_admin)):
    file_doc = await db.roaster_files.find_one({"id": file_id}, {"_id": 0})
    if not file_doc:
        raise HTTPException(status_code=404, detail="File not found")
    
    # Delete file from disk
    file_path = UPLOAD_DIR / file_doc["stored_filename"]
    if file_path.exists():
        os.remove(file_path)
    
    # Delete from database
    await db.roaster_files.delete_one({"id": file_id})
    
    return {"message": "File deleted successfully"}

# Admin user creation route
@api_router.post("/admin/users", response_model=User)
async def admin_create_user(user_data: AdminUserCreate, current_admin: User = Depends(get_current_admin)):
    # Check if user already exists
    existing = await db.users.find_one({"email": user_data.email}, {"_id": 0})
    if existing:
        raise HTTPException(status_code=400, detail="Email already registered")
    
    user_obj = User(
        email=user_data.email,
        name=user_data.name,
        role=user_data.role
    )
    doc = user_obj.model_dump()
    doc['password_hash'] = get_password_hash(user_data.password)
    doc['created_at'] = doc['created_at'].isoformat()
    if user_data.phone:
        doc['phone'] = user_data.phone
    # Add watch_group - default to ADMIN for admins, A for workers
    if user_data.watch_group:
        doc['watch_group'] = user_data.watch_group.upper()
    else:
        doc['watch_group'] = "ADMIN" if user_data.role == "admin" else "A"
    
    await db.users.insert_one(doc)
    return user_obj

# Error update and delete routes
@api_router.put("/errors/{error_id}")
async def update_error(error_id: str, error_update: ErrorUpdate, current_admin: User = Depends(get_current_admin)):
    update_data = {}
    if error_update.description:
        update_data["description"] = error_update.description
    if error_update.severity:
        update_data["severity"] = error_update.severity
    
    if update_data:
        await db.errors.update_one({"id": error_id}, {"$set": update_data})
    return {"message": "Error updated"}

@api_router.delete("/errors/{error_id}")
async def delete_error(error_id: str, current_admin: User = Depends(get_current_admin)):
    await db.errors.delete_one({"id": error_id})
    return {"message": "Error deleted"}

# Helper to convert legacy codes to semantic strings
def normalize_shifts_for_response(shifts: dict) -> dict:
    """Convert legacy codes (V, C) to semantic strings (vacation, compensation)"""
    if not shifts:
        return {}
    normalized = {}
    for day, value in shifts.items():
        # Convert legacy single-letter codes to semantic strings
        if value == "V":
            normalized[day] = "vacation"
        elif value == "C":
            normalized[day] = "compensation"
        else:
            normalized[day] = value
    return normalized

# Performance stats with graphs data
# Roster Grid API Endpoints
@api_router.get("/roster-grid/{year}/{month}")
async def get_roster_grid(year: int, month: int, current_user: User = Depends(get_current_user)):
    """Get roster grid data for a specific month/year"""
    # Validate year range (support up to 2040)
    if year < 2020 or year > 2040:
        raise HTTPException(status_code=400, detail="Year must be between 2020 and 2040")
    if month < 1 or month > 12:
        raise HTTPException(status_code=400, detail="Month must be between 1 and 12")
    
    # Check publication status for workers (admins can always view)
    is_published = False  # Default to not published
    publication_info = None
    
    pub = await db.roster_publications.find_one(
        {"year": year, "month": month},
        {"_id": 0}
    )
    
    if pub:
        publication_info = pub
        is_published = pub.get("status") == "published"
    
    # For workers, if not published, they can't see data
    if current_user.role != "admin" and not is_published:
        # Worker trying to access unpublished month
        pass  # is_published stays False, roster_data will be empty
    
    # Get all users with their watch groups
    users = await db.users.find({}, {"_id": 0, "password_hash": 0}).to_list(1000)
    
    # Get roster grid data for this month/year
    grid_data = await db.roster_grid.find(
        {"year": year, "month": month},
        {"_id": 0}
    ).to_list(1000)
    
    # Create a map of user_id -> grid data
    grid_map = {g["user_id"]: g for g in grid_data}
    
    # Build response with all users
    roster_data = []
    for user in users:
        watch_group = user.get("watch_group", "ADMIN" if user["role"] == "admin" else "A")
        user_grid = grid_map.get(user["id"])
        
        if user_grid:
            # Normalize shifts to use semantic strings
            normalized_shifts = normalize_shifts_for_response(user_grid.get("shifts", {}))
            roster_data.append({
                "user_id": user["id"],
                "user_name": user["name"],
                "watch_group": user_grid.get("watch_group", watch_group),
                "shifts": normalized_shifts,
                "updated_at": user_grid.get("updated_at")
            })
        else:
            # No data yet for this user/month, return empty shifts
            roster_data.append({
                "user_id": user["id"],
                "user_name": user["name"],
                "watch_group": watch_group,
                "shifts": {},
                "updated_at": None
            })
    
    # Return with publication status and year/month for clarity
    return {
        "year": year,
        "month": month,
        "is_published": is_published,
        "publication": publication_info,
        "roster_data": roster_data if (is_published or current_user.role == "admin") else []
    }

@api_router.put("/roster-grid")
async def update_roster_grid(update: RosterGridUpdate, current_admin: User = Depends(get_current_admin)):
    """Update roster grid cells (Admin only) with UPSERT pattern"""
    logger.info(f"Roster grid update: year={update.year}, month={update.month}, cells={len(update.cells)}")
    
    # Validate year range (support up to 2040)
    if update.year < 2020 or update.year > 2040:
        raise HTTPException(status_code=400, detail="Year must be between 2020 and 2040")
    if update.month < 1 or update.month > 12:
        raise HTTPException(status_code=400, detail="Month must be between 1 and 12")
    
    # Process and validate each cell
    processed_cells = []
    for cell in update.cells:
        # Normalize value: trim spaces, handle case variations
        raw_value = cell.value.strip() if cell.value else ""
        
        # Try exact match first, then case-insensitive lookup
        stored_value = SHIFT_TYPE_TO_STORED.get(raw_value)
        if stored_value is None:
            stored_value = SHIFT_TYPE_TO_STORED.get(raw_value.lower()) if raw_value else ""
        if stored_value is None:
            stored_value = SHIFT_TYPE_TO_STORED.get(raw_value.upper()) if raw_value else ""
        if stored_value is None:
            stored_value = raw_value  # Use as-is for validation
        
        # Validate the shift type
        if stored_value not in VALID_SHIFT_TYPES:
            logger.error(f"Invalid shift type: {cell.value} (normalized: {stored_value})")
            raise HTTPException(
                status_code=400, 
                detail=f"Invalid shift type: {cell.value}. Valid types: M, E, N, OFF, vacation, compensation"
            )
        
        processed_cells.append({
            "user_id": cell.user_id,
            "day": cell.day,
            "value": stored_value
        })
    
    # Group cells by user_id for batch update
    cells_by_user = {}
    for cell in processed_cells:
        if cell["user_id"] not in cells_by_user:
            cells_by_user[cell["user_id"]] = {}
        cells_by_user[cell["user_id"]][str(cell["day"])] = cell["value"]
    
    # UPSERT each user's roster grid
    updated_count = 0
    created_count = 0
    
    for user_id, shifts in cells_by_user.items():
        # Get user info
        user = await db.users.find_one({"id": user_id}, {"_id": 0})
        if not user:
            logger.warning(f"User not found: {user_id}")
            continue
        
        watch_group = user.get("watch_group", "ADMIN" if user["role"] == "admin" else "A")
        now = datetime.now(timezone.utc).isoformat()
        
        # Use MongoDB upsert - this is atomic
        result = await db.roster_grid.update_one(
            {"year": update.year, "month": update.month, "user_id": user_id},
            {
                "$set": {
                    "updated_at": now,
                    "user_name": user["name"],
                    "watch_group": watch_group,
                    **{f"shifts.{day}": value for day, value in shifts.items()}
                },
                "$setOnInsert": {
                    "id": str(uuid.uuid4()),
                    "year": update.year,
                    "month": update.month,
                    "user_id": user_id,
                    "created_at": now
                }
            },
            upsert=True
        )
        
        if result.upserted_id:
            created_count += 1
            logger.info(f"Created roster for user {user['name']}: {shifts}")
        elif result.modified_count > 0:
            updated_count += 1
            logger.info(f"Updated roster for user {user['name']}: {shifts}")
    
    logger.info(f"Roster grid save complete: {updated_count} updated, {created_count} created")
    
    # Fetch fresh data to return
    fresh_data = await db.roster_grid.find(
        {"year": update.year, "month": update.month},
        {"_id": 0}
    ).to_list(1000)
    
    # Format cells for response
    response_cells = []
    for doc in fresh_data:
        for day, value in doc.get("shifts", {}).items():
            response_cells.append({
                "user_id": doc["user_id"],
                "day": int(day),
                "value": value
            })
    
    return {
        "ok": True,
        "message": "Roster grid updated successfully",
        "updated": updated_count,
        "created": created_count,
        "year": update.year,
        "month": update.month,
        "cells": response_cells
    }

@api_router.post("/roster-grid/generate")
async def generate_roster_grid(request: RosterGenerateRequest, current_admin: User = Depends(get_current_admin)):
    """
    Generate roster grid for a watch group from start_date to end of year.
    
    Rules:
    - Only generates/overwrites cells for dates >= start_date
    - Dates before start_date are left unchanged
    - Generates from start_date through Dec 31 of the same year
    - Watch A pattern: M, M, M, M, OFF, OFF, OFF, OFF (8-day cycle)
    - Watches B-F pattern: E, E, N, N, OFF, OFF, OFF, OFF (8-day cycle)
    - ADMIN users: Friday + Saturday = OFF, all other days = M
    """
    logger.info(f"Roster generation: year={request.year}, watch={request.watch}, start_date={request.start_date}")
    
    # Validate inputs
    if request.year < 2020 or request.year > 2040:
        raise HTTPException(status_code=400, detail="Year must be between 2020 and 2040")
    
    valid_watches = ["A", "B", "C", "D", "E", "F"]
    if request.watch.upper() not in valid_watches:
        raise HTTPException(status_code=400, detail=f"Invalid watch group. Must be one of: {valid_watches}")
    
    # Parse start_date
    try:
        start_date = datetime.strptime(request.start_date, "%Y-%m-%d").date()
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid start_date format. Use YYYY-MM-DD")
    
    # Validate start_date is within the target year
    if start_date.year != request.year:
        raise HTTPException(status_code=400, detail=f"Start date must be in year {request.year}")
    
    # End date is Dec 31 of the target year
    end_date = datetime(request.year, 12, 31).date()
    
    # Get all users in the selected watch group
    watch_users = await db.users.find(
        {"watch_group": request.watch.upper()},
        {"_id": 0, "password_hash": 0}
    ).to_list(1000)
    
    # Also get ADMIN users (they get special rules)
    admin_users = await db.users.find(
        {"$or": [{"watch_group": "ADMIN"}, {"role": "admin"}]},
        {"_id": 0, "password_hash": 0}
    ).to_list(1000)
    
    if not watch_users and not admin_users:
        raise HTTPException(status_code=404, detail=f"No users found in watch group {request.watch} or ADMIN")
    
    # Define shift patterns (8-day cycle, starts with WORK days)
    # Watch A: M, M, M, M, OFF, OFF, OFF, OFF
    # Watches B-F: E, E, N, N, OFF, OFF, OFF, OFF
    watch_patterns = {
        "A": ["M", "M", "M", "M", "OFF", "OFF", "OFF", "OFF"],
        "B": ["E", "E", "N", "N", "OFF", "OFF", "OFF", "OFF"],
        "C": ["E", "E", "N", "N", "OFF", "OFF", "OFF", "OFF"],
        "D": ["E", "E", "N", "N", "OFF", "OFF", "OFF", "OFF"],
        "E": ["E", "E", "N", "N", "OFF", "OFF", "OFF", "OFF"],
        "F": ["E", "E", "N", "N", "OFF", "OFF", "OFF", "OFF"],
    }
    
    now = datetime.now(timezone.utc).isoformat()
    updated_count = 0
    
    # Group shifts by month for efficient upsert
    # Structure: { (user_id, year, month): { day: shift_value } }
    shifts_by_month = {}
    
    # Generate shifts for watch group users
    pattern = watch_patterns[request.watch.upper()]
    
    for user in watch_users:
        current_date = start_date
        while current_date <= end_date:
            # Calculate days since cycle start (start_date is day 0)
            days_since_start = (current_date - start_date).days
            
            # 8-day cycle pattern
            cycle_position = days_since_start % 8
            shift_value = pattern[cycle_position]
            
            # Group by (user_id, year, month)
            key = (user["id"], current_date.year, current_date.month)
            if key not in shifts_by_month:
                shifts_by_month[key] = {"user": user, "shifts": {}}
            shifts_by_month[key]["shifts"][str(current_date.day)] = shift_value
            
            updated_count += 1
            current_date += timedelta(days=1)
    
    # Generate shifts for ADMIN users (Friday+Saturday OFF, other days M)
    for user in admin_users:
        # Skip if user was already processed in watch_users
        if any(u["id"] == user["id"] for u in watch_users):
            continue
        
        current_date = start_date
        while current_date <= end_date:
            weekday = current_date.weekday()  # 0=Monday, 4=Friday, 5=Saturday, 6=Sunday
            
            # Friday (4) and Saturday (5) = OFF, all other days = M
            if weekday in [4, 5]:
                shift_value = "OFF"
            else:
                shift_value = "M"
            
            # Group by (user_id, year, month)
            key = (user["id"], current_date.year, current_date.month)
            if key not in shifts_by_month:
                shifts_by_month[key] = {"user": user, "shifts": {}}
            shifts_by_month[key]["shifts"][str(current_date.day)] = shift_value
            
            updated_count += 1
            current_date += timedelta(days=1)
    
    # Now upsert each month's data, preserving existing data before start_date
    for (user_id, year, month), data in shifts_by_month.items():
        user = data["user"]
        new_shifts = data["shifts"]
        
        # Get existing roster for this user/month (to preserve dates before start_date)
        existing = await db.roster_grid.find_one(
            {"year": year, "month": month, "user_id": user_id},
            {"_id": 0}
        )
        
        # Merge: keep existing shifts for days before start_date, use new shifts for days >= start_date
        merged_shifts = {}
        if existing and existing.get("shifts"):
            for day_str, value in existing["shifts"].items():
                day_int = int(day_str)
                day_date = datetime(year, month, day_int).date()
                # Keep existing value if date is before start_date
                if day_date < start_date:
                    merged_shifts[day_str] = value
        
        # Add/overwrite with new generated shifts
        merged_shifts.update(new_shifts)
        
        # Upsert the merged roster
        await db.roster_grid.update_one(
            {"year": year, "month": month, "user_id": user_id},
            {
                "$set": {
                    "updated_at": now,
                    "user_name": user["name"],
                    "watch_group": user.get("watch_group", request.watch.upper() if user in watch_users else "ADMIN"),
                    "shifts": merged_shifts
                },
                "$setOnInsert": {
                    "id": str(uuid.uuid4()),
                    "year": year,
                    "month": month,
                    "user_id": user_id,
                    "created_at": now
                }
            },
            upsert=True
        )
    
    logger.info(f"Roster generation complete: {updated_count} cells updated from {request.start_date} to {request.year}-12-31")
    
    return {
        "ok": True,
        "message": f"Roster generated for watch {request.watch} and ADMIN users",
        "watch": request.watch,
        "updatedCount": updated_count,
        "fromDate": request.start_date,
        "toDate": f"{request.year}-12-31",
        "usersCount": len(watch_users) + len(set(u["id"] for u in admin_users) - set(u["id"] for u in watch_users))
    }

# ============== ANNUAL COMPENSATION BALANCE ENDPOINTS ==============

async def calculate_year_remaining(user_id: str, year: int, min_year: int = 2026) -> int:
    """
    Calculate remaining balance for a year using the formula:
    remaining(Y) = 20 + added_total(Y) - deducted_total(Y) + remaining(Y-1)
    
    Note: used_total (roster "C" cells) is tracked separately for display only,
    it does NOT affect remaining balance.
    
    Recursively calculates remaining(Y-1) if needed.
    min_year defaults to 2026 (system start year).
    """
    if year < min_year:
        return 0
    
    # Get sum of ADD entries for this year
    add_entries = await db.comp_entries.find(
        {"user_id": user_id, "year": year, "type": "ADD"},
        {"_id": 0}
    ).to_list(1000)
    added_total = sum(e.get("days", 0) for e in add_entries)
    
    # Get sum of DEDUCT entries for this year
    deduct_entries = await db.comp_entries.find(
        {"user_id": user_id, "year": year, "type": "DEDUCT"},
        {"_id": 0}
    ).to_list(1000)
    deducted_total = sum(e.get("days", 0) for e in deduct_entries)
    
    # Get remaining from previous year (recursive)
    prev_remaining = await calculate_year_remaining(user_id, year - 1, min_year)
    
    # Formula: remaining(Y) = 20 + added_total(Y) - deducted_total(Y) + remaining(Y-1)
    # Note: used_total is NOT subtracted - it's for display only
    opening_total = 20  # Fixed each year
    remaining = opening_total + added_total - deducted_total + prev_remaining
    
    return remaining

async def ensure_year_balance_exists(user_id: str, year: int, create_intermediate: bool = True):
    """
    Auto-initialize year balance if not exists.
    If create_intermediate is True, also creates missing intermediate years.
    """
    existing = await db.comp_balance_year.find_one(
        {"user_id": user_id, "year": year},
        {"_id": 0}
    )
    
    if not existing:
        now = datetime.now(timezone.utc).isoformat()
        
        # Create the record with opening_base=20
        await db.comp_balance_year.insert_one({
            "id": str(uuid.uuid4()),
            "user_id": user_id,
            "year": year,
            "opening_base": 20,
            "created_at": now,
            "updated_at": now
        })
        logger.info(f"Auto-initialized year balance for user {user_id}, year {year}")

@api_router.get("/compensation")
async def get_annual_compensation(
    year: int,
    current_user: User = Depends(get_current_user)
):
    """
    Get annual compensation balance for all users (admin) or just current user (worker).
    
    Formula: remaining(Y) = 20 + added_total(Y) - deducted_total(Y) + remaining(Y-1)
    
    Admin can access future years. Workers are blocked from future years.
    """
    # Validate inputs - year range is 2026-2040
    if year < 2026 or year > 2040:
        raise HTTPException(status_code=400, detail="Year must be between 2026 and 2040")
    
    current_year = datetime.now().year
    
    # Workers cannot access future years
    if current_user.role != "admin" and year > current_year:
        raise HTTPException(status_code=403, detail="Future year not available")
    
    # Get users - admin sees all, workers see only themselves
    if current_user.role == "admin":
        users = await db.users.find({}, {"_id": 0, "password_hash": 0}).to_list(1000)
    else:
        users = [{"id": current_user.id, "name": current_user.name, "role": current_user.role}]
    
    # Ensure year balance exists for all users
    for user in users:
        await ensure_year_balance_exists(user["id"], year)
    
    # Get all entries for the year
    all_entries = await db.comp_entries.find(
        {"year": year},
        {"_id": 0}
    ).to_list(10000)
    
    # Group entries by user_id
    entries_by_user = {}
    for entry in all_entries:
        uid = entry["user_id"]
        if uid not in entries_by_user:
            entries_by_user[uid] = []
        entries_by_user[uid].append(entry)
    
    # Build response for each user using the new formula
    result = []
    for user in users:
        user_id = user["id"]
        user_entries = entries_by_user.get(user_id, [])
        
        # opening_total is always 20 (fixed each year)
        opening_total = 20
        
        # Calculate added and deducted from entries for THIS year
        added_total = sum(e.get("days", 0) for e in user_entries if e.get("type") == "ADD")
        deducted_total = sum(e.get("days", 0) for e in user_entries if e.get("type") == "DEDUCT")
        
        # Calculate used_total = COUNT of roster cells with code "C" for this user in this year
        # Note: used_total is for DISPLAY ONLY - does NOT affect remaining balance
        roster_data = await db.roster_grid.find(
            {"user_id": user_id, "year": year},
            {"_id": 0, "shifts": 1}
        ).to_list(100)
        used_total = 0
        for roster in roster_data:
            shifts = roster.get("shifts", {})
            used_total += sum(1 for v in shifts.values() if v in ["compensation", "C"])
        
        # Calculate remaining from previous year (recursive)
        prev_remaining = await calculate_year_remaining(user_id, year - 1)
        
        # Formula: remaining(Y) = 20 + added_total(Y) - deducted_total(Y) + remaining(Y-1)
        # Note: used_total is NOT subtracted - it's tracked separately for display only
        remaining = opening_total + added_total - deducted_total + prev_remaining
        
        # Sort entries by created_at (newest first)
        sorted_entries = sorted(user_entries, key=lambda x: x.get("created_at", ""), reverse=True)
        
        result.append({
            "user_id": user_id,
            "user_name": user.get("name", "Unknown"),
            "year": year,
            "opening_total": opening_total,
            "added_total": added_total,
            "deducted_total": deducted_total,
            "used_total": used_total,
            "prev_remaining": prev_remaining,
            "remaining": remaining,
            "entries": sorted_entries
        })
    
    # Sort by user name
    result.sort(key=lambda x: x["user_name"])
    
    return {
        "year": year,
        "balances": result,
        "totals": {
            "total_opening": sum(r["opening_total"] for r in result),
            "total_added": sum(r["added_total"] for r in result),
            "total_deducted": sum(r["deducted_total"] for r in result),
            "total_used": sum(r["used_total"] for r in result),
            "total_prev_remaining": sum(r["prev_remaining"] for r in result),
            "total_remaining": sum(r["remaining"] for r in result)
        }
    }

@api_router.post("/compensation/entry")
async def create_compensation_entry(
    entry: CompensationEntry,
    current_admin: User = Depends(get_current_admin)
):
    """
    Create a compensation entry (ADD or DEDUCT) for a user.
    Admin only.
    """
    # Validate inputs
    if entry.year < 2020 or entry.year > 2040:
        raise HTTPException(status_code=400, detail="Year must be between 2020 and 2040")
    
    if entry.type not in ["ADD", "DEDUCT"]:
        raise HTTPException(status_code=400, detail="Type must be 'ADD' or 'DEDUCT'")
    
    if entry.days <= 0:
        raise HTTPException(status_code=400, detail="Days must be greater than 0")
    
    if not entry.note or not entry.note.strip():
        raise HTTPException(status_code=400, detail="Note is required")
    
    # Verify user exists
    user = await db.users.find_one({"id": entry.user_id}, {"_id": 0})
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    
    # Ensure year balance exists
    await ensure_year_balance_exists(entry.user_id, entry.year)
    
    now = datetime.now(timezone.utc).isoformat()
    entry_id = str(uuid.uuid4())
    
    # Create the entry
    await db.comp_entries.insert_one({
        "id": entry_id,
        "user_id": entry.user_id,
        "year": entry.year,
        "type": entry.type,
        "days": entry.days,
        "note": entry.note.strip(),
        "created_by": current_admin.id,
        "created_by_name": current_admin.name,
        "created_at": now
    })
    
    logger.info(f"Created compensation entry: {entry.type} {entry.days} days for user {user['name']} by {current_admin.name}")
    
    return {
        "ok": True,
        "message": f"{entry.type} entry created successfully",
        "entry": {
            "id": entry_id,
            "user_id": entry.user_id,
            "user_name": user["name"],
            "year": entry.year,
            "type": entry.type,
            "days": entry.days,
            "note": entry.note.strip(),
            "created_by": current_admin.id,
            "created_by_name": current_admin.name,
            "created_at": now
        }
    }

@api_router.post("/compensation/deduct-with-dates")
async def create_deduct_with_dates(
    request: CompensationDeductWithDates,
    current_admin: User = Depends(get_current_admin)
):
    """
    Create a DEDUCT compensation entry with specific roster dates.
    Updates roster cells to "C" (compensation) for each selected date.
    Admin only.
    """
    # Validate inputs
    if request.year < 2020 or request.year > 2040:
        raise HTTPException(status_code=400, detail="Year must be between 2020 and 2040")
    
    if not request.dates or len(request.dates) == 0:
        raise HTTPException(status_code=400, detail="At least one date is required")
    
    if not request.note or not request.note.strip():
        raise HTTPException(status_code=400, detail="Note is required")
    
    # Verify user exists
    user = await db.users.find_one({"id": request.user_id}, {"_id": 0})
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    
    # Parse and validate dates
    current_year = datetime.now().year
    parsed_dates = []
    for date_str in request.dates:
        try:
            parsed_date = datetime.strptime(date_str, "%Y-%m-%d").date()
            # Validate year matches
            if parsed_date.year != request.year:
                raise HTTPException(status_code=400, detail=f"Date {date_str} is not in year {request.year}")
            # Block future years
            if parsed_date.year > current_year:
                raise HTTPException(status_code=400, detail=f"Cannot deduct for future year dates")
            parsed_dates.append(parsed_date)
        except ValueError:
            raise HTTPException(status_code=400, detail=f"Invalid date format: {date_str}. Use YYYY-MM-DD")
    
    # Remove duplicates and sort
    parsed_dates = sorted(set(parsed_dates))
    days_count = len(parsed_dates)
    
    # Ensure year balance exists
    await ensure_year_balance_exists(request.user_id, request.year)
    
    now = datetime.now(timezone.utc).isoformat()
    entry_id = str(uuid.uuid4())
    
    # Update roster cells to "C" for each date
    roster_updates = []
    for date in parsed_dates:
        year = date.year
        month = date.month
        day = date.day
        
        # Get existing roster for this month
        existing = await db.roster_grid.find_one(
            {"year": year, "month": month, "user_id": request.user_id},
            {"_id": 0}
        )
        
        if existing:
            # Update existing shifts
            shifts = existing.get("shifts", {})
            shifts[str(day)] = "compensation"  # Use semantic value
            
            await db.roster_grid.update_one(
                {"year": year, "month": month, "user_id": request.user_id},
                {"$set": {"shifts": shifts, "updated_at": now}}
            )
        else:
            # Create new roster entry
            await db.roster_grid.insert_one({
                "id": str(uuid.uuid4()),
                "year": year,
                "month": month,
                "user_id": request.user_id,
                "user_name": user["name"],
                "watch_group": user.get("watch_group", ""),
                "shifts": {str(day): "compensation"},
                "created_at": now,
                "updated_at": now
            })
        
        roster_updates.append(f"{year}-{month:02d}-{day:02d}")
    
    # Create the compensation entry with linked dates
    await db.comp_entries.insert_one({
        "id": entry_id,
        "user_id": request.user_id,
        "year": request.year,
        "type": "DEDUCT",
        "days": days_count,
        "note": request.note.strip(),
        "linked_dates": [d.isoformat() for d in parsed_dates],  # Store linked dates
        "created_by": current_admin.id,
        "created_by_name": current_admin.name,
        "created_at": now
    })
    
    logger.info(f"Created DEDUCT entry with dates: {days_count} days for user {user['name']} by {current_admin.name}. Dates: {roster_updates}")
    
    return {
        "ok": True,
        "message": f"Deducted {days_count} days with roster updates",
        "entry": {
            "id": entry_id,
            "user_id": request.user_id,
            "user_name": user["name"],
            "year": request.year,
            "type": "DEDUCT",
            "days": days_count,
            "note": request.note.strip(),
            "linked_dates": [d.isoformat() for d in parsed_dates],
            "created_by": current_admin.id,
            "created_by_name": current_admin.name,
            "created_at": now
        },
        "roster_updates": roster_updates
    }

@api_router.get("/roster-grid/dates")
async def get_roster_dates(
    year: int,
    month: int,
    user_id: str,
    current_admin: User = Depends(get_current_admin)
):
    """
    Get roster dates for a specific user/month with their current codes.
    Admin only. Used for deduct date picker.
    """
    import calendar
    
    if year < 2020 or year > 2040:
        raise HTTPException(status_code=400, detail="Year must be between 2020 and 2040")
    if month < 1 or month > 12:
        raise HTTPException(status_code=400, detail="Month must be between 1 and 12")
    
    # Verify user exists
    user = await db.users.find_one({"id": user_id}, {"_id": 0})
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    
    # Get roster data for this month
    roster = await db.roster_grid.find_one(
        {"year": year, "month": month, "user_id": user_id},
        {"_id": 0}
    )
    
    shifts = roster.get("shifts", {}) if roster else {}
    days_in_month = calendar.monthrange(year, month)[1]
    
    # Map stored values to display codes
    stored_to_display = {
        "M": "M", "E": "E", "N": "N", "OFF": "OFF",
        "vacation": "V", "compensation": "C",
        "V": "V", "C": "C"
    }
    
    dates = []
    for day in range(1, days_in_month + 1):
        date_str = f"{year}-{month:02d}-{day:02d}"
        stored_value = shifts.get(str(day), "")
        display_code = stored_to_display.get(stored_value, stored_value) if stored_value else "-"
        
        # Calculate weekday
        date_obj = datetime(year, month, day)
        weekday = date_obj.strftime("%a")
        
        dates.append({
            "date": date_str,
            "day": day,
            "weekday": weekday,
            "code": display_code,
            "is_compensation": display_code == "C"
        })
    
    return {
        "year": year,
        "month": month,
        "user_id": user_id,
        "user_name": user["name"],
        "dates": dates
    }

@api_router.delete("/compensation/entry/{entry_id}")
async def delete_compensation_entry(
    entry_id: str,
    current_admin: User = Depends(get_current_admin)
):
    """
    Delete a compensation entry (hard delete).
    Admin only.
    Note: Does not auto-revert roster cells - roster remains as executed.
    """
    # Find the entry
    entry = await db.comp_entries.find_one({"id": entry_id}, {"_id": 0})
    if not entry:
        raise HTTPException(status_code=404, detail="Entry not found")
    
    # Delete the entry
    await db.comp_entries.delete_one({"id": entry_id})
    
    logger.info(f"Deleted compensation entry {entry_id} ({entry['type']} {entry['days']} days) by {current_admin.name}")
    
    return {
        "ok": True,
        "message": "Entry deleted successfully",
        "deleted_entry": entry
    }

# ============== WORKER COMPENSATION ENDPOINTS ==============

async def calculate_user_year_compensation(user_id: str, year: int) -> dict:
    """Calculate compensation totals for a user for a specific year"""
    # Get or create year balance
    await ensure_year_balance_exists(user_id, year)
    
    # Get year balance
    balance = await db.comp_balance_year.find_one(
        {"user_id": user_id, "year": year},
        {"_id": 0}
    )
    
    opening_base = balance.get("opening_base", 20) if balance else 20
    carry_in = balance.get("carry_in", 0) if balance else 0
    opening_total = opening_base + carry_in
    
    # Get entries for this year
    entries = await db.comp_entries.find(
        {"user_id": user_id, "year": year},
        {"_id": 0}
    ).to_list(10000)
    
    added_total = sum(e.get("days", 0) for e in entries if e.get("type") == "ADD")
    deducted_total = sum(e.get("days", 0) for e in entries if e.get("type") == "DEDUCT")
    
    # Count "C" cells in roster for the year
    roster_data = await db.roster_grid.find(
        {"user_id": user_id, "year": year},
        {"_id": 0}
    ).to_list(100)
    
    used_total = 0
    for roster in roster_data:
        shifts = roster.get("shifts", {})
        used_total += sum(1 for v in shifts.values() if v in ["compensation", "C"])
    
    remaining = opening_total + added_total - deducted_total - used_total
    
    # Sort entries newest first
    sorted_entries = sorted(entries, key=lambda x: x.get("created_at", ""), reverse=True)
    
    return {
        "year": year,
        "opening_base": opening_base,
        "carry_in": carry_in,
        "opening_total": opening_total,
        "added_total": added_total,
        "deducted_total": deducted_total,
        "used_total": used_total,
        "remaining": remaining,
        "entries": sorted_entries
    }

@api_router.get("/compensation/me/years")
async def get_worker_compensation_years(
    current_user: User = Depends(get_current_user)
):
    """
    Get list of years the worker can view compensation for.
    Returns distinct years from comp_balance_year, comp_entries, and roster C cells.
    Excludes future years.
    """
    user_id = current_user.id
    current_year = datetime.now().year
    
    years_set = set()
    
    # Get years from comp_balance_year
    balance_years = await db.comp_balance_year.find(
        {"user_id": user_id},
        {"_id": 0, "year": 1}
    ).to_list(100)
    for b in balance_years:
        years_set.add(b["year"])
    
    # Get years from comp_entries
    entry_years = await db.comp_entries.find(
        {"user_id": user_id},
        {"_id": 0, "year": 1}
    ).to_list(10000)
    for e in entry_years:
        years_set.add(e["year"])
    
    # Get years from roster grid with "C" cells
    roster_data = await db.roster_grid.find(
        {"user_id": user_id},
        {"_id": 0, "year": 1, "shifts": 1}
    ).to_list(1000)
    for roster in roster_data:
        shifts = roster.get("shifts", {})
        has_c = any(v in ["compensation", "C"] for v in shifts.values())
        if has_c:
            years_set.add(roster["year"])
    
    # Always include current year if within range (will auto-create on access)
    if 2026 <= current_year <= 2040:
        years_set.add(current_year)
    
    # Filter: no future years, only within 2026-2040 range, sort descending
    valid_years = sorted([y for y in years_set if y <= current_year and 2026 <= y <= 2040], reverse=True)
    
    return {"years": valid_years}

@api_router.get("/compensation/me")
async def get_worker_compensation(
    year: int,
    current_user: User = Depends(get_current_user)
):
    """
    Get worker's own compensation for a specific year.
    Returns annual balance + entries list (newest first).
    """
    user_id = current_user.id
    current_year = datetime.now().year
    
    # Validate year - range is 2026-2040
    if year < 2026 or year > 2040:
        raise HTTPException(status_code=400, detail="Year must be between 2026 and 2040")
    
    # Block future years
    if year > current_year:
        raise HTTPException(status_code=403, detail="Future year not available")
    
    # Get available years for this user
    years_response = await get_worker_compensation_years(current_user)
    available_years = years_response["years"]
    
    if year not in available_years:
        # Auto-create for current year
        if year == current_year:
            await ensure_year_balance_exists(user_id, year)
        else:
            raise HTTPException(status_code=404, detail=f"No compensation data found for year {year}")
    
    # Calculate compensation
    result = await calculate_user_year_compensation(user_id, year)
    result["user_id"] = user_id
    result["user_name"] = current_user.name
    
    return result

@api_router.put("/users/{user_id}/watch-group")
async def update_user_watch_group(
    user_id: str, 
    update: UserWatchGroupUpdate, 
    current_admin: User = Depends(get_current_admin)
):
    """Update a user's watch group (Admin only)"""
    valid_groups = ["A", "B", "C", "D", "E", "F", "ADMIN"]
    if update.watch_group.upper() not in valid_groups:
        raise HTTPException(status_code=400, detail=f"Invalid watch group. Must be one of: {valid_groups}")
    
    await db.users.update_one(
        {"id": user_id},
        {"$set": {"watch_group": update.watch_group.upper()}}
    )
    
    # Also update any existing roster grid entries
    await db.roster_grid.update_many(
        {"user_id": user_id},
        {"$set": {"watch_group": update.watch_group.upper()}}
    )
    
    return {"message": "Watch group updated successfully"}

@api_router.get("/roster-grid/users-by-watch")
async def get_users_by_watch_group(current_user: User = Depends(get_current_user)):
    """Get all users organized by watch group"""
    users = await db.users.find({}, {"_id": 0, "password_hash": 0}).to_list(1000)
    
    # Organize by watch group
    watch_groups = {"A": [], "B": [], "C": [], "D": [], "E": [], "F": [], "ADMIN": []}
    
    for user in users:
        watch_group = user.get("watch_group")
        if not watch_group:
            # Default assignment based on role
            watch_group = "ADMIN" if user["role"] == "admin" else "A"
        
        if watch_group in watch_groups:
            watch_groups[watch_group].append({
                "id": user["id"],
                "name": user["name"],
                "role": user["role"],
                "watch_group": watch_group
            })
    
    return watch_groups

@api_router.get("/roster-grid/shift-types")
async def get_shift_types():
    """Get all valid shift types with their display names and codes"""
    return {
        "shift_types": [
            {"stored_value": "M", "label": "Morning", "display_letter": "M", "pdf_code": "M"},
            {"stored_value": "E", "label": "Evening", "display_letter": "E", "pdf_code": "E"},
            {"stored_value": "N", "label": "Night", "display_letter": "N", "pdf_code": "N"},
            {"stored_value": "OFF", "label": "Off", "display_letter": "OFF", "pdf_code": "OFF"},
            {"stored_value": "vacation", "label": "Vacation", "display_letter": "V", "pdf_code": "V"},
            {"stored_value": "compensation", "label": "Compensation", "display_letter": "C", "pdf_code": "C"},
        ],
        "display_map": SHIFT_TYPE_TO_DISPLAY,
        "code_map": SHIFT_TYPE_CODES,
        "stored_values": list(VALID_SHIFT_TYPES - {""})
    }

# Roster Publication Endpoints
@api_router.post("/roster/publish")
async def publish_roster(req: RosterPublishRequest, current_admin: User = Depends(get_current_admin)):
    """Publish a roster month for workers to view (Admin only)"""
    # Validate
    if req.year < 2020 or req.year > 2040:
        raise HTTPException(status_code=400, detail="Year must be between 2020 and 2040")
    if req.month < 1 or req.month > 12:
        raise HTTPException(status_code=400, detail="Month must be between 1 and 12")
    
    # Upsert publication record
    now = datetime.now(timezone.utc)
    
    # Check if record exists
    existing = await db.roster_publications.find_one(
        {"year": req.year, "month": req.month},
        {"_id": 0}
    )
    
    if existing:
        # Update existing record
        await db.roster_publications.update_one(
            {"year": req.year, "month": req.month},
            {"$set": {
                "published_by_user_id": current_admin.id,
                "published_by_name": current_admin.name,
                "published_at": now.isoformat(),
                "status": "published",
                "unpublished_reason": None
            }}
        )
        # Fetch updated record
        pub_doc = await db.roster_publications.find_one(
            {"year": req.year, "month": req.month},
            {"_id": 0}
        )
    else:
        # Create new record
        pub_doc = {
            "id": str(uuid.uuid4()),
            "month": req.month,
            "year": req.year,
            "published_by_user_id": current_admin.id,
            "published_by_name": current_admin.name,
            "published_at": now.isoformat(),
            "status": "published",
            "unpublished_reason": None
        }
        await db.roster_publications.insert_one(pub_doc)
        # Remove _id that MongoDB adds
        pub_doc.pop("_id", None)
    
    return {
        "message": f"Roster for {req.month}/{req.year} published successfully",
        "publication": pub_doc
    }

@api_router.post("/roster/unpublish")
async def unpublish_roster(req: RosterUnpublishRequest, current_admin: User = Depends(get_current_admin)):
    """Unpublish a roster month (Admin only)"""
    # Validate
    if req.year < 2020 or req.year > 2040:
        raise HTTPException(status_code=400, detail="Year must be between 2020 and 2040")
    if req.month < 1 or req.month > 12:
        raise HTTPException(status_code=400, detail="Month must be between 1 and 12")
    
    # Check if record exists
    existing = await db.roster_publications.find_one(
        {"year": req.year, "month": req.month},
        {"_id": 0}
    )
    
    if not existing:
        raise HTTPException(status_code=404, detail="Publication record not found")
    
    # Update to unpublished
    await db.roster_publications.update_one(
        {"year": req.year, "month": req.month},
        {"$set": {
            "status": "unpublished",
            "unpublished_reason": req.reason,
            "unpublished_at": datetime.now(timezone.utc).isoformat()
        }}
    )
    
    return {"message": f"Roster for {req.month}/{req.year} unpublished"}

@api_router.get("/roster/published")
async def get_publication_status(month: int, year: int, current_user: User = Depends(get_current_user)):
    """Get publication status for a specific month/year"""
    pub = await db.roster_publications.find_one(
        {"year": year, "month": month},
        {"_id": 0}
    )
    
    if not pub:
        return {
            "is_published": False,
            "publication": None
        }
    
    return {
        "is_published": pub.get("status") == "published",
        "publication": pub
    }

@api_router.get("/roster/published/list")
async def list_published_rosters(current_user: User = Depends(get_current_user)):
    """List all published roster months"""
    publications = await db.roster_publications.find(
        {"status": "published"},
        {"_id": 0}
    ).sort([("year", -1), ("month", -1)]).to_list(100)
    
    return publications

@api_router.get("/performance/stats/{user_id}")
async def get_performance_stats(user_id: str, current_admin: User = Depends(get_current_admin)):
    # Get errors by month for the past year
    one_year_ago = datetime.now(timezone.utc) - timedelta(days=365)
    
    errors = await db.errors.find({
        "user_id": user_id
    }, {"_id": 0}).to_list(1000)
    
    shifts = await db.shifts.find({
        "user_id": user_id
    }, {"_id": 0}).to_list(1000)
    
    # Group by month
    monthly_errors = {}
    monthly_shifts = {}
    
    for error in errors:
        error_date = error['created_at']
        if isinstance(error_date, str):
            error_date = datetime.fromisoformat(error_date)
        month_key = error_date.strftime('%Y-%m')
        monthly_errors[month_key] = monthly_errors.get(month_key, 0) + 1
    
    for shift in shifts:
        shift_date = shift['clock_in']
        if isinstance(shift_date, str):
            shift_date = datetime.fromisoformat(shift_date)
        month_key = shift_date.strftime('%Y-%m')
        monthly_shifts[month_key] = monthly_shifts.get(month_key, 0) + 1
    
    # Get all months in the past year
    months = []
    current_date = datetime.now(timezone.utc)
    for i in range(12):
        month_date = current_date - timedelta(days=30 * i)
        month_key = month_date.strftime('%Y-%m')
        months.insert(0, {
            "month": month_key,
            "errors": monthly_errors.get(month_key, 0),
            "shifts": monthly_shifts.get(month_key, 0)
        })
    
    return {
        "user_id": user_id,
        "monthly_data": months,
        "total_errors": len(errors),
        "total_shifts": len(shifts)
    }

# ============== REQUEST SYSTEM ENDPOINTS ==============

@api_router.post("/requests")
async def create_request(
    request_data: RequestCreate,
    current_user: User = Depends(get_current_user)
):
    """
    Create a new request (Broadcast/Swap/Compensate/Task).
    Role rules:
    - Admin can create: BROADCAST, TASK
    - Worker can create: BROADCAST, SWAP, COMPENSATE
    """
    now = datetime.now(timezone.utc).isoformat()
    req_type = request_data.type
    
    # Role-based permission check
    if current_user.role == "admin":
        if req_type not in [RequestType.BROADCAST, RequestType.TASK]:
            raise HTTPException(status_code=403, detail="Admin can only create Broadcast or Task requests")
    else:  # worker
        if req_type not in [RequestType.BROADCAST, RequestType.SWAP, RequestType.COMPENSATE]:
            raise HTTPException(status_code=403, detail="Worker can only create Broadcast, Swap, or Compensate requests")
    
    # Determine initial status and validate payload based on type
    involved_user_ids = [current_user.id]
    primary_target_user_id = request_data.primary_target_user_id
    status = RequestStatus.PENDING_ADMIN
    
    if req_type == RequestType.BROADCAST:
        # Validate broadcast payload
        payload = request_data.payload
        required_fields = ["title", "start_date", "end_date", "body"]
        for field in required_fields:
            if field not in payload or not payload[field]:
                raise HTTPException(status_code=400, detail=f"Broadcast requires field: {field}")
        
        # Admin creates directly approved broadcasts
        if current_user.role == "admin":
            status = RequestStatus.COMPLETED
        else:
            status = RequestStatus.PENDING_ADMIN
    
    elif req_type == RequestType.SWAP:
        # Validate swap payload
        payload = request_data.payload
        required_fields = ["my_date", "my_shift", "target_user_id", "target_date", "target_shift"]
        for field in required_fields:
            if field not in payload or not payload[field]:
                raise HTTPException(status_code=400, detail=f"Swap requires field: {field}")
        
        # Validate shift codes (M/E/N/OFF/V only, no C)
        valid_swap_codes = ["M", "E", "N", "OFF", "vacation", "V"]
        if payload["my_shift"] not in valid_swap_codes:
            raise HTTPException(status_code=400, detail=f"Invalid my_shift code. Allowed: M/E/N/OFF/V")
        if payload["target_shift"] not in valid_swap_codes:
            raise HTTPException(status_code=400, detail=f"Invalid target_shift code. Allowed: M/E/N/OFF/V")
        
        # Get target user info
        target_user = await db.users.find_one({"id": payload["target_user_id"]}, {"_id": 0})
        if not target_user:
            raise HTTPException(status_code=404, detail="Target user not found")
        
        primary_target_user_id = payload["target_user_id"]
        involved_user_ids.append(primary_target_user_id)
        payload["target_user_name"] = target_user.get("name", "Unknown")
        
        # Swap starts with target worker approval
        status = RequestStatus.PENDING_TARGET
    
    elif req_type == RequestType.COMPENSATE:
        # Validate compensate payload
        payload = request_data.payload
        if "dates" not in payload or not payload["dates"]:
            raise HTTPException(status_code=400, detail="Compensate requires dates array")
        
        dates = payload["dates"]
        if len(dates) > 4:
            raise HTTPException(status_code=400, detail="Maximum 4 days per compensate request")
        
        # Validate that selected dates have M/E/N shifts (working shifts only)
        year = int(dates[0].split("-")[0]) if dates else datetime.now().year
        for date_str in dates:
            parts = date_str.split("-")
            y, m, d = int(parts[0]), int(parts[1]), int(parts[2])
            
            roster = await db.roster_grid.find_one(
                {"user_id": current_user.id, "year": y, "month": m},
                {"_id": 0, "shifts": 1}
            )
            if roster:
                shifts = roster.get("shifts", {})
                day_shift = shifts.get(str(d), "")
                if day_shift not in ["M", "E", "N"]:
                    raise HTTPException(
                        status_code=400, 
                        detail=f"Date {date_str} is not a working shift (M/E/N). Cannot request compensation for OFF/V/C."
                    )
        
        payload["year"] = year
        status = RequestStatus.PENDING_ADMIN
    
    elif req_type == RequestType.TASK:
        # Only admin can create tasks
        if current_user.role != "admin":
            raise HTTPException(status_code=403, detail="Only admin can create tasks")
        
        payload = request_data.payload
        required_fields = ["worker_user_id", "title", "description", "due_date"]
        for field in required_fields:
            if field not in payload or not payload[field]:
                raise HTTPException(status_code=400, detail=f"Task requires field: {field}")
        
        # Get worker info
        worker = await db.users.find_one({"id": payload["worker_user_id"]}, {"_id": 0})
        if not worker:
            raise HTTPException(status_code=404, detail="Worker not found")
        
        primary_target_user_id = payload["worker_user_id"]
        involved_user_ids.append(primary_target_user_id)
        payload["worker_user_name"] = worker.get("name", "Unknown")
        
        status = RequestStatus.PENDING_WORKER
    
    # Create the request document
    request_id = str(uuid.uuid4())
    request_doc = {
        "id": request_id,
        "type": req_type.value,
        "created_by": current_user.id,
        "created_by_username": current_user.name,
        "status": status.value,
        "involved_user_ids": list(set(involved_user_ids)),
        "primary_target_user_id": primary_target_user_id,
        "payload": request_data.payload,
        "admin_reason": None,
        "worker_reason": None,
        "created_at": now,
        "updated_at": now,
        "deleted": False
    }
    
    await db.requests.insert_one(request_doc)
    logger.info(f"Created {req_type.value} request {request_id} by {current_user.name}")
    
    # Return without _id
    request_doc.pop("_id", None)
    return {"ok": True, "request": request_doc}


@api_router.get("/requests")
async def get_requests(
    type: Optional[str] = None,
    q: Optional[str] = None,
    username: Optional[str] = None,
    mine: Optional[int] = None,
    current_user: User = Depends(get_current_user)
):
    """
    Get historical requests with filters.
    - Only shows requests where user is involved (unless admin searching)
    - Admin can filter by username and keyword search
    - Ordered by created_at DESC
    """
    query = {"deleted": {"$ne": True}}
    
    # Type filter
    if type and type != "Total":
        query["type"] = type
    
    # For workers, only show their involved requests
    if current_user.role != "admin" or mine == 1:
        query["involved_user_ids"] = current_user.id
    
    # Admin-only filters
    if current_user.role == "admin":
        if username:
            # Search by involved username
            users = await db.users.find(
                {"name": {"$regex": username, "$options": "i"}},
                {"_id": 0, "id": 1}
            ).to_list(100)
            user_ids = [u["id"] for u in users]
            if user_ids:
                query["involved_user_ids"] = {"$in": user_ids}
            else:
                return {"requests": [], "total": 0}
        
        if q:
            # Keyword search in payload (title, body, description)
            query["$or"] = [
                {"payload.title": {"$regex": q, "$options": "i"}},
                {"payload.body": {"$regex": q, "$options": "i"}},
                {"payload.description": {"$regex": q, "$options": "i"}},
                {"created_by_username": {"$regex": q, "$options": "i"}}
            ]
    
    requests = await db.requests.find(query, {"_id": 0}).sort("created_at", -1).to_list(500)
    
    return {"requests": requests, "total": len(requests)}


@api_router.get("/requests/pending")
async def get_pending_requests(current_user: User = Depends(get_current_user)):
    """
    Get pending requests for dashboard popups.
    - Worker: PENDING_TARGET (swap where I'm target) + PENDING_WORKER (tasks for me)
    - Admin: PENDING_ADMIN (all types waiting for admin)
    """
    pending = []
    
    if current_user.role == "admin":
        # Admin sees all PENDING_ADMIN requests
        admin_pending = await db.requests.find(
            {"status": RequestStatus.PENDING_ADMIN.value, "deleted": {"$ne": True}},
            {"_id": 0}
        ).sort("created_at", -1).to_list(100)
        pending.extend(admin_pending)
    else:
        # Worker sees:
        # 1. Swap requests where they are the target (PENDING_TARGET)
        swap_pending = await db.requests.find(
            {
                "type": RequestType.SWAP.value,
                "status": RequestStatus.PENDING_TARGET.value,
                "primary_target_user_id": current_user.id,
                "deleted": {"$ne": True}
            },
            {"_id": 0}
        ).to_list(100)
        pending.extend(swap_pending)
        
        # 2. Tasks assigned to them (PENDING_WORKER or PROCESSING)
        task_pending = await db.requests.find(
            {
                "type": RequestType.TASK.value,
                "status": {"$in": [RequestStatus.PENDING_WORKER.value, RequestStatus.PROCESSING.value]},
                "primary_target_user_id": current_user.id,
                "deleted": {"$ne": True}
            },
            {"_id": 0}
        ).to_list(100)
        pending.extend(task_pending)
    
    # Sort by created_at DESC
    pending.sort(key=lambda x: x.get("created_at", ""), reverse=True)
    
    return {"pending": pending, "count": len(pending)}


@api_router.post("/requests/{request_id}/action")
async def request_action(
    request_id: str,
    action_data: RequestAction,
    current_user: User = Depends(get_current_user)
):
    """
    Perform action on a request (approve/reject/edit_approve/start/complete/deactivate).
    """
    now = datetime.now(timezone.utc).isoformat()
    
    # Get the request
    request = await db.requests.find_one({"id": request_id, "deleted": {"$ne": True}}, {"_id": 0})
    if not request:
        raise HTTPException(status_code=404, detail="Request not found")
    
    req_type = request["type"]
    current_status = request["status"]
    action = action_data.action
    
    update_fields = {"updated_at": now}
    
    # ============== BROADCAST ACTIONS ==============
    if req_type == RequestType.BROADCAST.value:
        if action == "approve":
            if current_user.role != "admin":
                raise HTTPException(status_code=403, detail="Only admin can approve broadcasts")
            if current_status != RequestStatus.PENDING_ADMIN.value:
                raise HTTPException(status_code=400, detail="Broadcast not pending admin approval")
            update_fields["status"] = RequestStatus.COMPLETED.value
            
        elif action == "reject":
            if current_user.role != "admin":
                raise HTTPException(status_code=403, detail="Only admin can reject broadcasts")
            if current_status != RequestStatus.PENDING_ADMIN.value:
                raise HTTPException(status_code=400, detail="Broadcast not pending admin approval")
            update_fields["status"] = RequestStatus.REJECTED.value
            update_fields["admin_reason"] = action_data.reason or "Rejected by admin"
            
        elif action == "edit_approve":
            if current_user.role != "admin":
                raise HTTPException(status_code=403, detail="Only admin can edit and approve broadcasts")
            if current_status != RequestStatus.PENDING_ADMIN.value:
                raise HTTPException(status_code=400, detail="Broadcast not pending admin approval")
            if action_data.edited_payload:
                update_fields["payload"] = action_data.edited_payload
            update_fields["status"] = RequestStatus.COMPLETED.value
            
        elif action == "deactivate":
            if current_user.role != "admin":
                raise HTTPException(status_code=403, detail="Only admin can deactivate broadcasts")
            update_fields["status"] = RequestStatus.DEACTIVATED.value
            update_fields["admin_reason"] = action_data.reason or "Deactivated by admin"
        else:
            raise HTTPException(status_code=400, detail=f"Invalid action for broadcast: {action}")
    
    # ============== SWAP ACTIONS ==============
    elif req_type == RequestType.SWAP.value:
        payload = request["payload"]
        
        if action == "approve":
            if current_status == RequestStatus.PENDING_TARGET.value:
                # Target worker approving -> send to admin
                if current_user.id != request["primary_target_user_id"]:
                    raise HTTPException(status_code=403, detail="Only target worker can approve at this stage")
                update_fields["status"] = RequestStatus.PENDING_ADMIN.value
                # Add admin to involved users
                admins = await db.users.find({"role": "admin"}, {"_id": 0, "id": 1}).to_list(100)
                admin_ids = [a["id"] for a in admins]
                update_fields["involved_user_ids"] = list(set(request["involved_user_ids"] + admin_ids))
                
            elif current_status == RequestStatus.PENDING_ADMIN.value:
                # Admin final approval -> execute swap
                if current_user.role != "admin":
                    raise HTTPException(status_code=403, detail="Only admin can give final approval")
                
                # Execute the swap in roster
                requester_id = request["created_by"]
                target_id = payload["target_user_id"]
                
                # Parse dates
                my_date = payload["my_date"]  # "YYYY-MM-DD"
                target_date = payload["target_date"]
                
                my_parts = my_date.split("-")
                my_y, my_m, my_d = int(my_parts[0]), int(my_parts[1]), int(my_parts[2])
                
                target_parts = target_date.split("-")
                t_y, t_m, t_d = int(target_parts[0]), int(target_parts[1]), int(target_parts[2])
                
                # Get current shifts
                my_roster = await db.roster_grid.find_one(
                    {"user_id": requester_id, "year": my_y, "month": my_m},
                    {"_id": 0}
                )
                target_roster = await db.roster_grid.find_one(
                    {"user_id": target_id, "year": t_y, "month": t_m},
                    {"_id": 0}
                )
                
                # Swap the shifts
                my_shift_value = payload["my_shift"]
                target_shift_value = payload["target_shift"]
                
                # Update requester's roster: set my_date to target's shift
                await db.roster_grid.update_one(
                    {"user_id": requester_id, "year": my_y, "month": my_m},
                    {"$set": {f"shifts.{my_d}": target_shift_value}},
                    upsert=True
                )
                
                # Update target's roster: set target_date to requester's shift
                await db.roster_grid.update_one(
                    {"user_id": target_id, "year": t_y, "month": t_m},
                    {"$set": {f"shifts.{t_d}": my_shift_value}},
                    upsert=True
                )
                
                update_fields["status"] = RequestStatus.COMPLETED.value
                logger.info(f"Swap executed: {requester_id} <-> {target_id}")
            else:
                raise HTTPException(status_code=400, detail="Swap not in approvable state")
                
        elif action == "reject":
            if current_status == RequestStatus.PENDING_TARGET.value:
                # Target worker rejecting
                if current_user.id != request["primary_target_user_id"]:
                    raise HTTPException(status_code=403, detail="Only target worker can reject at this stage")
                update_fields["status"] = RequestStatus.REJECTED.value
                update_fields["worker_reason"] = action_data.reason or "Rejected by target worker"
                
            elif current_status == RequestStatus.PENDING_ADMIN.value:
                # Admin rejecting
                if current_user.role != "admin":
                    raise HTTPException(status_code=403, detail="Only admin can reject at this stage")
                update_fields["status"] = RequestStatus.REJECTED.value
                update_fields["admin_reason"] = action_data.reason or "Rejected by admin"
            else:
                raise HTTPException(status_code=400, detail="Swap not in rejectable state")
        else:
            raise HTTPException(status_code=400, detail=f"Invalid action for swap: {action}")
    
    # ============== COMPENSATE ACTIONS ==============
    elif req_type == RequestType.COMPENSATE.value:
        if action == "approve":
            if current_user.role != "admin":
                raise HTTPException(status_code=403, detail="Only admin can approve compensate requests")
            if current_status != RequestStatus.PENDING_ADMIN.value:
                raise HTTPException(status_code=400, detail="Compensate not pending admin approval")
            
            payload = request["payload"]
            dates = payload["dates"]
            requester_id = request["created_by"]
            requester_name = request["created_by_username"]
            year = payload.get("year", int(dates[0].split("-")[0]))
            
            # Set selected dates to "C" in roster
            for date_str in dates:
                parts = date_str.split("-")
                y, m, d = int(parts[0]), int(parts[1]), int(parts[2])
                
                await db.roster_grid.update_one(
                    {"user_id": requester_id, "year": y, "month": m},
                    {"$set": {f"shifts.{d}": "compensation"}},
                    upsert=True
                )
            
            # Create compensation DEDUCT entry
            entry_id = str(uuid.uuid4())
            comp_entry = {
                "id": entry_id,
                "user_id": requester_id,
                "year": year,
                "type": "DEDUCT",
                "days": len(dates),
                "note": f"Worker {requester_name} requested C days",
                "created_by": current_user.id,
                "created_by_name": current_user.name,
                "created_at": now,
                "linked_dates": dates
            }
            await db.comp_entries.insert_one(comp_entry)
            
            update_fields["status"] = RequestStatus.COMPLETED.value
            logger.info(f"Compensate approved for {requester_name}: {len(dates)} days")
            
        elif action == "reject":
            if current_user.role != "admin":
                raise HTTPException(status_code=403, detail="Only admin can reject compensate requests")
            if current_status != RequestStatus.PENDING_ADMIN.value:
                raise HTTPException(status_code=400, detail="Compensate not pending admin approval")
            update_fields["status"] = RequestStatus.REJECTED.value
            update_fields["admin_reason"] = action_data.reason or "Rejected by admin"
        else:
            raise HTTPException(status_code=400, detail=f"Invalid action for compensate: {action}")
    
    # ============== TASK ACTIONS ==============
    elif req_type == RequestType.TASK.value:
        if action == "start":
            if current_user.id != request["primary_target_user_id"]:
                raise HTTPException(status_code=403, detail="Only assigned worker can start the task")
            if current_status != RequestStatus.PENDING_WORKER.value:
                raise HTTPException(status_code=400, detail="Task not pending worker start")
            update_fields["status"] = RequestStatus.PROCESSING.value
            if action_data.comment:
                update_fields["payload.worker_comment"] = action_data.comment
                
        elif action == "reject":
            if current_user.id != request["primary_target_user_id"]:
                raise HTTPException(status_code=403, detail="Only assigned worker can reject the task")
            if current_status != RequestStatus.PENDING_WORKER.value:
                raise HTTPException(status_code=400, detail="Task not pending worker")
            update_fields["status"] = RequestStatus.REJECTED.value
            update_fields["worker_reason"] = action_data.reason or "Rejected by worker"
            
        elif action == "complete":
            if current_user.id != request["primary_target_user_id"]:
                raise HTTPException(status_code=403, detail="Only assigned worker can complete the task")
            if current_status != RequestStatus.PROCESSING.value:
                raise HTTPException(status_code=400, detail="Task not in processing state")
            update_fields["status"] = RequestStatus.COMPLETED.value
            if action_data.comment:
                update_fields["payload.completion_comment"] = action_data.comment
        else:
            raise HTTPException(status_code=400, detail=f"Invalid action for task: {action}")
    
    else:
        raise HTTPException(status_code=400, detail=f"Unknown request type: {req_type}")
    
    # Apply the update
    await db.requests.update_one({"id": request_id}, {"$set": update_fields})
    
    # Fetch updated request
    updated = await db.requests.find_one({"id": request_id}, {"_id": 0})
    
    logger.info(f"Request {request_id} action '{action}' by {current_user.name}")
    return {"ok": True, "request": updated}


@api_router.delete("/requests/{request_id}")
async def delete_request(
    request_id: str,
    current_admin: User = Depends(get_current_admin)
):
    """Soft delete a request (admin only)."""
    result = await db.requests.update_one(
        {"id": request_id},
        {"$set": {"deleted": True, "updated_at": datetime.now(timezone.utc).isoformat()}}
    )
    
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Request not found")
    
    logger.info(f"Request {request_id} soft-deleted by {current_admin.name}")
    return {"ok": True, "message": "Request deleted"}


@api_router.get("/requests/broadcasts/active")
async def get_active_broadcasts(current_user: User = Depends(get_current_user)):
    """
    Get active (approved/completed) broadcasts for dashboard display.
    Only shows broadcasts within their date range.
    """
    today = datetime.now().strftime("%Y-%m-%d")
    
    broadcasts = await db.requests.find(
        {
            "type": RequestType.BROADCAST.value,
            "status": RequestStatus.COMPLETED.value,
            "deleted": {"$ne": True},
            "payload.start_date": {"$lte": today},
            "payload.end_date": {"$gte": today}
        },
        {"_id": 0}
    ).sort("created_at", -1).to_list(50)
    
    return {"broadcasts": broadcasts}


@api_router.post("/requests/{request_id}/attachment")
async def upload_task_attachment(
    request_id: str,
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_user)
):
    """Upload attachment for a task (worker completing task)."""
    # Get the request
    request = await db.requests.find_one({"id": request_id, "deleted": {"$ne": True}}, {"_id": 0})
    if not request:
        raise HTTPException(status_code=404, detail="Request not found")
    
    # Verify it's a task and user is the assigned worker
    if request["type"] != "TASK":
        raise HTTPException(status_code=400, detail="Attachments only allowed for tasks")
    
    if request["primary_target_user_id"] != current_user.id:
        raise HTTPException(status_code=403, detail="Only assigned worker can upload attachments")
    
    # Save the file
    file_id = str(uuid.uuid4())
    file_ext = Path(file.filename).suffix if file.filename else ""
    safe_filename = f"task_{request_id}_{file_id}{file_ext}"
    file_path = UPLOAD_DIR / safe_filename
    
    try:
        contents = await file.read()
        with open(file_path, "wb") as f:
            f.write(contents)
        
        # Update request with attachment info
        attachment_info = {
            "file_id": file_id,
            "filename": file.filename,
            "path": f"/api/uploads/{safe_filename}",
            "uploaded_at": datetime.now(timezone.utc).isoformat(),
            "uploaded_by": current_user.id
        }
        
        await db.requests.update_one(
            {"id": request_id},
            {"$set": {"payload.attachment": attachment_info, "updated_at": datetime.now(timezone.utc).isoformat()}}
        )
        
        logger.info(f"Task attachment uploaded: {safe_filename} for request {request_id}")
        return {"ok": True, "attachment": attachment_info}
        
    except Exception as e:
        logger.error(f"Error uploading attachment: {e}")
        raise HTTPException(status_code=500, detail="Failed to upload attachment")


@api_router.get("/uploads/{filename}")
async def serve_upload(filename: str, current_user: User = Depends(get_current_user)):
    """Serve uploaded files."""
    file_path = UPLOAD_DIR / filename
    if not file_path.exists():
        raise HTTPException(status_code=404, detail="File not found")
    
    return FileResponse(file_path)


# Include the router
app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get('CORS_ORIGINS', '*').split(','),
    allow_methods=["*"],
    allow_headers=["*"],
)

logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()