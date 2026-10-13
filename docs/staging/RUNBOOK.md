# Staging deployment runbook — Armada Single System

Audience: the server administrator who installs staging, once the server
owner has authorized it. Read `SERVER-REQUIREMENTS.md` first. Every step is
staging-only. Stop at the first failed check; do not improvise on a server
that runs production applications.

Inputs (from the build machine):
- **Application package:** `ass-app-<sha>.zip` and `ass-app-<sha>.zip.sha256`.
  It holds `frontend/`, `backend/` (production `node_modules`), `docs/`,
  `RELEASE.json` and `SHA256SUMS`.
- **UAT data package:** `ass-uat-data-<date>.zip` and its `.sha256`. It holds
  `db/ass-uat.dump`, `storage/<bucket>/...`, `data-manifest.json` and
  `SHA256SUMS`.

`$S = 'D:\ARMADA_SYSTEM\ASS\staging'` in all PowerShell below.

## 0. Gate (owner sign-off required)

- [ ] Written authorization to install under `$S`, with a maintenance window.
- [ ] Every item in `SERVER-REQUIREMENTS.md` decided:
  - ports;
  - service account;
  - HTTPS proxy approach;
  - NAS share and marker;
  - resource limits.
- [ ] Production backups confirmed current by the owner. Nothing below
      touches production paths, clusters, services or web-server sites.

## 1. Transfer and verify the packages

```powershell
New-Item -ItemType Directory "$S\packages" | Out-Null      # first folder created on the server
# copy the four files into $S\packages, then:
foreach ($zip in Get-ChildItem "$S\packages\*.zip") {
  $expected = (Get-Content "$($zip.FullName).sha256").Split(' ')[0]
  if ((Get-FileHash $zip.FullName -Algorithm SHA256).Hash -ne $expected.ToUpper()) { throw "Checksum mismatch: $($zip.Name)" }
}
```

Extract each package, then verify every file against its `SHA256SUMS`:

```powershell
function Test-Sums($root) {
  Get-Content "$root\SHA256SUMS" | ForEach-Object {
    $hash, $file = $_ -split '  ', 2
    if ((Get-FileHash (Join-Path $root $file) -Algorithm SHA256).Hash -ne $hash.ToUpper()) { throw "Mismatch: $file" }
  }
}
```

Extract the application to `$S\releases\<sha>` and the data to
`$S\import\<date>`. Run `Test-Sums` on both. `RELEASE.json` must show the
approved release SHA.

## 2. Runtime (isolated)

1. Unpack a portable Node 20 (win-x64; v20.20.2 verified) into
   `$S\runtime\node-v20`. Check `& "$S\runtime\node-v20\node.exe" -v`. Do not
   touch the system Node.
2. Unpack portable PostgreSQL 17 binaries into `$S\pgsql`.

## 3. Staging PostgreSQL cluster

```powershell
$pg = "$S\pgsql\bin"; $port = <staging cluster port>
& "$pg\initdb.exe" -D "$S\pgdata" -U postgres -A scram-sha-256 -E UTF8 --pwprompt
# postgresql.conf: listen_addresses='127.0.0.1', port=$port, max_connections=30
# pg_hba.conf: host all all 127.0.0.1/32 scram-sha-256 (remove other host lines)
& "$pg\pg_ctl.exe" -D "$S\pgdata" -l "$S\logs\postgres.log" -w start
& "$pg\psql.exe" -h 127.0.0.1 -p $port -U postgres -d postgres -Atc "select current_setting('port'), current_user"
```

Roles and database, in this order (rehearsed). The dump's grants need
`armada_app_dev` to exist **before** the restore. The runtime bootstrap needs
the restored schemas, so it runs **after** the restore.

```powershell
$R = "$S\releases\<sha>\backend\database"
$Q = @('-h','127.0.0.1','-p',$port,'-U','postgres','-v','ON_ERROR_STOP=1')
& "$pg\psql.exe" @Q -d postgres -f "$R\baseline\000_cluster_roles.sql"
& "$pg\psql.exe" @Q -d postgres -c "CREATE ROLE armada_app_dev LOGIN INHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS"
& "$pg\psql.exe" @Q -d postgres -c "\password armada_app_dev"
& "$pg\psql.exe" @Q -d postgres -c "CREATE DATABASE armada_ass_staging"
```

## 4. Restore the UAT data

```powershell
& "$pg\pg_restore.exe" -h 127.0.0.1 -p $port -U postgres -d armada_ass_staging --exit-on-error --no-owner --role=postgres "$S\import\<date>\db\ass-uat.dump"
& "$pg\psql.exe" @Q -d armada_ass_staging -f "$R\bootstrap\001_runtime_role.sql"
& "$pg\pg_dump.exe" -h 127.0.0.1 -p $port -U postgres -d armada_ass_staging -Fc -f "$S\backups\after-restore.dump"
```

Checks:
- Row counts equal `data-manifest.json` → `row_counts`.
- `armada_app_dev` has no superuser, CREATEDB, CREATEROLE or BYPASSRLS.
- `pg_has_role('armada_app_dev','authenticated','member')` is true.

The local rehearsal of this exact sequence restored a database identical to
its source: 458 executable functions, 6 table grants, 171 RLS tables, 250
policies, the same owners and the same row counts.

## 5. Storage on the NAS

1. Create the marker `<STORAGE_NAS_ROOT>\.armada-ass-nas-volume` with the
   exact volume ID, and no trailing text.
2. Copy `$S\import\<date>\storage\*` to `<STORAGE_NAS_ROOT>\`.
3. Verify each copied object against the `storage/...` lines of the data
   package's `SHA256SUMS`.
4. Take a NAS snapshot.

## 6. Configuration and access

1. Copy `docs\backend.env.template` to `$S\config\backend.env`, fill in all
   values, and ACL the file to the service account.
2. Issue the UAT credentials. They are written to a new file **outside**
   `$S\releases`:

```powershell
$env:PGHOST='127.0.0.1'; $env:PGPORT=$port; $env:PGUSER='postgres'; $env:PGPASSWORD=Read-Host 'postgres password'
& "$S\runtime\node-v20\node.exe" "$S\releases\<sha>\backend\scripts\staging-init-uat-access.mjs" --database armada_ass_staging --out "$S\secure\uat-credentials-<date>.json"
Remove-Item Env:PGPASSWORD
```

The script prints only counts. Every active account receives a new temporary
password and must change it at first login. The payroll PIN is replaced.
Deliver the file to testers through an approved channel, then delete it.

## 7. Start the backend (service account)

- **Working directory:** `$S\releases\<sha>\backend`.
- **Command:** `$S\runtime\node-v20\node.exe src/server.js`.
- **Environment:** set `DOTENV_CONFIG_PATH=$S\config\backend.env` in the
  service definition (rehearsed). Only `.env` in the working directory is read
  by default, so never place secrets inside the release folder.

```powershell
Invoke-RestMethod http://127.0.0.1:<PORT>/health   # database armada_ass_staging / armada_app_dev, storage nas ok
```

## 8. HTTPS proxy and smoke

Configure the approved proxy as described in `SERVER-REQUIREMENTS.md` §4.
Then, from a browser on an approved workstation:

- The login page is the **standalone** login (Supabase hosts blocked or
  unreachable).
- Each UAT account logs in with its temporary password and is forced to
  change it.
- Employee, HCGA (both portals), Director and Super Admin portals load.
- No HTTP 500 or Supabase request in the browser network log.

Then hand over to Phase 6B with checklist §2 and the §7 NAS gate.

## 9. Local rehearsal record

This sequence was rehearsed locally on 2026-10-13 on a throwaway PostgreSQL
17.11 cluster (127.0.0.1, SCRAM). The packaged backend ran on Node v20.20.2
with `NODE_ENV=production`, `STORAGE_DRIVER=nas` (a local folder with a
marker) and `DOTENV_CONFIG_PATH`. 23/23 checks passed:

- `/health` reported `armada_ass_staging` / `armada_app_dev` / nas ok.
- Each role logged in with its issued temporary password and was forced to
  change it. The refresh cookie was Secure and HttpOnly.
- The old DEV password was rejected.
- Role denials held. The issued payroll PIN was accepted and a wrong PIN
  refused.
- A fleet document downloaded from NAS storage was byte-identical.
- A wrong NAS marker made `/health` report `NAS_UNAVAILABLE`, and storage
  recovered when the marker was restored.

It does not replace the server checks in §5–§8.

## 10. Rollback

See `SERVER-REQUIREMENTS.md` §7.
