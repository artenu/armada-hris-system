# Staging server requirements — Armada Single System

Target: `D:\ARMADA_SYSTEM\ASS\staging` on a server that also runs critical
production applications. **Nothing may be installed until the server owner
has authorized it.** Every item below must be isolated from production: no
shared runtime upgrade, database cluster, port, service account, web-server
configuration or storage share.

## 1. Resource limits (measured locally, Phase 6A data)

| Component | Measured / expected | Recommended staging limit |
| --- | --- | --- |
| Backend (Node 20, one process) | 61 MB working set, 82 MB private, 12 threads at idle after the pre-UAT runs | 512 MB memory ceiling; 1 vCPU share |
| PostgreSQL 17 cluster | UAT database 23 MB; defaults `shared_buffers=128MB` | `shared_buffers=128MB`, `max_connections=30` (backend pool 10 + admin), localhost only |
| Application package | Frontend static files + backend with production `node_modules` (see `RELEASE.json`) | < 100 MB per kept release; keep at most 2 releases |
| UAT data package | 2.3 MB (dump + 188 synthetic storage objects) | — |
| PostgreSQL binaries | 138 MB (portable 17.x) | — |
| NAS storage | 5.5 KB synthetic UAT objects + UAT uploads (training ≤ 25 MB, fleet docs ≤ 25 MB, travel photos ≤ 15 MB, announcements ≤ 10 MB per file) | 5 GB staging quota |
| Disk on `D:` | runtime + cluster + logs + local dumps | 5 GB free before installation; logs rotated or capped at 500 MB |

The owner must confirm free CPU/memory headroom against the production
applications' peak load, and set the limits with the service manager chosen
in §3. If headroom is not available, staging must move to another host.

## 2. Isolated runtimes

- **Node.js:** a portable Node **20** (verified with v20.20.2, win-x64) in
  `staging\runtime\node-v20`. Do **not** change or upgrade the server's
  existing Node 20. Only the backend needs Node; the frontend is pre-built
  static files. The frontend build needs Node ≥ 22.13 and happens on the
  build machine.
- **PostgreSQL:** a separate PostgreSQL **17** cluster (portable binaries in
  `staging\pgsql`, data in `staging\pgdata`):
  - The dump is PostgreSQL 17, so an older major will not restore it.
  - `listen_addresses = '127.0.0.1'`, on its own port that differs from
    every production cluster.
  - `pg_hba.conf`: `scram-sha-256` for 127.0.0.1/32 only.
  - Cluster superuser `postgres` with a new staging-only password.
  - Runtime role `armada_app_dev`: LOGIN, non-superuser, no BYPASSRLS. The
    name is fixed by the restored grants.
  - Database `armada_ass_staging`.
  - Never point the backend at a production cluster, and never restore into
    one.
- **Migration guard:** migrations 001–032 are already inside the dump. Their
  SQL guards only allow `armada_ass_dev`. Any future migration for staging
  needs an approved, reviewed guard change. Do not edit guards on the server.

## 3. Service identity

- A dedicated local, non-administrator account (for example
  `svc-ass-staging`) runs the backend and the staging PostgreSQL service.
  It is not a production service account and holds no domain admin rights.
- Permissions for that account:

  | Path | Access |
  | --- | --- |
  | `staging\current` (application release) | Read and execute only |
  | `staging\config\backend.env` | Read only |
  | `staging\pgdata`, `staging\logs` | Read and write |
  | NAS staging root | Modify, nothing above it |
  | Production paths and shares | None |

- Service manager: Windows service (the PostgreSQL `pg_ctl register`; for
  Node a wrapper such as NSSM/WinSW) or a Task Scheduler start-up task. Any
  third-party wrapper needs owner approval.
- An administrator of the staging folder, not the service account, keeps the
  credentials file produced by `scripts/staging-init-uat-access.mjs`.

## 4. HTTPS entry point (same origin)

The frontend is built with an empty `VITE_API_BASE_URL`, so it calls `/api` on
its own origin. Production mode sends the refresh cookie with `Secure`, so the
staging URL must be **HTTPS**. One reverse proxy must:

- serve `staging\current\frontend` as static files, with SPA fallback to
  `index.html`;
- serve `rekrutmen/biodata/*` and `rekrutmen/test/*` from their own
  `index.html` (see `frontend/.htaccess` for the Apache equivalent);
- forward `/api/*` and `/health` to `http://127.0.0.1:<PORT>` with the
  `Host` header preserved;
- overwrite `X-Forwarded-For` with the actual client address (or append that
  address as the rightmost entry); never pass a client-supplied value through
  unchanged. Strip client-supplied `X-Forwarded-Host` and `X-Forwarded-Proto`
  and set them from the proxy's verified request. Set backend
  `TRUSTED_PROXY_IPS` to the exact IP address of the
  approved proxy's connection to the backend (for a same-host IPv4 proxy,
  `127.0.0.1`). Without this setting, forwarded addresses are ignored.
- use a staging certificate; HTTP redirects to HTTPS.

Do **not** add this to a production web-server site or binding without the
owner's approval. A separate site, binding or a portable proxy on its own port
is preferred. If a different API origin is required instead, rebuild the
frontend on the build machine with `VITE_API_BASE_URL=<origin>`, and set
`FRONTEND_ORIGIN` for CORS.

## 5. NAS prerequisites

- An authorized **non-production** NAS share or folder for staging, with a
  quota, a snapshot policy and a tested restore.
- An exact marker file `<STORAGE_NAS_ROOT>\.armada-ass-nas-volume` containing
  `STORAGE_NAS_VOLUME_ID` (at least 8 characters).
- Service account Modify rights limited to `STORAGE_NAS_ROOT`; backup
  operator read access.
- Checks before UAT (checklist §7):
  - `/health` shows storage ok.
  - A wrong marker returns `NAS_UNAVAILABLE` and 503 responses.
  - A write/read SHA-256 round trip works in every bucket.
  - A snapshot restore to a separate path matches its SHA-256.

## 6. Credentials required (names only; values are created on the server)

| Credential | Created by | Stored in |
| --- | --- | --- |
| Staging PostgreSQL `postgres` password | Server admin at `initdb` | Admin vault |
| `armada_app_dev` runtime password | Server admin | `backend.env` (`DB_PASSWORD`) |
| `JWT_ACCESS_SECRET` (and optional `STORAGE_SIGNING_SECRET`) | Server admin (random) | `backend.env` |
| `STORAGE_NAS_VOLUME_ID` | NAS admin | `backend.env` + NAS marker |
| Service account password | Server admin | Service manager |
| HTTPS certificate/key for the staging host | IT | Proxy |
| UAT temporary passwords + payroll PIN | `staging-init-uat-access.mjs` on the server | One-time file outside the app; delivered to testers, then deleted |

No DEV, local or production secret is transferred; the packages contain none
(see `RELEASE.json` → `secret_scan`, and `data-manifest.json` →
`sanitization`).

## 7. Backup and rollback checks

Before installation:
- Confirm the production applications' backups are current. This is the
  owner's responsibility.
- Record free disk and memory.

During installation, keep:
- the verified packages (with checksums) in `staging\packages`;
- `pg_dump` of `armada_ass_staging` after the restore and before any UAT
  change (`staging\backups\after-restore.dump`);
- a NAS snapshot right after the storage import.

Rollback of a staging release:
1. Stop the backend service.
2. Point `staging\current` back at the previous release folder.
3. Start the service and verify `/health`.

Rollback of staging data:
1. Stop the backend.
2. `pg_restore --clean` from `after-restore.dump` into `armada_ass_staging`.
3. Restore the NAS snapshot.
4. Start the service.

Full removal (uninstall):
1. Stop and remove the staging services.
2. Remove the proxy site.
3. Delete `D:\ARMADA_SYSTEM\ASS\staging` and the staging NAS folder.

This leaves no trace in production. Rehearse the data rollback once before
UAT begins.
