$ErrorActionPreference = 'Stop'
$petHome = Join-Path $env:USERPROFILE '.dsh\dsh-pet'
$snapshot = Join-Path $PSScriptRoot ('.runtime\upgrade-' + (Get-Date -Format 'yyyyMMdd-HHmmss'))
New-Item -ItemType Directory -Force -Path $snapshot | Out-Null
if (Test-Path -LiteralPath $petHome) { Copy-Item -LiteralPath $petHome -Destination (Join-Path $snapshot 'dsh-pet') -Recurse }
Write-Output "Private configuration backup: $snapshot"
& (Join-Path $PSScriptRoot 'disable-auto.ps1')
for ($attempt=0; $attempt -lt 30; $attempt++) {
    if (!(Test-Path -LiteralPath (Join-Path $PSScriptRoot '.runtime\auto.pid'))) { break }
    Start-Sleep -Milliseconds 300
}
if (Test-Path -LiteralPath (Join-Path $PSScriptRoot '.runtime\auto.pid')) { throw 'Auto listener has not stopped. Update cancelled.' }
& (Join-Path $PSScriptRoot 'stop.ps1')
$runtimeFile = Join-Path $petHome 'standalone-runtime.json'
if (Test-Path -LiteralPath $runtimeFile) {
    $runtime = Get-Content -LiteralPath $runtimeFile -Raw | ConvertFrom-Json
    Invoke-RestMethod "http://127.0.0.1:$($runtime.port)/shutdown" -Method Post -Headers @{'X-DSH-Pet-Token'=$runtime.token} -TimeoutSec 5 | Out-Null
    for ($attempt=0; $attempt -lt 30; $attempt++) {
        if (!(Test-Path -LiteralPath $runtimeFile)) { break }
        Start-Sleep -Milliseconds 300
    }
    if (Test-Path -LiteralPath $runtimeFile) { throw 'dsh-pet has not stopped. Update cancelled.' }
}
& npm.cmd install -g dsh-pet@0.4.11
if ($LASTEXITCODE -ne 0) { throw "dsh-pet update failed. Configuration backup: $snapshot" }
& (Join-Path $PSScriptRoot 'install.ps1') -AutoStart
Write-Output 'Updated to dsh-pet 0.4.11 with Codex menus and silent automatic startup.'
