# Run a command for this frontend with Node 22 (required: >= 22.13) without changing the
# machine's global Node. Other projects on this PC keep using their own Node version.
#
# Usage (from this folder):
#   .\run-node22.ps1 node -v
#   .\run-node22.ps1 npm run build
#   .\run-node22.ps1 npm test
#   .\run-node22.ps1 npx vite --config vite.cpanel.config.ts --port 5175
#
# Node 22 location: $env:ASS_NODE22 if set (folder containing node.exe), otherwise the portable
# Node kept next to the backend in armada-single-system-be\database\private\tools.
if ($args.Count -eq 0) {
  Write-Host 'Pemakaian: .\run-node22.ps1 <perintah> [argumen...]   contoh: .\run-node22.ps1 npm run build'
  exit 1
}

$candidates = @(
  $env:ASS_NODE22,
  (Join-Path $PSScriptRoot '..\armada-single-system-be\database\private\tools\node-v22.23.3-win-x64')
) | Where-Object { $_ -and (Test-Path (Join-Path $_ 'node.exe')) }
$nodeDir = $candidates | Select-Object -First 1
if (-not $nodeDir) {
  Write-Error 'Node 22 tidak ditemukan. Set $env:ASS_NODE22 ke folder yang berisi node.exe versi 22.13 atau lebih baru.'
  exit 1
}
$nodeDir = (Resolve-Path $nodeDir).Path

$version = (& (Join-Path $nodeDir 'node.exe') -v).TrimStart('v')
if ([version]$version -lt [version]'22.13.0') {
  Write-Error "Node di $nodeDir versi $version; frontend butuh 22.13 atau lebih baru."
  exit 1
}

# PATH is changed only while the command runs and restored afterwards, so this terminal
# (and everything else) goes back to the normal Node when the command ends.
$originalPath = $env:Path
try {
  $env:Path = "$nodeDir;$originalPath"
  $command = $args[0]
  $rest = @($args | Select-Object -Skip 1)
  # Pass the array as-is (not splatted): Windows PowerShell 5.1 mangles splatted "-x" arguments
  # for native programs.
  & $command $rest
  $code = $LASTEXITCODE
} finally {
  $env:Path = $originalPath
}
exit $code
