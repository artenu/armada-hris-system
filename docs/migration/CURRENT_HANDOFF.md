# Current handoff — Armada Single System migration

Updated 2026-10-11. Read the root and child `AGENTS.md` first; this file is the short state summary.

## Phase

**Phase 4.8 — final V17 functional gap closure: functionally complete.** No `NOT_IMPLEMENTED` rows remain in `docs/migration/v17-feature-matrix.md` (this folder). Phase 5 (historical storage migration) has **not** been started.

## Branch / worktree layout

| Worktree | Branch | Holds | Head |
| --- | --- | --- | --- |
| `C:\ArmadaSystem\ASS` | `main` | Backend (`armada-single-system-be/`), all migrations 001–030 | `6bf6b2c` |
| `C:\ArmadaSystem\ASS-ui-v17-parity-20261009` | `ui-v17-parity-20261009` | Frontend (`armada-single-system-fe-migration/`), these docs | `006775f` |

Both diverged from `f539ccc`. The UI branch also carries an older copy of the backend (up to its `54fd67e`); **the authoritative backend is `main`**. The branches have not been merged, and nothing has been pushed. `node_modules` in the UI worktree is a junction to the `main` worktree's.

## Latest verified commits (Phase 4.8)

Backend (`main`): `63cf030` People Radar/report/lifecycle/leave card · `efb1167` attendance admin · `1aaea39` accounts · `4716e42` organisation/tasks · `c9208be` announcements · `70de4f3` ESS · `4129269` full employee profile · `117386b` dashboard widgets · `6bf6b2c` employee attendance periods.

Frontend (UI branch): `445329f` · `4f552a0` · `a7a13d3` · `9adf5d5` · `707f912` · `764c6e4` · `f8b098c` + `93d8cbe` · `5a85bb0` · `8bc2f7e` · `389fcb1` (tests) · `006775f` · docs commit (this file).

## Completed in Phase 4.8

V17 HCGA Pusat Absensi (matrix/print/CSV/import, quick fix, manual entry, leave balance + control card, shifts/patterns/overrides/recalculation, calendars, period opening) · Absensi Saya period grid · Akun (Super Admin) · Organisasi · Penugasan · Pengumuman (new attachments) · Pengaturan (photo, theme, greeting, password) · notification bell · Chat Armada (polling) · ESS dashboard parity (shortcuts, birthdays, ID card punch/photo, task alert) · HCGA and Director dashboard widgets · HCGA full employee profile (biodata incl. tax/BPJS/bank, addresses, deactivation, photo, HR exclusion, biodata PDF, embedded compensation) · People Radar · Employee dynamic report and lifecycle.

Matrix: 264 rows — 242 COMPLETE, 10 BLOCKED_STORAGE, 4 BLOCKED_BUSINESS_DECISION, 4 VISUAL_ONLY, 4 NOT_REQUIRED, 0 NOT_IMPLEMENTED → functional 242/260 = **93.1%**.

## Remaining blockers

Business decisions (need the product owner):
1. `claim_employee_account` auto-link at login (also activated `invited` accounts in V17).
2. Contact/login email change — `update_my_contact_email` / `sync_my_verified_email` do not exist in the V17 production schema; normal path needs email verification.
3. Chat online presence (Supabase Realtime removed; messages work via polling).
4. WhatsApp QR on the ID card (V17 sends the phone number to `api.qrserver.com`).

Storage (Phase 5): historical employee/profile photos, training materials, travel files, fleet documents, office-vehicle photos, payroll accountability attachments, announcement attachments. New uploads already work through Node storage.

## DB migration state (local `armada_ass_dev` only)

Migrations 001–030 are applied. Phase 4.8 added 019–030. Notable: 023 adds `api_create_shift` (sets `logical_code`, which V17's insert omitted); 024 **restores the `auth.users` → `public.sync_auth_user()` trigger** (Supabase-owned in production, lost in restore) and adapts `admin_set_employee_password`'s insert to the compatibility `auth.users` columns. Every migration refuses to run outside `armada_ass_dev` as `postgres`. Production untouched.

DEV fixtures: `scripts/seed-dev.mjs` (v7) plus `scripts/seed-dev-superadmin.mjs` (idempotent `dev.superadmin`, password appended to the ignored `database/private/dev-seed-credentials.local.txt`). Synthetic DEV data was written during verification (one announcement, a task read, chat messages, shift `DEV-P48`, attendance on 2026-09-26, one schedule override on 2026-12-24).

## Test baseline

Backend `npx vitest run`: 34 files / 299 tests pass (one transient suite-load failure right after the builds did not reproduce in three later runs). `GET /health` → `armada_ass_dev` / `armada_app_dev`. Frontend `npm run test:auth` (Node ≥ 22.6): 54/54. TypeScript (`tsc --noEmit --allowImportingTsExtensions`): only the 4 pre-existing errors (`driverDocsPdf.ts`, `FleetModule.tsx` ×2, `LegacyHome.tsx`). cPanel standalone and Vinext builds pass. Browser: 34/34 steps, 0 Supabase traffic — see `phase48-browser/report.json`.

## Running locally

Node 22 lives at `armada-single-system-be/database/private/tools/node-v22.23.3-win-x64/node.exe` (system Node is 20; vinext and the frontend tests need ≥ 22.6).
- Backend: `PORT=3005 FRONTEND_ORIGIN=http://localhost:3006 node --watch src/server.js` (in `armada-single-system-be`).
- Frontend: `VITE_STANDALONE_AUTH=true VITE_API_BASE_URL=http://localhost:3005 <node22> node_modules/vinext/dist/cli.js dev --port 3006` (in the UI worktree). **`VITE_STANDALONE_AUTH=true` is mandatory**: without it `/` renders the V17 Supabase login. On 2026-10-11 this caused two rejected login attempts with the synthetic `dev.hcga` credential against the production Supabase auth endpoint. Browser harnesses must block `*.supabase.co` / `*.supabase.in` and check for `.standalone-v17-login` before submitting credentials.
- Login is rate limited to 5/minute; space scripted logins about 13 s apart.

## Exact next task

1. Get the four business decisions above from the product owner, then implement or retire those rows.
2. Merge `ui-v17-parity-20261009` with `main` (keep `main`'s backend and migrations 015–030), and re-run all tests and both builds.
3. Then start **Phase 5**: historical binary migration for the BLOCKED_STORAGE rows (NAS storage prepared in `f539ccc`).
4. Run UAT. Browser coverage is 18.8% of rows; per-action UAT is not recorded.

## Safety constraints

No production or Supabase production access; no deploy; no push unless asked; migrations only on `armada_ass_dev` after checking `current_database()`. Never commit `.env`, `pgpass.conf` or `database/private/`. Backend authorization stays authoritative; no generic `/api/rpc|sql|table` endpoints.
