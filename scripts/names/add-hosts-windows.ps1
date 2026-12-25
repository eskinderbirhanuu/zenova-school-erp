#Requires -RunAsAdministrator
<#
.SYNOPSIS
  Add or update the four ZENOVA `.test` names in the Windows hosts file.

.DESCRIPTION
  Idempotent: running it twice does not duplicate lines. The hosts file is
  backed up first. Only the four ZENOVA names are touched; all other lines are
  kept. Run from an Administrator PowerShell:

    .\scripts\names\add-hosts-windows.ps1 -CcIp <Control Center LAN IP> -SchoolIp <School LAN IP>

  Example (placeholders — use the addresses from your own network):
    .\scripts\names\add-hosts-windows.ps1 -CcIp 192.0.2.10 -SchoolIp 192.0.2.20
#>
param(
  [Parameter(Mandatory = $true)][string]$CcIp,
  [Parameter(Mandatory = $true)][string]$SchoolIp
)

$ErrorActionPreference = "Stop"

function Test-IPv4([string]$value) {
  return $value -match '^(\d{1,3}\.){3}\d{1,3}$'
}
if (-not (Test-IPv4 $CcIp))     { throw "CcIp is not an IPv4 address: $CcIp" }
if (-not (Test-IPv4 $SchoolIp)) { throw "SchoolIp is not an IPv4 address: $SchoolIp" }

$entries = [ordered]@{
  "www.control.zenova.test"      = $CcIp
  "control.zenova.test"          = $CcIp
  "www.highschool1.zenova.test"  = $SchoolIp
  "highschool1.zenova.test"      = $SchoolIp
  "www.highschool2.zenova.test"  = $SchoolIp
  "highschool2.zenova.test"      = $SchoolIp
}

$hosts = Join-Path $env:SystemRoot "System32\drivers\etc\hosts"
$backup = "$hosts.zenova-backup-$(Get-Date -Format 'yyyyMMdd-HHmmss')"
Copy-Item -Path $hosts -Destination $backup -Force
Write-Host "Backup written: $backup"

$namesPattern = ($entries.Keys | ForEach-Object { [regex]::Escape($_) }) -join '|'
$pattern = "^\s*([0-9a-fA-F:.]+)\s+($namesPattern)(\s|$)"

$kept = New-Object System.Collections.Generic.List[string]
foreach ($line in (Get-Content -Path $hosts)) {
  if ($line -match $pattern) {
    Write-Host "Replacing existing line: $line"
    continue
  }
  $kept.Add($line)
}

if ($kept.Count -gt 0 -and $kept[$kept.Count - 1].Trim() -ne "") {
  $kept.Add("")
}
$kept.Add("# ZENOVA `.test` names (managed by scripts/names/add-hosts-windows.ps1)")
foreach ($name in $entries.Keys) {
  $kept.Add("$($entries[$name])`t$name")
}

Set-Content -Path $hosts -Value $kept -Encoding ASCII
Write-Host "Updated $hosts :"
foreach ($name in $entries.Keys) {
  Write-Host ("  {0,-30} {1}" -f $name, $entries[$name])
}
Write-Host "Check with:  Resolve-DnsName www.control.zenova.test"
