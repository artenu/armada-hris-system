# Current handoff — Armada Single System migration

Updated 2026-10-11. Read the root and child `AGENTS.md` first; this file is the short state summary.

## Phase

**Phase 4.8 complete; integration checkpoint complete.** The V17 functional baseline (backend + frontend) is integrated and verified on one local branch. **Phase 5 (historical storage) has not been started.** This is a development baseline, not production readiness: formal UAT is 0% and cutover has not happened.

## Branches

| Branch | Worktree | Head | Role |
| --- | --- | --- | --- |
| `integration/v17-functional-baseline-20261011` | `C:\ArmadaSystem\ASS` | merge `c325f02` + handoff commit | **Verified integrated baseline** |
| `main` | — | `6bf6b2c` | Backend Phase 4.8, migrations 001–030, Phase 5 WIP `f539ccc` |
| `ui-v17-parity-20261009` | `C:\ArmadaSystem\ASS-ui-v17-parity-20261009` | `2c4d837` | Frontend Phase 4.8 (source of the merge) |

The integration branch has **not** been merged back into `main`, and nothing has been pushed. `main` remains at `6bf6b2c`. The UI worktree's `node_modules` is a junction to the frontend `node_modules` in `C:\ArmadaSystem\ASS`.

## Merge `c325f02` (main `6bf6b2c` + UI `2c4d837`, merge-base `f539ccc`)

- Conflicts arose in 8 backend files only (`app.js`, `dashboard.routes.js`, `employees.{repository,routes,schema,service}.js`, `dashboard.routes.test.js`, `employees.routes.test.js`). The UI branch carried an older copy of backend work that `main` later completed, with no UI-only backend logic, so every backend path keeps main's version.
- The UI branch's `015_v17_employee_detail_read.sql` is the same migration that main renamed to `017_v17_employee_detail_read.sql` (017 adds the local DEV guard), so it was not re-added.
- Frontend and docs come from the UI branch unchanged. Result: backend tree = `main`, frontend tree = UI branch, no conflict markers, migrations 001–030 unique and ordered. The Phase 5 storage code from `f539ccc` is intact.

## Verification on the integration branch

- **DB:** `armada_ass_dev` already has 019–030 applied. A read-only check found all Phase 4.8 functions and the `on_auth_user_created` trigger; nothing was re-run.
- **Backend:** 34 files / **299/299**. `GET /health` → `armada_ass_dev` / `armada_app_dev`. `git diff --check` clean.
- **Frontend:** **54/54**. TypeScript shows only the 4 historical errors (`driverDocsPdf.ts`, `FleetModule.tsx` ×2, `LegacyHome.tsx`).
- **Builds:** cPanel standalone PASS, Vinext PASS. 0 Supabase-host references in the cPanel bundle.
- **Browser smoke** (standalone confirmed before any login; Supabase hosts blocked): 13/13 steps.
  - Employee: dashboard, profile, attendance, logout.
  - HCGA: dashboard, employee detail, profile review, Pusat Absensi matrix.
  - Director: dashboard, Laporan Payroll (PPh21 detail, final payroll, accountability).
  - Super Admin: Akun, Organisasi, plus a mobile view.
- **Network:** 0 Supabase HTTP, 0 Supabase WebSocket, 0 unexpected 404s, 0 API errors, 0 page exceptions. Evidence: `docs/migration/integration-smoke/`. Full Phase 4.8 browser evidence: `docs/migration/phase48-browser/`.

## Feature matrix (unchanged by integration)

264 rows: 242 COMPLETE · 10 BLOCKED_STORAGE · 4 BLOCKED_BUSINESS_DECISION · 4 VISUAL_ONLY · 4 NOT_REQUIRED · 0 NOT_IMPLEMENTED.

| Metric | Value |
| --- | --- |
| Functional implementation | 242/260 = 93.1% |
| Historical storage | 41.2% |
| Visual parity (by row) | 98.5% |
| Formal UAT | 0% |
| Production cutover | not done |

## Open product decisions (not resolved here; recommended direction recorded)

1. **Auto-link at login** (`claim_employee_account`): recommend no implicit linking; HCGA/Super Admin link explicitly in Akun; login must not activate invited accounts.
2. **Email change:** recommend keeping self-service disabled (the V17 functions don't exist in production); admins change login email in Akun.
3. **Chat presence:** recommend no new realtime dependency; keep message polling; later use last-active/heartbeat or omit the indicator.
4. **WhatsApp QR:** recommend keeping the feature but generating the QR locally; never send phone numbers to third parties.

## Storage (Phase 5)

Still BLOCKED_STORAGE: historical employee photos, training materials, travel files/photos, fleet documents, office-vehicle photos, payroll accountability files and announcement attachments. New uploads work via Node storage.

## Running locally

- Node 22: `armada-single-system-be/database/private/tools/node-v22.23.3-win-x64/node.exe` (vinext and frontend tests need ≥ 22.6).
- Backend: `PORT=3005 FRONTEND_ORIGIN=http://localhost:3006 node --watch src/server.js`.
- Frontend: `VITE_STANDALONE_AUTH=true VITE_API_BASE_URL=http://localhost:3005 <node22> node_modules/vinext/dist/cli.js dev --port 3006`.
- **`VITE_STANDALONE_AUTH=true` is mandatory.** Without it the V17 Supabase login renders; that caused the 2026-10-11 incident (two rejected synthetic `dev.hcga` logins against the production Supabase auth endpoint, no data read). Harnesses must block `*.supabase.co`/`*.supabase.in` and require `.standalone-v17-login` before submitting credentials. Login is limited to 5 per minute.

## Next recommended action

1. Product owner confirms the four decisions.
2. Review the integration branch, then fast-forward or merge it into `main` (a manual decision; not done automatically).
3. Start Phase 5 historical storage from the integrated baseline.
4. Then run formal UAT, followed by the cutover plan.

## Safety constraints

No production or Supabase production access; no deploy; no push unless asked; DB changes only on `armada_ass_dev` after checking `current_database()`. Never commit `.env`, `pgpass.conf` or `database/private/`. Backend authorization stays authoritative; no generic RPC/SQL/table endpoints.
