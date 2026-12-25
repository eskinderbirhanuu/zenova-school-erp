<#
.SYNOPSIS
  Run ONCE as Administrator on the Windows PC (W): adds the ZENOVA .test names to the
  hosts file and trusts the ZENOVA local root CA. The agent does not edit these for you.

.DESCRIPTION
  - Adds hosts entries only if they are missing (idempotent).
  - Imports deploy\certs\zenova-local-root.crt (PUBLIC root certificate only) into
    the machine Trusted Root store.
  - Flushes the DNS cache.
  - Does NOT store any password, key or token.

.EXAMPLE
  Right-click PowerShell -> Run as administrator, then from the repo root:
    powershell -NoProfile -ExecutionPolicy Bypass -File scripts\prove-it\setup-w-names-and-ca.ps1 `
        -ControlCenterIp 192.168.1.240 -SchoolEntries @("www.highschool1.zenova.test","highschool1.zenova.test") -SchoolIp 192.168.1.6
#>
#Requires -RunAsAdministrator
param(
  [Parameter(Mandatory = $true)][string]$ControlCenterIp,
  [Parameter(Mandatory = $true)][string]$SchoolIp,
  [string[]]$ControlCenterNames = @("www.control.zenova.test", "control.zenova.test"),
  [string[]]$SchoolEntries = @("www.highschool1.zenova.test", "highschool1.zenova.test")
)

$ErrorActionPreference = "Stop"
$hostsPath = Join-Path $env:SystemRoot "System32\drivers\etc\hosts"
$marker = "# ZENOVA local names (added by setup-w-names-and-ca.ps1)"
$current = Get-Content $hostsPath -ErrorAction Stop

$toAdd = @()
foreach ($n in $ControlCenterNames) {
  if (-not ($current | Where-Object { $_ -match "^\s*[0-9\.]+\s+.*\b$([regex]::Escape($n))\b" })) { $toAdd += "$ControlCenterIp`t$n" }
}
foreach ($n in $SchoolEntries) {
  if (-not ($current | Where-Object { $_ -match "^\s*[0-9\.]+\s+.*\b$([regex]::Escape($n))\b" })) { $toAdd += "$SchoolIp`t$n" }
}
if ($toAdd.Count -gt 0) {
  Add-Content -Path $hostsPath -Value @("", $marker) -Encoding ASCII
  Add-Content -Path $hostsPath -Value $toAdd -Encoding ASCII
  Write-Output "hosts: added $($toAdd.Count) entries"
} else {
  Write-Output "hosts: entries already present"
}

$cert = Join-Path $PSScriptRoot "..\..\deploy\certs\zenova-local-root.crt"
if (-not (Test-Path $cert)) { throw "Root CA file not found: $cert" }
$imported = Import-Certificate -FilePath $cert -CertStoreLocation "Cert:\LocalMachine\Root"
Write-Output "certificate: imported '$($imported.Subject)' thumbprint $($imported.Thumbprint)"

ipconfig /flushdns | Out-Null
Write-Output "DNS cache flushed."
Write-Output "Next: open Chrome and visit https://www.control.zenova.test/ — the lock must be normal (no warning)."
