param(
  [switch]$RestartOnCrash
)

$ErrorActionPreference = "Stop"

$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

if (!(Test-Path .\.venv\Scripts\python.exe)) {
  Write-Host "Virtual env not found. Run scripts/install.ps1 first."
  exit 1
}

function Stop-StaleJaeProcesses {
  $pidsOn5173 = Get-NetTCPConnection -LocalPort 5173 -ErrorAction SilentlyContinue |
    Select-Object -ExpandProperty OwningProcess -Unique

  foreach ($procId in $pidsOn5173) {
    try { Stop-Process -Id $procId -Force -ErrorAction Stop } catch {}
  }

  Get-CimInstance Win32_Process -ErrorAction SilentlyContinue |
    Where-Object {
      $_.CommandLine -and
      $_.CommandLine -like "*$root*" -and
      ($_.Name -match "node|cargo|jae-ai")
    } |
    ForEach-Object {
      try { Stop-Process -Id $_.ProcessId -Force -ErrorAction Stop } catch {}
    }
}

function Is-CancelExitCode([int]$code) {
  return $code -eq -1073741510 -or $code -eq 130
}

Stop-StaleJaeProcesses

Push-Location frontend
if (!(Test-Path .\node_modules)) {
  npm install
}

npm run tauri:dev
$exitCode = $LASTEXITCODE

if ($RestartOnCrash) {
  while ($exitCode -ne 0 -and -not (Is-CancelExitCode $exitCode)) {
    Write-Host "[JAE] Dev app exited with code $exitCode. Restarting and reopening..."
    Stop-StaleJaeProcesses
    npm run tauri:dev
    $exitCode = $LASTEXITCODE
  }
}

Pop-Location
