# Phase 6A — local pre-UAT report

Run 2026-10-12/13 on local DEV clones. **This is not formal UAT.** No
business owner has accepted anything, and NAS/staging, production and
cutover are untouched. The case numbers follow `phase6-uat-checklist.md`.

## 1. Result

| Status | Cases | Meaning in 6A |
| --- | ---: | --- |
| PASS | 63 | Executed locally with recorded evidence |
| FAIL | 0 open | 1 defect found, fixed and re-verified (D-1) |
| BLOCKED | 14 | Needs the NAS/staging server, a V17 visual reference, or a business decision |
| NOT_APPLICABLE | 4 | Formal UAT exit criteria (§10) |
| **Total** | **81** | |

The cases are backed by these automated checks, all passing:

| Source | Result |
| --- | --- |
| Role/workflow harness (`scripts/uat-phase6a-roles.mjs`) | 307/307 cases (`phase6a-browser/api-cases.json`) |
| Reused workflow suites `verify-*-dev.mjs` | 8 suites passed |
| Payroll reconciliation (`scripts/uat-phase6a-payroll-reconcile.mjs`) | 2000/2000 read values, 59/59 payslips, 540/540 recalculated values |
| Browser (`tests/browser-phase6a.mjs`) | 177/177 screens (`phase6a-browser/report.json`) |
| Unit tests | Backend 305/305, frontend 68/68 |

Detail of the reused suites:

| Suite | Coverage | Result |
| --- | --- | --- |
| operations | Attendance correction, leave and request approval/rejection | PASS |
| attendance | Attendance flow | PASS |
| phase2 | Recruitment, HCGA, inventory, training, travel | 42 checks |
| phase3 | Fleet, office vehicle, KPI, assessment | 32 checks |
| kpi-evidence | KPI evidence | PASS |
| phase4 | Payroll, deposits, PPh21 | 16 checks |
| phase4-refund | Deposit refund | PASS |
| phase5 | Storage | 18 checks |

## 2. Environment and baseline

- **Baseline:** `frontend-finalization-20261011`. It contains `main`,
  `origin/main`, `integration/v17-functional-baseline-20261011` and
  `ui-v17-parity-20261009` as ancestors. The history is linear, nothing was
  merged, and `main` can fast-forward once the branch is reviewed.
- **Workflow clone:** `armada_ass_uat6a_dev`, created with
  `TEMPLATE armada_ass_dev`. The API ran on :3011 as `armada_app_dev`, the
  frontend on :3012 with `VITE_STANDALONE_AUTH=true`. Storage was a private
  copy of DEV storage (389 files) in ignored `database/private/phase6a-storage`.
- **Payroll clone:** `armada_ass_uat6ahist_dev`, created with
  `TEMPLATE armada_ass_phase5_dev`. It was recreated before the final run.
- **Untouched:** `armada_ass_dev` (15 employees, 15 accounts),
  `armada_ass_phase5_dev`, shared DEV storage and the immutable backup.
  The 162 historical objects re-hashed intact in both the backup and DEV
  storage; 173 references resolve with 0 missing; 21 unreferenced objects
  are preserved.
- **Fixtures:** all synthetic, labelled `UAT6A-*`, with `@example.test`
  logins. No stored password was read by the API harnesses. They use signed
  tokens in-process, and synthetic accounts get fresh random passwords
  through the Super Admin APIs. The browser pass reads the existing ignored
  DEV credential file in-process only.
- **Clone fixture adjustment:** earlier E2E runs left 10 synthetic
  `DEV-CL/DEV-UI` employees reporting to `dev.employee`. Under V17 rules that
  makes it a leave approver, which broke the operations suite's precondition.
  In the clone only, they were moved to `dev.director` through the HCGA
  manager API. `armada_ass_dev` still has the drift (see §8).
- **No external access:** 0 Supabase requests and 0 external WebSockets
  across every browser session. Supabase hosts were blocked, and the
  standalone login form was required before every sign-in.

## 3. Results by role (§3)

| Role | Account | API cases | Browser | Result |
| --- | --- | --- | --- | --- |
| E Employee | `dev.employee` | 46/46 | Menu equals the V17 employee list (15 items); 31 screens | PASS |
| E2 Second employee (other department) | `UAT6A` synthetic | 65/65 | API only | PASS |
| H HCGA (admin portal) | `dev.hcga` | 53/53 | Menu equals V17 plus "Laporan Payroll" (V-2), 19 items; 39 screens | PASS |
| H HCGA (Portal Karyawan) | `dev.hcga` | — | Menu equals V17 after D-1 (17 items); employee views; 35 screens | PASS |
| SA Super Admin | `dev.superadmin` | 48/48 | Menu equals V17 minus documented Layanan Saya/Perjalanan Dinas, plus V-2 (19 items); 39 screens | PASS |
| D Director | `dev.director` | 44/44 | Menu equals the V17 Director list (16 items); 33 screens | PASS |
| F Fleet grantee | E2 with FULL grant | 5/5 | API only (menu exposed via capabilities) | PASS |
| P Payroll report grantee | E with ENTITY_BREAKDOWN grant | 2/2 + grant/revoke | API only | PASS |
| C Candidate (public token) | — | 2/2 + phase2 public-form checks | API only | PASS |
| Anonymous | — | 42/42 denied | — | PASS |
| MFA-required account | 1 of 30 historical accounts | `403 MFA_REQUIRED` by design | — | **BLOCKED** (business decision, B-1) |

Login cases, all PASS:
- A temporary password works and forces a password change; domain routes stay
  blocked until the password is changed.
- Weak passwords are rejected. The old password stops working after the
  change.
- A wrong password and an unknown account both return the same
  `401 INVALID_CREDENTIALS`. The 6th attempt in a minute returns `429`.
- A suspended account's token is refused, and the account works again after
  reactivation.
- An unlinked Super Admin sees only its own account block (`employee: null`).

## 4. Results by module (§4)

All 27 modules: **PASS** locally. Evidence is listed below; the right-hand
column lists what must still be done manually in 6B.

| # | Module | Evidence in 6A | Still manual in 6B |
| --- | --- | --- | --- |
| 4.1 | Dashboards | All role dashboards rendered; RBAC 18/18 | Contract follow-up actions; widget numbers vs V17 |
| 4.2 | Profil Saya | Screen; own-only access; unlinked account handling | Submit draft as a user |
| 4.3 | Karyawan / Profil Karyawan | Create; edit (persisted; the Director's edit is denied); directory and full-profile RBAC; detail modal | Deactivate, HR exclusion, biodata PDF layout |
| 4.4 | Profile verification | Queue RBAC; Persetujuan screen | Approve/return as HCGA |
| 4.5 | Absensi / Pusat Absensi | Attendance suite; roster RBAC; screens | Import file, shift versioning on real data |
| 4.6 | Absensi Saya | Check-in/out, duplicates, isolation, corrections | — |
| 4.7 | Cuti / Izin, Layanan Saya | Leave preview/balance/approve/reject/cancel; requests; cross-employee 404 | — |
| 4.8 | Persetujuan | Approvals in the operations suite; queue screen | — |
| 4.9 | Leave control card | Card data (HCGA 200, employee denied) | PDF layout vs V17 |
| 4.10 | Rekrutmen | Phase 2 suite: requisition → candidate → tests → interview → letters → recruit; public token boundary | DOCX layout vs V17 |
| 4.11 | HCGA work / Handover | Phase 2 suite lifecycles | — |
| 4.12 | Inventaris | Phase 2 suite asset lifecycle with legacy BA numbers | Receipt PDF layout |
| 4.13 | Pelatihan | Phase 2 suite; portal variants (D-1) | — |
| 4.14 | Perjalanan Dinas | Phase 2 suite incl. takeover, Director approval, LPJ photo | Letter/CA form layout |
| 4.15 | Aset Management | Phase 3 suite; grant/revoke (F) | Report PDF/Excel layout |
| 4.16 | Inventaris Kantor | Phase 3 suite (usage, photos, oil, recap) | Recap PDF layout |
| 4.17 | KPI | Phase 3 suite + KPI evidence | — |
| 4.18 | Assessment / Org assessment | Phase 3 suite | CSV/print layout |
| 4.19 | Payroll | See §5 | See §5 |
| 4.20 | Kasbon & Deposit | Phase 4 suite + refund suite | — |
| 4.21 | Penugasan | Manager assigns, assignee reports progress, unrelated employee denied | Cross-division approval |
| 4.22 | Pengumuman | Publish; unread/important; mark read; Director publish denied; attachments (Phase 5.3) | — |
| 4.23 | Chat Armada | Send and receive; unlinked account denied | Presence over time |
| 4.24 | Akun | Create account; suspend/reactivate; HCGA denied; 17 rows listed | Login email change, temporary password reset (verified in closure) |
| 4.25 | Organisasi | Department/division/position created; Director denied | Batch reporting-line edit |
| 4.26 | Pengaturan | Theme/compact persisted; invalid theme 400; own password change; weak password 400 | — |
| 4.27 | Shell / header | Menus vs V17, portal switch, profile menu, bell queue | Badges against real counts |

## 5. Payroll reconciliation (§5)

**Reference data.** V17 payroll output restored from the local backup:
4 paid runs (periods 2026-05-26 to 2026-09-25), 100 employee results with
every component. No production system was accessed. V17's own output is
compared, not a recomputation by hand. Amounts stay in ignored
`database/private/phase6a-payroll.log`; this report records results only.

| Check | Result |
| --- | --- |
| R1 HCGA run detail vs stored V17 results (20 fields × 100 rows) | 2000/2000 equal under V17's own `payroll_admin_detail` rules. 29 raw differences, all explained by those V17 view rules (below) |
| R1 PPh21 report (rows, gross, PPh21) | Equal for all 4 runs |
| R1 entity breakdown (employees, gross, PPh21) | Equal for all 4 runs; net/deductions follow the same V17 view rules |
| R1 Director final summary | 4 runs, employee counts equal |
| R1 own payslips (gross, PPh21, net) | 59/59 equal. 4 slips of one MFA-required account not reachable (B-1) |
| R2 reopen latest paid run → recalculate via standalone API → compare with V17 figures | 27/27 employees, 540/540 values equal; gross, PPh21 and net totals equal to the rupiah |
| Authorization | Employee → detail 403, Director final 403; Director → HCGA detail 403; anonymous 401 |
| Synthetic financial parity (Phase 4 suite) | API equals SQL engine; locked run not recalculable; PIN and grant boundaries |

The 29 raw differences come from two V17 view rules:
- An unreviewed or unapproved result displays net 0. All 23 results of the
  2026-05 "copied" run are in this state.
- An HCGA manual payment decision replaces net pay and the derived deduction.
  This applies to 3 results in 2026-09, totalling Rp 3,173,076.92.

Standalone shows exactly what V17 shows.

§5 checklist status: 5.1–5.10 PASS locally.

**Limits — no V17 parity is claimed for:**
- payslip print/PNG and report layouts (no V17 visual reference);
- the validate/unvalidate/revision audit trail on real runs;
- recomputation of the three older runs: only the latest was reopened,
  because reopening older runs would change their history;
- periods after the backup.

The payroll owner must still sign §5 in 6B.

## 6. Storage (§6) and NAS (§7)

§6 storage actions 6.1–6.9 and the four general file checks: **PASS
locally**. Sources:
- Re-run in 6A: payroll attachments (phase5 suite), training material and
  travel LPJ (phase2), fleet documents and office vehicle photos (phase3).
- Phase 5.2 historical evidence and Phase 5.3 synthetic evidence for the
  remaining actions.

Travel, fleet-document and announcement attachments remain **synthetic only**;
the backup has no such files.

§7 NAS (6 cases): **BLOCKED.** NAS verification is deferred to the
staging/server gate. Every §6 action must be repeated on the NAS-backed
server in 6B.

## 7. Browser and mobile (§8)

Headless Edge at 1365×768 and 390×844, with Supabase blocked. Sessions:
employee, HCGA admin portal, HCGA Portal Karyawan, Director, Super Admin.

- **Screens:** 177/177 opened with a heading. 0 horizontal overflow, 0 error
  banners, 0 page exceptions, 0 API errors (excluding the expected pre-login
  refresh 401s), 0 frontend 404s.
- **Menus vs `LegacyHome.tsx:6070-6094`:** no missing items. Extras:
  "Laporan Payroll" in the HCGA and Super Admin admin portal (V-2). The
  Super Admin's missing Layanan Saya and Perjalanan Dinas are the documented
  known difference.
- **Key actions:**
  - Karyawan detail modal, payroll PIN modal and the Persetujuan queue
    ("Antrean Persetujuan").
  - Employee leave form, announcement reader and profile menu ("Pengaturan
    Akun", "Keluar").
  - Director Laporan Eksekutif; Super Admin Akun with 17 accounts.
- **Portal variants after D-1:** HCGA admin portal and Director get the
  admin training and travel views. Employee and HCGA Portal Karyawan get the
  employee views.

| Case | Status |
| --- | --- |
| 8.1 Every screen opens with no overflow | PASS |
| 8.2 Same-data V17 screenshot comparison | BLOCKED (needs an authenticated V17 reference) |
| 8.3 Ported-module output layouts vs V17 | BLOCKED (same) |
| 8.4 Text, currency and date formats vs V17 | BLOCKED (same) |

Visual items for HCGA sign-off:
- **V-1:** the Director's "Laporan Eksekutif" page is titled "Laporan
  Payroll" (eyebrow "LAPORAN KEUANGAN"). V17 shows "Ringkasan Payroll Final"
  with eyebrow "LAPORAN EKSEKUTIF · FINAL ONLY" (`LegacyHome.tsx:6379`).
  Content is equivalent (matrix row 274).
- **V-2:** the HCGA and Super Admin admin portal has a separate "Laporan
  Payroll" menu, which V17's admin list does not have. It is intentional and
  covered by a test. It is currently HCGA's only route to the entity breakdown
  (V17 showed it inside Payroll, `LegacyHome.tsx:4011`). Removing it needs
  that view moved into Payroll first.
- **V-3:** the existing VISUAL_ONLY row: pixel parity of the rebuilt screens.

Screenshots: `phase6a-browser/*.png`.

## 8. Defects and findings

| ID | Finding | Classification | Action |
| --- | --- | --- | --- |
| D-1 | HCGA in Portal Karyawan saw admin views of Pelatihan, Perjalanan Dinas, Inventaris Kantor and the fleet access-grant panel, plus a duplicate "Pelatihan Saya". V17 uses `!isEmployeePortal` (`LegacyHome.tsx:6555-6571`) | Proven DEV defect (UI parity) | **Fixed** (`ec399c7`). New test; browser re-verified; frontend 68/68; TypeScript has no new errors |
| B-1 | 1 of 30 historical accounts has `mfa_required`; standalone refuses it (`403 MFA_REQUIRED`) by design until MFA is audited | Business decision | BLOCKED; decide MFA approach before 6B |
| T-1 | The attendance suite asserted `manual_attendance_range` is not executable; migration 023 grants it for the V17 HCGA date-range entry. The function still rejects non-HCGA callers (verified). Its DB client could also hang on failure | Stale test | Assertion updated to the current property; client closed on failure |
| T-2 | Verify suites were pinned to `armada_ass_dev` and ports 3001/3002 | Test tooling | Explicit `ASS_UAT_CLONE` opt-in (seeding still refuses clones; 2 new tests); localhost ports 30xx |
| T-3 | `armada_ass_dev` has 10 synthetic employees reporting to `dev.employee` (from closure E2E), so the operations suite fails there | DEV data drift | Left unchanged in DEV; corrected in the clone. Decide whether to clean DEV |

No payroll calculation, authentication or authorization logic was changed.

## 9. Remaining prerequisites for Phase 6B

1. Review this branch, then fast-forward `main`.
2. NAS/staging server: authorized non-production NAS mount, then checklist
   §2 entry criteria and the §7 gate.
3. Load the approved UAT data and run the 162-object SHA-256 check on the
   server.
4. A V17 visual reference (read-only screens or business-supplied
   screenshots for the same data). Any V17 production access needs explicit
   approval.
5. Business decisions: the MFA approach (B-1), V-1/V-2 acceptance, and the
   provenance of the 21 orphan objects.
6. Human testers per role, using `phase6-uat-checklist.md` with this report's
   "still manual in 6B" column.

## 10. Re-execution against the running release candidate (2026-10-13)

Re-run on commit `2b785fb` against the release candidate left running for
manual review: API on :3011 using `armada_ass_uat6a_dev`, frontend on :3012.
Playwright is not installed in either project, so the existing Edge/CDP
harness was reused instead of adding a dependency.

| Check | Result |
| --- | --- |
| Reused `verify-*-dev.mjs` suites against :3011 | 8/8 pass (phase2: 42 checks, phase3: 32, phase4: 16, storage: 18) |
| `scripts/uat-phase6a-roles.mjs` | 307/307 |
| Payroll reconciliation on a freshly recreated `armada_ass_uat6ahist_dev` | R1 2000/2000 under V17 view rules (same 29 explained raw differences); payslips 59/59; R2 540/540 with equal totals; denials 403/401 |
| `tests/browser-phase6a.mjs` against :3012 | 177/177 screens; menus equal V17 except V-2; portal variants pass for E, HCGA admin, HCGA Portal Karyawan and Director; 0 overflow, exceptions, API errors and Supabase requests |
| Historical integrity | 162/162 in backup and DEV storage; 173 references, 0 missing; 21 unreferenced preserved |
| Unit tests, TypeScript, builds | Backend 305/305, frontend 68/68; TypeScript only the 3 known `src/legacy/v17` errors; Vinext and cPanel builds pass; 0 Supabase hosts in the bundle |

No new failure was found, so no product code changed. The case register in
§1 is unchanged: 81 cases, 63 PASS, 0 open FAIL, 14 BLOCKED, 4
NOT_APPLICABLE. This is still not formal UAT, and no sign-off has been
given.
