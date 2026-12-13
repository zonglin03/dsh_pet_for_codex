$ErrorActionPreference = 'Stop'
$petHome = Join-Path $env:USERPROFILE '.dsh\dsh-pet'
$snapshot = Join-Path $PSScriptRoot ('.runtime\upgrade-' + (Get-Date -Format 'yyyyMMdd-HHmmss'))
New-Item -ItemType Directory -Force -Path $snapshot | Out-Null
if (Test-Path -LiteralPath $petHome) { Copy-Item -LiteralPath $petHome -Destination (Join-Path $snapshot 'dsh-pet') -Recurse }
Write-Output "Private configuration backup: $snapshot"
$listenerFile = Join-Path $PSScriptRoot '.runtime\auto.pid'
if (Test-Path -LiteralPath $listenerFile) {
    $listenerPid = [int](Get-Content -LiteralPath $listenerFile -Raw)
    $listener = Get-CimInstance Win32_Process -Filter "ProcessId=$listenerPid"
    if ($listener.CommandLine -like "*$PSScriptRoot\auto-bridge.mjs*") {
        throw 'Stop the active listener with disable-auto.cmd before updating.'
    }
}
& (Join-Path $PSScriptRoot 'stop.ps1')
$runtimeFile = Join-Path $petHome 'standalone-runtime.json'
if (Test-Path -LiteralPath $runtimeFile) {
    $runtime = Get-Content -LiteralPath $runtimeFile -Raw | ConvertFrom-Json
    if (Get-Process -Id $runtime.pid -ErrorAction SilentlyContinue) {
        $health = Invoke-RestMethod "http://127.0.0.1:$($runtime.port)/health" -TimeoutSec 3
        if ($health.name -ne 'dsh-pet-standalone' -or $health.pid -ne $runtime.pid) { throw 'Unexpected service on the pet port.' }
        Invoke-RestMethod "http://127.0.0.1:$($runtime.port)/shutdown" -Method Post -Headers @{'X-DSH-Pet-Token'=$runtime.token} -TimeoutSec 5 | Out-Null
        for ($attempt=0; $attempt -lt 30; $attempt++) {
            if (!(Test-Path -LiteralPath $runtimeFile)) { break }
            Start-Sleep -Milliseconds 300
        }
        if (Test-Path -LiteralPath $runtimeFile) { throw 'dsh-pet has not stopped. Update cancelled.' }
    }
}
& npm.cmd install -g dsh-pet@0.4.14 --legacy-peer-deps
if ($LASTEXITCODE -ne 0) { throw "dsh-pet update failed. Configuration backup: $snapshot" }
& (Join-Path $PSScriptRoot 'install.ps1')
Write-Output 'Updated to dsh-pet 0.4.14 with the Codex gateway.'
