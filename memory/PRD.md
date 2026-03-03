# ShiftFlow - Shift Worker Management Application

## Original Problem Statement
Build a comprehensive shift worker management application with:
- Reminders for employees to sign in
- A system for recording incidents
- A messaging option
- User-specific preferences
- Performance tracking

## Core Requirements
- **Authentication:** Login by username/password (previously email), Admin-only user registration
- **User Management (Admin):** View, create, edit, delete all users with Watch Group assignment
- **Dashboards & Roles:** Separate dashboards for admins and employees, Profile page with photo upload and password change, Light/Dark theme selection
- **Roster:** PDF upload/preview/download + Manual Roster Grid Editor
- **Tasks:** Admins can create and distribute tasks to employees
- **Incidents/Errors:** Admins can log errors against employees
- **Shift Swaps:** Multi-stage approval process with edit/delete history
- **Messaging:** Broadcast messages (admin) + Private messages (all users)
- **Performance:** Point-based system with grades (A-F), achievements tracking
- **Requests System:** Unified request system with Broadcast, Swap, Compensate, and Task workflows
- **Logs System:** Shared shift logs with time-window access control and display_name support
- **Admin Templates:** Upload default templates for system exports

## Technology Stack
- **Frontend:** React, TailwindCSS, Shadcn/UI, Axios
- **Backend:** FastAPI, Pydantic, Motor (async MongoDB driver)
- **Database:** MongoDB
- **Authentication:** JWT tokens

---

## What's Been Implemented

### March 3, 2026 - Logs Enhancements & Export Fix ✅
**History shows only past/current dates, export matches template structure with complete data**

**Changes:**

**1. History Future Date Filter:**
- History endpoint now filters out future dates
- Only shows current and past roster-based records
- Example: Shows 55 dates for 2026 (up to today), not 322 (full year)

**2. Export Completeness:**
- Includes ALL data visible in history: date, shift, UTC time, employee names, notes with timestamps, attachments
- Generates Word document with proper tables matching template structure
- Columns: OFFICERS NAME | SIGN | Display Name | Username
- Notes appear as nested rows with timestamp and attachment references

**3. Export Template Structure:**
- DATE headers in DD/MM/YYYY format
- Shift sections: MORNING/EVENING/NIGHT with UTC windows
- Tables for each shift with employee data
- Footer: "** NOTE: BY SIGNING YOU ACCEPT TO TAKE SHIFT RESPONSIBILITY **"

**4. Export Filters:**
- Date range selection (start date, end date)
- Future end dates are automatically capped to today
- Future-only date ranges return error

**Backend Changes:**
- `/app/backend/server.py` - Updated `/api/logs/history` to filter future dates
- `/app/backend/server.py` - Rewrote `/api/logs/export` with table structure and complete data

**Testing:** 100% backend (17/17) + frontend tests passed (iteration_7.json)

---

### March 3, 2026 - Logs Feature Refinement ✅
**Roster-driven history, year filter, export to Word document**

**New Features:**

**1. Roster-Driven History:**
- History shows ALL employees from roster automatically (not just those with notes)
- Records auto-generated from roster grid - notes are optional additions
- Grouped by DATE (descending) → SHIFT (M, E, N) → Employees
- Empty shifts (no employees assigned) are hidden

**2. History Structure:**
- Date headers with shift sections underneath
- Each shift shows: `[ Morning | UTC 11:00 - 19:00 ]`
- UTC time windows: M=11:00-19:00, E=19:00-03:00, N=03:00-11:00
- Employees listed with username and display_name
- Expandable dropdown for notes (if employee has notes)

**3. Year Filter:**
- Dropdown shows available years from roster data
- Defaults to current year if available
- Supports 2024-2040 range

**4. Export Feature (Admin only):**
- Export button in History dialog
- Date range picker (start date, end date)
- Generates Word document (.docx) using admin template
- Includes all roster records and nested notes

**5. UI Rename:**
- "Add Log" → "Add Note"
- Reflects that notes are additions to auto-generated records

**Backend Endpoints Added:**
- `GET /api/logs/years` - Returns available years from roster
- `GET /api/logs/history?year=YYYY` - Roster-driven history by year
- `GET /api/logs/export?start_date=&end_date=` - Export as Word doc (admin only)

**Files Changed:**
- `/app/backend/server.py` - Added 3 new logs endpoints
- `/app/frontend/src/components/LogsSection.js` - Complete rewrite with new history structure
- `/app/backend/requirements.txt` - Added python-docx

---

### March 3, 2026 - Logs & Active Shifts Bug Fix ✅
**Fixed database collection name typo causing Logs and Active Shifts to show empty data**

**Bug Fixed:**
- Backend was using `db.roster_grids` (plural) instead of `db.roster_grid` (singular) in 4 locations
- This caused `/api/shifts/on-duty` and `/api/notebook/notes/today` to return empty arrays
- Affected endpoints: shift access check, on-duty workers, notebook access, today's logs

**Files Changed:**
- `/app/backend/server.py` - Fixed 4 occurrences of `roster_grids` → `roster_grid`

**Result:**
- Active Shifts now correctly shows on-duty employees (3 workers on Morning shift)
- Logs section now shows 4 employee shift records with nested user notes
- HTM's test note properly appears nested under their shift record

---

### March 3, 2026 - Worker→Employee Rename, Display Name, Logs Refactor ✅
**Global rename from Worker to Employee, added display_name field, refactored Notebook to Logs**

**Changes Made:**

**1. Global Naming Update (Worker → Employee):**
- All UI text changed from "Worker" to "Employee"
- Stats card: "Total Employees"
- Role labels: "Employee" instead of "worker"
- Shift messages: "No employees on roster for this shift"
- User management: role dropdown shows "Employee"

**2. Display Name Feature:**
- Added `display_name` field to User model in backend
- Profile page: new "Display Name" input with Save button
- Display name shown across system (sidebar, logs, active shifts)
- Fallback to username if display_name not set

**3. Logs Refactor (formerly Notebook):**
- Renamed "Shift Notebook" to "Logs" throughout UI
- Created new `/app/frontend/src/components/LogsSection.js`
- Shows shift records for employees on active shift
- Each employee record expandable to show their notes
- Admin notes shown separately in "Admin Notes" section
- Collapsible design with nested user notes

**4. Active Shifts Integration:**
- Now shows `display_name` (fallback to username)
- Excludes admin users from active shift list
- Integrated with roster grid for accurate data

**5. Logs Access Rules:**
- Access windows based on Muscat time:
  - Morning: 06:00-16:00 (M shift employees)
  - Evening: 14:00-00:00 (E shift employees)
  - Night: 22:00-08:00 (N shift employees)
- Admins always have full access
- Non-active employees see view-only mode

**Backend Changes:**
- Added `display_name` to User, UserCreate, AdminUserCreate models
- Added `PUT /api/users/display-name` endpoint
- Added `GET /api/users/me` endpoint
- Updated `/api/shifts/on-duty` to exclude admins and use display_name
- Updated `/api/notebook/access` to return display_name
- Updated `/api/notebook/notes/today` to return shift records with nested notes

**Files Changed:**
- `/app/backend/server.py` - Added display_name support, logs access, shift records
- `/app/frontend/src/components/DashboardLayout.js` - getRoleLabel helper, display_name
- `/app/frontend/src/components/LogsSection.js` - NEW (replaced NotebookSection)
- `/app/frontend/src/components/UserManagement.js` - Worker→Employee rename
- `/app/frontend/src/pages/AdminDashboard.js` - Employees, LogsSection
- `/app/frontend/src/pages/WorkerDashboard.js` - Employees, LogsSection
- `/app/frontend/src/pages/ProfilePage.js` - Display Name field

---

### March 3, 2026 - Notebook, Time Display, Mobile Menu Fix & Template Upload ✅
**Added shift notebook system, live time displays, mobile menu scrollability, and admin template upload**

**Changes Made:**

**1. Mobile Menu Fix:**
- Fixed sidebar/drawer to be fully scrollable on mobile
- Uses flex layout with fixed header/footer and scrollable nav
- Added safe-area-bottom support for mobile browsers
- Menu panel now uses full viewport height properly

**2. Live Time Display:**
- Created `/app/frontend/src/components/TimeDisplay.js`
- Shows Muscat Time (GMT+4) and UTC Time side by side
- Updates every second with live clock
- Displays both date and time

**3. Shift Notebook Feature:**
- Created `/app/frontend/src/components/NotebookSection.js`
- Full CRUD operations for notes with color themes
- Features: title (optional), body, color theme, attachments
- Auto-stores: user name, username, shift code, note date, UTC time
- History view with pagination
- Admin can delete any note

**4. Notebook Access Policy (Shift-Based):**
- Note windows based on Muscat time:
  - Morning: 06:00-16:00 (1hr before/after M shift)
  - Evening: 14:00-00:00 (1hr before/after E shift)
  - Night: 22:00-08:00 (crosses midnight)
- Only users in active shift window can add notes
- Admins have full access always
- Others can view notes (read-only)

**5. Admin Template Upload:**
- New "Export Template" section in Profile page (admin only)
- Upload template file for default system exports
- View current template, download, or delete
- Template stored in database and filesystem

**Backend Endpoints Added:**
- `GET /api/time/current` - Get Muscat and UTC time
- `GET /api/notebook/access` - Check user's note access based on shift
- `POST /api/notebook/notes` - Create a note
- `POST /api/notebook/notes/{id}/attachment` - Upload attachment
- `GET /api/notebook/notes` - Get notes with pagination
- `GET /api/notebook/notes/today` - Get today's notes
- `DELETE /api/notebook/notes/{id}` - Delete note (admin)
- `POST /api/admin/template/upload` - Upload template
- `GET /api/admin/template/current` - Get current template info
- `GET /api/admin/template/download` - Download template
- `DELETE /api/admin/template` - Delete template

**Files Changed/Added:**
- `/app/frontend/src/components/DashboardLayout.js` - Fixed mobile menu scroll
- `/app/frontend/src/components/TimeDisplay.js` - NEW
- `/app/frontend/src/components/NotebookSection.js` - NEW
- `/app/frontend/src/pages/AdminDashboard.js` - Added TimeDisplay + Notebook
- `/app/frontend/src/pages/WorkerDashboard.js` - Added TimeDisplay + Notebook
- `/app/frontend/src/pages/ProfilePage.js` - Added Template section
- `/app/frontend/src/index.css` - Added safe-area-bottom CSS
- `/app/backend/server.py` - Added all notebook and template endpoints

---

### March 3, 2026 - Mobile-Friendly Layout & Smart Navigation Menu ✅
**Complete UI/UX overhaul with responsive design and collapsible sidebar navigation**

**Changes Made:**

**1. New DashboardLayout Component:**
- Created `/app/frontend/src/components/DashboardLayout.js` - reusable layout with sidebar
- Desktop: Semi-dark collapsible left sidebar (expanded: 256px, collapsed: 64px)
- Mobile: Hamburger menu triggering slide-out drawer from left
- Remembers collapsed/expanded state in localStorage

**2. Sidebar Features:**
- Semi-dark theme (slate-900 background)
- Logo and ShiftFlow branding at top
- User welcome section with name and role
- All menu items with icons + text labels
- Bottom actions: Refresh, Profile, Logout
- Smooth expand/collapse animation

**3. Dashboard Tab Added:**
- New "Dashboard" menu item at TOP of navigation
- Dashboard is the default landing page after login
- Contains: Stats cards, Active Shifts, Employee of Month, Performance Ranking, Active Broadcasts, Pending Requests

**4. Menu Items by Role:**
- **Admin:** Dashboard, Users, Errors, Private Messages, Roaster, Requests, Awards, Performance
- **Worker:** Dashboard, My Tasks, Private Messages, Roaster, My Shifts, Requests, Awards

**5. Removed/Restructured Tabs:**
- Removed old tab bar navigation system
- Removed Broadcast, Swap, Task tabs (consolidated into Requests)
- Removed Messages tab from Worker (use Private Messages instead)

**6. Mobile Responsiveness:**
- All cards, dialogs, and forms adjusted for mobile screens
- RoasterManagement: responsive file list, buttons adapt to screen size
- CSS utilities added for horizontal scroll containers with custom scrollbar
- Dialog max-width set to 95vw on mobile

**Files Changed:**
- `/app/frontend/src/components/DashboardLayout.js` - NEW
- `/app/frontend/src/pages/AdminDashboard.js` - Complete rewrite
- `/app/frontend/src/pages/WorkerDashboard.js` - Complete rewrite
- `/app/frontend/src/components/RoasterManagement.js` - Mobile improvements
- `/app/frontend/src/index.css` - Added responsive utility classes

---

### February 24, 2026 - UI Cleanup & Dashboard Enhancements ✅
**Removed redundant stat boxes and tabs, added Active Shifts and Performance Ranking sections**

**Changes Made:**

**1. Stat Box Removals (Both Dashboards):**
- Removed "Pending Tasks" stat box
- Removed "Total Errors" stat box  
- Removed "Clock In/Out" card from Worker Dashboard

**2. Active Shifts Section (New):**
- Added `/api/shifts/on-duty` endpoint using Muscat timezone (GMT+4)
- Shift times: Morning (M) 07:00-15:00, Evening (E) 15:00-23:00, Night (N) 23:00-07:00
- Displays current shift type, Muscat time, roster date
- Shows list of on-duty workers from roster with watch groups
- Badge highlights current user on Worker Dashboard

**3. Performance Ranking Section (New):**
- Added `/api/performance/ranking` endpoint
- Shows top 5 performers for current month
- Ranked list with gold/silver/bronze styling for top 3
- Displays: name, points, errors, achievements, grade badge
- Worker Dashboard highlights current user's position

**4. Tab Removals:**
- **Admin Dashboard:** Removed Tasks, Broadcast, Swaps tabs (now 7 tabs: Users, Errors, Private, Roaster, Requests, Awards, Performance)
- **Worker Dashboard:** Removed Messages, Swaps tabs (now 6 tabs: Tasks, Private, Roaster, My Shifts, Requests, Awards)

**Backend Endpoints Added:**
- `GET /api/shifts/on-duty` - Returns current shift info with on-duty workers
- `GET /api/performance/ranking` - Returns ranked performance list

**Files Changed:**
- `/app/backend/server.py`: Added timezone-aware shift calculation and ranking endpoints
- `/app/frontend/src/pages/AdminDashboard.js`: UI cleanup, new sections
- `/app/frontend/src/pages/WorkerDashboard.js`: UI cleanup, new sections

---

### February 3, 2026 - Dashboard + Request UI Fixes ✅
**Fixed worker dropdown, attachment support, and ensured dashboard components render correctly**

**1. Worker Dropdown Fix (Swap + Task)**
- Fixed `fetchWorkers` to handle both array and `{workers:[]}` response formats
- Removed duplicate `/api/users/workers` endpoint from backend
- Target worker dropdown now shows all workers (no watch restriction)

**2. Task Attachment Support**
- Added `POST /api/requests/:id/attachment` endpoint for file upload
- Added `GET /api/uploads/:filename` endpoint to serve uploaded files
- Worker can optionally attach files when completing tasks
- Files stored in `/app/backend/uploads/` with unique names

**3. Dashboard Components**
- `ActiveBroadcasts.js`: Shows COMPLETED broadcasts within date range
- `PendingRequestsCards.js`: Shows pending requests based on role
  - Worker: PENDING_TARGET (swap), PENDING_WORKER/PROCESSING (task)
  - Admin: PENDING_ADMIN (broadcast, swap, compensate)
- Complete dialog includes optional file attachment for tasks

**Files Changed:**
- `/app/backend/server.py`: Added attachment endpoints, removed duplicate
- `/app/frontend/src/components/RequestsTab.js`: Fixed fetchWorkers
- `/app/frontend/src/components/PendingRequestsCards.js`: Added attachment UI

---

### February 3, 2026 - Broadcast Workflow Complete (Stage 3) ✅
**Yellow-themed Broadcast system with full approval workflow**

**Backend Rules Enforced:**
- Admin creates broadcast → auto-COMPLETED (visible immediately)
- Worker creates broadcast → PENDING_ADMIN
- Admin actions: approve, reject (with reason), edit-then-approve, deactivate (with reason)
- `GET /api/requests/broadcasts/active` returns broadcasts within date range

**Frontend Components:**
- **ActiveBroadcasts.js**: Yellow-themed section above tabs showing active broadcasts
  - Title with "Active" badge
  - Date range, reporter username
  - Body content
- **PendingRequestsCards.js**: Now includes "Edit & Approve" button for broadcasts
  - Opens dialog with editable fields (title, dates, body)
  - Approve/Reject/Edit & Approve buttons

**Admin Pending Card Actions:**
- **Approve**: Status → COMPLETED, appears in dashboard broadcasts
- **Edit & Approve**: Edit fields then approve
- **Reject**: Status → REJECTED with reason

**Files Changed:**
- `/app/frontend/src/components/ActiveBroadcasts.js`: New component
- `/app/frontend/src/components/PendingRequestsCards.js`: Added Edit & Approve
- `/app/frontend/src/pages/AdminDashboard.js`: Added ActiveBroadcasts
- `/app/frontend/src/pages/WorkerDashboard.js`: Added ActiveBroadcasts

---

### February 3, 2026 - Requests Tab Stage 2 UI Wiring ✅
**Dashboard Pending Cards + Roster-Based Pickers**

**1. Pending Requests Cards (Dashboard)**
- New `PendingRequestsCards.js` component
- Shows above tabs on both Admin and Worker dashboards
- Orange theme with bell icon
- Admin sees: PENDING_ADMIN requests (Broadcast, Swap, Compensate)
- Worker sees: PENDING_TARGET (Swap) + PENDING_WORKER (Task)
- Each card shows: type badge, requester, details, action buttons
- Actions: Approve/Reject (admin), Start/Complete (worker task)

**2. Swap Dialog Improvements**
- Roster-based date picker for "Your Shift" section
- Month selector with calendar grid showing actual roster data
- Only M/E/N/OFF/V shifts are selectable (C excluded)
- Searchable worker dropdown for target selection
- Separate month selector for target worker's roster
- Summary line showing the exchange

**3. Compensate Dialog**
- Roster grid shows only M/E/N (working) days as selectable (green)
- OFF/V/C days greyed out and disabled
- Max 4 days selection enforced
- Counter shows "Selected: X/4 days"

**4. Task Dialog**
- "Assign To" worker dropdown
- Title, Description, Due Date fields
- Creates PENDING_WORKER request

**Files Changed:**
- `/app/frontend/src/components/PendingRequestsCards.js`: New component
- `/app/frontend/src/components/RequestsTab.js`: Updated swap/compensate dialogs
- `/app/frontend/src/pages/AdminDashboard.js`: Added PendingRequestsCards
- `/app/frontend/src/pages/WorkerDashboard.js`: Added PendingRequestsCards

---

### January 27, 2026 - Requests Tab System ✅
**Phase 5 / Step 6: Complete Request Management System**

**Backend - Request Model & Endpoints:**
- New `requests` collection with unified model:
  - Fields: id, type, created_by, status, involved_user_ids, primary_target_user_id, payload, admin_reason, worker_reason, created_at, updated_at, deleted (soft delete)
  - Types: BROADCAST, SWAP, COMPENSATE, TASK
  - Statuses: PENDING_TARGET, PENDING_ADMIN, PENDING_WORKER, PROCESSING, COMPLETED, REJECTED, CANCELED, DEACTIVATED

**API Endpoints:**
- `POST /api/requests` - Create request (role-based: Admin=Broadcast+Task, Worker=Broadcast+Swap+Compensate)
- `GET /api/requests` - Historical list with filters (type, username, keyword search for admin)
- `GET /api/requests/pending` - Pending items for dashboard popups
- `POST /api/requests/:id/action` - Perform action (approve/reject/edit_approve/start/complete/deactivate)
- `DELETE /api/requests/:id` - Soft delete (admin only)
- `GET /api/requests/broadcasts/active` - Active broadcasts for dashboard
- `GET /api/users/workers` - Worker list for selection dropdowns

**Frontend - RequestsTab Component:**
- New Request section with 4 themed buttons:
  - Broadcast (Yellow) - Admin + Worker
  - Swap (Green) - Worker only
  - Compensate (Blue) - Worker only
  - Task (Red) - Admin only
- Historical section with filters and request cards showing theme colors, status badges, action buttons

**Workflows Implemented:**

A) **Broadcast (Yellow):**
- Worker creates → PENDING_ADMIN → Admin approve/reject/edit-then-approve
- Admin creates → auto COMPLETED
- Admin can deactivate with reason

B) **Swap (Green):**
- Worker selects: my_date+shift, target_user+date+shift (M/E/N/OFF/V only, no C)
- Flow: PENDING_TARGET → target approves → PENDING_ADMIN → admin approves → COMPLETED
- On final approval: roster cells swapped

C) **Compensate (Blue):**
- Worker selects working shifts only (M/E/N), max 4 days
- Flow: PENDING_ADMIN → admin approves → COMPLETED
- On approval: roster set to "C" + DEDUCT entry created with note "Worker <name> requested C days"

D) **Task (Red):**
- Admin creates with: worker, title, description, due_date
- Flow: PENDING_WORKER → worker Start/Reject → PROCESSING → worker Complete → COMPLETED

**Files Changed:**
- `/app/backend/server.py`: Added Request models, 7 new endpoints
- `/app/frontend/src/components/RequestsTab.js`: New component (~750 lines)
- `/app/frontend/src/pages/AdminDashboard.js`: Imported RequestsTab
- `/app/frontend/src/pages/WorkerDashboard.js`: Imported RequestsTab

---

### January 27, 2026 - Compensation System Updates ✅
**Updates to compensation formula and year range**

- `used_total` = COUNT of roster "C" cells (display only, does NOT affect remaining)
- Formula: `remaining(Y) = 20 + added_total(Y) - deducted_total(Y) + remaining(Y-1)`
- Year range: 2026-2040 (admin can view future years, workers blocked)

---

### January 27, 2026 - Deduct-with-Dates Workflow ✅
**Enhancement: Deduct compensation days with roster date selection**

**Backend Endpoints:**
- `GET /api/roster-grid/dates?year=&month=&user_id=` - Returns roster dates with current codes for date picker
- `POST /api/compensation/deduct-with-dates` - Creates DEDUCT entry AND updates roster cells to "C"
  - Body: `{ user_id, year, dates: ["YYYY-MM-DD", ...], note }`
  - Validates: note required, dates not empty, dates in correct year, no future years
  - Stores `linked_dates` in comp_entries for history
  - Returns: `{ ok, entry, roster_updates }`

**Frontend Changes:**
- Deduct dialog now shows date picker grid from roster data
- Month selector to browse different months
- Visual date grid: 
  - Already-C dates disabled (red)
  - Selected dates highlighted (orange)
  - Current roster codes shown per date
- Auto-calculated days count shown
- Note required
- After submit: roster grid refreshes to show new "C" cells

**Delete Entry Behavior:**
- Deletes entry from comp_entries (affects balance calculation)
- Does NOT auto-revert roster cells (roster remains as executed)

**Files Changed:**
- `/app/backend/server.py`: Added CompensationDeductWithDates model, 2 new endpoints
- `/app/frontend/src/components/CompensationTable.js`: New deduct dialog with date picker
- `/app/frontend/src/components/RoasterManagement.js`: Added roster refresh callback

---

### January 27, 2026 - Compensation Carryover Formula & Admin Future Year Access ✅
**Enhancement: Updated carryover formula and enabled admin future year planning**

**Formula Updated:**
- `remaining(Y) = 20 + added_total(Y) - deducted_total(Y) + remaining(Y-1)`
- Recursive calculation from base year 2020
- Opening base is always 20 per year (not carried over)
- Previous year's `remaining` becomes this year's carryover (`prev_remaining`)

**Backend Changes:**
- `calculate_year_remaining()` - New recursive helper function
- `GET /api/compensation?year=YYYY` - Admin can now access future years (up to 2050)
- Worker endpoints still block future years with 403
- Fixed `totals` response to use `total_prev_remaining` instead of non-existent `total_used`

**Frontend Changes:**
- Admin year selector now includes future years (current year + 2)
- Workers still restricted to current and past years only

**Testing Verification:**
- Admin can query 2027 (future) - PASS
- Worker gets 403 for 2027 (future) - PASS  
- Carryover formula verified across 2024→2025→2026→2027 - PASS

**Files Changed:**
- `/app/backend/server.py`: Updated helper functions and GET /api/compensation endpoint
- `/app/frontend/src/components/CompensationTable.js`: Admin years includes future years

---

### January 27, 2026 - Worker Compensation Visibility + Years Dropdown ✅
**Enhancement: Workers can now view their own compensation data**

**Backend Endpoints:**
- `GET /api/compensation/me/years` - Returns list of years worker can view (from comp_balance_year, comp_entries, roster C cells). Excludes future years.
- `GET /api/compensation/me?year=YYYY` - Returns worker's own compensation for a year. Returns 403 for future years, 404 for years with no data.
- Auto-creates current year record on first access

**Frontend Changes:**
- Worker view: "My Compensation Balance" title
- Year dropdown built from `/api/compensation/me/years` response (only available years, no future)
- Balance summary cards: Opening, Added, Deducted, Used, Remaining
- Entry history list (read-only, no Add/Deduct/Delete buttons)
- Admin view unchanged (full access)

**Files Changed:**
- `/app/backend/server.py`: Added 2 new worker endpoints + helper functions
- `/app/frontend/src/components/CompensationTable.js`: Separate worker/admin views

---

### January 27, 2026 - Annual Compensation System with Carryover + Entry History ✅
**Major Refactor: Replaced monthly balance with annual balance system**

**Data Model Changes:**
- New collection `comp_balance_year`: user_id, year, opening_base (default 20), carry_in, created_at, updated_at
- New collection `comp_entries`: id, user_id, year, type ("ADD"/"DEDUCT"), days, note, created_by, created_by_name, created_at, linked_dates (optional)
- Auto-initialization: When year is first accessed, carry_in is computed from previous year's remaining

**Calculation Rules (Updated):**
- opening_total = 20 (fixed base each year)
- added_total = sum of ADD entries
- deducted_total = sum of DEDUCT entries  
- prev_remaining = remaining balance from previous year (recursive)
- remaining = opening_total + added_total - deducted_total + prev_remaining

**Backend Endpoints:**
- `GET /api/compensation?year=YYYY` - Returns all users' annual balances with entries history (admin)
- `POST /api/compensation/entry` - Create ADD or DEDUCT entry (admin only)
- `DELETE /api/compensation/entry/:id` - Delete entry (admin only)

**Frontend Changes:**
- Admin: Year selector (2020-2040), Add/Deduct buttons, History dropdown with delete
- Worker: Read-only view with balance cards and entry history
- Totals row at bottom (admin view)

**Files Changed:**
- `/app/backend/server.py`: CompensationBalanceYear/CompensationEntry models, 5 endpoints
- `/app/frontend/src/components/CompensationTable.js`: Complete rewrite with worker/admin views

---

### January 26, 2026 - Roster Automation Updated ✅
**Updated Feature: Generate roster from start_date to end of year**

**Backend Changes:**
- `POST /api/roster-grid/generate` now generates from `start_date` to Dec 31 of the same year
- Does NOT overwrite cells before `start_date` (preserves existing data)
- Different patterns per watch group:
  - Watch A: M, M, M, M, OFF, OFF, OFF, OFF (8-day cycle)
  - Watch B-F: E, E, N, N, OFF, OFF, OFF, OFF (8-day cycle)
- ADMIN users: Friday+Saturday = OFF, other days = M
- Returns `{ ok: true, updatedCount, fromDate, toDate, usersCount }`

**Frontend Changes:**
- Modal title: "Generate Roster for {year}"
- Updated description: "Generates shifts from selected date to end of year (Dec 31, {year}). Dates before start remain unchanged."
- Pattern descriptions shown for each watch group
- Toast shows: "Roster generated: X cells from YYYY-MM-DD to YYYY-12-31 (N users)"

**Files Changed:**
- `/app/backend/server.py`: Rewrote generate endpoint with new logic
- `/app/frontend/src/components/RosterGrid.js`: Updated modal text and toast message

---

### January 26, 2026 - Roster Automation (4-on/4-off) ✅
**New Feature: Auto-generate roster shifts**

**Backend:**
- New endpoint: `POST /api/roster-grid/generate` (admin only)
- Request body: `{ year, month, watch, start_date }` (start_date in YYYY-MM-DD format)
- Generator logic:
  - For workers in selected watch: 4 days ON (M), 4 days OFF (OFF) repeating from start_date
  - For ADMIN users: Friday+Saturday = OFF, all other days = M
- Uses same upsert pattern as manual save
- Does not affect publish state

**Frontend:**
- Added "Generate" button next to "Publish to Workers" (admin only)
- Modal dialog with:
  - Watch Group dropdown (A-F)
  - Cycle Start Date picker
  - Cancel and Confirm buttons
- On success: Toast "Roster generated for Watch X (N users)", grid refreshes, pending changes cleared
- Manual editing remains available after generation

**Files Changed:**
- `/app/backend/server.py`: Added `RosterGenerateRequest` model and `/roster-grid/generate` endpoint
- `/app/frontend/src/components/RosterGrid.js`: Added Generate button, modal dialog, and handleGenerate function

---

### January 26, 2026 - Roster Data Persistence Bug Fix ✅
**Root Cause Found & Fixed:**
The roster grid save functionality was not persisting data correctly due to a JavaScript parsing bug in `RosterGrid.js`.

**Problem:**
- The `pendingChanges` object used keys in format `userId-day` (e.g., `32d964ea-1273-4a65-97ad-a4acb6558d72-1`)
- Code used `key.split('-')` which incorrectly parsed UUIDs containing dashes
- Result: truncated user_id and wrong day number being sent to backend

**Fix Applied:**
- Changed from `key.split('-')` to using `lastIndexOf('-')` to find the last dash
- Correctly extracts full UUID and day number

**Files Changed:**
- `/app/frontend/src/components/RosterGrid.js` (Lines 274-278): Fixed key parsing in saveChanges function

**Testing Results:**
- Backend: 100% (13/13 tests passed)
- Frontend: 100% (all E2E tests passed)
- All shift types (M/E/N/OFF/V/C) work correctly with proper value mapping

---

### January 25, 2026 - Critical Bug Fixes ✅
**Fixed Issues:**
1. **Login Fix**: Added startup seeding for default users (Nasser, testadmin, worker1), improved logging with detailed error messages (user not found vs invalid password), reset all user passwords
2. **API Base URL Fix**: Updated all frontend files to use `BACKEND_URL = process.env.REACT_APP_BACKEND_URL || ""` with fallback
3. **Roster Save Persistence**: Added detailed logging to backend PUT endpoint, confirmed upsert pattern works, save returns `{updated, created}` counts

**Files Changed:**
- `/app/backend/server.py`: Added `@app.on_event("startup")` with user seeding, improved auth logging, improved roster save logging
- All frontend files: Fixed BACKEND_URL definition with fallback

---

### January 21, 2026 - Roster Publishing System (Fixed) ✅
**Feature: Publish roster by month to workers**

**Backend:**
- `roster_publications` collection: id, month, year, published_by_user_id, published_by_name, published_at, status
- Endpoints:
  - `POST /api/roster/publish` (admin) - Publishes a month/year
  - `POST /api/roster/unpublish` (admin) - Unpublishes a month/year
  - `GET /api/roster/published?month=&year=` - Get publication status
  - `GET /api/roster/published/list` - List all published months
- Workers can only view roster data for published months (empty data for unpublished)
- Fixed: `is_published` now correctly returns `false` when no publication record exists

**Frontend:**
- Admin view: "Publish to Workers" button (green) / "Unpublish" button
- Worker view: "Not published yet" banner when month is unpublished
- Publication status badge: "Published" (green) / "Not Published" (gray)
- Published date and publisher name shown
- Fixed: Save properly normalizes empty cells (dash → empty string)
- Fixed: Better error handling shows backend error messages in toasts

**Files Changed:**
- `/app/backend/server.py`:
  - Added `RosterPublication`, `RosterPublishRequest`, `RosterUnpublishRequest` models
  - Added publication check in `GET /roster-grid/{year}/{month}`
  - Added 4 new publication endpoints
- `/app/frontend/src/components/RosterGrid.js`:
  - Added publication state management
  - Added publish/unpublish handlers
  - Added publication status badge
  - Added "Not published yet" alert for workers

---

### January 21, 2026 - Extended Year Range + Semantic Storage ✅
**Updates to Manual Roster Editor:**

**1. Year Range Extended to 2040:**
- Year dropdown now shows current year through 2040
- Grid renders correctly for any year (correct days count, weekday labels)
- API validates year range 2020-2040

**2. UI Display - Single Letters in Cells:**
- Grid cells show: M, E, N, OFF, V, C (single letters only)
- Legend shows full words: "V - Vacation", "C - Compensation"

**3. Backend Storage - Semantic Strings:**
- DB stores: "vacation", "compensation" (not single letters)
- API returns semantic strings
- Frontend maps: `vacation` → display `V`, `compensation` → display `C`
- Backward compatible: old "V"/"C" data converted on read

**Files Changed:**
- `/app/backend/server.py`:
  - Updated `ShiftType` enum with semantic values
  - Updated `VALID_SHIFT_TYPES` to include "vacation", "compensation"
  - Added `normalize_shifts_for_response()` for legacy data conversion
  - Added `SHIFT_TYPE_TO_DISPLAY` mapping
  - Added year validation (2020-2040) to GET/PUT endpoints
  - Updated shift-types endpoint with stored_value, display_letter, pdf_code
  
- `/app/frontend/src/components/RosterGrid.js`:
  - Added `STORED_TO_DISPLAY` mapping (backend → UI)
  - Added `DISPLAY_TO_STORED` mapping (UI → backend)
  - Updated `SHIFT_DISPLAY` to show single letters in cells
  - Updated `SHIFT_LABELS` for legend with full words
  - Extended years array: `currentYear` through 2040

**API Example:**
```json
// PUT Request - Frontend sends display value, converted to semantic
{"year":2040,"month":12,"cells":[{"user_id":"...","day":25,"value":"vacation"}]}

// GET Response - API returns semantic strings
{"shifts":{"25":"vacation"}}  // Frontend displays as "V"
```

---

### Previous: Compensation & Vacation Full Word Display
**New Feature: Manual Roster Editor**
- Month selector (Jan-Dec) + Year selector (2024-2028)
- Table/grid layout: Rows = users grouped by Watch A-F + Admin, Columns = days 1-31
- Column headers show day number + weekday short (SU/MO/TU/WE/TH/FR/SA)
- Editable dropdown cells for admin: M (Morning), E (Evening), N (Night), OFF, V (Vacation), C (Call)
- Color-coded shift values:
  - M = Blue, E = Orange, N = Purple, OFF = Gray, V = Green, C = Red
- Read-only grid view for workers
- Data persisted in MongoDB (roster_grid collection)
- Watch group assignment in User Management

**Files Changed:**
- `/app/backend/server.py` - New endpoints: GET/PUT roster-grid, PUT watch-group, users-by-watch
- `/app/frontend/src/components/RosterGrid.js` - New component
- `/app/frontend/src/components/RoasterManagement.js` - Integrated RosterGrid
- `/app/frontend/src/components/UserManagement.js` - Watch group assignment dialog
- `/app/frontend/src/components/UserCreation.js` - Watch group selection

**New API Endpoints:**
- `GET /api/roster-grid/{year}/{month}` - Get roster data for month/year
- `PUT /api/roster-grid` - Update roster cells (admin only)
- `PUT /api/users/{user_id}/watch-group` - Update watch group (admin only)
- `GET /api/roster-grid/users-by-watch` - Get users organized by watch group

**Testing:** 17/17 backend tests passed, frontend fully functional

---

### Previous Session Completions
- ✅ Resolved "Delete Not Working" Bug - Replaced window.confirm with Dialog components
- ✅ Fixed Dark/Light Theme persistence
- ✅ Fixed Private Messaging Permissions - Any user can message any user
- ✅ Enhanced Shift Swap Management - Edit/Delete for admins
- ✅ Fixed Shift Swap Dropdown - Workers can see other workers list
- ✅ Implemented Roaster PDF Feature - Upload, preview (inline iframe), download
- ✅ Removed "Add Shift" Button from Roaster page

---

## Prioritized Backlog

### P0 - Critical
- ✅ **Roster data persistence bug** - FIXED (January 26, 2026)
- ✅ **Login by username issue** - FIXED with startup seeding

### P1 - High Priority
- Smart calendar on worker's "My Shift" tab (notes and colors)
- Print monthly/annual performance records to PDF
- Pop-up notifications for new updates (messages, swap requests)

### P2 - Medium Priority
- UI layout adjustment - Move action buttons below main tabs (currently functional, cosmetic change)
- Performance visualization graphs for admins
- Generate PDF from roster grid

### P3 - Future/Backlog
- Email/SMS integration
- Mobile-responsive version

---

## Database Collections
- `users` - User accounts with watch_group field
- `shifts` - Clock in/out records
- `errors` - Error records against workers
- `tasks` - Assigned tasks
- `messages` - Broadcast messages
- `private_messages` - Private messages between users
- `shift_swaps` - Shift swap requests
- `performance` - Performance calculations
- `achievements` - Worker achievements
- `roster_grid` - Roster grid data by year/month/user
- `roaster_files` - Uploaded PDF files

---

## Test Credentials
- **Admin:** Test Admin / password
- **Worker:** Worker One / password
- **Worker:** Worker Two / password

## Watch Group Assignments
- B WATCH: HTM, ahmed
- C WATCH: Worker One, Worker Two
- D WATCH: Test Worker 1
- ADMIN: Nasser, Test Admin
