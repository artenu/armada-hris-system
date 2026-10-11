# Current handoff — Armada Single System migration

Updated 2026-10-11. Read the root and child `AGENTS.md` first; this file is the short state summary.

## Phase

**Phase 4.8 complete; integration promoted to `main`; post-integration functional closure complete.** The four former business-decision rows are implemented and verified. **Phase 5 (historical storage) has not been started.** This is a development baseline, not production readiness: formal UAT is 0% and cutover has not happened.

## Branches

| Branch | Worktree | Role |
| --- | --- | --- |
| `main` | `C:\ArmadaSystem\ASS` | **Verified baseline**: fast-forwarded to the integration checkpoint `415b544`, then the closure commits |
| `integration/v17-functional-baseline-20261011` | — | `415b544` (now contained in `main`) |
| `ui-v17-parity-20261009` | `C:\ArmadaSystem\ASS-ui-v17-parity-20261009` | `2c4d837` (merged) |

Nothing has been pushed. The UI worktree's `node_modules` is a junction to the frontend `node_modules` in `C:\ArmadaSystem\ASS`. The integration merge `c325f02` kept main's backend tree and the UI branch's frontend; migrations 001–031 are unique and ordered.

## Post-integration closure (migration 031, applied to `armada_ass_dev` only)

| Feature | Decision | Implementation |
| --- | --- | --- |
| Account ↔ employee linking | No login-time auto-link | Runtime EXECUTE on `claim_employee_account` revoked. `POST /api/accounts/:id/employee-link` (Super Admin) → `api_link_account_to_employee`: a login/work email mismatch needs `confirm_identity`; suspended/disabled accounts, already-linked accounts or employees and inactive employees are rejected; audited `account_employee_link_verified`. |
| Login email change | Admin-only, no employee self-service, no OTP | `PUT /api/accounts/:id/email` (Super Admin) → `api_change_login_email`: validated and unique; changes the login email only (`employees.work_email` unchanged); revokes all refresh sessions; audited `account_login_email_change`. |
| Chat presence | No realtime dependency | `POST /api/me/presence` (authenticated, every 60 s while the tab is visible) → `api_touch_presence` writes `app_users.last_seen_at` (at most every 30 s). `GET /api/me/chat/coworkers` → `api_my_chat_coworkers` adds `last_seen_at` and `online` (seen within 2 minutes). |
| WhatsApp QR | Local generation | `app/shared/whatsappQr.ts`: V17 `whatsappUrl()` normalization; QR rendered with `qrcode` in the V17 ID-card slot. No third-party QR service. |

## Verification

- **DEV API E2E:** 31/31.
  - HCGA and employee get 403 on the link and email routes.
  - Rejected: conflicting link, suspended account, relink to another employee, duplicate or invalid email.
  - Identity confirmation is required on an email mismatch.
  - Audit rows are written and sessions revoked.
  - The old email returns 401 and the new email logs in.
  - Cross-employee profile access returns 403.
  - Presence goes online → offline → online. Chat send and read still work. Anonymous heartbeat returns 401.
- **Browser** (standalone confirmed before any login; Supabase hosts blocked): 13/13 steps.
  - Super Admin: link with the mismatch confirmation; conflicting link rejected; login email change.
  - Renamed account: logs in with the new email; opens its own profile; the ID-card QR decodes to the normalized `wa.me` number; no admin menus.
  - Employee: heartbeat 200; coworker Online → "Terakhir aktif 5 menit lalu"; chat message sent.
  - Network: 0 Supabase HTTP/WebSocket, 0 unexpected WebSockets, 0 HTTP 404, 0 API errors, 0 page exceptions.
  - Evidence: `docs/migration/closure-evidence/`.
- **Backend:** 34 files / **302/302**. `GET /health` → `armada_ass_dev` / `armada_app_dev`.
- **Frontend:** **59/59**. TypeScript shows only the 4 historical errors (`driverDocsPdf.ts`, `FleetModule.tsx` ×2, `LegacyHome.tsx`).
- **Builds:** cPanel standalone and Vinext pass; 0 Supabase-host references in the cPanel bundle. `git diff --check` clean.
- **DEV data:** the E2E runs left synthetic records in `armada_ass_dev`. They are employees `DEV-CL-*`/`DEV-UI-*` and accounts `dev.closure.*`/`dev.ui.*`/`dev.unlinked.*@example.test`. They appear in DEV chat contacts and can be deleted or deactivated if they get in the way.

## Feature matrix

264 rows: 246 COMPLETE · 10 BLOCKED_STORAGE · 0 BLOCKED_BUSINESS_DECISION · 4 VISUAL_ONLY · 4 NOT_REQUIRED · 0 NOT_IMPLEMENTED.

| Metric | Value |
| --- | --- |
| Functional implementation | 246/260 = 94.6% |
| Historical storage | 41.2% |
| Visual parity (by row) | 98.5% |
| Browser-exercised rows | 20.4% desktop / 17.7% mobile |
| Formal UAT | 0% |
| Production cutover | not done |

No product decisions remain open for the functional baseline. The remaining 14 non-complete rows are 10 BLOCKED_STORAGE (Phase 5) and 4 VISUAL_ONLY.

## Storage (Phase 5)

Still BLOCKED_STORAGE: historical employee photos, training materials, travel files/photos, fleet documents, office-vehicle photos, payroll accountability files and announcement attachments. New uploads work via Node storage.

## Running locally

- Node 22: `armada-single-system-be/database/private/tools/node-v22.23.3-win-x64/node.exe` (vinext and frontend tests need ≥ 22.6).
- Backend: `PORT=3005 FRONTEND_ORIGIN=http://localhost:3006 node --watch src/server.js`.
- Frontend: `VITE_STANDALONE_AUTH=true VITE_API_BASE_URL=http://localhost:3005 <node22> node_modules/vinext/dist/cli.js dev --port 3006`.
- **`VITE_STANDALONE_AUTH=true` is mandatory.** Without it the V17 Supabase login renders. That caused the 2026-10-11 incident: two rejected synthetic `dev.hcga` logins against the production Supabase auth endpoint, with no data read.
- Harnesses must block `*.supabase.co`/`*.supabase.in` and require `.standalone-v17-login` before submitting credentials.
- Login is limited to 5 per minute.

## Next recommended action

1. Start Phase 5 historical storage from `main` (not started automatically).
2. Then run formal UAT, followed by the cutover plan.
3. Migration 031 must be applied to any other environment through the normal reviewed migration process; production was not touched.

## Safety constraints

No production or Supabase production access; no deploy; no push unless asked; DB changes only on `armada_ass_dev` after checking `current_database()`. Never commit `.env`, `pgpass.conf` or `database/private/`. Backend authorization stays authoritative; no generic RPC/SQL/table endpoints.
