# Targeted V17 API gap closure — 9 October 2026

Source of truth: [Phase 4.5 gap list](phase45-gaps-2026-10-09.md), local V17.37 source, and existing PostgreSQL functions. This pass merges both `f539ccc` and `be4b2a6` into the UI branch without rewriting either history. It does not resume Phase 5 storage work.

| Gap | Classification | Result |
| --- | --- | --- |
| Employee full biodata and addresses | B — small Node read contract | `GET /api/employees/:id` returns only approved identity, contact, employment and address fields for HCGA/Super Admin. Financial, bank, tax and BPJS values are excluded. |
| Employee add and basic edit | B — existing SQL business rules | `POST /api/employees` calls `create_employee`; `PATCH /api/employees/:id` uses a narrow security-definer wrapper that preserves PTKP under a row lock before calling `update_employee_profile`. Both are HCGA/Super Admin only; PTKP is never returned. Frontend V17 modal actions now use them. |
| Employee full lifecycle create, education edit, contracts | E — V17 combines `create_employee` with additional direct table writes | Deferred. Current add/edit form exposes only the fields fully handled by existing functions. No partial lifecycle/contract write was invented. |
| Employee filtered CSV export | A — existing paged `/api/employees` | Frontend fetches every permitted page and exports the safe directory fields. Full V17 report dimensions/demographic columns remain unsupported. |
| Employee dynamic report | E — exact grouped report fields and scope not covered by the safe directory DTO | Action remains disabled. Do not infer grouping or expose extra personal fields by default. |
| HCGA attendance dashboard | B — existing `get_attendance_dashboard_detail` | `GET /api/dashboard/hcga-attendance` returns only current-month counts; no employee identities. |
| Director summary | B — existing `get_director_dashboard` | `GET /api/dashboard/director-summary` projects headcount, attendance and pending count, excluding KPI/team detail rows. |
| People radar and other organization widgets | E — metric semantics and visibility need a separate mapping from V17 | Deferred; no fabricated metrics. |
| Attendance periods and annotations | A — existing schedule/history API | `/api/me/attendance/schedule` already includes `get_my_attendance_periods()` results and operational days; `/api/me/attendance/history` includes calculation note and correction flag. No new API or attendance calculation change. |
| Attendance previous/next controls | D — UI presentation | Can be derived from the existing period list; no backend contract required. |
| Employee Deposit/Kasbon self-service | E — unverified as a V17 employee workflow | Existing V17 deposit/loan UI and SQL are HCGA administrative flows. No employee financial endpoint was invented. |
| Payroll report periods for granted viewers | B — period list already in V17 report functions | `GET /api/me/payroll/report-periods?kind=PPH21|ENTITY_BREAKDOWN` projects permitted periods; frontend no longer relies on personal payslips. Existing SQL enforces grant/status rules. |
| Payroll historical documents and attachment migration | C — Phase 5 storage | Deferred. Phase 5 WIP files are preserved by merge, without storage migration or NAS setup in this task. |
| Payroll/Deposit/Leave card spacing and icons | D — visual only | Outside this targeted API pass. |

Backend authorization is authoritative for every new route. Requests require JWT, strict Zod validation, an authorized user-context transaction, and fixed parameterized SQL or an existing fixed SQL function. The DEV migration `015_v17_employee_detail_read.sql` grants only named read columns and `EXECUTE` for the existing HCGA attendance function and restricted update wrapper. It grants no direct PTKP read or write. Database identity was checked as `armada_ass_dev` before applying it. Create/update SQL tests were rolled back; no test employee persisted.

Authenticated V17 screenshots with equivalent synthetic data remain unavailable. The browser check uses local synthetic users and does not contact Supabase production.

## Verification

- Backend: 251/251 tests passed. Frontend: 44/44 tests passed. cPanel standalone and Vinext builds passed. TypeScript reported only the four established errors in `driverDocsPdf.ts`, `FleetModule.tsx` (two), and `LegacyHome.tsx`; no new errors in touched files.
- Browser: `dev.employee`, `dev.hcga`, and `dev.director` traversed representative desktop and mobile screens. Employee biodata and add/edit forms opened; Payroll report, Deposit, Recruitment, Fleet, KPI, and Assessment remained navigable. No page-level positive horizontal overflow, API error, Supabase HTTP request, or Supabase WebSocket was recorded.
- Synthetic desktop captures: [Employee detail](targeted-employee-detail-desktop.png), [Employee edit](targeted-employee-edit-desktop.png), [Employee create](targeted-employee-create-desktop.png), [HCGA dashboard](targeted-hcga-dashboard-desktop.png), [Director dashboard](targeted-director-dashboard-desktop.png).
- `/health` confirmed `armada_ass_dev` and `armada_app_dev`. A transactional create/update test rolled back and verified that no test employee persisted.
