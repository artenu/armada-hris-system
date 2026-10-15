# UI stabilization — Step 0 and U1 (2026-10-15)

Branch `ui-stabilization-20261015`, based on `c0973c8`. It is worked in a separate worktree (`C:\ArmadaSystem\ASS-ui-stabilization-20261015`) so that the uncommitted edits in `C:\ArmadaSystem\ASS` stay untouched.

## Environment

- **Disposable clone:** `armada_ass_uat6c_dev`, made with `pg_dump` → `pg_restore` from `armada_ass_dev`.
  - TEMPLATE could not be used: the running DEV API on :3001 held connections, and they were not terminated.
  - The clone matches its source: 172 tables, the same row-count fingerprint, 250 RLS policies on 171 tables, 519 functions, the same extensions, and identical table and function ACLs.
- **Storage:** a private copy of DEV storage (402 files, identical MD5) in the ignored `database/private/uat6c-storage`.
- **Servers:**
  - API on :3011 as `armada_app_dev`; `/health` reports `armada_ass_uat6c_dev`.
  - Frontend on :3012 with `VITE_STANDALONE_AUTH=true`.
- **Clone-only fixture adjustment** (as in 6A, T-3): 10 synthetic `DEV-CL/DEV-UI` employees were moved from `dev.employee` to `dev.director` through the HCGA manager API.
- **`armada_ass_dev` unchanged:** row-count fingerprint `aa4f0db1` before and after (172 tables, 3,719 rows).

## Baseline (before any change)

| Suite | Result |
| --- | --- |
| Backend (Vitest, Node 20.20.2) | 323/323 |
| Frontend (Vinext build + node tests, Node 22.23.3) | 70/70 |
| Browser `browser-phase6a.mjs` on the clone | 177/177 screens; menus equal V17 (+ known V-2); 0 Supabase, 0 exceptions, 0 API errors, 0 overflow |

## Step 0 — data-changing workflows on the clone

| Suite | Covers | Result |
| --- | --- | --- |
| `verify-operations-dev` | Attendance correction, leave preview/balance/approve/reject/cancel, request approve/reject | All workflow stages PASS. The final rollback stage fails on a stale expectation (see below). |
| `verify-attendance-dev` | Attendance flow, duplicates, isolation, privileges | PASS |
| `verify-phase2-dev` | Recruitment, HCGA, inventory, training, travel (incl. LPJ upload) | PASS |
| `verify-phase3-dev` | Fleet, office vehicle, KPI, assessment | PASS |
| `verify-kpi-evidence-dev` | KPI evidence | PASS |
| `verify-phase4-dev` | Payroll, deposits, PPh21 | 16/16 |
| `verify-phase4-refund-dev` | Deposit refund | PASS. The refund was already settled in DEV data, so it was re-verified, not re-executed. |
| `verify-phase5-dev` | Local storage | 18/18 |
| `uat-phase6a-roles` | Role × module access, cross-record denials, account states | 306/307. One stale expectation (see below). |

Not run: `verify-leave-overlap-dev`, because it is hard-wired to `armada_ass_dev`. The 6A historical payroll reconciliation was also not run, because it needs a separate clone of `armada_ass_phase5_dev`, which was not approved.

**Two stale test expectations, not regressions.** Both come from the approved fix `637ace8` (after 6A):

1. `verify-operations-dev.mjs` still expects overlapping leave to be accepted ("Legacy permits overlapping leave"). Migration 033 now rejects it with `LEAVE_INTERVAL_OVERLAP`, inside a rolled-back transaction.
2. `uat-phase6a-roles.mjs` `AUTH-rate` expects the 6th login per IP to be limited. The limiter is now 5 per account and IP. The harness spreads its attempts over two accounts, so the case gets 401 instead of 429. `tests/auth.login-rate-limit.test.js` covers the new limits and passes.

Updating both scripts is a backend test-tooling change and was left out of the UI scope.

## U1 — header menu (tablet navigation and dropdown behaviour)

**Problem**

- The V17 rule `@media (max-width: 900px) { nav { display: none } }` hides the header menu. The bottom menu bar only starts at 720px, so 721–900px had no menu at all.
- The standalone header also never closed its menus on an outside click. V17 does (`LegacyHome.tsx:3366-3384`).

**Change**

- `src/styles/globals.css`: at 721–900px, the existing V17 bottom menu bar (identical rules) plus bottom padding so the page end clears the bar.
- `src/layouts/StandaloneTopbar.tsx`:
  - outside `mousedown` closes the menus, as in V17;
  - Escape closes them and returns focus to the menu button;
  - opening one menu closes the other, also with the keyboard;
  - group panels are portaled out of the bar up to 900px.
- No business logic, API, permission, menu content or workflow change. The ≤720px and ≥901px layouts are unchanged.

**Tests**

- `tests/standalone-ui-parity.test.mjs`: 2 new tests. They fail on `c0973c8` and pass with U1.
- `tests/browser-ui-shell.mjs` (new): 4 roles (HCGA, employee, Director, Super Admin) × 10 widths (1365 down to 390), using real mouse and key events.

| Check | Before U1 | After U1 |
| --- | --- | --- |
| `browser-ui-shell.mjs` role × width runs | 0/40 (16 no menu at 721–900; 24 no outside-click/Escape/one-at-a-time) | 40/40 |
| `browser-phase6a.mjs` screens | 177/177 | 177/177, same menus and key actions |
| Frontend tests | 70/70 | 72/72 |
| Backend tests | 323/323 | 323/323 |
| cPanel standalone build | — | PASS, 0 Supabase hosts (existing large-chunk advisory) |
| TypeScript | 3 known errors in `src/legacy/v17` | unchanged |
| Mojibake in changed files, `git diff --check` | — | 0, clean |

Reports: `u1-before/report.json`, `u1-after/report.json`, and `../phase6c-browser/{baseline,u1-after}/report.json`. Screenshots are in the ignored `database/private/uat6c-shots/`.

Header menu text is 9–10px at every width (`nav_font_px_by_width` in the reports). That is left for the typography step (U5).

U1 was committed as `88c95b3`.

## Outdated test expectations (updated after confirmation)

Both expectations were checked against the current rules from `637ace8`; no backend code changed.

- `scripts/verify-operations-dev.mjs`: the rolled-back "permit" leave on `dateAt(0)` overlaps the leave the suite approves on that date. Migration 033's `guard_leave_interval` trigger rejects that, so the stage now expects `LEAVE_INTERVAL_OVERLAP` and still checks that nothing persists and the user context is cleared. Result on the clone: full PASS.
- `scripts/uat-phase6a-roles.mjs` `AUTH-rate`: `createLoginLimiter` allows 5 attempts per account and IP per minute; it replaced the earlier 5-per-IP limit. The case now makes the 6th attempt for the same account. Result: 307/307.

## U2 — keyboard focus, current navigation, tab titles

**Change**

- `src/styles/globals.css`: one 2px keyboard focus ring (`#c8102e`, offset 2px) for buttons, links, `summary` and focusable elements; white on the dark hero cards.
  - Every selector is inside `:where()`, so existing module focus styles (payroll, assessment) still win.
  - `:focus-visible` keeps it off mouse clicks.
  - Text fields keep their own styles.
- `src/layouts/StandaloneTopbar.tsx`: `aria-current="page"` on the active menu item; `aria-current="true"` on the group that contains it.
- `src/layouts/navigation/screenTitle.ts` (new) and `StandaloneAuthShell.tsx`: the tab title is "<menu label> · ARMADA SINGLE SYSTEM". The label comes from the menu the user is already permitted to see; sign-in steps use their heading.
- No change to menus, permissions, API calls or business logic.

**Tests**

- `tests/browser-ui-shell.mjs` adds 6 checks:
  - a ring on each header control reached with Tab;
  - no ring after a mouse click;
  - the current page marked on Beranda and after opening a screen;
  - the group marked;
  - tab titles on Beranda and after navigation.
- `tests/standalone-ui-parity.test.mjs` adds 2 tests.

| Check | Before U2 | After U2 |
| --- | --- | --- |
| `browser-ui-shell.mjs` (4 roles × 10 widths) | 0/40 (fails only the U2 checks: thin `auto` 1px ring, no `aria-current`, static title) | 40/40 |
| `browser-phase6a.mjs` screens | 177/177 | 177/177; menus and key actions identical to the baseline |
| Frontend tests | 72/72 | 74/74 |
| Backend tests | 323/323 | 323/323 |
| cPanel build, TypeScript, mojibake, `git diff --check` | — | PASS, 0 Supabase hosts; 3 known legacy errors only; 0; clean |

Known limitation (V17 does the same at 720px and below): at 900px and below, an open group panel is portaled to the end of the page so the bottom bar cannot clip it. Tab from a group button therefore goes to the next header control, not into the panel. Mouse and touch are unaffected.

## U3 — header and navigation CSS cleanup (no visual change)

**Change** (`src/styles/globals.css`, `src/styles/standalone-auth.css`)

- **Variables:** `:root` gains header and navigation variables with the exact values the rules already used:
  - header offset 72px; bottom-bar clearances 78, 86 and 92px;
  - menu panel border and shadow; bottom-bar border, background and shadow;
  - layers: bottom bar 20, panel 30, bottom-bar panel 45, header 50, brand line 52, profile menu 120;
  - focus ring colours.
  The header, menu, profile-menu and focus rules use them. `nav button` now uses the existing `--muted` (same `#667085`).
- **One bottom-bar block:** the 720px menu rules and the U1 tablet copy are merged into one `@media (max-width:900px)` block, in the 720px block's old place.
- **Removed declarations** that a later rule for the same selector always overrides with a plain value:
  - `.topbar` height, gap, position, top and z-index;
  - `.content` width and max-width, plus the first padding;
  - `.brand` min-width;
  - `nav button` padding and font-size.

  Fallbacks for newer CSS stay: `.topbar` `padding: 0 5vw` (for `clamp()`), `.app-shell` `100vh` (for `dvh`) and the second `.content` padding (for `clamp()`).
- **Removed dead rules:** the `.standalone-mobile-*` and `.standalone-legacy-*` rules, which no markup uses.
- Not touched: module CSS, print and `@page`, colours, font sizes, `!important` flags.

**Zero-difference check:** `tests/browser-style-snapshot.mjs` (new)

- **Coverage:** 4 roles × 7 widths (1365, 1024, 900, 820, 721, 720, 390) × 6 states (Beranda, group panel open, profile menu open, keyboard focus, two opened screens) = 168 states.
- **What is compared:** every element's computed style (all standard properties), its `::before`/`::after` and its box.
- **Noise:** two runs on unchanged code gave 0 style differences (`u3-snapshot-noise/report.json`). The only entries were portaled panels at another `<body>` index, with identical hashes, so body-level layers are now keyed by class.
- **Result:** after U3 compared with before U3 gives **0 of 168 states and 0 of 30,961 element snapshots different** (`u3-snapshot-after/report.json`).
- **Mutation check:** changing `--z-topbar` to 51 made exactly one element (the header) differ in each of the 6 states of a run, so the check does detect changes. The change was reverted byte-for-byte.

| Check | Result |
| --- | --- |
| Computed-style snapshot, before vs after | 0 differences (168 states, 30,961 elements) |
| `browser-ui-shell.mjs` (4 roles × 10 widths) | 40/40 |
| `browser-phase6a.mjs` screens | 177/177; menus identical to the baseline; 0 Supabase, exceptions, API errors |
| Frontend tests | 75/75 (adds 1; U1/U2 tests updated for the merged block and variables) |
| Backend tests | 323/323 |
| cPanel build, TypeScript, mojibake, `git diff --check` | PASS, 0 Supabase hosts; 3 known legacy errors only; 0; clean |

The Super Admin "Akun" row count went from 16 to 17 in the 177-screen run. That is clone data, not UI: the role harness run for `a403345` added one synthetic UAT6A account.

## Re-run

```
# API on the clone (backend folder)
NODE_ENV=development PORT=3011 DB_NAME=armada_ass_uat6c_dev FRONTEND_ORIGIN=http://localhost:3012 STORAGE_LOCAL_ROOT=database/private/uat6c-storage node src/server.js
# Frontend (this folder, Node 22)
VITE_STANDALONE_AUTH=true VITE_API_BASE_URL=http://localhost:3011 node node_modules/vinext/dist/cli.js dev --port 3012
# Shell check
ASS_DEV_CREDENTIALS_FILE=<ignored credential file> ASS_EVIDENCE_DIR=docs/migration/ui-stabilization/<run> node tests/browser-ui-shell.mjs
# Zero-difference check: snapshot before a CSS change, then compare after it (hash files stay outside Git)
ASS_DEV_CREDENTIALS_FILE=<…> ASS_SNAPSHOT_OUT=<private>/before.json node tests/browser-style-snapshot.mjs
ASS_DEV_CREDENTIALS_FILE=<…> ASS_SNAPSHOT_OUT=<private>/after.json ASS_SNAPSHOT_COMPARE=<private>/before.json ASS_SNAPSHOT_DETAIL=1 ASS_EVIDENCE_DIR=docs/migration/ui-stabilization/<run> node tests/browser-style-snapshot.mjs
```

Do not edit `src/` or run a build while a browser check runs: the dev server reloads, and the run can fail on a transient HTTP 500.
