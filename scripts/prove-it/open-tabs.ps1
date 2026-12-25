<#
.SYNOPSIS
  Opens the ZENOVA Control Center and School pages in Chrome/Edge tabs for the user (W).

.DESCRIPTION
  Reads the URLs from tmp/prove-it/config.json (git-ignored). Opens the two
  pages in separate tabs of one browser window and leaves it open. It does not
  store or type any password: log in yourself with the account files listed in
  docs/OPEN_THESE_LINKS.md.

  If names do not resolve on this PC, run first (as Administrator):
      scripts/prove-it/setup-w-names-and-ca.ps1 -ControlCenterIp <U-IP> -SchoolIp <S-IP>

.EXAMPLE
  powershell -NoProfile -ExecutionPolicy Bypass -File scripts/prove-it/open-tabs.ps1
#>
param(
  [string]$ControlCenterUrl,
  [string]$SchoolUrl,
  [switch]$NoWait
)

$ErrorActionPreference = "Stop"
$root = Resolve-Path (Join-Path $PSScriptRoot "..\..")
$cfgPath = Join-Path $root "tmp\prove-it\config.json"
if (Test-Path $cfgPath) {
  $cfg = Get-Content $cfgPath -Raw | ConvertFrom-Json
  if (-not $ControlCenterUrl) { $ControlCenterUrl = $cfg.cc_url }
  if (-not $SchoolUrl) { $SchoolUrl = $cfg.school_url }
}
if (-not $ControlCenterUrl) { $ControlCenterUrl = "https://www.control.zenova.test" }
if (-not $SchoolUrl) { $SchoolUrl = "https://www.highschool1.zenova.test" }

$ccHost = ([uri]$ControlCenterUrl).Host
$schoolHost = ([uri]$SchoolUrl).Host

function Find-Browser {
  $candidates = @(
    "$env:ProgramFiles\Google\Chrome\Application\chrome.exe",
    "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe",
    "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe",
    "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe"
  )
  foreach ($c in $candidates) { if (Test-Path $c) { return $c } }
  return $null
}

# Tell the user honestly when this PC cannot resolve the names (DNS is not changed here).
foreach ($h in @($ccHost, $schoolHost)) {
  try { $null = Resolve-DnsName -Name $h -ErrorAction Stop } catch {
    Write-Warning "'$h' does not resolve on this PC. Either set this PC's DNS server to the Control Center machine (see docs/OPEN_THESE_LINKS.md) or run scripts/prove-it/setup-w-names-and-ca.ps1 as Administrator."
  }
}

$browser = Find-Browser
if (-not $browser) { throw "Chrome or Edge was not found. Open these URLs manually: $ControlCenterUrl  $SchoolUrl" }

Write-Output "Opening: $ControlCenterUrl  and  $SchoolUrl"
Start-Process -FilePath $browser -ArgumentList @($ControlCenterUrl, $SchoolUrl)
if (-not $NoWait) {
  Write-Output "BROWSER LEFT OPEN: Control Center tab and School tab are open in $([System.IO.Path]::GetFileName($browser))."
}
