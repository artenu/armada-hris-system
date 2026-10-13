# Secure transfer to ARMADA-SRV — Armada Single System staging release

Audience: the ARMADA-SRV administrator and the IT approver. This covers only
moving the verified release onto the server. Installation follows
`RUNBOOK.md`, which is inside the application package, and has its own gate.

**Status: STOPPED AT THE TRANSFER AUTHORIZATION GATE.** No approved encrypted
transfer channel to ARMADA-SRV is documented, so nothing has been copied to
the server.

## 1. What is transferred

| File (build machine: `C:\ArmadaSystem\releases\ass-staging-91f6d4d-transfer\`) | SHA-256 |
| --- | --- |
| `ass-staging-91f6d4d-bundle.tar.gpg` (9.3 MB, OpenPGP AES-256, integrity-protected, SHA-512 S2K) | `ce94a44d82921720585cbfc26e88d5e0614707fc1c6a199c06ab88b75591deb6` |
| `ass-staging-91f6d4d-bundle.tar.gpg.sha256` | — |
| `TRANSFER.md` (this file, no secrets) | — |

Inside the encrypted bundle (`ass-staging-91f6d4d-bundle.tar`, SHA-256
`835a3804e05bb573c3fcde6270d84089c0730fa42a914f81a4c1f1ae40f97f08`):

| File | SHA-256 |
| --- | --- |
| `ass-app-91f6d4d.zip` | `224cab62cd9f9891425250568a4660b0295afbfcdda2dfd87ccd87d69c59d9f7` |
| `ass-uat-data-20261013.zip` | `00bc270f8eb4a8849a2f627432f0094aec3b1b3d2d181cfdd95cd389db6552de` |
| `*.zip.sha256`, `TRANSFER-MANIFEST.txt` | — |

- **Release:** `91f6d4d54ce90a40c91e8ee54f86cd7de7ace1ba`.
- **Data:** synthetic UAT data only. No DEV, local or production secret is
  included.
- **Excluded:** the unpacked `app/` and `uat-data/` folders are not
  transferred.

**Passphrase:** stored only in
`C:\ArmadaSystem\releases\_handoff-secrets\ass-staging-91f6d4d.passphrase.txt`
on the build machine, ACL'd to the build user. Give it to the ARMADA-SRV
administrator through a **different** channel from the bundle, for example in
person or through the approved password vault. Never put it in email together
with the file, in chat logs, on a NAS share or in the repository.

## 2. Approval needed (transfer gate)

IT must approve **one** channel. In order of preference:

1. **SSH/SFTP (OpenSSH, TLS-equivalent encryption) to a staging-only
   account** on ARMADA-SRV, landing only in `D:\ARMADA_SYSTEM\ASS\staging\packages`.
   Build-machine side: `scp ass-staging-91f6d4d-bundle.tar.gpg* <staging-user>@ARMADA-SRV:/D:/ARMADA_SYSTEM/ASS/staging/packages/`.
   This needs an approved OpenSSH Server on ARMADA-SRV, or an existing
   approved SFTP endpoint.
2. **An RDP session (TLS) by the administrator with drive or clipboard
   redirection**, copying straight into `...\staging\packages`.
3. **Encrypted removable media under the company media policy.** The bundle is
   already encrypted; the media may add BitLocker To Go.

Not allowed:
- existing production NAS shares;
- production application folders;
- shared or public cloud links;
- email attachments together with the passphrase.

Decryption needs an **approved OpenPGP tool on ARMADA-SRV**, for example
Gpg4win or the GnuPG that ships with Git for Windows; it is portable and needs
no service. If IT prefers another approved tool, for example 7-Zip AES-256,
the build machine can re-wrap the same verified zips. The zips themselves are
not rebuilt.

## 3. Independent prerequisites (before anything sensitive is unpacked)

These are owned by the server administrator, NAS administrator and IT, and
are independent of each other:

| Prerequisite | Owner | Done when |
| --- | --- | --- |
| Staging service account (e.g. `ARMADA-SRV\svc-ass-staging`), local, non-admin, not used by any production app | Server admin | Account exists; listed in no production group |
| Restricted staging root ACL (below) | Server admin | `icacls` output matches §4 step 1 |
| HTTPS staging origin + certificate, separate site or port; not added to the existing production nginx configuration without its own approved change | IT | Hostname, port and certificate issued |
| Non-production NAS share for staging, with quota, marker file and snapshot/restore test; not an existing production share | NAS admin | Share path + volume ID issued; restore tested |
| OpenPGP tool approved for ARMADA-SRV | IT | Tool path known |
| Transfer channel approved (§2) | IT | Written approval |

## 4. Exact steps on ARMADA-SRV (only after §2 and §3 approvals)

Run in an elevated PowerShell as the staging administrator. Every command
writes only below `D:\ARMADA_SYSTEM\ASS\staging`.

```powershell
$S   = 'D:\ARMADA_SYSTEM\ASS\staging'
$svc = 'ARMADA-SRV\svc-ass-staging'          # the approved service account

# 1. Restricted root: administrators + SYSTEM full; service account read-only for now.
#    packages\ is administrators + SYSTEM only (the service account never reads packages).
if (Test-Path $S) { throw "$S already exists - stop and review" }
New-Item -ItemType Directory -Path $S, "$S\packages" | Out-Null
icacls $S /inheritance:r /grant:r "BUILTIN\Administrators:(OI)(CI)F" "NT AUTHORITY\SYSTEM:(OI)(CI)F" "${svc}:(OI)(CI)RX"
icacls "$S\packages" /inheritance:r /grant:r "BUILTIN\Administrators:(OI)(CI)F" "NT AUTHORITY\SYSTEM:(OI)(CI)F"
icacls $S; icacls "$S\packages"                # review: no Users / Everyone / Authenticated Users

# 2. Copy the two bundle files into $S\packages through the approved channel (§2).

# 3. Verify the ciphertext before decrypting.
$gpgFile = "$S\packages\ass-staging-91f6d4d-bundle.tar.gpg"
if ((Get-FileHash $gpgFile -Algorithm SHA256).Hash -ne 'CE94A44D82921720585CBFC26E88D5E0614707FC1C6A199C06AB88B75591DEB6') { throw 'Ciphertext checksum mismatch - delete and re-transfer' }

# 4. Decrypt with the approved OpenPGP tool; it prompts for the out-of-band passphrase.
& '<approved gpg.exe>' --output "$S\packages\ass-staging-91f6d4d-bundle.tar" --decrypt $gpgFile
#    gpg must report "encrypted with 1 passphrase" and no integrity warning.
if ((Get-FileHash "$S\packages\ass-staging-91f6d4d-bundle.tar" -Algorithm SHA256).Hash -ne '835A3804E05BB573C3FCDE6270D84089C0730FA42A914F81A4C1F1AE40F97F08') { throw 'Bundle checksum mismatch' }

# 5. Unpack the bundle (zips stay zipped) and verify both packages.
tar.exe -x -f "$S\packages\ass-staging-91f6d4d-bundle.tar" -C "$S\packages"
@{ 'ass-app-91f6d4d.zip' = '224CAB62CD9F9891425250568A4660B0295AFBFCDDA2DFD87CCD87D69C59D9F7'
   'ass-uat-data-20261013.zip' = '00BC270F8EB4A8849A2F627432F0094AEC3B1B3D2D181CFDD95CD389DB6552DE' }.GetEnumerator() | ForEach-Object {
  if ((Get-FileHash "$S\packages\$($_.Key)" -Algorithm SHA256).Hash -ne $_.Value) { throw "Checksum mismatch: $($_.Key)" }
}
Remove-Item "$S\packages\ass-staging-91f6d4d-bundle.tar"    # keep the .gpg and the verified zips only
```

Stop here. The zips are **not** extracted in this phase. Extraction into
`releases\` and `import\`, and everything after it, follows `RUNBOOK.md` §1 and
on, after the installation gate (`RUNBOOK.md` §0).

## 5. Production systems this process does not touch

The transfer and every `RUNBOOK.md` step act only on
`D:\ARMADA_SYSTEM\ASS\staging` and the newly issued staging NAS share. The
release contains no reference to PM2, nginx, Firebird or Accurate (checked by
a whole-word scan of the packaged backend, frontend, scripts and docs).

| System | Guarantee |
| --- | --- |
| PM2 | Staging is not registered in, started by, or saved to the existing PM2 process list or dump. It uses its own approved service wrapper or task (`SERVER-REQUIREMENTS.md` §3). |
| nginx | No production nginx configuration file is edited, no reload or restart. HTTPS is a separate approved site or port; adding it to nginx is a separate approved change. |
| PostgreSQL | Staging uses its own PostgreSQL 17 cluster (own binaries, data folder and port, 127.0.0.1 only). No connection to, restore into, or configuration change of any existing cluster. |
| Firebird | Not used, not referenced, not contacted. |
| Accurate | Not used, not referenced, not contacted. |
| NAS | Only the new staging share is written. Production shares are not used for transfer, storage or backup. |
| System Node.js | Untouched; staging uses its own portable Node 20 in `$S\runtime`. |

Stop and escalate if any command would touch a path, service, port or
configuration outside this list.
