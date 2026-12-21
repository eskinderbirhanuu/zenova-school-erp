<#
.SYNOPSIS
  ZENOVA names doctor for Windows (W). Prints PASS/FAIL for the four friendly
  `.test` names: DNS, TCP 80/443, HTTPS certificate trust (real system trust,
  no bypass), redirects and the Control Center alias API. Never prints secrets.

.EXAMPLE
  .\scripts\names\names-doctor.ps1 -CcIp 192.0.2.10 -SchoolIp 192.0.2.20
  .\scripts\names\names-doctor.ps1 -CcIp 192.0.2.10 -SchoolIp 192.0.2.20 -DnsServer 192.0.2.10
  .\scripts\names\names-doctor.ps1 -CcIp 192.0.2.10 -SchoolIp 192.0.2.20 -CaFile deploy\certs\zenova-local-root.crt

  Without -DnsServer the normal resolver is used (hosts file + router DNS).
  With -DnsServer the query goes straight to that DNS server (tests dnsmasq on U).
  Without -CaFile the Windows trust store is used - the real lock check.
#>
param(
  [Parameter(Mandatory = $true)][string]$CcIp,
  [Parameter(Mandatory = $true)][string]$SchoolIp,
  [string]$DnsServer = "",
  [string]$CaFile = "",
  [string]$NamesFile = ""
)

$ErrorActionPreference = "Stop"
$script:Pass = 0
$script:Fail = 0

function Ok([string]$name, [string]$detail) { $script:Pass++; Write-Host ("PASS  {0,-44} {1}" -f $name, $detail) }
function Bad([string]$name, [string]$detail) { $script:Fail++; Write-Host ("FAIL  {0,-44} {1}" -f $name, $detail) }
function Why([string]$text) { Write-Host ("      likely reason: {0}" -f $text) }

if (-not $NamesFile) {
  $here = if ($PSScriptRoot) { $PSScriptRoot } else { Split-Path -Parent $MyInvocation.MyCommand.Path }
  $NamesFile = Join-Path $here "..\..\deploy\names.env"
}
if (-not (Test-Path $NamesFile)) { Write-Host "ERROR: names file not found: $NamesFile"; exit 2 }
$names = @{}
Get-Content $NamesFile | ForEach-Object {
  if ($_ -match '^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$') { $names[$Matches[1]] = $Matches[2] }
}
$cc = $names["CC_HOST"]; $ccAlias = $names["CC_HOST_ALIAS"]
$school = $names["SCHOOL_HOST"]; $schoolAlias = $names["SCHOOL_HOST_ALIAS"]
foreach ($n in @($cc, $ccAlias, $school, $schoolAlias)) { if (-not $n) { Write-Host "ERROR: names.env incomplete"; exit 2 } }

Write-Host ("== ZENOVA names doctor (Windows) - user={0} computer={1}" -f $env:USERNAME, $env:COMPUTERNAME)
Write-Host ("   resolver={0} ca={1}" -f ($(if ($DnsServer) { "DNS $DnsServer" } else { "system resolver (hosts + router DNS)" })), $(if ($CaFile) { $CaFile } else { "Windows trust store" }))
Write-Host ("   {0} -> {1} | {2} -> {1} | {3} -> {4} | {5} -> {4}" -f $cc, $CcIp, $ccAlias, $school, $SchoolIp, $schoolAlias)
Write-Host ""

function Resolve-Name([string]$name) {
  try {
    if ($DnsServer) {
      $ans = Resolve-DnsName -Name $name -Type A -Server $DnsServer -DnsOnly -QuickTimeout -ErrorAction Stop |
        Where-Object { $_.IPAddress -and ($_.IPAddress -match '^\d+\.\d+\.\d+\.\d+$') } | Select-Object -First 1
      if ($ans) { return $ans.IPAddress }
    } else {
      $ans = Resolve-DnsName -Name $name -Type A -QuickTimeout -ErrorAction Stop |
        Where-Object { $_.IPAddress -and ($_.IPAddress -match '^\d+\.\d+\.\d+\.\d+$') } | Select-Object -First 1
      if ($ans) { return $ans.IPAddress }
    }
  } catch { }
  return $null
}

function Check-Dns([string]$name, [string]$want) {
  $got = Resolve-Name $name
  if ($got -and ($got -eq $want)) { Ok "DNS $name" $got; return }
  if ($got) { Bad "DNS $name" "answers $got, expected $want"; Why "wrong entry in hosts file or dnsmasq / another DNS server answered" }
  else {
    Bad "DNS $name" "no answer"
    if ($DnsServer) { Why "dnsmasq on $DnsServer has no address= line for $name, is stopped, or UDP/53 is blocked" }
    else { Why "this PC's DNS does not know .zenova.test: router DHCP DNS is not U and no hosts entry - run the hosts script as Administrator or set the router DNS to U (docs/NAMES_ON_EVERY_DEVICE.md)" }
  }
}

function Test-Tcp([string]$ip, [int]$port, [string]$label) {
  $client = New-Object System.Net.Sockets.TcpClient
  try {
    $iar = $client.BeginConnect($ip, $port, $null, $null)
    if ($iar.AsyncWaitHandle.WaitOne(3000) -and $client.Connected) { Ok "TCP $label ${ip}:${port}" "open"; return }
    Bad "TCP $label ${ip}:${port}" "closed / filtered / host down"
    Why "service not listening on 0.0.0.0:${port}, Windows firewall / server firewall drops ${port}, or wrong IP"
  } catch {
    Bad "TCP $label ${ip}:${port}" "error: $($_.Exception.Message)"
  } finally { $client.Close() }
}

function Get-Http([string]$hostName, [string]$ip, [string]$path) {
  $curl = Get-Command curl.exe -ErrorAction SilentlyContinue
  if (-not $curl) { return @{ Code = "000"; Rc = 127; Loc = ""; Err = "curl.exe missing" } }
  # --ssl-no-revoke only skips the CRL/OCSP revocation lookup (a private LAN CA
  # has no online responder); certificate chain and host-name verification stay ON.
  $args = @("-sS", "--ssl-no-revoke", "-m", "10", "-o", "NUL", "-D", "-", "--resolve", "${hostName}:443:${ip}")
  if ($CaFile) { $args += @("--cacert", $CaFile) }
  $args += "https://${hostName}${path}"
  $oldPref = $ErrorActionPreference
  $ErrorActionPreference = "Continue"
  $out = & curl.exe @args 2>$null
  $rc = $LASTEXITCODE
  $ErrorActionPreference = $oldPref
  $code = "000"; $loc = ""
  foreach ($line in @($out)) {
    if ($line -match '^HTTP/\S+\s+(\d{3})') { $code = $Matches[1] }
    if ($line -match '^(?i)location:\s*(\S+)') { $loc = $Matches[1] }
  }
  return @{ Code = $code; Rc = $rc; Loc = $loc; Err = "" }
}

function Check-TlsApi([string]$hostName, [string]$ip, [string]$label) {
  $r = Get-Http $hostName $ip "/api/v1/health/live"
  if ($r.Rc -eq 60 -or $r.Rc -eq 51) {
    Bad $label "TLS certificate NOT trusted (curl exit $($r.Rc))"
    Why "local root CA is not in the Windows trust store - import deploy\certs\zenova-local-root.crt (docs/NAMES_ON_EVERY_DEVICE.md)"
  } elseif ($r.Rc -ne 0) {
    Bad $label "HTTPS failed (curl exit $($r.Rc))"
    Why "port 443 closed, wrong IP for this name, or the web server is down"
  } else {
    Ok "$label (TLS trusted, /api/v1/health/live)" "HTTP $($r.Code)"
  }
}

function Check-Root([string]$hostName, [string]$ip, [string]$label) {
  $r = Get-Http $hostName $ip "/"
  if ($r.Rc -eq 0 -and $r.Code -match '^[23]') { Ok "HTTPS $label root" ("HTTP {0}{1}" -f $r.Code, $(if ($r.Loc) { " -> $($r.Loc)" } else { "" })) }
  else { Bad "HTTPS $label root" ("HTTP {0} (curl exit {1})" -f $r.Code, $r.Rc); if ($r.Rc -eq 60) { Why "certificate not trusted (see above)" } }
}

function Check-Alias([string]$hostName, [string]$ip, [string]$www, [string]$label) {
  $r = Get-Http $hostName $ip "/"
  if ($r.Rc -eq 60 -or $r.Rc -eq 51) { Bad $label "TLS certificate NOT trusted (curl exit $($r.Rc))"; return }
  if ($r.Code -match '^30[1278]' -and $r.Loc -and ($r.Loc -like "*$www*")) { Ok $label ("HTTP {0} -> {1}" -f $r.Code, $r.Loc) }
  elseif ($r.Code -match '^30[1278]') { Bad $label ("HTTP {0} redirects to unexpected '{1}' (expected {2})" -f $r.Code, $r.Loc, $www) }
  else { Bad $label ("HTTP {0} (expected redirect to https://{1}/)" -f $r.Code, $www) }
}

Write-Host "-- DNS"
Check-Dns $cc $CcIp
Check-Dns $ccAlias $CcIp
Check-Dns $school $SchoolIp
Check-Dns $schoolAlias $SchoolIp
Write-Host ""

Write-Host "-- TCP 80/443"
Test-Tcp $CcIp 80 "control-center"; Test-Tcp $CcIp 443 "control-center"
Test-Tcp $SchoolIp 80 "school"; Test-Tcp $SchoolIp 443 "school"
Write-Host ""

Write-Host "-- HTTPS + trust + redirects"
Check-TlsApi $cc $CcIp "control-center www"
Check-Root $cc $CcIp "control-center www"
Check-Alias $ccAlias $CcIp $cc "control-center alias redirect"
$r = Get-Http $ccAlias $CcIp "/api/v1/health/live"
if ($r.Rc -eq 0 -and $r.Code -eq "200") { Ok "control-center alias API failover" "HTTP 200" }
else { Bad "control-center alias API failover" ("HTTP {0} (curl exit {1})" -f $r.Code, $r.Rc); Why "alias must proxy /api/* directly (deploy/caddy/Caddyfile.control-center)" }
Check-TlsApi $school $SchoolIp "school www"
Check-Root $school $SchoolIp "school www"
Check-Alias $schoolAlias $SchoolIp $school "school alias redirect"
Write-Host ""

$total = $script:Pass + $script:Fail
Write-Host ("== SUMMARY: PASS={0} FAIL={1} of {2}" -f $script:Pass, $script:Fail, $total)
if ($script:Fail -gt 0) { exit 1 } else { exit 0 }
