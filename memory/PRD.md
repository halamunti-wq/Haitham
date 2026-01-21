# ShiftFlow - Shift Worker Management Application

## Original Problem Statement
Build a comprehensive shift worker management application with:
- Reminders for workers to sign in
- A system for recording incidents
- A messaging option
- User-specific preferences
- Performance tracking

## Core Requirements
- **Authentication:** Login by username/password (previously email), Admin-only user registration
- **User Management (Admin):** View, create, edit, delete all users with Watch Group assignment
- **Dashboards & Roles:** Separate dashboards for admins and workers, Profile page with photo upload and password change, Light/Dark theme selection
- **Roster:** PDF upload/preview/download + Manual Roster Grid Editor
- **Tasks:** Admins can create and distribute tasks to workers
- **Incidents/Errors:** Admins can log errors against workers
- **Shift Swaps:** Multi-stage approval process with edit/delete history
- **Messaging:** Broadcast messages (admin) + Private messages (all users)
- **Performance:** Point-based system with grades (A-F), achievements tracking

## Technology Stack
- **Frontend:** React, TailwindCSS, Shadcn/UI, Axios
- **Backend:** FastAPI, Pydantic, Motor (async MongoDB driver)
- **Database:** MongoDB
- **Authentication:** JWT tokens

---

## What's Been Implemented

### January 21, 2026 - Compensation Shift Type ✅
**Feature: First-class Compensation shift type**
- "C" stored in DB but displays as "Compensation" in UI
- Legend shows "Compensation" (red badge) instead of "C - Call"
- Grid cells show full "Compensation" text (or truncated in narrow cells)
- Backend validates and accepts both "C" and "compensation" as input
- New endpoint: `GET /api/roster-grid/shift-types` returns metadata
- Backward compatible: existing "C" values render as "Compensation"

**Files Changed:**
- `/app/backend/server.py` - Added ShiftType enum, validation, SHIFT_TYPE_DISPLAY mapping, shift-types endpoint
- `/app/frontend/src/components/RosterGrid.js` - Added SHIFT_DISPLAY, SHIFT_LABELS mappings

---

### January 20, 2026 - Editable Roster Grid Feature ✅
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
- **Login by username issue** - Previously flagged but may still need testing with real user accounts

### P1 - High Priority
- Smart calendar on worker's "My Shift" tab (notes and colors)
- Print monthly/annual performance records to PDF
- Pop-up notifications for new updates (messages, swap requests)

### P2 - Medium Priority
- UI layout adjustment - Move action buttons below main tabs
- Performance visualization graphs for admins
- Generate PDF from roster grid

### P3 - Future/Backlog
- Email/SMS integration
- Mobile-responsive version
- Performance visualization graphs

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
