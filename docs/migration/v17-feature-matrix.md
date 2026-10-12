# V17.37 action inventory

This inventory compares the local V17 source (`app/LegacyHome.tsx` and its extracted `app/*Module.tsx` components), the standalone UI, and Node route tables. `Yes` in the implementation columns means code exists, not that a production user has accepted it. Browser evidence is recorded separately. No production database or production storage was queried. One incident is recorded: during the 2026-10-11 browser verification the local dev server was first started without VITE_STANDALONE_AUTH=true, so the V17 legacy login rendered and two password-grant requests with the synthetic dev.hcga DEV credential reached the production Supabase auth endpoint; both were rejected and no data was read. Supabase hosts are now blocked in the browser harness and the harness refuses to submit credentials outside the standalone login.

Paths: since the frontend finalization (2026-10-11) standalone files live under `src/` — feature modules in `src/features/<module>/`, shell and navigation in `src/layouts/`, API clients in `src/lib/api/` and feature `api/` folders, the untouched V17 snapshot in `src/legacy/v17/` (V17 line references are unchanged). Short paths in the Standalone frontend column are relative to `src/features/` unless they start with `layouts/`, `hooks/` or `lib/`.

Storage column: `Yes` = historical objects verified; `Partial` = new local files only; `Synthetic` = workflow verified with labelled synthetic DEV fixtures because the source holds no historical files for it. A synthetic PASS is never a historical content verification.

Legend: E = employee, H = HCGA, D = director, SA = Super Admin, F = fleet grant. `N` in Browser/Mobile means this individual action has not been exercised end to end. Class: A = frontend-only closure, B = existing API reused, N = new narrow API or compatibility wrapper (E on earlier COMPLETE rows has the same meaning), C = historical storage dependency, D = visual/navigation difference, E on non-COMPLETE rows = business decision required, F = proven placeholder or absent workflow. Source references are local file paths; extracted modules preserve the V17 component behavior.

| Domain | Screen | V17 action | Roles | V17 source | Node backend | Standalone frontend | Browser | Mobile | Storage | Class | Status | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Profile | My profile | Read biodata | E | `LegacyHome.tsx` profile | `profile.routes.js` | `StandaloneProfileView.ts` | N | N | No | B | COMPLETE | Scoped to own employee. |
| Profile | My profile | employment | E | `LegacyHome.tsx` profile | `profile.routes.js` | `StandaloneProfileView.ts` | N | N | No | B | COMPLETE | Scoped to own employee. |
| Profile | My profile | addresses | E | `LegacyHome.tsx` profile | `profile.routes.js` | `StandaloneProfileView.ts` | N | N | No | B | COMPLETE | Scoped to own employee. |
| Profile | My profile | Edit and submit draft | E | `LegacyHome.tsx` profile | `profile.routes.js` | `StandaloneProfileView.ts` | N | N | No | B | COMPLETE | V17 draft workflow. |
| Profile | HCGA review | Approve | H | `LegacyHome.tsx` profile | `profile.routes.js` | `StandaloneProfileView.ts` | N | N | No | B | COMPLETE | Role checked by API. |
| Profile | HCGA review | return profile draft | H | `LegacyHome.tsx` profile | `profile.routes.js` | `StandaloneProfileView.ts` | N | N | No | B | COMPLETE | Role checked by API. |
| Profile | My profile | Show historical photo | E | `LegacyHome.tsx` profile | File metadata/link | `StandaloneProfileView.ts` | Yes | N | Yes | C | COMPLETE | Isolated historical employee opened Profil Saya; browser photo bytes matched backup SHA-256 via authorized link. |
| Employee | Directory | Search | H | `LegacyHome.tsx:7858` | `employees.routes.js` | `StandaloneEmployeeDirectory.ts` | N | N | No | B | COMPLETE | Narrow safe list fields. |
| Employee | Directory | filters | H | `LegacyHome.tsx:7858` | `employees.routes.js` | `StandaloneEmployeeDirectory.ts` | N | N | No | B | COMPLETE | Narrow safe list fields. |
| Employee | Directory | pagination | H | `LegacyHome.tsx:7858` | `employees.routes.js` | `StandaloneEmployeeDirectory.ts` | N | N | No | B | COMPLETE | Narrow safe list fields. |
| Employee | Directory | Read complete authorized detail | H | `LegacyHome.tsx:7858` | `GET /api/employees/:id` | `StandaloneEmployeeDirectory.ts` | N | N | No | B | COMPLETE | Financial fields excluded. |
| Employee | Editor | Create basic identity and organization | H | `LegacyHome.tsx:5149` | `POST /api/employees` | `EmployeeEditor.ts` | N | N | No | B | COMPLETE | Existing `create_employee`. |
| Employee | Editor | Create relationship | H | `LegacyHome.tsx:5149` | `api_create_employee_lifecycle` | `EmployeeEditor.ts` | N | N | No | E | COMPLETE | New atomic V17 compatibility wrapper. |
| Employee | Editor | probation | H | `LegacyHome.tsx:5149` | `api_create_employee_lifecycle` | `EmployeeEditor.ts` | N | N | No | E | COMPLETE | New atomic V17 compatibility wrapper. |
| Employee | Editor | contract | H | `LegacyHome.tsx:5149` | `api_create_employee_lifecycle` | `EmployeeEditor.ts` | N | N | No | E | COMPLETE | New atomic V17 compatibility wrapper. |
| Employee | Editor | education | H | `LegacyHome.tsx:5149` | `api_create_employee_lifecycle` | `EmployeeEditor.ts` | N | N | No | E | COMPLETE | New atomic V17 compatibility wrapper. |
| Employee | Editor | Edit identity | H | `LegacyHome.tsx:5197` | `PATCH /api/employees/:id` | `EmployeeEditor.ts` | N | N | No | B | COMPLETE | Existing audited profile function. |
| Employee | Editor | organization | H | `LegacyHome.tsx:5197` | `PATCH /api/employees/:id` | `EmployeeEditor.ts` | N | N | No | B | COMPLETE | Existing audited profile function. |
| Employee | Editor | status | H | `LegacyHome.tsx:5197` | `PATCH /api/employees/:id` | `EmployeeEditor.ts` | N | N | No | B | COMPLETE | Existing audited profile function. |
| Employee | Editor | Edit education | H | `LegacyHome.tsx:5197` | `api_set_employee_education` | `EmployeeEditor.ts` | N | N | No | E | COMPLETE | Narrow purpose update. |
| Employee | Directory | Export filtered CSV | H | `LegacyHome.tsx:5106` | Paged employee list | `StandaloneEmployeeDirectory.ts` | N | N | No | A | COMPLETE | CSV escapes spreadsheet formula prefixes. |
| Employee | Dynamic report | Group by V17 dimensions | H | `LegacyHome.tsx:5954` | `GET /api/employees/report` | `StandaloneEmployeeDirectory.ts` | Yes | Yes | No | B | COMPLETE | Fixed whitelist, PTKP only in HCGA report. |
| Employee | Dynamic report | Drill down | H | `LegacyHome.tsx:7532` | `GET /api/employees/report` | `StandaloneEmployeeDirectory.ts` | N | N | No | A | COMPLETE | Server pagination; all pages fetched for export. |
| Employee | Dynamic report | paginate | H | `LegacyHome.tsx:7532` | `GET /api/employees/report` | `StandaloneEmployeeDirectory.ts` | N | N | No | A | COMPLETE | Server pagination; all pages fetched for export. |
| Employee | Dynamic report | export CSV | H | `LegacyHome.tsx:7532` | `GET /api/employees/report` | `StandaloneEmployeeDirectory.ts` | N | N | No | A | COMPLETE | Server pagination; all pages fetched for export. |
| Employee | Directory | View legacy photo | H | `LegacyHome.tsx` employee | File metadata/link | `StandaloneEmployeeDirectory.ts` | Yes | N | Yes | C | COMPLETE | HCGA searched a restored employee and opened detail; signed photo path matched that employee's DB field and browser SHA-256 matched backup. |
| Dashboard | Employee | Self-service summaries and quick links | E | `LegacyHome.tsx` ESS dashboard | `dashboard.routes.js`, self APIs | `StandaloneDashboard.tsx` | N | N | No | B | COMPLETE | Own records only. |
| Dashboard | HCGA | Attendance summary/chart | H | `LegacyHome.tsx:9330-9334` | `/api/dashboard/attendance-detail` | `dashboard/AttendanceWidgets.tsx` | Yes | Yes | No | N | COMPLETE | Now the V17 active operational period and official late status (V17.30); previous month/late-minutes projection corrected. |
| Dashboard | HCGA | People Radar birthdays | H | `LegacyHome.tsx:9329` | `/api/dashboard/people-radar` | `StandaloneDashboard.tsx` | Yes | Yes | No | B | COMPLETE | Existing `employment_reminder_directory`. |
| Dashboard | HCGA | probation | H | `LegacyHome.tsx:9329` | `/api/dashboard/people-radar` | `StandaloneDashboard.tsx` | N | N | No | B | COMPLETE | Existing `employment_reminder_directory`. |
| Dashboard | HCGA | contract reminders | H | `LegacyHome.tsx:9329` | `/api/dashboard/people-radar` | `StandaloneDashboard.tsx` | N | N | No | B | COMPLETE | Existing `employment_reminder_directory`. |
| Dashboard | HCGA | Contract follow-up | H | `LegacyHome.tsx:3794` | `/api/dashboard/employment-reminders/...` | `StandaloneDashboard.tsx` | N | N | No | E | COMPLETE | Existing SQL workflow functions. |
| Dashboard | HCGA | confirm permanent | H | `LegacyHome.tsx:3794` | `/api/dashboard/employment-reminders/...` | `StandaloneDashboard.tsx` | N | N | No | E | COMPLETE | Existing SQL workflow functions. |
| Dashboard | Director | Headcount | D | `LegacyHome.tsx:6312` | `/api/dashboard/director` | `dashboard/DirectorDashboard.tsx` | Yes | Yes | No | N | COMPLETE | Active/inactive and direct reports. |
| Dashboard | Director | attendance | D | `LegacyHome.tsx:6315` | `/api/dashboard/director` | `dashboard/DirectorDashboard.tsx` | Yes | Yes | No | N | COMPLETE | Company attendance bars. |
| Dashboard | Director | pending decisions list | D | `LegacyHome.tsx:6314` | `/api/dashboard/director` | `dashboard/DirectorDashboard.tsx` | Yes | Yes | No | N | COMPLETE | Top 5 with requester/position/number/title; request details and payload not sent. |
| Dashboard | HCGA | Hard-coded data completeness 87% | H | `LegacyHome.tsx:9320` | None | None | N | N | No | F | NOT_REQUIRED | V17 constant placeholder, no underlying calculation. |
| Attendance | Own attendance | Today | E | `LegacyHome.tsx` attendance | `attendance.routes.js` | `StandaloneAttendance.ts` | N | N | No | B | COMPLETE | Own records. |
| Attendance | Own attendance | history | E | `LegacyHome.tsx` attendance | `attendance.routes.js` | `StandaloneAttendance.ts` | N | N | No | B | COMPLETE | Own records. |
| Attendance | Own attendance | check in/out | E | `LegacyHome.tsx` attendance | `attendance.routes.js` | `StandaloneAttendance.ts` | N | N | No | B | COMPLETE | Own records. |
| Attendance | Calendar | Period navigation and schedule | E,H | `LegacyHome.tsx:3035` | `operations.routes.js` | `AttendanceWorkflow.ts` | N | N | No | B | COMPLETE | Payroll period controls. |
| Attendance | Correction | Create and review correction | E,H | `LegacyHome.tsx` attendance | `operations.routes.js` | `AttendanceWorkflow.ts` | N | N | No | B | COMPLETE | Reviewer approve/reject. |
| Attendance | Report | Organization daily/monthly matrix | H | `LegacyHome.tsx:1950-2328` | `GET /api/attendance/admin/daily`, `/roster`, `/periods/:id/calendar` | `attendance/AttendanceMatrix.tsx` (V17 component extracted) | Yes | Yes | No | N | COMPLETE | HCGA projection (migration 023); 92-day bound; narrow roster without identity/financial fields. |
| Attendance | Report | print/PDF | H | `LegacyHome.tsx:2210-2219` | Same daily route | `shared/legacyPrint.ts` (V17 iframe print) | Yes | Yes | No | A | COMPLETE | Summary/complete print modes, A4 landscape iframe as in QUALITY_GATES. |
| Attendance | Import | Fingerprint/JSON backup import | H | `LegacyHome.tsx:4445-4509` | `POST /api/attendance/admin/import` → `import_attendance_fill_blanks` | `attendance/attendanceImport.ts` (V17 parser verbatim) | N | N | No | N | COMPLETE | Name/alias/fingerprint matching kept client-side as V17; 150-row batches; write verified via API on DEV. |
| Leave | Own leave | Balance | E | `LegacyHome.tsx` leave | `operations.routes.js` | `RequestWorkflow.ts` | N | N | No | B | COMPLETE | Existing SQL rules. |
| Leave | Own leave | preview | E | `LegacyHome.tsx` leave | `operations.routes.js` | `RequestWorkflow.ts` | N | N | No | B | COMPLETE | Existing SQL rules. |
| Leave | Own leave | create | E | `LegacyHome.tsx` leave | `operations.routes.js` | `RequestWorkflow.ts` | N | N | No | B | COMPLETE | Existing SQL rules. |
| Leave | Own leave | cancel | E | `LegacyHome.tsx` leave | `operations.routes.js` | `RequestWorkflow.ts` | N | N | No | B | COMPLETE | Existing SQL rules. |
| Leave | Inbox | Detail | H,D | `LegacyHome.tsx` leave | `operations.routes.js` | `RequestWorkflow.ts` | N | N | No | B | COMPLETE | Role scoped. |
| Leave | Inbox | approve | H,D | `LegacyHome.tsx` leave | `operations.routes.js` | `RequestWorkflow.ts` | N | N | No | B | COMPLETE | Role scoped. |
| Leave | Inbox | reject | H,D | `LegacyHome.tsx` leave | `operations.routes.js` | `RequestWorkflow.ts` | N | N | No | B | COMPLETE | Role scoped. |
| Leave | Control card | Print employee leave card | H | `LegacyHome.tsx:2823-2920` | `GET /api/leave/employees/:id/card` | `AttendanceAdminModule.tsx` + `kartuKendaliPdf.ts` | Yes | Yes | No | N | COMPLETE | Migration 022; V17 PDF template unchanged. |
| Service request | Catalogue | Select request type | E | `LegacyHome.tsx` requests | `operations.routes.js` | `RequestWorkflow.ts` | N | N | No | B | COMPLETE | Type-specific forms. |
| Service request | Catalogue | create | E | `LegacyHome.tsx` requests | `operations.routes.js` | `RequestWorkflow.ts` | N | N | No | B | COMPLETE | Type-specific forms. |
| Service request | Catalogue | list | E | `LegacyHome.tsx` requests | `operations.routes.js` | `RequestWorkflow.ts` | N | N | No | B | COMPLETE | Type-specific forms. |
| Service request | Catalogue | detail | E | `LegacyHome.tsx` requests | `operations.routes.js` | `RequestWorkflow.ts` | N | N | No | B | COMPLETE | Type-specific forms. |
| Service request | Inbox | Approve | H,D | `LegacyHome.tsx` requests | `operations.routes.js` | `RequestWorkflow.ts` | N | N | No | B | COMPLETE | Existing SQL transition. |
| Service request | Inbox | reject | H,D | `LegacyHome.tsx` requests | `operations.routes.js` | `RequestWorkflow.ts` | N | N | No | B | COMPLETE | Existing SQL transition. |
| Recruitment | Requisition | Create | H | `RecruitmentModule.tsx` | `recruitment.routes.js` | `recruitment/RecruitmentModule.tsx` | N | N | No | B | COMPLETE | Four distinct actions. |
| Recruitment | Requisition | edit | H | `RecruitmentModule.tsx` | `recruitment.routes.js` | `recruitment/RecruitmentModule.tsx` | N | N | No | B | COMPLETE | Four distinct actions. |
| Recruitment | Requisition | verify | H | `RecruitmentModule.tsx` | `recruitment.routes.js` | `recruitment/RecruitmentModule.tsx` | N | N | No | B | COMPLETE | Four distinct actions. |
| Recruitment | Requisition | close | H | `RecruitmentModule.tsx` | `recruitment.routes.js` | `recruitment/RecruitmentModule.tsx` | N | N | No | B | COMPLETE | Four distinct actions. |
| Recruitment | Candidate | Create | H | `RecruitmentModule.tsx` | `recruitment.routes.js` | `recruitment/RecruitmentModule.tsx` | N | N | No | B | COMPLETE | Existing business functions. |
| Recruitment | Candidate | edit | H | `RecruitmentModule.tsx` | `recruitment.routes.js` | `recruitment/RecruitmentModule.tsx` | N | N | No | B | COMPLETE | Existing business functions. |
| Recruitment | Candidate | status | H | `RecruitmentModule.tsx` | `recruitment.routes.js` | `recruitment/RecruitmentModule.tsx` | N | N | No | B | COMPLETE | Existing business functions. |
| Recruitment | Candidate | delete | H | `RecruitmentModule.tsx` | `recruitment.routes.js` | `recruitment/RecruitmentModule.tsx` | N | N | No | B | COMPLETE | Existing business functions. |
| Recruitment | Candidate | Self-fill link | H,candidate | `RecruitmentModule.tsx` | `recruitment.routes.js` | Recruitment public forms | N | N | No | B | COMPLETE | Public token guard. |
| Recruitment | Candidate | tests and conclusion | H,candidate | `RecruitmentModule.tsx` | `recruitment.routes.js` | Recruitment public forms | N | N | No | B | COMPLETE | Public token guard. |
| Recruitment | Interview | Create | H | `RecruitmentModule.tsx` | `recruitment.routes.js` | `recruitment/RecruitmentModule.tsx` | N | N | No | B | COMPLETE | Interview edit dialog retained. |
| Recruitment | Interview | edit | H | `RecruitmentModule.tsx` | `recruitment.routes.js` | `recruitment/RecruitmentModule.tsx` | N | N | No | B | COMPLETE | Interview edit dialog retained. |
| Recruitment | Interview | score | H | `RecruitmentModule.tsx` | `recruitment.routes.js` | `recruitment/RecruitmentModule.tsx` | N | N | No | B | COMPLETE | Interview edit dialog retained. |
| Recruitment | Interview | finalize | H | `RecruitmentModule.tsx` | `recruitment.routes.js` | `recruitment/RecruitmentModule.tsx` | N | N | No | B | COMPLETE | Interview edit dialog retained. |
| Recruitment | Offer | Letter | H | `RecruitmentModule.tsx` | `recruitment.routes.js` | `recruitment/RecruitmentModule.tsx` | N | N | No | B | COMPLETE | Uses V17 SQL. |
| Recruitment | Offer | response | H | `RecruitmentModule.tsx` | `recruitment.routes.js` | `recruitment/RecruitmentModule.tsx` | N | N | No | B | COMPLETE | Uses V17 SQL. |
| Recruitment | Offer | recruit employee | H | `RecruitmentModule.tsx` | `recruitment.routes.js` | `recruitment/RecruitmentModule.tsx` | N | N | No | B | COMPLETE | Uses V17 SQL. |
| HCGA work | Instructions | List | H | `HcgaWorkInstructionModule.tsx` | `hcga.routes.js` | `hcga/HcgaWorkInstructionModule.tsx` | N | N | No | B | COMPLETE | Existing SQL. |
| HCGA work | Instructions | create | H | `HcgaWorkInstructionModule.tsx` | `hcga.routes.js` | `hcga/HcgaWorkInstructionModule.tsx` | N | N | No | B | COMPLETE | Existing SQL. |
| HCGA work | Instructions | edit | H | `HcgaWorkInstructionModule.tsx` | `hcga.routes.js` | `hcga/HcgaWorkInstructionModule.tsx` | N | N | No | B | COMPLETE | Existing SQL. |
| HCGA work | Instructions | status | H | `HcgaWorkInstructionModule.tsx` | `hcga.routes.js` | `hcga/HcgaWorkInstructionModule.tsx` | N | N | No | B | COMPLETE | Existing SQL. |
| HCGA work | Instructions | delete | H | `HcgaWorkInstructionModule.tsx` | `hcga.routes.js` | `hcga/HcgaWorkInstructionModule.tsx` | N | N | No | B | COMPLETE | Existing SQL. |
| Handover | Own notes | Create | E | `HandoverNoteModule.tsx` | `hcga.routes.js` | `hcga/HandoverNoteModule.tsx` | N | N | No | B | COMPLETE | Own draft guard. |
| Handover | Own notes | edit | E | `HandoverNoteModule.tsx` | `hcga.routes.js` | `hcga/HandoverNoteModule.tsx` | N | N | No | B | COMPLETE | Own draft guard. |
| Handover | Own notes | finalize | E | `HandoverNoteModule.tsx` | `hcga.routes.js` | `hcga/HandoverNoteModule.tsx` | N | N | No | B | COMPLETE | Own draft guard. |
| Handover | Own notes | cancel | E | `HandoverNoteModule.tsx` | `hcga.routes.js` | `hcga/HandoverNoteModule.tsx` | N | N | No | B | COMPLETE | Own draft guard. |
| Handover | HCGA inbox | Read and delete | H | `HandoverNoteModule.tsx` | `hcga.routes.js` | `hcga/HandoverNoteModule.tsx` | N | N | No | B | COMPLETE | Existing SQL. |
| Inventory | Asset register | Create | H | `EmployeeInventoryModule.tsx` | `inventory.routes.js` | `inventory/EmployeeInventoryModule.tsx` | N | N | No | B | COMPLETE | Narrow actions. |
| Inventory | Asset register | edit | H | `EmployeeInventoryModule.tsx` | `inventory.routes.js` | `inventory/EmployeeInventoryModule.tsx` | N | N | No | B | COMPLETE | Narrow actions. |
| Inventory | Asset register | delete | H | `EmployeeInventoryModule.tsx` | `inventory.routes.js` | `inventory/EmployeeInventoryModule.tsx` | N | N | No | B | COMPLETE | Narrow actions. |
| Inventory | Assignment | Assign | H | `EmployeeInventoryModule.tsx` | `inventory.routes.js` | `inventory/EmployeeInventoryModule.tsx` | N | N | No | B | COMPLETE | Existing SQL. |
| Inventory | Assignment | cancel | H | `EmployeeInventoryModule.tsx` | `inventory.routes.js` | `inventory/EmployeeInventoryModule.tsx` | N | N | No | B | COMPLETE | Existing SQL. |
| Inventory | Assignment | return | H | `EmployeeInventoryModule.tsx` | `inventory.routes.js` | `inventory/EmployeeInventoryModule.tsx` | N | N | No | B | COMPLETE | Existing SQL. |
| Inventory | Assignment | write off | H | `EmployeeInventoryModule.tsx` | `inventory.routes.js` | `inventory/EmployeeInventoryModule.tsx` | N | N | No | B | COMPLETE | Existing SQL. |
| Inventory | Handover | Employee verify | E,H | `EmployeeInventoryModule.tsx` | `inventory.routes.js` | `inventory/EmployeeInventoryModule.tsx` | N | N | No | B | COMPLETE | Role scoped. |
| Inventory | Handover | receipt | E,H | `EmployeeInventoryModule.tsx` | `inventory.routes.js` | `inventory/EmployeeInventoryModule.tsx` | N | N | No | B | COMPLETE | Role scoped. |
| Training | Sessions | Create | H | `TrainingModule.tsx` | `training.routes.js` | `training/TrainingModule.tsx` | N | N | No | B | COMPLETE | Existing SQL. |
| Training | Sessions | edit | H | `TrainingModule.tsx` | `training.routes.js` | `training/TrainingModule.tsx` | N | N | No | B | COMPLETE | Existing SQL. |
| Training | Sessions | delete | H | `TrainingModule.tsx` | `training.routes.js` | `training/TrainingModule.tsx` | N | N | No | B | COMPLETE | Existing SQL. |
| Training | Participants | Add | H | `TrainingModule.tsx` | `training.routes.js` | `training/TrainingModule.tsx` | N | N | No | B | COMPLETE | Existing SQL. |
| Training | Participants | remove | H | `TrainingModule.tsx` | `training.routes.js` | `training/TrainingModule.tsx` | N | N | No | B | COMPLETE | Existing SQL. |
| Training | Participants | mark attendance | H | `TrainingModule.tsx` | `training.routes.js` | `training/TrainingModule.tsx` | N | N | No | B | COMPLETE | Existing SQL. |
| Training | Materials | Visibility | H,E | `TrainingModule.tsx` | `training.routes.js` | `training/TrainingModule.tsx` | Yes | N | Yes | C | COMPLETE | HCGA hid a restored material in isolated clone; employee link returned 404, HCGA preview SHA-256 matched; visibility restored and employee preview matched. |
| Training | Materials | remove | H,E | `TrainingModule.tsx` | `training.routes.js` | `training/TrainingModule.tsx` | Yes | N | Yes | C | COMPLETE | HCGA removed a restored material only in separate test DB/storage copy; row and test object disappeared, old link returned 404; original DEV row/object preserved. |
| Training | Materials | download | H,E | `TrainingModule.tsx` | `training.routes.js` | `training/TrainingModule.tsx` | Yes | N | Yes | C | COMPLETE | Historical PPTX opened from isolated DEV in desktop browser; SHA-256 matched backup. HCGA and employee links passed API authorization. |
| Travel | Own trip | Create | E | `TravelModule.tsx` | `travel.routes.js` | `travel/TravelModule.tsx` | N | N | No | B | COMPLETE | Existing SQL. |
| Travel | Own trip | cash advance | E | `TravelModule.tsx` | `travel.routes.js` | `travel/TravelModule.tsx` | N | N | No | B | COMPLETE | Existing SQL. |
| Travel | Own trip | reimbursement | E | `TravelModule.tsx` | `travel.routes.js` | `travel/TravelModule.tsx` | N | N | No | B | COMPLETE | Existing SQL. |
| Travel | Own trip | meeting | E | `TravelModule.tsx` | `travel.routes.js` | `travel/TravelModule.tsx` | N | N | No | B | COMPLETE | Existing SQL. |
| Travel | Own trip | report | E | `TravelModule.tsx` | `travel.routes.js` | `travel/TravelModule.tsx` | N | N | No | B | COMPLETE | Existing SQL. |
| Travel | Review | Approve/reject trip | H,D | `TravelModule.tsx` | `travel.routes.js` | `travel/TravelModule.tsx` | N | N | No | B | COMPLETE | Distinct financial decisions. |
| Travel | Review | advance | H,D | `TravelModule.tsx` | `travel.routes.js` | `travel/TravelModule.tsx` | N | N | No | B | COMPLETE | Distinct financial decisions. |
| Travel | Review | reimbursement | H,D | `TravelModule.tsx` | `travel.routes.js` | `travel/TravelModule.tsx` | N | N | No | B | COMPLETE | Distinct financial decisions. |
| Travel | Files | Open historical trip photos/files | E,H | `TravelModule.tsx` | `travel.routes.js` upload + file link | `travel/TravelModule.tsx` | Yes | N | Synthetic | C | COMPLETE | **Synthetic workflow PASS; no historical content exists.** Source has 4 trips, 0 `dinas_reports`, 0 `dinas-files` objects (nothing to migrate). Phase 5.3 clone: employee uploaded an LPJ photo through the UI and submitted the LPJ; the owner and Director opened it with matching SHA-256 in the browser. API: HCGA reviewer 200, other employee 404, anonymous 401, bad MIME/SVG/traversal/foreign-trip path 400, more than 15 MB 413. |
| Fleet | Units/drivers | Create | F | `FleetModule.tsx` | `fleet.routes.js` | `fleet/FleetModule.tsx` | N | N | No | B | COMPLETE | Fleet grant checked. |
| Fleet | Units/drivers | edit | F | `FleetModule.tsx` | `fleet.routes.js` | `fleet/FleetModule.tsx` | N | N | No | B | COMPLETE | Fleet grant checked. |
| Fleet | Units/drivers | status | F | `FleetModule.tsx` | `fleet.routes.js` | `fleet/FleetModule.tsx` | N | N | No | B | COMPLETE | Fleet grant checked. |
| Fleet | Units/drivers | delete | F | `FleetModule.tsx` | `fleet.routes.js` | `fleet/FleetModule.tsx` | N | N | No | B | COMPLETE | Fleet grant checked. |
| Fleet | Units/drivers | assign | F | `FleetModule.tsx` | `fleet.routes.js` | `fleet/FleetModule.tsx` | N | N | No | B | COMPLETE | Fleet grant checked. |
| Fleet | Maintenance | Service orders | F | `FleetModule.tsx` | `fleet.routes.js` | `fleet/FleetModule.tsx` | N | N | No | B | COMPLETE | Existing SQL. |
| Fleet | Maintenance | parts | F | `FleetModule.tsx` | `fleet.routes.js` | `fleet/FleetModule.tsx` | N | N | No | B | COMPLETE | Existing SQL. |
| Fleet | Maintenance | mechanics | F | `FleetModule.tsx` | `fleet.routes.js` | `fleet/FleetModule.tsx` | N | N | No | B | COMPLETE | Existing SQL. |
| Fleet | Maintenance | start/finish | F | `FleetModule.tsx` | `fleet.routes.js` | `fleet/FleetModule.tsx` | N | N | No | B | COMPLETE | Existing SQL. |
| Fleet | Inspection | Schedule | F | `FleetModule.tsx` | `fleet.routes.js` | `fleet/FleetModule.tsx` | N | N | No | B | COMPLETE | Existing SQL. |
| Fleet | Inspection | form | F | `FleetModule.tsx` | `fleet.routes.js` | `fleet/FleetModule.tsx` | N | N | No | B | COMPLETE | Existing SQL. |
| Fleet | Inspection | findings | F | `FleetModule.tsx` | `fleet.routes.js` | `fleet/FleetModule.tsx` | N | N | No | B | COMPLETE | Existing SQL. |
| Fleet | Inspection | repairs | F | `FleetModule.tsx` | `fleet.routes.js` | `fleet/FleetModule.tsx` | N | N | No | B | COMPLETE | Existing SQL. |
| Fleet | Tires | Install | F | `FleetModule.tsx` | `fleet.routes.js` | `fleet/FleetModule.tsx` | N | N | No | B | COMPLETE | Existing SQL. |
| Fleet | Tires | remove | F | `FleetModule.tsx` | `fleet.routes.js` | `fleet/FleetModule.tsx` | N | N | No | B | COMPLETE | Existing SQL. |
| Fleet | Tires | history | F | `FleetModule.tsx` | `fleet.routes.js` | `fleet/FleetModule.tsx` | N | N | No | B | COMPLETE | Existing SQL. |
| Fleet | Reports | Service dashboard and calendar | F | `FleetModule.tsx` | `fleet.routes.js` | `fleet/FleetModule.tsx` | N | N | No | B | COMPLETE | Data views retained. |
| Fleet | Documents | Open historical unit/driver documents | F | `FleetModule.tsx` | `fleet.routes.js` upload + link | `fleet/FleetModule.tsx` | Yes | N | Synthetic | C | COMPLETE | **Synthetic workflow PASS; no historical content exists.** Source has 20 units, 32 drivers, 0 `fleet_asset_documents`, 0 bucket objects. Phase 5.3 clone: HCGA added a PDF to a synthetic unit through the Dokumen Aset form; Lihat (inline) and Unduh (attachment) matched SHA-256 in the browser. Director can read but not write (403); an employee without a grant gets 403. Migration 032: a soft-deleted document now returns 404. |
| Office vehicle | Vehicles | Create | H | `OfficeVehicleModule.tsx` | `officeVehicle.routes.js` | `office-vehicle/OfficeVehicleModule.tsx` | N | N | No | B | COMPLETE | Existing SQL. |
| Office vehicle | Vehicles | edit | H | `OfficeVehicleModule.tsx` | `officeVehicle.routes.js` | `office-vehicle/OfficeVehicleModule.tsx` | N | N | No | B | COMPLETE | Existing SQL. |
| Office vehicle | Vehicles | oil service | H | `OfficeVehicleModule.tsx` | `officeVehicle.routes.js` | `office-vehicle/OfficeVehicleModule.tsx` | N | N | No | B | COMPLETE | Existing SQL. |
| Office vehicle | Vehicles | notes | H | `OfficeVehicleModule.tsx` | `officeVehicle.routes.js` | `office-vehicle/OfficeVehicleModule.tsx` | N | N | No | B | COMPLETE | Existing SQL. |
| Office vehicle | Usage | Start/end | E,H,D | `OfficeVehicleModule.tsx` | `officeVehicle.routes.js` | `office-vehicle/OfficeVehicleModule.tsx` | N | N | No | B | COMPLETE | Self-use and admin paths. |
| Office vehicle | Usage | fuel | E,H,D | `OfficeVehicleModule.tsx` | `officeVehicle.routes.js` | `office-vehicle/OfficeVehicleModule.tsx` | N | N | No | B | COMPLETE | Self-use and admin paths. |
| Office vehicle | Usage | recap | E,H,D | `OfficeVehicleModule.tsx` | `officeVehicle.routes.js` | `office-vehicle/OfficeVehicleModule.tsx` | N | N | No | B | COMPLETE | Self-use and admin paths. |
| Office vehicle | Photos | Open historical photos | E,H | `OfficeVehicleModule.tsx` | `officeVehicle.routes.js` link | `office-vehicle/OfficeVehicleModule.tsx` | Yes | N | Yes | C | COMPLETE | HCGA opened photo from a restored vehicle usage in browser; signed path matched that usage's DB reference and bytes matched backup SHA-256. |
| KPI | Targets | Create | E,H,D | `KpiModule.tsx` | `kpi.routes.js` | `kpi/KpiModule.tsx` | N | N | No | B | COMPLETE | Existing SQL. |
| KPI | Targets | edit | E,H,D | `KpiModule.tsx` | `kpi.routes.js` | `kpi/KpiModule.tsx` | N | N | No | B | COMPLETE | Existing SQL. |
| KPI | Targets | review and approval | E,H,D | `KpiModule.tsx` | `kpi.routes.js` | `kpi/KpiModule.tsx` | N | N | No | B | COMPLETE | Existing SQL. |
| KPI | Evidence | Add | E,H | `KpiModule.tsx` | `kpi.routes.js` | `kpi/KpiModule.tsx` | N | N | No | B | COMPLETE | Existing SQL. |
| KPI | Evidence | review | E,H | `KpiModule.tsx` | `kpi.routes.js` | `kpi/KpiModule.tsx` | N | N | No | B | COMPLETE | Existing SQL. |
| KPI | Evidence | status | E,H | `KpiModule.tsx` | `kpi.routes.js` | `kpi/KpiModule.tsx` | N | N | No | B | COMPLETE | Existing SQL. |
| Assessment | Individual | Create | H,D | `AssessmentModule.tsx` | `assessment.routes.js` | `assessment/AssessmentModule.tsx` | N | N | No | B | COMPLETE | Existing SQL. |
| Assessment | Individual | score | H,D | `AssessmentModule.tsx` | `assessment.routes.js` | `assessment/AssessmentModule.tsx` | N | N | No | B | COMPLETE | Existing SQL. |
| Assessment | Individual | review | H,D | `AssessmentModule.tsx` | `assessment.routes.js` | `assessment/AssessmentModule.tsx` | N | N | No | B | COMPLETE | Existing SQL. |
| Assessment | Individual | finalize | H,D | `AssessmentModule.tsx` | `assessment.routes.js` | `assessment/AssessmentModule.tsx` | N | N | No | B | COMPLETE | Existing SQL. |
| Organizational assessment | Organization | Score | H,D | `OrgAssessmentModule.tsx` | `assessment.routes.js` | `assessment/OrgAssessmentModule.tsx` | N | N | No | B | COMPLETE | Existing SQL. |
| Organizational assessment | Organization | review | H,D | `OrgAssessmentModule.tsx` | `assessment.routes.js` | `assessment/OrgAssessmentModule.tsx` | N | N | No | B | COMPLETE | Existing SQL. |
| Organizational assessment | Organization | finalize | H,D | `OrgAssessmentModule.tsx` | `assessment.routes.js` | `assessment/OrgAssessmentModule.tsx` | N | N | No | B | COMPLETE | Existing SQL. |
| Payroll | Guided run | Create | H | `LegacyHome.tsx` payroll | `payroll.routes.js` | `PayrollWorkspace.tsx` | N | N | No | B | COMPLETE | Distinct workflow actions. |
| Payroll | Guided run | clone | H | `LegacyHome.tsx` payroll | `payroll.routes.js` | `PayrollWorkspace.tsx` | N | N | No | B | COMPLETE | Distinct workflow actions. |
| Payroll | Guided run | roster | H | `LegacyHome.tsx` payroll | `payroll.routes.js` | `PayrollWorkspace.tsx` | N | N | No | B | COMPLETE | Distinct workflow actions. |
| Payroll | Guided run | policy | H | `LegacyHome.tsx` payroll | `payroll.routes.js` | `PayrollWorkspace.tsx` | N | N | No | B | COMPLETE | Distinct workflow actions. |
| Payroll | Guided run | calculate | H | `LegacyHome.tsx` payroll | `payroll.routes.js` | `PayrollWorkspace.tsx` | N | N | No | B | COMPLETE | Distinct workflow actions. |
| Payroll | Validation | Review | H | `LegacyHome.tsx` payroll | `payroll.routes.js` | `PayrollWorkspace.tsx` | N | N | No | B | COMPLETE | Audit reasons preserved. |
| Payroll | Validation | validate | H | `LegacyHome.tsx` payroll | `payroll.routes.js` | `PayrollWorkspace.tsx` | N | N | No | B | COMPLETE | Audit reasons preserved. |
| Payroll | Validation | unvalidate | H | `LegacyHome.tsx` payroll | `payroll.routes.js` | `PayrollWorkspace.tsx` | N | N | No | B | COMPLETE | Audit reasons preserved. |
| Payroll | Validation | revision | H | `LegacyHome.tsx` payroll | `payroll.routes.js` | `PayrollWorkspace.tsx` | N | N | No | B | COMPLETE | Audit reasons preserved. |
| Payroll | Validation | reopen | H | `LegacyHome.tsx` payroll | `payroll.routes.js` | `PayrollWorkspace.tsx` | N | N | No | B | COMPLETE | Audit reasons preserved. |
| Payroll | Results | Overrides | H | `LegacyHome.tsx` payroll | `payroll.routes.js` | `PayrollWorkspace.tsx` | N | N | No | B | COMPLETE | PIN and role guards. |
| Payroll | Results | adjustments | H | `LegacyHome.tsx` payroll | `payroll.routes.js` | `PayrollWorkspace.tsx` | N | N | No | B | COMPLETE | PIN and role guards. |
| Payroll | Results | payment decision | H | `LegacyHome.tsx` payroll | `payroll.routes.js` | `PayrollWorkspace.tsx` | N | N | No | B | COMPLETE | PIN and role guards. |
| Payroll | Access | Report grants | H | `LegacyHome.tsx` payroll | `payroll.routes.js` | `PayrollWorkspace.tsx` | N | N | No | B | COMPLETE | Authorized viewers only. |
| Payroll | Access | PIN change | H | `LegacyHome.tsx` payroll | `payroll.routes.js` | `PayrollWorkspace.tsx` | N | N | No | B | COMPLETE | Authorized viewers only. |
| Payroll | Accountability | Read | H,D | `LegacyHome.tsx` payroll | `payroll.routes.js` | `PayrollWorkspace.tsx` | N | N | Partial | B | COMPLETE | Metadata and new local files work. |
| Payroll | Accountability | edit | H,D | `LegacyHome.tsx` payroll | `payroll.routes.js` | `PayrollWorkspace.tsx` | N | N | Partial | B | COMPLETE | Metadata and new local files work. |
| Payroll | Accountability | director view | H,D | `LegacyHome.tsx` payroll | `payroll.routes.js` | `PayrollWorkspace.tsx` | N | N | Partial | B | COMPLETE | Metadata and new local files work. |
| Payroll | Accountability | Open historical attachments | H,D | `LegacyHome.tsx` payroll | `payroll.files.js` | `PayrollWorkspace.tsx` | Yes | N | Yes | C | COMPLETE | Historical attachment opened from isolated DEV in desktop browser with matching SHA-256; all 78 HCGA links and Director download passed API checks. |
| Payroll | Payslip | Own slip | E | `LegacyHome.tsx` payroll | `payroll.routes.js` | `PayslipWorkspace.tsx` | N | N | No | B | COMPLETE | Numeric result, grant scope. |
| Payroll | Payslip | report period | E | `LegacyHome.tsx` payroll | `payroll.routes.js` | `PayslipWorkspace.tsx` | N | N | No | B | COMPLETE | Numeric result, grant scope. |
| Payroll | Payslip | V17 print-ready slip | E | `LegacyHome.tsx:6522-6537` | Own slip API | `PayslipDocument.tsx` | Yes | N | No | A | COMPLETE | Print media verified; browser PDF generation was unavailable in this Edge session. |
| Payroll | Payslip | Download V17 PNG slip | E | `LegacyHome.tsx:6499-6521` | Own slip API | `payslipPng.ts` | Yes | N | No | A | COMPLETE | Same V17 canvas layout; browser verified PNG filename callback. |
| PPh21/BPJS | Reports | Scoped tax and BPJS calculation views | H,D,grant | `LegacyHome.tsx` payroll | `payroll.routes.js` | `PayrollReportWorkspace.tsx` | N | N | No | B | COMPLETE | Existing PostgreSQL calculations. |
| Deposit/Kasbon | Workspace | Balances | H | `LegacyHome.tsx` deposit | `deposits.routes.js` | `DepositsWorkspace.tsx` | N | N | No | B | COMPLETE | Admin flow only in V17. |
| Deposit/Kasbon | Workspace | ledger | H | `LegacyHome.tsx` deposit | `deposits.routes.js` | `DepositsWorkspace.tsx` | N | N | No | B | COMPLETE | Admin flow only in V17. |
| Deposit/Kasbon | Workspace | transaction | H | `LegacyHome.tsx` deposit | `deposits.routes.js` | `DepositsWorkspace.tsx` | N | N | No | B | COMPLETE | Admin flow only in V17. |
| Deposit/Kasbon | Kasbon | Create | H,D | `LegacyHome.tsx` deposit | `deposits.routes.js` | `DepositsWorkspace.tsx` | N | N | No | B | COMPLETE | Existing SQL. |
| Deposit/Kasbon | Kasbon | approve | H,D | `LegacyHome.tsx` deposit | `deposits.routes.js` | `DepositsWorkspace.tsx` | N | N | No | B | COMPLETE | Existing SQL. |
| Deposit/Kasbon | Kasbon | repay | H,D | `LegacyHome.tsx` deposit | `deposits.routes.js` | `DepositsWorkspace.tsx` | N | N | No | B | COMPLETE | Existing SQL. |
| Deposit/Kasbon | Kasbon | settle | H,D | `LegacyHome.tsx` deposit | `deposits.routes.js` | `DepositsWorkspace.tsx` | N | N | No | B | COMPLETE | Existing SQL. |
| Deposit/Kasbon | Employee self-service deposit | Not present as V17 employee workflow | E | `LegacyHome.tsx` deposit | None | None | N | N | No | F | NOT_REQUIRED | Prior suggestion disproven in source audit. |
| Shared UI | Shell | Menu | E,H,D,F | `LegacyHome.tsx` shell | `/api/me/capabilities` | `StandaloneNavigation.ts`, `StandaloneTopbar.tsx` | N | N | No | A | COMPLETE | Backend remains authoritative. |
| Shared UI | Shell | role visibility | E,H,D,F | `LegacyHome.tsx` shell | `/api/me/capabilities` | `StandaloneNavigation.ts`, `StandaloneTopbar.tsx` | N | N | No | A | COMPLETE | Backend remains authoritative. |
| Shared UI | Shell | navigation | E,H,D,F | `LegacyHome.tsx` shell | `/api/me/capabilities` | `StandaloneNavigation.ts`, `StandaloneTopbar.tsx` | N | N | No | A | COMPLETE | Backend remains authoritative. |
| Shared UI | Styling | Exact V17 spacing/icons on all modules | E,H,D,F | `src/styles/globals.css` | N/A | `src/styles/globals.css`, `src/styles/v1466.css` | Yes | Yes | No | D | VISUAL_ONLY | Source evidence: both V17 stylesheets are unchanged from the V17.37 import (`6b73b33`) apart from the Tailwind scan lines, and the built CSS is byte-identical before and after the frontend restructure. Ported modules keep V17 markup. Pixel parity of the screens rebuilt for standalone (shell, dashboards, Profil Saya, Absensi Saya, Layanan Saya, Persetujuan) is unverified: no authenticated V17 same-data reference exists without production access. |
| Attendance | Pusat Absensi | Launcher hub | H | `LegacyHome.tsx:6574-6676` | n/a | `attendance/AttendanceAdminModule.tsx` | Yes | Yes | No | A | COMPLETE | Previously absent: HCGA only saw own attendance. |
| Attendance | Report | Download CSV | H | `LegacyHome.tsx:4764-4804` | `/api/attendance/admin/daily` | `AttendanceAdminModule.tsx` | N | N | No | A | COMPLETE | Formula prefixes neutralized. |
| Attendance | Quick fix | Fill incomplete dates one by one | H | `LegacyHome.tsx:5027-5086,6853-6919` | `POST /api/attendance/admin/manual` | `AttendanceAdminModule.tsx` | Yes | Yes | No | N | COMPLETE | Save and save-and-next. |
| Attendance | Manual entry | Single-day manual attendance | H | `LegacyHome.tsx:4968-5025` | `POST /api/attendance/admin/manual` → `manual_attendance_correction` | `AttendanceAdminModule.tsx` | Yes | Yes | No | N | COMPLETE | Existing-value banner; post-save verification; write verified via API. |
| Attendance | Manual entry | Date-range manual attendance | H | `LegacyHome.tsx:4980` | `POST /api/attendance/admin/manual-range` | `AttendanceAdminModule.tsx` | N | N | No | N | COMPLETE | Duty markers appended to reason as V17. |
| Attendance | Leave balance | All-employee leave balance table | H | `LegacyHome.tsx:6920-6992` | `GET /api/leave/balances` | `AttendanceAdminModule.tsx` | Yes | Yes | No | N | COMPLETE | Year, search and status filters. |
| Attendance | Shift settings | Create work-hour shift | H | `LegacyHome.tsx:4805-4820` | `POST /api/attendance/admin/shifts` → `api_create_shift` | `AttendanceAdminModule.tsx` | Yes | Yes | No | N | COMPLETE | V17 direct insert omitted NOT NULL logical_code and fails on the schema; wrapper sets logical_code=code. |
| Attendance | Shift settings | Version shift and recalculate range | H | `LegacyHome.tsx:4837-4859` | `PUT /api/attendance/admin/shifts/:id` → `update_shift_version` | `AttendanceAdminModule.tsx` | N | N | No | N | COMPLETE | Locked/approved payroll guards in SQL. |
| Attendance | Shift settings | Weekly shift pattern | H | `LegacyHome.tsx:4877-4883` | `POST /api/attendance/admin/weekly-patterns` | `AttendanceAdminModule.tsx` | N | N | No | N | COMPLETE |  |
| Attendance | Shift settings | Place pattern on employees | H | `LegacyHome.tsx:4884-4888` | `POST /api/attendance/admin/pattern-assignments` | `AttendanceAdminModule.tsx` | N | N | No | N | COMPLETE |  |
| Attendance | Shift settings | Schedule override (OFF/substitute) | H | `LegacyHome.tsx:4889-4893` | `POST /api/attendance/admin/schedule-overrides` | `AttendanceAdminModule.tsx` | N | N | No | N | COMPLETE | Write verified via API. |
| Attendance | Shift settings | Recalculate attendance from schedule | H | `LegacyHome.tsx:4894-4906` | `POST /api/attendance/admin/recalculate` | `AttendanceAdminModule.tsx` | N | N | No | N | COMPLETE | Machine punches preserved (SQL). |
| Attendance | Settings | Work calendars and period calendar | H | `LegacyHome.tsx:8662-8732` | `/api/attendance/admin/settings`, `/periods/:id/calendar` | `AttendanceAdminModule.tsx` | Yes | Yes | No | N | COMPLETE |  |
| Attendance | Settings | Open monthly operational period | H | `LegacyHome.tsx:4738-4754` | `POST /api/attendance/admin/periods` | `AttendanceAdminModule.tsx` | Yes | Yes | No | N | COMPLETE | Modal verified; not executed in DEV. |
| Attendance | Daily view | Process single day (processAttendance) | H | `LegacyHome.tsx:4956-4966` | None | None | N | N | No | F | NOT_REQUIRED | Defined but never called by any V17 control. |
| Attendance | Shift settings | Direct per-employee shift assignment form | H | `LegacyHome.tsx:8549-8642` | None | None | N | N | No | F | NOT_REQUIRED | Rendered with display:none in V17 (replaced by patterns). |
| Attendance | Absensi Saya | HCGA period picker, summary cards and day grid | E | `LegacyHome.tsx:6479-6492` | `GET /api/me/attendance/periods`, history | `attendance/MyAttendancePeriodView.tsx` | Yes | Yes | No | N | COMPLETE | Migration 030. |
| Akun | Accounts | List, search and link filter | SA | `LegacyHome.tsx:9023-9139` | `GET /api/accounts` → `api_account_directory` | `accounts/AccountsModule.tsx` | Yes | Yes | No | N | COMPLETE | Super Admin access level; personal email not projected. |
| Akun | Accounts | Create employee account | SA | `LegacyHome.tsx:5562-5617` | `POST /api/accounts` → `api_create_employee_account` | `AccountsModule.tsx` | Yes | Yes | No | N | COMPLETE | Replaces Supabase signUp/email activation: confirmed account, temporary password, must change at first login. Flow verified in rolled-back SQL. |
| Akun | Accounts | Link existing account to employee | SA | `LegacyHome.tsx:5618-5627` | `POST /api/accounts/:id/employee-link` | `AccountsModule.tsx` | N | N | No | N | COMPLETE |  |
| Akun | Accounts | Set fingerprint number | SA | `LegacyHome.tsx:5628-5637` | `PUT /api/accounts/employees/:id/fingerprint` | `AccountsModule.tsx` | N | N | No | N | COMPLETE |  |
| Akun | Accounts | Change login email | SA | `LegacyHome.tsx:5638-5652` | `PUT /api/accounts/:id/email` | `AccountsModule.tsx` | N | N | No | N | COMPLETE | Restored auth.users→sync_auth_user trigger keeps app_users.email in sync. |
| Akun | Accounts | Reset temporary password | SA | `LegacyHome.tsx:5653-5667` | `POST /api/accounts/employees/:id/temporary-password` | `AccountsModule.tsx` | N | N | No | N | COMPLETE | admin_set_employee_password insert adapted to the compatibility auth.users columns. |
| Akun | Accounts | Change role (Employee/HCGA/Director) | SA | `LegacyHome.tsx:5541-5560` | `PUT /api/accounts/:id/role` | `AccountsModule.tsx` | N | N | No | N | COMPLETE | super_admin escalation rejected. |
| Akun | Accounts | Change account status | SA | `LegacyHome.tsx:5522-5539` | `PUT /api/accounts/:id/status` | `AccountsModule.tsx` | N | N | No | N | COMPLETE | Effective at next refresh (≤15 min access token). |
| Akun | Accounts | Greeting preference | SA | `LegacyHome.tsx:3242-3260` | `PUT /api/me/preferred-name` | `AccountsModule.tsx`, `SettingsModule.tsx` | N | N | No | N | COMPLETE | auth.users.raw_user_meta_data.preferred_name as V17. |
| Auth | Login / Akun | Auto-link unlinked account by work email (claim_employee_account) | SA | `LegacyHome.tsx:3195` | `POST /api/accounts/:id/employee-link` → `api_link_account_to_employee` (migration 031) | `accounts/AccountsModule.tsx` | Yes | N | No | N | COMPLETE | Decision: no login-time auto-link; runtime EXECUTE on `claim_employee_account` revoked. Super Admin links explicitly; a login/work email mismatch requires identity confirmation; suspended/disabled accounts, already-linked accounts or employees and inactive employees are rejected; audited as `account_employee_link_verified`. |
| Organisasi | Structure | Organization chart and reporting lines | SA,D | `LegacyHome.tsx:720-869` | `GET /api/organization`, `/api/me/tasks` | `organization/OrganizationModule.tsx` | Yes | Yes | No | N | COMPLETE |  |
| Organisasi | Structure | Edit reporting lines (batch) | SA | `LegacyHome.tsx:813-828` | `PUT /api/organization/employees/:id/manager` | `OrganizationModule.tsx` | N | N | No | N | COMPLETE | Shown only to Super Admin; V17 also showed it to Directors although SQL rejected them. |
| Organisasi | Master | Add department/division/position | SA | `LegacyHome.tsx:769-805` | `POST /api/organization/units` | `OrganizationModule.tsx` | Yes | Yes | No | N | COMPLETE | Same Super Admin rule as V17 RLS; hidden for Directors (V17 showed a form that always failed). |
| Penugasan | Tasks | Dashboard / monitor views and summary | E,H,D | `LegacyHome.tsx:6430-6440` | `GET /api/me/tasks` | `tasks/TaskModule.tsx` | Yes | Yes | No | N | COMPLETE | V17 portal switch represented as tabs for HCGA. |
| Penugasan | Tasks | Create task (team or cross-division) | E,SA | `LegacyHome.tsx:5395-5401` | `POST /api/me/tasks` | `TaskModule.tsx` | N | N | No | N | COMPLETE | DEV HCGA has no team; not executed in browser. |
| Penugasan | Tasks | Read, progress, blocker, submit result | E | `LegacyHome.tsx:5402-5405` | `POST /api/me/tasks/:id/progress` | `TaskModule.tsx` | N | N | No | N | COMPLETE |  |
| Penugasan | Tasks | Review: accept or request revision | E | `LegacyHome.tsx:5406-5409` | `POST /api/me/tasks/:id/review` | `TaskModule.tsx` | N | N | No | N | COMPLETE |  |
| Penugasan | Tasks | Approve/reject cross-division task | E | `LegacyHome.tsx:5410-5413` | `POST /api/me/tasks/:id/cross-approval` | `TaskModule.tsx` | N | N | No | N | COMPLETE |  |
| Penugasan | Tasks | Set direct manager (admin panel) | H | `LegacyHome.tsx:5414-5418` | `PUT /api/organization/employees/:id/manager` | `TaskModule.tsx` | N | N | No | N | COMPLETE |  |
| Pengumuman | Announcements | List and unread/important summary | E,H,D | `LegacyHome.tsx:6421-6426` | `GET /api/me/announcements` | `announcements/AnnouncementModule.tsx` | Yes | Yes | No | N | COMPLETE |  |
| Pengumuman | Announcements | Open reader and mark read | E,H,D | `LegacyHome.tsx:3497-3498` | `POST /api/me/announcements/:id/read` | `AnnouncementModule.tsx` | Yes | Yes | No | N | COMPLETE |  |
| Pengumuman | Announcements | Publish with numbering, type, target, schedule | H | `LegacyHome.tsx:3487-3496` | `POST /api/announcements`, `/next-number` | `AnnouncementModule.tsx` | Yes | N | No | N | COMPLETE | Hidden for Directors (V17 showed it; SQL always rejected). Published → employee read verified. |
| Pengumuman | Announcements | Attach new PDF/image and view it | H,E | `LegacyHome.tsx:3490,3497` | `POST /api/announcements/attachments`, attachment link | `AnnouncementModule.tsx` | Yes | N | Partial | N | COMPLETE | Signed upload token only; removed when publish fails. Phase 5.3: HCGA published a PDF through the composer; a targeted employee read it in the iframe with matching SHA-256. A token from another bucket is rejected. |
| Pengumuman | Announcements | Open historical attachments | E,H | `LegacyHome.tsx:3497` | Attachment link | `AnnouncementModule.tsx` | Yes | N | Synthetic | C | COMPLETE | **Synthetic workflow PASS; no historical content exists.** The single restored announcement has a null attachment and `announcement-files` has 0 objects; its link still returns 404 (none fabricated). Phase 5.3 clone: department-targeted PDF and all-staff PNG. Target employee, Director and HCGA: 200 with matching SHA-256. Employee outside the target: 404. |
| ESS | Pengaturan | Upload own profile photo | E,D | `LegacyHome.tsx:3649-3655` | `POST /api/me/profile-photo` | `settings/SettingsModule.tsx` | Yes | Yes | Partial | N | COMPLETE | V17 fixed path; previous file swapped safely. |
| ESS | Pengaturan | Theme and compact mode | E | `LegacyHome.tsx:3645-3648` | `PUT /api/me/portal-preferences` | `SettingsModule.tsx` | Yes | Yes | No | N | COMPLETE | Applied to the ESS home. |
| ESS | Pengaturan | Change password | E,D | `LegacyHome.tsx:3656` | `POST /api/auth/change-password` | `SettingsModule.tsx` | N | N | No | N | COMPLETE | Same policy/bcrypt cost; other sessions revoked, current kept. |
| ESS | Pengaturan / Akun | Change contact/login email | SA | `LegacyHome.tsx:3657-3671` | `PUT /api/accounts/:id/email` → `api_change_login_email` (migration 031) | `accounts/AccountsModule.tsx` | Yes | N | No | N | COMPLETE | Decision: no employee self-service and no OTP service; Pengaturan does not offer it. Super Admin changes the login email only (employee contact email unchanged); unique, validated, all refresh sessions revoked, audited as `account_login_email_change`. Verified: old email rejected, new email logs in. |
| ESS | Pengaturan | Sign out from settings | E,D | `LegacyHome.tsx:6494` | `/api/auth/logout` | `SettingsModule.tsx` | N | N | No | A | COMPLETE |  |
| Shared UI | Header | Notification bell counts, target and mark read | E,H,D | `LegacyHome.tsx:6262-6274,3453-3460` | `/api/me/notifications`, `/read` | `shell/useNotificationCenter.ts` | Yes | Yes | No | N | COMPLETE | V17 formulas per portal. |
| Shared UI | Header | Pengaturan Akun menu entry | E,H,D,SA | `LegacyHome.tsx:6283` | n/a | `shell/StandaloneTopbar.tsx` | Yes | Yes | No | A | COMPLETE |  |
| Shared UI | Header | Admin/employee portal switch | H | `LegacyHome.tsx:5993,6070-6094,6281` | n/a | `layouts/navigation/portalMode.ts`, `layouts/StandaloneTopbar.tsx` | Yes | Yes | No | A | COMPLETE | "Portal Karyawan" / "Mode Admin" in the profile menu for HCGA admins with an employee record; admin, employee and Director menus follow the V17 navigation lists; admin portal is the default after every sign-in. |
| Chat | Chat Armada | Coworker list with unread counts | E | `LegacyHome.tsx:9524` | `GET /api/me/chat/coworkers` | `chat/EmployeeChat.tsx` | Yes | Yes | No | N | COMPLETE |  |
| Chat | Chat Armada | Read thread and send message | E | `LegacyHome.tsx:3673-3674` | `GET/POST /api/me/chat/:id/messages` | `EmployeeChat.tsx` | Yes | Yes | No | N | COMPLETE | Supabase Realtime replaced by polling while open. |
| Chat | Chat Armada | Online presence indicator | E | `LegacyHome.tsx:3680` | `POST /api/me/presence`, `GET /api/me/chat/coworkers` (`api_my_chat_coworkers`, migration 031) | `chat/EmployeeChat.tsx`, `shell/usePresenceHeartbeat.ts` | Yes | N | No | N | COMPLETE | Replaces Supabase Realtime: authenticated 60 s heartbeat while the tab is visible stores `last_seen_at`; online = seen within 2 minutes, otherwise "Terakhir aktif …". No WebSocket. |
| Chat | Chat Armada | Draggable widget position | E | `LegacyHome.tsx:9524` | n/a | `EmployeeChat.tsx` | Yes | Yes | No | A | COMPLETE | localStorage per viewer as V17. |
| Dashboard | Employee | ID card photo | E | `LegacyHome.tsx:2468` | `/api/me/profile-photo-link` | `StandaloneDashboard.tsx` | Yes | Yes | Yes | N | COMPLETE | Historical employee photo rendered in isolated DEV browser with SHA-256 match. |
| Dashboard | Employee | ID card check-in/check-out | E | `LegacyHome.tsx:2468,3500-3509` | Existing punch routes | `StandaloneDashboard.tsx` | Yes | Yes | No | B | COMPLETE |  |
| Dashboard | Employee | WhatsApp QR on ID card | E | `LegacyHome.tsx:2468` | Existing `/api/me/profile` (`mobile_phone`) | `dashboard/StandaloneDashboard.tsx`, `shared/whatsappQr.ts` | Yes | N | No | A | COMPLETE | V17 Indonesian number normalization and 180 px card layout kept; QR generated locally (`qrcode`), the phone number is no longer sent to api.qrserver.com. |
| Dashboard | Employee | Birthday banner and wish via chat | E | `LegacyHome.tsx:2470,3514` | `/api/me/birthdays-today` | `StandaloneDashboard.tsx` | N | N | No | N | COMPLETE | No birthdays today in DEV data. |
| Dashboard | All | Shortcut editor (fixed + custom) | E,H | `LegacyHome.tsx:2472,6111-6125` | n/a | `dashboard/DashboardShortcuts.tsx` | Yes | Yes | No | A | COMPLETE | Same localStorage key; admin subtitles. |
| Dashboard | Employee | New task alert | E | `LegacyHome.tsx:2473` | `/api/me/tasks` | `StandaloneDashboard.tsx` | N | N | No | N | COMPLETE |  |
| Dashboard | Employee | Monthly attendance breakdown card | E | `LegacyHome.tsx:2475-2479` | History route | `StandaloneDashboard.tsx` | Yes | Yes | No | A | COMPLETE | V17 summarizeAttendanceRows. |
| Dashboard | Employee | Profile submit banner | E | `LegacyHome.tsx:2524-2529,5964-5967` | `/api/me/profile/edit`, `/api/me/profile/submit` | `dashboard/StandaloneDashboard.tsx`, `profile/profileCompletion.ts` | Yes | Yes | No | A | COMPLETE | Shown for draft/revision profiles with the V17 completion formula; button disabled below 100% as in V17. |
| Dashboard | HCGA | Stats: employees, pending incl. profiles, attendance % | H | `LegacyHome.tsx:9302-9322` | Directory, inboxes, attendance detail | `StandaloneDashboard.tsx` | Yes | Yes | No | N | COMPLETE | Replaced the previous own-attendance card. |
| Dashboard | HCGA,D | Attendance per-category report and PDF | H,D | `LegacyHome.tsx:6335-6375,6143-6151` | `/api/dashboard/attendance-detail` | `AttendanceWidgets.tsx` | Yes | Yes | No | N | COMPLETE | PDF shown in the internal viewer instead of a new tab. |
| Dashboard | Director | KPI period selector | D | `LegacyHome.tsx:6310` | `/api/dashboard/director?period_id` | `DirectorDashboard.tsx` | Yes | Yes | No | N | COMPLETE |  |
| Dashboard | Director | HCGA Command Center work summary | D | `LegacyHome.tsx:6316-6324` | `/api/dashboard/hcga-command-summary` | `DirectorDashboard.tsx` | Yes | Yes | No | N | COMPLETE |  |
| Dashboard | Director | Recruitment pipeline summary | D | `LegacyHome.tsx:6325-6330` | `/api/dashboard/hcga-command-summary` | `DirectorDashboard.tsx` | Yes | Yes | No | N | COMPLETE |  |
| Dashboard | Director | Interactive KPI recap, stage chart and filter | D | `LegacyHome.tsx:6152-6155,6331` | `/api/dashboard/director` | `DirectorDashboard.tsx` | Yes | Yes | No | N | COMPLETE |  |
| Employee | Profil Karyawan | Full biodata incl. tax/BPJS/bank (HCGA) | H | `LegacyHome.tsx:1393-1948` | `GET/PUT /api/employees/:id/full-profile` | `employee/EmployeeProfileEditor.tsx` | Yes | Yes | No | N | COMPLETE | Only HCGA contract carrying these fields (migration 028); persisted-value check as V17. |
| Employee | Profil Karyawan | KTP and domicile addresses (one transaction) | H | `LegacyHome.tsx:1007-1392,1540-1547` | `save_employee_profile_bundle` | `EmployeeProfileEditor.tsx` | Yes | Yes | No | N | COMPLETE |  |
| Employee | Profil Karyawan | Deactivate with cut-off period | H | `LegacyHome.tsx:1745-1775` | `save_employee_full_profile` | `EmployeeProfileEditor.tsx` | N | N | No | N | COMPLETE | Inventory-resolution guard in SQL. |
| Employee | Profil Karyawan | Upload employee photo (HCGA) | H | `LegacyHome.tsx:1464-1494` | `POST /api/employees/:id/photo` | `EmployeeProfileEditor.tsx` | N | N | Partial | N | COMPLETE |  |
| Employee | Profil Karyawan | HR-program exclusion | H | `LegacyHome.tsx:5252-5281,8108-8148` | `PUT /api/employees/:id/hr-program-exclusion` | `EmployeeProfileEditor.tsx` | Yes | Yes | No | N | COMPLETE |  |
| Employee | Directory | Biodata PDF | H | `LegacyHome.tsx:2751-2822` | Full profile route | `EmployeeDirectoryWorkspace.tsx` | N | N | No | A | COMPLETE | Detail-modal action instead of the name link. |
| Employee | Profil Karyawan | Compensation with PIN and history | H | `LegacyHome.tsx:1440-1463,1918-1937` | Existing payroll compensation routes | `CompensationEditor.tsx` embedded | N | N | No | B | COMPLETE | History after PIN (stricter than V17 pre-PIN masked list). |
| Workflow | Persetujuan | Consolidated approval queue | H,D,E | `LegacyHome.tsx:8187-8333` | Existing request, leave and profile-review inboxes | `approvals/ApprovalQueue.tsx` | Yes | Yes | No | A | COMPLETE | V17 "Antrean Persetujuan" title bar and summary, leave decisions of direct reports, service inbox and HCGA profile verification on one page; shown to admin portal, Director and employees who approve leave. Card markup reuses the standalone inbox list. |
| Payroll | Laporan Eksekutif | Director final payroll summary | D | `LegacyHome.tsx:6379-6392` | `/api/payroll/director/final` | `PayrollReportWorkspace.tsx` (director) | N | N | No | B | COMPLETE | Equivalent to the existing Laporan Payroll director view. |
| Shared UI | Header | Nav item and group badges; bell opens Persetujuan | E,H | `LegacyHome.tsx:6185-6201,6262-6273` | Existing notification sources | `layouts/StandaloneTopbar.tsx`, `hooks/useNotificationCenter.ts` | Yes | Yes | No | A | COMPLETE | Penugasan and Layanan Saya (employee) and Persetujuan (admin) badges with group totals. Unread announcement and KPI badges are not shown (no standalone counter). |
| Shared UI | Header | Profile menu entries (portal switch, Pengaturan Akun, Keluar) | E,H,D,SA | `LegacyHome.tsx:6276-6285` | n/a | `layouts/StandaloneTopbar.tsx` | Yes | Yes | No | A | COMPLETE | V17 icons and captions; the extra Beranda/Profil Saya entries were removed. |
| ESS | Layanan Saya | Cuti / Izin and Koreksi Kehadiran in the service catalog | E | `LegacyHome.tsx:2563,9229-9240` | Existing leave and correction routes | `requests/RequestWorkflow.ts` | Yes | Yes | No | A | COMPLETE | Catalog opens on Cuti / Izin with the dedicated leave form (V17 default); the separate Cuti / Izin menu is removed. |

## Counting and acceptance

Each row is a user action or a small inseparable workflow, not a module heading. `COMPLETE` means present in code and backed by a route or local export; Browser/Mobile columns disclose which rows were exercised. Actions separated in the initial audit were expanded into separate rows; browser and UAT evidence remains action specific. `NOT_IMPLEMENTED` rows are functional blockers and prevent Phase 4.8 sign-off. Storage completion, visual parity and UAT cannot be expressed as a reliable percentage from this inventory; their denominators require historical object reconciliation, same-data screenshots and user acceptance respectively.

Current inventory: **267** rows: 262 COMPLETE, 0 BLOCKED_STORAGE, 0 BLOCKED_BUSINESS_DECISION, 1 VISUAL_ONLY, 4 NOT_REQUIRED, 0 NOT_IMPLEMENTED. Functional implementation ratio is **262 / (267 − 4) = 99.6%**. This is a code inventory ratio, not UAT or release readiness. The frontend finalization (2026-10-11) closed three VISUAL_ONLY rows and added three header/catalog rows for V17 differences it found and closed.

The continuation (2026-10-11) re-derived the inventory from every Supabase call in V17 (288 distinct RPCs across `LegacyHome.tsx` and the extracted modules, plus direct table and storage access). The earlier 188-row inventory had omitted whole V17 screens (Akun, Organisasi, Penugasan, Pengumuman, Pengaturan, HCGA Pusat Absensi, chat, notifications, the HCGA full profile editor and most Director widgets); they are now rows above. All 288 RPCs are routed or classified: the only unrouted ones are `claim_employee_account` (intentionally not callable at runtime; replaced by explicit Super Admin linking), `update_my_contact_email`, `sync_my_verified_email` (do not exist in the V17 production schema; replaced by the Super Admin login email change) and `get_my_ess_dashboard`/`get_my_profile_addresses` (their data is served by the standalone dashboard and profile routes). No NOT_IMPLEMENTED rows remain.

Derived metrics (denominator = 263 rows excluding NOT_REQUIRED): functional parity **99.6%** (262 COMPLETE); storage workflows **17/17** in DEV (14 rows backed by historical files or new local files; 3 rows `Synthetic` because the source has no files for them, so their historical content check is not applicable); visual parity **99.6%** by row (1 VISUAL_ONLY row; this is not a pixel comparison); rows exercised in the browser **26.2%** desktop / **19.4%** mobile; UAT completion **0%** (no user acceptance recorded).

Phase 5 DEV update (2026-10-12): the immutable backup contains 162 verified
objects across five populated buckets, all copied to local DEV storage with
matching SHA-256 hashes. The original 172 public table row counts match an
isolated `armada_ass_phase5_dev` restore (101,962 rows); 173 file-reference
occurrences resolve to 141 distinct backup objects, with zero missing. The
remaining 21 objects have no reference in the public backup and are retained
for review. The separate `armada_ass_dev` has 188 later file references, all
present locally; it was not overwritten with historical data. Historical
payroll preview and training material download were exercised in desktop Edge;
an employee's historical profile photo rendered with matching SHA-256.
Phase 5.2 verified five of the eight storage actions in a separate
`armada_ass_phase52_dev` test clone with a SHA-verified private storage copy:
profile photo, directory photo, training visibility and removal, and office
vehicle photo. The three remaining actions have real historical business
records but no file metadata or objects: travel (4 trips, 0 reports), fleet
(20 units, 32 drivers, 0 asset documents), and announcements (1 record,
null attachment). Their record and empty states were opened in Edge; no
business links were invented. The detailed integrity evidence is in
`armada-single-system-be/database/phase5-file-integrity.md`.

Phase 5.3 DEV closure (2026-10-12): the three no-sample workflows were
verified with labelled `PHASE53-SYN` synthetic fixtures on a disposable
`armada_ass_phase53_dev` clone with its own empty storage root. API checks:
104/104 (upload, record association, role authorization, preview and
download, SHA-256, error paths). Edge UI: upload, open and download for all
three, with matching SHA-256 and 0 Supabase requests. These rows are marked
`Synthetic` in the Storage column. Their historical content check is not
applicable because the source has no files for them. Migration 032 makes a
soft-deleted fleet document unopenable. After the runs, the 162 historical
objects re-hashed intact in both the backup and DEV storage (173 references, 0
missing, 21 unreferenced objects preserved). Phase 5 is signed off for DEV
only: NAS verification is deferred to server deployment, and production
migration and UAT are pending.

## Report/export audit

| Module | V17 output | Standalone disposition | Evidence |
| --- | --- | --- | --- |
| Employee | Filtered CSV, grouped dynamic report and CSV, biodata PDF | Implemented from scoped list/report APIs | `LegacyHome.tsx:5106,5954,7532`; `StandaloneEmployeeDirectory.ts` |
| Attendance | Daily/monthly matrix, print, CSV; dashboard per-category PDF | Implemented (HCGA attendance admin and dashboard detail APIs) | `attendance/AttendanceMatrix.tsx`; `dashboard/AttendanceWidgets.tsx` |
| Leave | Employee control card PDF; balance table | Implemented from leave balance/card routes | `AttendanceAdminModule.tsx`; `kartuKendaliPdf.ts` |
| Recruitment | Offering letter DOCX | Implemented from existing candidate/offer data | `recruitment/RecruitmentModule.tsx:1984` |
| Inventory | Handover and return receipt PDFs | Implemented from receipt APIs | `inventory/EmployeeInventoryModule.tsx:313-399` |
| Training | Material download | New local objects and historical binaries verified in DEV (Phase 5/5.2) | `training/TrainingModule.tsx`; `training.routes.js` |
| Travel | Assignment letter and cash advance form | Implemented from trip API | `travel/TravelModule.tsx:511,551` |
| Fleet | Driver CSV/PDF; compliance, inspection, service and tire reports | Implemented from fleet APIs; document upload/view/download verified with synthetic files (no historical documents exist) | `fleet/FleetModule.tsx:1127-2209` |
| Office vehicle | Usage/recap PDFs | Implemented from vehicle API; historical photos verified in DEV (Phase 5.2) | `office-vehicle/OfficeVehicleModule.tsx:819-899` |
| KPI | On-screen target, progress and evidence views | Implemented; no separate V17 CSV found in module | `KpiModule.tsx`; `kpi/KpiModule.tsx` |
| Assessment | CSV recap and print detail | Implemented from assessment API | `assessment/AssessmentModule.tsx:324,355` |
| Payroll | Reports, accountability, PPh21 and entity breakdown | Data and authorized grants implemented; historical attachments verified in DEV (Phase 5); V17 payslip print and PNG restored | `LegacyHome.tsx:6495-6537`; `PayrollWorkspace.tsx`; `PayslipDocument.tsx` |
| Deposit | Balance, transaction and ledger workspace | Implemented as V17 HCGA workflow; no separate V17 export identified | `LegacyHome.tsx` deposit; `DepositsWorkspace.tsx` |

Browser verification (2026-10-11, local DEV, Edge CDP with `*.supabase.co`/`*.supabase.in` blocked): 34 scripted steps for dev.hcga, dev.employee, dev.director and dev.superadmin at 1365×768 and 390×844 all passed — HCGA dashboard and category report, Pusat Absensi (matrix, quick fix, leave card PDF, shift and period modals, manual entry), full profile editor, announcement publish → employee read, Absensi Saya grid, Penugasan, Pengaturan theme change, chat send, Director workspace and report, Organisasi, Akun. Results: 0 Supabase HTTP/WebSocket, 0 unexpected WebSockets, 0 HTTP 404, 0 API errors ≥400 on the tested flows, 0 page exceptions, maximum horizontal page overflow 0 px. Attendance write paths (shift create, manual entry, import, schedule override) were exercised through the API against the real SQL. Report and screenshots: `docs/migration/phase48-browser/`. Backend 299/299, frontend 54/54; cPanel standalone and Vinext builds pass; TypeScript shows only the four pre-existing errors in `driverDocsPdf.ts`, `FleetModule.tsx` (2) and `LegacyHome.tsx`.

Post-integration closure (2026-10-11, local DEV, Edge CDP with Supabase hosts blocked): 13 scripted browser steps passed — Super Admin explicit link with the identity-mismatch confirmation, conflicting link rejected (422), login email change with the contact email unchanged; the renamed account signs in with the new email, opens its own profile and shows a locally generated ID-card QR that decodes to the normalized wa.me number; dev.employee heartbeat (200), coworker Online → "Terakhir aktif 5 menit lalu" after the threshold, chat message sent; no Akun menu for employees. 0 Supabase HTTP/WebSocket, 0 unexpected WebSockets, 0 HTTP 404, 0 API errors, 0 page exceptions. A DEV API end-to-end check (31/31) covered HCGA/employee 403 on link and email routes, suspended-account and relink rejection, duplicate/invalid email, session revocation, audit rows, old-email 401 and cross-employee 403. Evidence: `docs/migration/closure-evidence/`. Backend 302/302, frontend 59/59; cPanel and Vinext builds pass; TypeScript unchanged (four pre-existing errors).

Frontend finalization (2026-10-11, local DEV, Edge CDP, Supabase hosts blocked, standalone login confirmed before every sign-in): every menu item for dev.employee, dev.hcga (admin portal and Portal Karyawan), dev.director and dev.superadmin at 1365×768 and 390×844, plus the profile menu, Persetujuan, the Karyawan detail modal, the Layanan Saya leave form and mobile nav panels — 195/195 steps; a fresh draft-profile employee shows the V17 submit banner ("Lengkapi Profil (0%)", disabled). 0 Supabase HTTP/WebSocket, 0 unexpected WebSockets, 0 HTTP 404, 0 API errors, 0 page exceptions, maximum horizontal overflow 0 px. Evidence: `docs/migration/finalization-browser/`. Frontend 67/67, backend 302/302; cPanel and Vinext builds pass; TypeScript: 0 errors outside `src/legacy/v17` (3 pre-existing inside the frozen snapshot).
