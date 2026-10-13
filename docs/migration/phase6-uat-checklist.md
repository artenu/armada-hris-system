# Phase 6 UAT checklist — Armada Single System (standalone)

Prepared 2026-10-12 after the Phase 5 DEV sign-off. **Formal UAT has not started.**
The local pre-UAT run (6A) is recorded in `phase6a-preuat-report.md`; use its
"still manual in 6B" column and open items (B-1, V-1, V-2) when planning 6B.
This checklist confirms that the standalone system (Node API + PostgreSQL +
local/NAS storage) behaves like V17.37 for real users. It is not a production
cutover plan.

Sources: `v17-feature-matrix.md` (267 action rows), `CURRENT_HANDOFF.md`, and
`armada-single-system-be/database/phase5-file-integrity.md`.

## 1. How to use this checklist

- Each line is one check. Record **Pass / Fail / Blocked / N/A**, the tester,
  the date, and evidence (screenshot, file name, or defect ID).
- Test with the role shown. Then repeat the "must be denied" checks with a
  role that should **not** have access.
- **Same data:** where a check compares against V17, use the same period,
  employee and record in both systems.
- Do not use production credentials in the UAT environment. Do not change
  production data during UAT.

Defect severity:

| Severity | Meaning | Exit rule |
| --- | --- | --- |
| S1 | Wrong money (payroll, PPh21, BPJS, kasbon, reimbursement), data loss, or data visible to a role that must not see it | 0 open |
| S2 | A V17 workflow cannot be completed, or a file cannot be opened | 0 open |
| S3 | Workaround exists, or text/layout differs | Accepted list signed by the business owner |
| S4 | Cosmetic | Logged |

## 2. Entry criteria (all must be true before UAT starts)

- [ ] Branch `frontend-finalization-20261011` reviewed and merged to `main`;
      migrations 001–032 applied to the UAT database through the reviewed
      migration process.
- [ ] UAT server deployed (backend, frontend build, PostgreSQL 17) with
      `VITE_STANDALONE_AUTH=true`. Confirm the standalone login page appears,
      not the V17 Supabase login.
- [ ] Storage on the server's **NAS provider** (`STORAGE_DRIVER=nas`). The
      §7 NAS checks pass first: volume marker, service-account read/write,
      capacity, and a snapshot with a tested restore.
- [ ] UAT data loaded from an approved source, with row counts reconciled.
      Historical storage copied, with the 162-object SHA-256 check passing
      (`scripts/verify-phase5-historical-integrity.mjs` or equivalent on the
      server).
- [ ] Supabase hosts blocked or unreachable from the UAT network. The browser
      network log shows 0 `*.supabase.co`/`*.supabase.in` requests on the
      first login.
- [ ] UAT accounts issued per role (§3). Payroll PINs issued separately to
      authorized testers.
- [ ] V17 reference available for comparison: read-only V17 screens or
      business-supplied exports for the same period. Any V17 production access
      needs explicit approval.
- [ ] Known differences (§9) shared with testers in advance.

## 3. Roles and accounts

| Code | Role | Portal / scope | Tester |
| --- | --- | --- | --- |
| E | Employee (linked) | Employee portal, own records only | |
| E2 | Second employee, other department | Negative checks (must not see E's records) | |
| H | HCGA admin with employee record | "Mode Admin" + "Portal Karyawan" | |
| SA | Super Admin (no employee record) | Akun, Organisasi, HCGA admin | |
| D | Director | Director dashboard, approvals, Laporan Eksekutif | |
| F | Fleet grant (FULL) | Aset Management | |
| P | Payroll report grantee | Laporan payroll per grant | |
| C | Recruitment candidate (public link) | Biodata / test token pages only | |

Per role:
- [ ] Login with the correct password: lands on the right portal and home.
- [ ] Wrong password, then the rate limit (5 per minute): user-facing message,
      no detail leaked.
- [ ] Suspended or disabled account is rejected. `must_change_password`
      forces the change screen.
- [ ] Menu matches V17 for that role (`LegacyHome.tsx:6070-6094`). No menu
      item leads to a 403.
- [ ] Session: the access token refreshes silently within 15 minutes; logout
      ends the session; status changes take effect by the next refresh.
- [ ] Direct URL or API attempts at another role's screen are denied by the
      backend, not only hidden in the UI.

## 4. Module walkthroughs (all V17 modules)

Rows map to feature-matrix domains. Mark each module once all its actions pass.

| # | Module (menu) | Roles | Workflows to execute | Must be denied | Result |
| --- | --- | --- | --- | --- | --- |
| 4.1 | Beranda / dashboards | E, H, D | Employee: ID card (photo, check-in/out, WhatsApp QR), birthday banner, task alert, monthly breakdown, profile banner, shortcuts. HCGA: stats, attendance chart and category PDF, People Radar, contract follow-up/permanent. Director: headcount, attendance, pending decisions, KPI period/recap, Command Center, recruitment pipeline. | E sees no admin widgets | |
| 4.2 | Profil Saya | E | Read biodata, employment and addresses; edit and submit draft; profile photo shown | — | |
| 4.3 | Karyawan / Profil Karyawan | H | Search, filter, page, detail, CSV export; create (PKWTT/PKWT, education); edit; full biodata incl. tax/BPJS/bank; KTP + domicile; deactivate with cut-off; HCGA photo upload; HR-program exclusion; biodata PDF; compensation behind PIN; dynamic report, drill-down, CSV | E, D cannot open financial fields | |
| 4.4 | Profile verification (Persetujuan) | H | Approve / return employee profile draft | E | |
| 4.5 | Absensi / Pusat Absensi | H | Matrix daily/monthly, print/PDF, CSV; fingerprint/JSON import; quick fix; manual single-day and range; leave balance table; shifts (create, version, weekly pattern, assign, override, recalculate); work calendars; open period | E | |
| 4.6 | Absensi Saya | E | Today, history, check in/out, period picker, summary and day grid, correction request | E2 cannot see E | |
| 4.7 | Cuti / Izin, Layanan Saya | E, H, D | Leave balance, preview, create, cancel; service catalogue (type-specific forms), list, detail; Koreksi Kehadiran | E2 cannot read E's request | |
| 4.8 | Persetujuan | H, D, E (approver) | Leave approve/reject, service approve/reject, profile verification; bell opens queue; badges | Non-approver sees no queue items | |
| 4.9 | Leave control card | H | Print the employee leave card PDF and compare with V17 | E | |
| 4.10 | Rekrutmen | H, C | Requisition create/edit/verify/close; candidate create/edit/status/delete; self-fill link; tests and conclusion; interview create/edit/score/finalize; offer letter DOCX, response, recruit to employee | Expired or invalid candidate token | |
| 4.11 | HCGA work instructions / Handover | H, E | Instructions CRUD and status; own handover note create/edit/finalize/cancel; HCGA read/delete | E edits another's note | |
| 4.12 | Inventaris Karyawan / Inventaris Saya | H, E | Asset CRUD; assign, cancel, return, write off; employee verify; handover/return receipt PDFs | E2 sees E's assets | |
| 4.13 | Pelatihan & Pengembangan | H, E | Sessions CRUD; participants add/remove/attendance; material upload, visibility, remove, download (§6) | E sees hidden materials | |
| 4.14 | Perjalanan Dinas | E, D, H | LUAR_KOTA and LOKAL trip; Director approve/reject, HCGA takeover with reason; cash advance and HCGA disburse; reimbursement, entertainment Director approval; MoM; LPJ with photos (§6); assignment letter and CA form | E2 opens E's trip | |
| 4.15 | Aset Management (fleet) | F, H, D | Units/drivers create/edit/status/delete/assign; service orders, parts, mechanics, start/finish; inspection schedule/form/findings/repairs; tires; reports and calendar; driver CSV/PDF; asset documents (§6) | D read-only; E without grant | |
| 4.16 | Inventaris Kantor (office vehicles) | H, E, D | Vehicle create/edit/oil/notes; usage start/end with photos; fuel; recap PDF; historical photos (§6) | — | |
| 4.17 | KPI | E, H, D | Targets create/edit/review/approve; evidence add/review/status | E2 edits E's KPI | |
| 4.18 | Assessment / Org assessment | H, D | Individual create/score/review/finalize; organization score/review/finalize; CSV recap and print | E | |
| 4.19 | Payroll / PPh21-BPJS / Payslip | H, D, P, E | See §5 | E sees others' slips | |
| 4.20 | Deposit / Kasbon | H, D | Balances, ledger, transaction; kasbon create/approve/repay/settle | E | |
| 4.21 | Penugasan | E, H, D, SA | Dashboard/monitor; create team or cross-division task; progress, blocker, result; review; cross approval; set direct manager | E2 reads E's private task | |
| 4.22 | Pengumuman | H, E, D | Numbering, publish (type, target, schedule, important), attachment (§6), reader and mark-read | Non-target employee | |
| 4.23 | Chat Armada | E | Coworker list and unread count; thread; send; presence; widget drag | — | |
| 4.24 | Akun | SA | List/filter; create account (temporary password); link with identity confirmation; fingerprint no.; login email change; reset temporary password; role and status; greeting | H, D, E | |
| 4.25 | Organisasi | SA, D | Chart and reporting lines; batch reporting-line edit; add department/division/position | D cannot edit | |
| 4.26 | Pengaturan | E, D | Own photo upload, theme/compact, change password, sign out | — | |
| 4.27 | Shell / header / notifications | all | Menus, portal switch, profile menu, bell counts, nav badges, mobile nav | — | |

## 5. Payroll validation (S1 area)

Run on one closed historical period **and** one new period. Compare against
V17 output for the same data. Tolerance: **exactly equal** to the rupiah after
V17 rounding unless the business owner approves otherwise in writing.

- [ ] Guided run: create, clone, roster, policy, calculate. The employee count
      equals V17 for the period.
- [ ] Per employee, compare against the V17 report: gross, every allowance and
      deduction line, overtime, attendance deductions, BPJS (each program,
      employer and employee share), PPh21 (method, PTKP code, monthly and
      December true-up), kasbon deductions, net pay.
- [ ] Totals per company/entity and grand total equal V17. Bank transfer total
      equals net total.
- [ ] Validation lifecycle: review, validate, unvalidate, revision, reopen.
      Each requires and records an audit reason. Locked periods cannot be
      recalculated (shift version / recalculation guard).
- [ ] Results: override, adjustment, payment decision. Behind the PIN; a wrong
      PIN is rejected; PIN change works.
- [ ] Access: report grants show only granted periods/entities. Director final
      summary (Laporan Eksekutif) equals the HCGA view. A grantee cannot see
      ungranted data. An employee only sees their own slip.
- [ ] Payslip: own slip numbers equal the run. The V17 print layout and PNG
      download match V17 for the same employee and period.
- [ ] PPh21/BPJS report views equal the V17 calculation views.
- [ ] Accountability: report read/edit; attachment upload, preview and
      Director download; historical attachments open (78 in the historical
      dataset).
- [ ] Payroll and authentication logic were not modified in Phase 5.3. Any
      later change needs its own S1 regression.

## 6. Storage actions

Phase 5 DEV status: 8/8 pass. "Synthetic" means the workflow was proven with
test files because the source has no historical files for it. **UAT must
repeat every action on the NAS-backed server.**

| # | Action | DEV evidence | UAT check (open, download, wrong role) | Result |
| --- | --- | --- | --- | --- |
| 6.1 | Profile photo (Profil Saya, ID card) | Historical, SHA-256 match | E sees own photo; upload replacement; E2 cannot load E's photo link | |
| 6.2 | Directory photo (Karyawan detail) | Historical, SHA-256 match | H opens; HCGA photo upload replaces it | |
| 6.3 | Training material visibility | Historical | Hide: E link 404, H still opens; restore | |
| 6.4 | Training material remove / download | Historical (removal only on test copy) | Download PPTX/PDF as H and E; remove a UAT-created material only | |
| 6.5 | Office vehicle photos | Historical, SHA-256 match | Open photo from a historical usage; new usage photos | |
| 6.6 | Travel LPJ photos | **Synthetic only** (no historical files exist) | E uploads, submits LPJ, opens; D/H open; E2 denied | |
| 6.7 | Fleet asset documents | **Synthetic only** (no historical files exist) | F/H upload; Lihat inline, Unduh attachment; D read-only; deleted document cannot be opened | |
| 6.8 | Announcement attachments | **Synthetic only** (no historical files exist) | H publishes PDF and image; target E reads; non-target E2 denied | |
| 6.9 | Payroll accountability attachments | Historical (78 links) | See §5 | |

General file checks:
- [ ] Rejected: wrong type, over-size file (travel 15 MB, fleet 25 MB,
      announcements 10 MB), SVG/HTML.
- [ ] A link copied and opened after 5–15 minutes has expired.
- [ ] Every opened file is byte-identical to its source (spot-check SHA-256
      for at least one file per bucket).
- [ ] The 21 unreferenced historical objects are still present after UAT and
      have not been attached to any record. The business-owner provenance
      decision is recorded separately.

## 7. NAS (deferred from Phase 5; first UAT gate)

- [ ] Authorized non-production NAS path and volume ID provisioned; exact
      `.armada-ass-nas-volume` marker present.
- [ ] Health is `ok`. A wrong marker makes the backend report
      `NAS_UNAVAILABLE` and file calls return 503, not 500.
- [ ] Service account: read/write limited to the storage root. Backup operator
      has read access.
- [ ] Write → read SHA-256 round trip in every bucket.
- [ ] Snapshot taken; restore tested to a separate path; restored SHA-256
      matches.
- [ ] Capacity is enough for 162 historical objects (≈58 MB) plus projected
      growth.

## 8. UI parity

- [ ] Desktop 1365×768 and mobile 390×844: every menu screen per role opens
      with no horizontal overflow and no blank state caused by an error.
- [ ] Same-data side-by-side screenshots with V17 for the screens rebuilt for
      standalone (shell/header, all three dashboards, Profil Saya, Absensi
      Saya, Layanan Saya, Persetujuan). This closes the single VISUAL_ONLY
      matrix row.
- [ ] Ported modules (fleet, travel, recruitment, office vehicle, inventory,
      training, KPI, assessment, payroll) are spot-checked against V17 for
      labels, column order, icons and PDF/DOCX/CSV output layout.
- [ ] Indonesian texts, number/currency format (Rp, thousand separators) and
      dates (id-ID) match V17.

## 9. Known, accepted differences (confirm with the business owner)

- No unread announcement or KPI nav badges (no standalone counter).
- Persetujuan cards use the standalone inbox list layout.
- An unlinked Super Admin has no Layanan Saya or Perjalanan Dinas.
- Chat presence uses a 60 s heartbeat (online = seen within 2 min) instead of
  Supabase Realtime.
- No login-time auto-link of accounts; Super Admin links explicitly. Login
  email changes are Super Admin only.
- Directors no longer see forms that V17 showed but whose SQL always rejected
  them (publish announcement, Organisasi master).
- Compensation history is shown only after the PIN (stricter than V17).
- The attendance category PDF opens in the internal viewer.

## 10. Exit criteria and sign-off

- [ ] All §3–§8 checks executed. 0 open S1/S2. S3 list accepted.
- [ ] 0 Supabase requests across the whole UAT run (browser network logs).
- [ ] Payroll §5 signed by the payroll owner. Storage §6/§7 signed by IT.
      Module §4 signed by each module owner. UI §8 signed by HCGA.
- [ ] Production cutover plan (separate document) approved. **Production is
      not touched before this point.**

| Area | Owner | Signature | Date |
| --- | --- | --- | --- |
| HCGA modules | | | |
| Payroll / finance | | | |
| Fleet / operations | | | |
| IT (storage, NAS, security) | | | |
| Director | | | |
