# Current handoff — Armada Single System migration

Updated 2026-10-12. Read the root and child `AGENTS.md` first; this file is the short state summary.

## Phase

**Phase 4.8 complete; post-integration closure complete; frontend finalization complete except for pixel-level verification.** The frontend now uses a feature-based `src/` layout, and the V17 portal, approval and header differences are closed. **Phase 5 DEV binary copy and integrity verification complete; historical business-record links remain open.** This is a development baseline, not production readiness: formal UAT is 0% and cutover has not happened.

## Branches

| Branch | Worktree | Role |
| --- | --- | --- |
| `frontend-finalization-20261011` | `C:\ArmadaSystem\ASS` | **Current work**: `main` (`d5e8a93`) plus the frontend finalization commits. Not merged into `main`. |
| `main` | — | `d5e8a93`: verified functional baseline (integration + closure, migrations 001–031) |
| `ui-v17-parity-20261009` | `C:\ArmadaSystem\ASS-ui-v17-parity-20261009` | `2c4d837` (merged earlier) |

Nothing has been pushed. Fast-forward `main` to the finalization branch after review.

## Frontend architecture (finalization)

```
app/                 framework routes only: layout.tsx, page.tsx, rekrutmen/{biodata,test}/[token]/page.tsx
src/features/<m>/    business modules with their components/, api/, types.ts, utils.ts
                     (accounts, announcements, approvals, assessment, attendance, chat, dashboard,
                      deposits, employee, fleet, hcga, inventory, kpi, leave, office-vehicle,
                      organization, payroll, profile, recruitment, requests, settings, tasks,
                      training, travel)
src/layouts/         StandaloneAuthShell, StandaloneTopbar, Phase2Workspace, navigation/ (menus, portal mode)
src/lib/             api/ (HTTP client and shared endpoint clients), documents/ (PDF/DOCX), utilities
src/hooks/           useWorkflow, useFocusPolling, useNotificationCenter, usePresenceHeartbeat
src/components/      RequestList, PdfBiodataViewer
src/styles/          globals.css (V17), v1466.css (V17), standalone-auth.css
src/legacy/v17/      untouched V17.37 Supabase snapshot; only the flag-gated app/page.tsx and
                     recruitment route pages may import it (architecture test)
```

- Imports were rewritten by resolving every target file, with 0 unresolved.
- Tailwind scans `app/` and `src/` explicitly; the built CSS is byte-identical to `main`.
- Fleet, Recruitment and Office Vehicle top-level types, helpers, icons and panels moved unchanged into feature files. `RecruitmentModule` went from 2256 to 575 lines, `OfficeVehicleModule` from 1585 to 1157, `FleetModule` from 3758 to 3102.
- Two dead files were removed.

## V17 UI parity changes

- **Portals:**
  - HCGA admins with an employee record can switch between "Portal Karyawan" and "Mode Admin".
  - Admin, employee and Director menus follow V17 `LegacyHome.tsx:6070-6094`.
  - Own-record screens are hidden for accounts without an employee record.
  - The Director report is labelled "Laporan Eksekutif".
- **Persetujuan:** a V17 approval queue covering leave decisions, the service inbox and HCGA profile verification, replacing the separate "Verifikasi Profil" menu. The bell opens it.
- **Header:** V17 profile menu (portal switch, Pengaturan Akun, Keluar, with icons and captions), SVG chevron, and nav item/group badges.
- **Layanan Saya:** the catalog opens on Cuti / Izin with the dedicated leave form and includes Koreksi Kehadiran, as in V17. The separate "Cuti / Izin" menu was removed. The generic catalog still excludes both types, as before.
- **Employee dashboard:** the V17 profile submit banner, using the V17 completion formula.

## Verification

- **Phase 5 backup and DEV storage:** four archive SHA-256 values match
  `backup_checksums.csv` (which does not cover object files). The UTF-16LE
  manifest, checksummed storage metadata and physical files agree on 162
  objects; all metadata sizes and MD5 eTags match. Seven unlisted `Thumbs.db`
  files were excluded. The DEV dry run planned 162; apply copied and verified
  162; a second apply copied 0 and verified 162. No copy conflicts or checksum
  mismatches. Full per-object SHA-256 reports are private and Git-ignored.
- **Phase 5 references:** 53 mapped DEV file references are absent from the
  historical backup but present in DEV storage (zero unresolved). All 162
  historical objects lack a current DEV business reference. The source backup
  metadata has matching entries for all 162. Historical UI authorization
  cannot be accepted until historical business metadata is reconciled into DEV.
- **Phase 5 routes:** 18 synthetic storage E2E checks and 10 historical byte
  preview/download checks plus 3 signed-link error checks passed. Historical
  tests sign links directly; business-record authorization for those objects
  remains unverified. No authorized non-production NAS mount was configured.
- **Phase 5 regression:** focused provider/route tests 56/56; backend 302/302;
  frontend 67/67; Vinext and cPanel standalone builds passed. The cPanel
  build retains its existing large-chunk advisory.

- **Browser** (standalone login confirmed before every sign-in; Supabase hosts blocked): 195/195 steps.
  - Coverage: every menu item for employee, HCGA (both portals), Director and Super Admin at 1365×768 and 390×844, plus the profile menus, Persetujuan, the Karyawan detail modal, the Layanan Saya leave form and mobile nav panels.
  - Draft-profile banner checked with a fresh synthetic employee.
  - Network: 0 Supabase HTTP/WebSocket, 0 404s, 0 API errors, 0 exceptions, 0 px overflow.
  - Evidence: `docs/migration/finalization-browser/`.
- **Frontend:** **67/67** (adds the architecture and UI-parity tests).
- **Backend:** **302/302**, unchanged.
- **TypeScript:** 0 errors outside `src/legacy/v17`; 3 pre-existing errors remain inside the frozen snapshot.
- **Builds:** cPanel standalone and Vinext pass; 0 Supabase-host references in the cPanel bundle. Hooks lint: 0 errors. `git diff --check` clean.
- **Earlier closure evidence** (account linking, login email, presence, QR): `docs/migration/closure-evidence/`.
- **DEV data:** synthetic records from the E2E runs remain in `armada_ass_dev`: employees `DEV-CL-*`/`DEV-UI-*`/`DEV-BN-*` and accounts `dev.closure.*`/`dev.ui.*`/`dev.unlinked.*`/`dev.banner.*@example.test`.

## Feature matrix

267 rows: 252 COMPLETE · 10 BLOCKED_STORAGE · 0 BLOCKED_BUSINESS_DECISION · 1 VISUAL_ONLY · 4 NOT_REQUIRED · 0 NOT_IMPLEMENTED.

| Metric | Value |
| --- | --- |
| Functional implementation | 252/263 = 95.8% |
| Historical storage | 41.2% |
| Visual parity (by row) | 99.6% (not a pixel comparison) |
| Browser-exercised rows | 22.1% desktop / 19.4% mobile (every menu screen was opened; the column counts row-specific actions) |
| Formal UAT | 0% |
| Production cutover | not done |

## Remaining

- **Unverified pixel parity (1 VISUAL_ONLY row).** Screens rebuilt for standalone (shell, dashboards, Profil Saya, Absensi Saya, Layanan Saya, Persetujuan) were compared with the V17 source structure, not with authenticated V17 screenshots. Such screenshots would need V17 production access.
- **Known small differences.**
  - No unread announcement or KPI nav badges, because there is no standalone counter.
  - Persetujuan cards use the standalone inbox list.
  - An unlinked Super Admin has no Layanan Saya or Perjalanan Dinas, because those backends need an employee record.
- **Oversized components.** `FleetModule.tsx` (one 3083-line component), `OfficeVehicleModule.tsx`, `TravelModule.tsx` and `EmployeeInventoryModule.tsx` are V17 ports whose single component body holds all state. Splitting them further needs module-level UAT coverage first.
- **Phase 5:** 10 `BLOCKED_STORAGE` rows remain pending historical business
  metadata reconciliation, authorized historical UI checks and NAS integration.

## Running locally

- Node 22: `armada-single-system-be/database/private/tools/node-v22.23.3-win-x64/node.exe` (the frontend requires Node ≥ 22.13).
- Backend: `PORT=3005 FRONTEND_ORIGIN=http://localhost:3006 node --watch src/server.js`.
- Frontend: `VITE_STANDALONE_AUTH=true VITE_API_BASE_URL=http://localhost:3005 <node22> node_modules/vinext/dist/cli.js dev --port 3006`.
- **`VITE_STANDALONE_AUTH=true` is mandatory.** Without it the V17 Supabase login renders. That caused the 2026-10-11 incident: two rejected synthetic `dev.hcga` logins against the production Supabase auth endpoint, with no data read.
- Harnesses must block `*.supabase.co`/`*.supabase.in` and require `.standalone-v17-login` before submitting credentials.
- Login is limited to 5 per minute.

## Next recommended action

1. Review `frontend-finalization-20261011`, then fast-forward `main`.
2. Run formal UAT on the standalone frontend: role walkthroughs and same-data visual sign-off.
3. Plan a reviewed reconciliation of historical business metadata into DEV
   without replacing the verified synthetic DEV records; then verify the ten
   historical storage rows through authorized UI flows.
4. Provision an authorized non-production NAS mount and validate marker,
   permissions, capacity, snapshots and service-account access before cutover.
5. Apply migration 031 to any other environment through the reviewed migration process; production was not touched.

## Safety constraints

No production or Supabase production access; no deploy; no push unless asked; DB changes only on `armada_ass_dev` after checking `current_database()`. Never commit `.env`, `pgpass.conf` or `database/private/`. Backend authorization stays authoritative; no generic RPC/SQL/table endpoints.
