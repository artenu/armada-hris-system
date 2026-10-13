# Current handoff — Armada Single System migration

Updated 2026-10-12. Read the root and child `AGENTS.md` first; this file is the short state summary.

## Phase

**Phase 4.8 complete; post-integration closure complete; frontend finalization complete except for pixel-level verification.** The frontend now uses a feature-based `src/` layout, and the V17 portal, approval and header differences are closed. **Phase 5 is signed off for local DEV (Phase 5.3).** All 8 storage workflows pass in DEV: 5 with historical files and 3 with synthetic files only, because the source has no files for travel, fleet documents or announcement attachments. NAS verification is deferred to server deployment. **Phase 6A local pre-UAT is complete** (`phase6a-preuat-report.md`): 81 checklist cases, of which 63 PASS, 0 open FAIL (1 defect fixed), 14 BLOCKED and 4 NOT_APPLICABLE. **Phase 6B.1 staging release prepared locally** (release `91f6d4d`, see below). **Nothing has been installed on the staging server, and formal UAT (6B) has not started.** This is a development baseline, not production readiness: formal UAT acceptance is 0% and cutover has not happened.

## Phase 6B.1 — staging release package (2026-10-13)

- **Release SHA:** `91f6d4d54ce90a40c91e8ee54f86cd7de7ace1ba`
  (`frontend-finalization-20261011`).
  - Its product code is byte-identical to the pre-UAT-tested `c345cdf`:
    backend and frontend `src`, app pages, public assets, migrations,
    package manifests and lock files.
  - The 6 added files are staging scripts and docs only.
  - `origin/main` (`19d7c33`) and local `main` (`d5e8a93`) are behind it;
    neither is the release.
- **Packages:** in `C:\ArmadaSystem\releases\ass-staging-91f6d4d`, outside the
  repository. Each has a `.sha256` file; both were re-verified file by file
  after extraction.

  | Package | SHA-256 | Contents |
  | --- | --- | --- |
  | `ass-app-91f6d4d.zip` | `224cab62cd9f9891425250568a4660b0295afbfcdda2dfd87ccd87d69c59d9f7` | 3,690 files: static frontend, backend + production `node_modules`, `docs/`, `RELEASE.json`, `SHA256SUMS` |
  | `ass-uat-data-20261013.zip` | `00bc270f8eb4a8849a2f627432f0094aec3b1b3d2d181cfdd95cd389db6552de` | 190 files: `db/ass-uat.dump` (PG 17), 188 synthetic storage objects, manifest, `SHA256SUMS` |

- **App package build** (`scripts/staging-build-release.mjs`):
  - built from `git archive` of the release SHA;
  - frontend built twice with Node 22 (byte-identical), same-origin `/api`,
    standalone login;
  - backend installed with `npm ci --omit=dev` and loaded on Node v20.20.2;
  - secret scan: 9 local DEV secrets checked, 0 hits; no `.env`, no private
    paths, no `localhost` API or Supabase hosts in the frontend.
- **Data package** (`scripts/staging-package-uat-data.mjs`): built from the
  disposable `armada_ass_uatpkg_dev` (synthetic `armada_ass_dev` plus the T-3
  correction).
  - All 15 login hashes replaced with unknown secrets; 841 refresh sessions
    deleted; payroll PIN replaced; 12 candidate tokens cleared; every active
    account must change its password.
  - Only the 188 referenced synthetic objects (5.5 KB); 0 historical backup
    objects; 0 non-synthetic people.
  - On staging, `scripts/staging-init-uat-access.mjs` issues new temporary
    passwords and a PIN.
  - The packaged company logo is byte-identical to the single historical
    "avatar" object. It is branding in the V17 source, not personal data.
- **Node:** the server's Node 20 runs only the backend (305/305 backend tests
  pass on v20.20.2). The frontend needs Node ≥ 22.13 only to build, and ships
  as static files. Staging should use a portable Node 20 in the staging folder
  and leave the system Node alone.
- **Local rehearsal:** throwaway PostgreSQL 17.11 cluster; packaged backend on
  Node 20 with `NODE_ENV=production`, NAS driver and `DOTENV_CONFIG_PATH`.
  23/23 checks passed. The restored database matched its source (458
  executable functions, 171 RLS tables, 250 policies). The rehearsal fixed the
  runbook's restore order. All rehearsal data was deleted.
- **Docs:** `docs/staging/` holds `RUNBOOK.md`, `SERVER-REQUIREMENTS.md`
  (resource limits, isolated PG 17 cluster, service identity, HTTPS proxy,
  NAS, credentials list, backup/rollback) and `backend.env.template`.
- **Phase 6B.2A secure handoff:** the encrypted transfer bundle is
  `C:\ArmadaSystem\releases\ass-staging-91f6d4d-transfer\ass-staging-91f6d4d-bundle.tar.gpg`.
  - Encryption: OpenPGP AES-256, integrity-protected, SHA-256
    `ce94a44d82921720585cbfc26e88d5e0614707fc1c6a199c06ab88b75591deb6`.
  - Decrypt round trip verified; both zips re-verified.
  - The passphrase is kept separately in `C:\ArmadaSystem\releases\_handoff-secrets\`
    (owner-only ACL).
  - **Stopped at the transfer authorization gate:** no approved encrypted
    channel to ARMADA-SRV and no approved OpenPGP tool on the server are
    documented.
  - Instructions, prerequisites and production guarantees (PM2, nginx,
    PostgreSQL, Firebird, Accurate, NAS untouched) are in
    `docs/staging/TRANSFER.md`.
- **GO/NO-GO for server installation: NO-GO** until all of these exist:
  - server-owner authorization;
  - confirmed ports and resource headroom;
  - the service account;
  - an HTTPS staging origin and proxy approach;
  - an authorized non-production NAS share with marker and snapshots;
  - portable Node 20 and PostgreSQL 17 binaries approved for the server.

  The packages themselves are ready.
- **Migration guard:** migrations 001–032 are inside the dump, but their SQL
  guards only allow `armada_ass_dev`. Future staging migrations need an
  approved guard change.

## Branches

| Branch | Worktree | Role |
| --- | --- | --- |
| `frontend-finalization-20261011` | `C:\ArmadaSystem\ASS` | **Current work**: `main` (`d5e8a93`) plus frontend finalization and Phase 5 DEV verification commits. Not merged into `main`. |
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
- **Phase 5 historical dataset:** 172 original public table counts match the
  isolated `armada_ass_phase5_dev` restore (101,962 rows). The backup's 30
  app users keep their UUIDs; compatibility auth rows use new random hashes.
  All 173 path occurrences (141 distinct objects) resolve to backup files.
  Twenty-one objects (2 superseded employee photo candidates and 19 vehicle
  uploads across three folder IDs) have no public record reference. All remain
  retained; exact vehicle usage provenance remains uncertain.
- **Phase 5 current DEV:** 188 later file references in `armada_ass_dev` are
  absent from the older backup but present in local storage; zero unresolved.
  The 162 historical objects have not been merged into its business tables.
- **Phase 5 application:** 88 isolated historical API checks passed, including
  all 78 payroll attachment links, authorization errors, and sampled hashes.
  Desktop Edge rendered a historical employee photo and opened historical
  payroll and training files through UI actions, with matching SHA-256 and zero
  Supabase requests. Phase 5.2 added five PASS actions on a separate
  `armada_ass_phase52_dev` clone: Profil Saya photo, HCGA directory photo,
  training visibility and removal, and office vehicle usage photo. The
  visibility change was restored; removal affected only a private test copy.
  Travel, fleet document and announcement attachment rows remain blocked
  because their historical buckets and metadata are empty. The historical
  avatar has no verified business-facing preview.
- **Phase 5.3 DEV closure:** the travel LPJ photo, fleet asset document and
  announcement attachment workflows were verified with labelled
  `PHASE53-SYN` synthetic fixtures. They ran on a disposable
  `armada_ass_phase53_dev` clone (template of `armada_ass_phase5_dev`) with
  an empty private storage root (`database/private/phase53-storage/`).
  - API: `scripts/verify-phase53-synthetic-storage.mjs --phase53-clone`
    passed 104/104 (association, authorization, preview/download, SHA-256,
    error paths).
  - Edge UI: upload, open and download for all three, with matching SHA-256,
    0 Supabase requests and 0 exceptions.
  - This is a synthetic workflow PASS, not historical content verification;
    no historical record or link was created.
  - Migration 032 (applied to `armada_ass_dev`): soft-deleted fleet
    documents can no longer be opened by id.
  - Post-run `scripts/verify-phase5-historical-integrity.mjs`: 162/162
    objects intact in both the backup and DEV storage; 173 references, 0
    missing; 21 unreferenced objects preserved.
  - Tests: focused backend 69/69, backend 303/303, frontend 67/67. Vinext and
    cPanel builds pass, with 0 Supabase hosts in the bundle.
  - NAS: deferred to server deployment (not attempted).
- **Phase 5 regression:** focused backend tests 28/28; backend 302/302;
  frontend 67/67; Vinext and cPanel standalone builds passed. The cPanel
  build retains its existing large-chunk advisory.
- **Phase 5.2 final verification:** focused storage/provider tests 29/29 and
  frontend Phase 2/closure tests 12/12; final backend 302/302, frontend 67/67,
  Vinext build, and cPanel build passed once. Original shared DEV storage
  recheck matched all 162 SHA-256 values. TypeScript has zero changed-file
  errors; its three known errors remain in `src/legacy/v17`.

- **Browser** (standalone login confirmed before every sign-in; Supabase hosts blocked): 195/195 steps.
  - Coverage: every menu item for employee, HCGA (both portals), Director and Super Admin at 1365×768 and 390×844, plus the profile menus, Persetujuan, the Karyawan detail modal, the Layanan Saya leave form and mobile nav panels.
  - Draft-profile banner checked with a fresh synthetic employee.
  - Network: 0 Supabase HTTP/WebSocket, 0 404s, 0 API errors, 0 exceptions, 0 px overflow.
  - Evidence: `docs/migration/finalization-browser/`.
- **Phase 6A pre-UAT (2026-10-12/13):** ran on disposable clones
  `armada_ass_uat6a_dev` (from DEV) and `armada_ass_uat6ahist_dev` (from the
  historical restore), with private storage. `armada_ass_dev`, the historical
  DB and shared storage were not changed.
  - Role/workflow harness 307/307 across E, E2, HCGA, Super Admin, Director,
    fleet and payroll grantees, candidate and anonymous.
  - The 8 reused `verify-*-dev.mjs` suites pass.
  - Browser: 177/177 screens at desktop and mobile; menus equal V17; 0
    Supabase requests, exceptions, API errors and overflow.
  - Payroll against the V17 output in the backup: read views 2000/2000 under
    V17 view rules, payslips 59/59, recalculation of the latest paid run
    540/540.
  - Defect D-1 fixed (`ec399c7`): Portal Karyawan now uses employee views as
    in V17.
  - Evidence: `docs/migration/phase6a-browser/`.
- **Frontend:** **68/68** (adds the Portal Karyawan regression test).
- **Backend:** **305/305** (adds the UAT-clone target guard tests).
- **TypeScript:** 0 errors outside `src/legacy/v17`; 3 pre-existing errors remain inside the frozen snapshot.
- **Builds:** cPanel standalone and Vinext pass; 0 Supabase-host references in the cPanel bundle. Hooks lint: 0 errors. `git diff --check` clean.
- **Earlier closure evidence** (account linking, login email, presence, QR): `docs/migration/closure-evidence/`.
- **DEV data:** synthetic records from the E2E runs remain in `armada_ass_dev`: employees `DEV-CL-*`/`DEV-UI-*`/`DEV-BN-*` and accounts `dev.closure.*`/`dev.ui.*`/`dev.unlinked.*`/`dev.banner.*@example.test`.

## Feature matrix

267 rows: 262 COMPLETE · 0 BLOCKED_STORAGE · 0 BLOCKED_BUSINESS_DECISION · 1 VISUAL_ONLY · 4 NOT_REQUIRED · 0 NOT_IMPLEMENTED.

| Metric | Value |
| --- | --- |
| Functional implementation | 262/263 = 99.6% |
| Storage workflows (DEV) | 17/17 rows: 14 historical/local, 3 synthetic-only (no source files) |
| Visual parity (by row) | 99.6% (not a pixel comparison) |
| Browser-exercised rows | 26.2% desktop / 19.4% mobile (every menu screen was opened; the column counts row-specific actions) |
| Formal UAT | 0% |
| Production cutover | not done |

## Remaining

- **Unverified pixel parity (1 VISUAL_ONLY row).** Screens rebuilt for standalone (shell, dashboards, Profil Saya, Absensi Saya, Layanan Saya, Persetujuan) were compared with the V17 source structure, not with authenticated V17 screenshots. Such screenshots would need V17 production access.
- **Known small differences.**
  - No unread announcement or KPI nav badges, because there is no standalone counter.
  - Persetujuan cards use the standalone inbox list.
  - An unlinked Super Admin has no Layanan Saya or Perjalanan Dinas, because those backends need an employee record.
- **Oversized components.** `FleetModule.tsx` (one 3083-line component), `OfficeVehicleModule.tsx`, `TravelModule.tsx` and `EmployeeInventoryModule.tsx` are V17 ports whose single component body holds all state. Splitting them further needs module-level UAT coverage first.
- **Phase 6A findings for 6B:**
  - B-1: one historical account is `mfa_required`, and standalone refuses it
    by design. An MFA decision is needed.
  - V-1: the Director's "Laporan Eksekutif" page title differs from V17
    ("Ringkasan Payroll Final").
  - V-2: the HCGA/Super Admin admin portal has a separate "Laporan Payroll"
    menu. It is currently HCGA's only route to the entity breakdown.
  - T-3: `armada_ass_dev` has 10 synthetic employees reporting to
    `dev.employee` (closure E2E drift). The operations suite needs a clone
    or a cleanup decision.
- **Phase 5 open items (outside the DEV sign-off):**
  - NAS verification is deferred to server deployment.
  - Business owners must review the provenance of the 21 unreferenced
    objects.
  - If a later authorized source delta contains travel, fleet-document or
    announcement files, rerun those actions with real files.
  - Production data/storage migration and cutover have not started.

## Running locally

- Node 22: `armada-single-system-be/database/private/tools/node-v22.23.3-win-x64/node.exe` (the frontend requires Node ≥ 22.13).
- Backend: `PORT=3005 FRONTEND_ORIGIN=http://localhost:3006 node --watch src/server.js`.
- Frontend: `VITE_STANDALONE_AUTH=true VITE_API_BASE_URL=http://localhost:3005 <node22> node_modules/vinext/dist/cli.js dev --port 3006`.
- **`VITE_STANDALONE_AUTH=true` is mandatory.** Without it the V17 Supabase login renders. That caused the 2026-10-11 incident: two rejected synthetic `dev.hcga` logins against the production Supabase auth endpoint, with no data read.
- Harnesses must block `*.supabase.co`/`*.supabase.in` and require `.standalone-v17-login` before submitting credentials.
- Login is limited to 5 per minute.

## Next recommended action

1. Review `frontend-finalization-20261011` at release `91f6d4d`, then
   fast-forward `main`.
2. Obtain the server owner's authorization and the prerequisites listed under
   Phase 6B.1. Then install staging with `docs/staging/RUNBOOK.md` from the
   verified packages, with an authorized NAS mount. Run the
   `phase6-uat-checklist.md` entry criteria and its NAS gate (§7): marker,
   permissions, capacity, snapshot/restore, and service-account access.
3. Run formal UAT (6B) with `phase6-uat-checklist.md`, starting from the
   "still manual in 6B" column of `phase6a-preuat-report.md`. It needs human
   testers per role, the payroll owner's §5 sign-off, a V17 visual reference,
   and decisions on B-1, V-1 and V-2.
4. Confirm the provenance of the 21 orphan objects with business owners. Keep
   `armada_ass_dev`, `armada_ass_phase5_dev` and the disposable clones
   (`armada_ass_phase52_dev`, `armada_ass_phase53_dev`, `armada_ass_uat6a_dev`,
   `armada_ass_uat6ahist_dev`) separate. Re-run 6A against a fresh clone with
   `ASS_UAT_CLONE=<clone>` (see the report §2).
5. Apply migrations 031–032 to any other environment through the reviewed migration process; production was not touched.

## Safety constraints

No production or Supabase production access; no deploy; no push unless asked; migrations only on `armada_ass_dev` after checking `current_database()`. Phase 5 historical data lives in the separate local `armada_ass_phase5_dev`; Phase 5.2 changed only `armada_ass_phase52_dev` and its ignored storage copy after identity checks. Phase 5.3 synthetic fixtures live only in the disposable `armada_ass_phase53_dev` and its ignored `database/private/phase53-storage/`; `armada_ass_dev` received only migration 032. Never commit `.env`, `pgpass.conf` or `database/private/`. Backend authorization stays authoritative; no generic RPC/SQL/table endpoints.
