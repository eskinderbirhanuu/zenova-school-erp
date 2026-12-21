# ZENOVA names on every device (PC, phone, S, U)

Short and copy-paste friendly. Names come from `deploy/names.env`:

| Name | Machine | Address |
|---|---|---|
| `www.control.zenova.test` (+ alias `control.zenova.test`) | U — Control Center | U LAN IP (`10.152.48.6` today) |
| `www.highschool1.zenova.test` (+ alias `highschool1.zenova.test`) | S — School ERP | S LAN IP (`10.152.48.132` today), or the new school's own name |

LAN addresses change; always take them from the host `.env` / Control Center, not from this file.

## Why the phone failed (Round 2 finding — diagnosed in Round 3)

Evidence measured on 2026-12-21:

| # | Suspected cause | Verdict | Evidence |
|---|---|---|---|
| 1 | Phone has no hosts file | **TRUE, by design** | Hosts files exist only on PCs/servers; a phone only asks DNS. |
| 2 | Phone DNS is not U (router DHCP hands another DNS) | **TRUE — this is the root cause** | W Wi-Fi DNS = `10.152.48.113` (the router). `Resolve-DnsName www.control.zenova.test` with the default resolver = no answer. `Resolve-DnsName ... -Server 10.152.48.6` = `10.152.48.6`. |
| 3 | The DNS server on U was not running | **TRUE at the time (second cause)** | `zenova-u-dnsmasq` was `Exited (0)` (a manual `docker compose stop` in Round 2 left it stopped). After `docker compose up -d dnsmasq`: all 4 names answer from `10.152.48.6`. |
| 4 | Android Private DNS (DoT) / Chrome Secure DNS (DoH) bypasses local DNS | Must be checked on the phone | Steps below. DoH sends the query to Google/Cloudflare, so the local answer is never seen. |
| 5 | Phone on mobile data / other Wi-Fi | Must be checked on the phone | Only the same LAN can reach U. |
| 6 | Wi-Fi client isolation / guest network | Check on the phone | Guest networks block device-to-device traffic. |
| 7 | Browser rejects `.test` | **FALSE** | `.test` is a reserved TLD; `curl --resolve www.control.zenova.test:443:10.152.48.6 https://www.control.zenova.test/api/v1/health/live` → 200 (names doctor: 15/15 on U and S with `--dns-server 10.152.48.6`). |

So: the names work only for devices that ask U's dnsmasq, and no device asked it. The fix is to make the router hand out U as DNS (every device, phones included, then works with no setup), or set DNS per device.

## 1. Router (best fix — works for phones too)

In the router's DHCP settings:

- DNS server 1 (primary) = **U's reserved LAN IP** (today `10.152.48.6`; reserve this IP for U in the DHCP table first).
- DNS server 2 (secondary) = a normal public DNS (e.g. `1.1.1.1`), so the internet still works when U is off.
- Save and reconnect every device to the Wi-Fi (phones: Wi-Fi off/on; PC: `ipconfig /renew` in an Administrator terminal).

After this, every device on the Wi-Fi gets the `.test` names automatically. Check on any Windows PC: `Resolve-DnsName www.control.zenova.test` → `10.152.48.6`.

Why it is safe: U's dnsmasq forwards every other query to the router's upstream (`server=10.152.48.113` today), so normal internet names keep working. When U is off, devices use DNS server 2 (public) and the internet works — only the `.test` names stop.

## 2. Android phone (when the router DNS cannot be changed)

1. Stay on the same Wi-Fi (not mobile data). Disable "Guest network" / enable "client isolation off" if the router has that switch.
2. **Settings → Network & internet → Private DNS → Off** (or Automatic). Private DNS (DoT) encrypts queries straight to a public resolver and ignores the local DNS.
3. Chrome: **⋮ → Settings → Privacy and security → Use secure DNS → Off**.
4. Wi-Fi → long-press the school Wi-Fi → **Modify network → Advanced options → IP settings: Static** → set DNS 1 = U's LAN IP, DNS 2 = `1.1.1.1` (keep the IP address/gateway/router fields as they are). Save and reconnect.
5. Check: open `https://www.control.zenova.test` in Chrome after installing the root certificate (§5). If you see `DNS_PROBE_FINISHED_NXDOMAIN`, step 2/3/4 is still wrong (DNS), not the certificate.

## 3. iPhone (when the router DNS cannot be changed)

1. Same Wi-Fi, not mobile data.
2. **Settings → Wi-Fi → ⓘ next to the network → Configure DNS → Manual**: add U's LAN IP first and `1.1.1.1` second. Remove the automatic servers.
3. **Settings → [your name] → iCloud → Private Relay → Off** for this network (Private Relay bypasses local DNS).
4. **Settings → Wi-Fi → ⓘ → Limit IP Address Tracking → Off** for this network if names still fail.
5. Check in Safari: `https://www.control.zenova.test`.

## 4. Windows PC (W)

Either rely on the router DNS (§1), or run the hosts script **as Administrator** (it backs up the hosts file and only touches the four ZENOVA names):

```powershell
# Administrator PowerShell, in the repo folder:
.\scripts\names\add-hosts-windows.ps1 -CcIp 10.152.48.6 -SchoolIp 10.152.48.132
```

The script is an alternative to DNS, not a replacement for the phone fix (phones have no hosts file).

## 5. Local root certificate (HTTPS lock on every device)

The servers use certificates signed by **ZENOVA Local Root CA**. The public certificate is `deploy/certs/zenova-local-root.crt` (the private key stays on U / is never in the repo).

- **Windows (W)**: double-click the file → **Install Certificate → Local Machine → Place all certificates in the following store → Trusted Root Certification Authorities**. Or as Administrator:
  ```powershell
  Import-Certificate -FilePath .\deploy\certs\zenova-local-root.crt -CertStoreLocation Cert:\LocalMachine\Root
  ```
  Close and reopen Chrome. Check: `.\scripts\names\names-doctor.ps1 -CcIp 10.152.48.6 -SchoolIp 10.152.48.132 -DnsServer 10.152.48.6` → 15/15 PASS. Without the certificate import the same run shows `TLS certificate NOT trusted (curl exit 60)` — that is the honest "no lock" result, not something to hide.
- **Android**: copy `zenova-local-root.crt` to the phone → **Settings → Security → More security settings → Encryption & credentials → Install a certificate → CA certificate → Install anyway** → pick the file. Chrome then shows the lock. Many apps ignore user-installed CAs (see below).
- **iPhone**: send the file to the phone → open it → **Settings → General → VPN & Device Management → Install** → then **Settings → General → About → Certificate Trust Settings → enable full trust** for "ZENOVA Local Root CA".
- **Linux (U, S)**: copy the certificate and trust it (root):
  ```bash
  sudo cp zenova-local-root.crt /usr/local/share/ca-certificates/zenova-local-root.crt
  sudo update-ca-certificates
  ```
  Firefox/Chrome on Linux may use their own store (`certutil` / Settings → Certificates).

### What changes for the Expo mobile app

- **Expo Go / release Android apps do not trust user-installed CAs** (Android since 7 only trusts system CAs for app network calls, unless the app opts in).
- For the LAN test build only: the debug build can trust the local root CA through `network_security_config` (debug source set only: `<certificates src="user"/>` and/or a bundled `zenova-local-root.crt`); release builds keep the system trust store. See `docs/MOBILE_APP_TEST_PLAN.md` §"Android trust".
- Never disable TLS verification in the app, and never ship the test exception in a release build.

## 6. Linux servers (U and S) — resolve the names themselves (root)

Both servers use `systemd-resolved` and currently ask the router (`10.152.48.113`), which does not know `.test`.

On **U** (Control Center):

```bash
echo U | sudo tee /etc/zenova-role
sudo mkdir -p /etc/systemd/resolved.conf.d
printf '[Resolve]\nDNS=10.152.48.6\nFallbackDNS=10.152.48.113\nDomains=~.\n' | sudo tee /etc/systemd/resolved.conf.d/zenova.conf
sudo systemctl restart systemd-resolved
```

On **S** (school):

```bash
echo S | sudo tee /etc/zenova-role
sudo mkdir -p /etc/systemd/resolved.conf.d
printf '[Resolve]\nDNS=10.152.48.6\nFallbackDNS=10.152.48.113\nDomains=~.\n' | sudo tee /etc/systemd/resolved.conf.d/zenova.conf
sudo systemctl restart systemd-resolved
```

(The school containers already get the names from `docker-compose.names.yml` `extra_hosts`, so the school keeps working even when this is not set.)

Check from either server: `bash scripts/names/names-doctor.sh --cc-ip 10.152.48.6 --school-ip 10.152.48.132 --ca-file /etc/ssl/certs/zenova-local-root.crt` (after trusting the CA, §5). With `--dns-server 10.152.48.6` it asks dnsmasq directly and needs no host change.

## 7. dnsmasq on U — start at boot, survive restarts

- The service `zenova-u-dnsmasq` binds only `10.152.48.6:53` (UDP+TCP), so it does not fight `systemd-resolved` (which listens on `127.0.0.53`). Port 53 on the LAN IP is owned by Docker.
- `restart: unless-stopped` is set, and the Docker service is enabled at boot. **Do not `docker compose stop dnsmasq`** — a manually stopped container stays stopped after a reboot.
- Template for a clean install: `deploy/dnsmasq/docker-compose.dnsmasq.yml` + `deploy/dnsmasq/Dockerfile`; config template `deploy/dnsmasq/zenova.conf.tmpl`, rendered by `deploy/scripts/render-dnsmasq.sh` from `deploy/names.env` + LAN IPs.
- After a reboot check (root, Part E): `docker ps --filter name=dnsmasq` → Up, then `bash scripts/names/names-doctor.sh --dns-server <U-IP> ...`.

## 8. names-doctor (diagnose any device)

```bash
# Linux (U, S, any Linux client)
bash scripts/names/names-doctor.sh --cc-ip 10.152.48.6 --school-ip 10.152.48.132 \
     --ca-file deploy/certs/zenova-local-root.crt [--dns-server 10.152.48.6]
```
```powershell
# Windows (W)
.\scripts\names\names-doctor.ps1 -CcIp 10.152.48.6 -SchoolIp 10.152.48.132 `
    [-DnsServer 10.152.48.6] [-CaFile deploy\certs\zenova-local-root.crt]
```

It prints PASS/FAIL for: DNS of all 4 names → expected IP, TCP 80/443, TLS trust (real store when `--ca-file`/`-CaFile` is omitted), root page, alias redirect, and the Control Center alias API failover. When a check fails it prints the likely reason.

Round 3 evidence:
- U: `PASS=15 FAIL=0` with `--dns-server 10.152.48.6`; without it 4 DNS FAILs (its resolver is the router).
- S: `PASS=15 FAIL=0` with `--dns-server 10.152.48.6`; without it 4 DNS FAILs.
- W: `PASS=15 FAIL=0` with `-DnsServer 10.152.48.6 -CaFile deploy/certs/zenova-local-root.crt`; without `-CaFile` the 7 HTTPS checks FAIL with `TLS certificate NOT trusted`; without `-DnsServer` the 4 DNS checks FAIL with the router-DNS diagnosis.
- Deliberately stopping dnsmasq (`docker compose stop dnsmasq` on U) → names-doctor prints `FAIL DNS ... likely reason: dnsmasq on 10.152.48.6 has no address= line ..., is stopped, or UDP/53 is blocked`. Starting it again returns 15/15.

## 9. Optional mDNS (`.local` names) — honest status

`avahi-daemon` is installed on U but was **not configured or tested** in Round 3. `.local` names would help Windows 10/11, macOS, iOS and many Linux desktops when the router DNS cannot be changed, but Chrome on Android usually does not resolve `.local`. Treat it as a future option; the router DNS (§1) is the supported fix.
