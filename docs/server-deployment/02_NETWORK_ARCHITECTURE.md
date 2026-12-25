# 02 — Network Architecture

Scope: one private LAN, one server, no public exposure. Everything below is derived from the live inspection (`01_SERVER_INSPECTION.md`), not assumed.

---

## 1. Observed topology

```
      Internet
         │
   ┌─────┴─────┐
   │  Router   │  192.168.128.1  (gateway + DHCP server + DNS forwarder)
   └─────┬─────┘
         │  192.168.128.0/24  (wired, 100 Mbps link to the server)
   ┌─────┴───────────────┬─────────────────────┐
   │                     │                     │
┌──┴───────────┐   ┌─────┴──────────┐   ┌──────┴─────────┐
│ ZENOVA server│   │ Admin Windows  │   │ Android phones │
│ .140 (eno1)  │   │ PC .157        │   │ (DHCP)         │
└──────────────┘   └────────────────┘   └────────────────┘
```

| Item | Value |
|---|---|
| Subnet | `192.168.128.0/24` |
| Gateway | `192.168.128.1` |
| Server address | `192.168.128.140` (DHCP today) |
| Server MAC | `84:2a:fd:cb:6a:3f` |
| Server NIC | `eno1`, wired, 100 Mbps |
| Wi-Fi on server | `wlo1` present but down — **the server is wired only** |
| DNS for LAN clients | Router-provided (systemd-resolved stub on the server) |

The server talks to LAN devices as peers. It does **not** need outbound internet at runtime except for optional Let's Encrypt renewal and (if ever enabled) FCM push; licence verification stays inside the LAN.

## 2. Why the address must be pinned

`192.168.128.140` is a **DHCP lease**. If it changes:

- every bookmark, the Android app's saved school URL and the Control Center's recorded licence-server URL break;
- the ERP is unreachable until someone notices;
- the self-signed certificate no longer matches the address.

This must be resolved **before** the ERP installer runs, because the licence and server identity are bound to what the server reports.

## 3. Address plan (choose one, in this order)

### Option A — DHCP reservation (recommended)

On the router (`192.168.128.1`), add a static lease:

| Field | Value |
|---|---|
| MAC | `84:2a:fd:cb:6a:3f` |
| Reserved IP | `192.168.128.140` |
| Hostname | `zenova-server` |

No server-side change, no risk of losing SSH. The host keeps `dhcp4: true`, which is why this is the safe option.

### Option B — static address on the server (fallback)

Only if the router cannot reserve addresses. Keep the DHCP address as well for one lease period so a mistake cannot lock us out.

```yaml
# /etc/netplan/00-installer-config.yaml  — CHANGE REQUIRES APPROVAL
network:
  version: 2
  ethernets:
    eno1:
      renderer: NetworkManager
      match:
        macaddress: "84:2a:fd:cb:6a:3f"
      set-name: "eno1"
      dhcp4: false
      addresses: [192.168.128.140/24]
      routes:
        - to: default
          via: 192.168.128.1
      nameservers:
        addresses: [192.168.128.1, 1.1.1.1]
```

Apply with `sudo netplan try` (auto-reverts after 120 s if the session drops), never `netplan apply` blind.

## 4. Service ports

Only four host ports are published. Everything else stays on internal Docker networks.

| Port | Proto | Service | Exposure | Purpose |
|---|---|---|---|---|
| 22 | TCP | OpenSSH | LAN only, admin devices | Administration |
| 80 | TCP | ERP nginx | LAN | Redirect to 443 + ACME path |
| 443 | TCP | ERP nginx | LAN | **ERP + API** (`https://192.168.128.140`) |
| 8443 | TCP | Control Center nginx | LAN, admins | **Control Center** (`https://192.168.128.140:8443`) |

Deliberately **not** published to the host:

| Service | Why not |
|---|---|
| PostgreSQL (ERP and CC) | Data must never be reachable from the LAN |
| Redis | Same; also holds session/rate-limit state |
| ERP backend `:8000` | Reached only through the ERP nginx |
| CC backend `:8001` | Reached only through the CC nginx |
| Licence server `:8000` | Reached only by the CC and ERP backends over `zenova-shared` |
| Frontends `:3000` / `:3001` | Reached only through their nginx |

## 5. Docker networking

One user-defined bridge network is shared by the three systems, created once:

```bash
docker network create zenova-shared        # idempotent check first: docker network ls
```

| Container | Networks | Reachable as |
|---|---|---|
| `zenova-license-server` | `zenova-shared` | `http://zenova-license-server:8000` |
| CC backend | its compose default + `zenova-shared` | `http://cc-backend:8001` internally |
| CC frontend / CC nginx | CC compose default | `frontend:3001` via nginx |
| ERP backend | ERP compose default + `zenova-shared` | `http://backend:8000` via nginx |
| ERP db / redis | ERP compose default only | not routable from other stacks |

Why a shared network instead of publishing the licence port: the licence authority is the most sensitive service (it mints and revokes keys). Keeping it off the host's port space means no LAN device — and no misconfigured firewall rule — can reach it. Only the two backends that must call it are attached.

The shared network is declared as `external: true` in a **compose override file**, so the repository's own compose files stay untouched.

## 6. URL plan

| What | URL | Notes |
|---|---|---|
| ERP (school) | `https://192.168.128.140` | Installer at `/installer`, login at `/login` |
| ERP API | `https://192.168.128.140/api/v1/` | Proxied by ERP nginx |
| ERP WebSocket | `wss://192.168.128.140/api/v1/ws` | Notifications, live updates |
| Control Center | `https://192.168.128.140:8443` | Admin-only UI |
| CC API | `https://192.168.128.140:8443/api/v1/` | Proxied by CC nginx |
| Licence server | `http://zenova-license-server:8000` | Internal only — never a browser URL |

Optional local names (if the router supports DNS entries): `erp.zenova.lan` → `192.168.128.140`, `cc.zenova.lan` → `192.168.128.140`. Android devices resolve these more reliably through the router than through mDNS, so router DNS entries are preferred over `.local` names.

## 7. Firewall policy

Default deny inbound, allow outbound, allow the four published ports from the LAN only. Applied in Phase 6 with approval.

```bash
sudo ufw default deny incoming
sudo ufw default allow outgoing
sudo ufw allow from 192.168.128.0/24 to any port 22   proto tcp
sudo ufw allow from 192.168.128.0/24 to any port 80   proto tcp
sudo ufw allow from 192.168.128.0/24 to any port 443  proto tcp
sudo ufw allow from 192.168.128.0/24 to any port 8443 proto tcp
sudo ufw enable
```

Tightening SSH to the administrator workstation only (recommended once the workstation has a fixed address):

```bash
sudo ufw delete allow from 192.168.128.0/24 to any port 22 proto tcp
sudo ufw allow from 192.168.128.157 to any port 22 proto tcp
```

**Known UFW/Docker caveat — must be respected:** Docker inserts its own `DOCKER-USER` rules and **published container ports bypass UFW's INPUT rules**. That is exactly why §4 publishes only 80/443/8443 and nothing else. If a future change publishes a database or the licence server, UFW will *not* protect it. Any such change requires an explicit `DOCKER-USER` rule and a new review.

Verification after enabling:

```bash
sudo ufw status numbered
ss -tlnp | grep -v 127.0.0.53        # must show only 22, 80, 443, 8443
```

## 8. TLS for a LAN-only server

No public domain is in use, so no public CA can issue a certificate for `192.168.128.140`. The plan:

1. Generate a self-signed certificate with a **subjectAltName** covering the IP and the optional names, on the server, in `/opt/zenova/shared/ssl/`:
   `subjectAltName = IP:192.168.128.140, DNS:erp.zenova.lan, DNS:cc.zenova.lan`
2. Serve it from both nginx instances (ERP and CC).
3. Import the certificate into the trust stores of the Windows admin PCs and the Android devices that need a clean padlock.

**Limitation to document for users:** a self-signed certificate produces a browser warning on devices that have not imported it, and the Android APK will reject it unless the certificate is trusted or the device accepts it. This is the accepted trade-off for LAN-only operation; if a domain is later available, swapping in Let's Encrypt requires only replacing the two files and reloading nginx.

## 9. DHCP / DNS notes and non-goals

- The server keeps DNS via systemd-resolved → router. No split-horizon DNS is configured.
- **No port forwarding** is added on the router. The ERP, CC and licence server are LAN-only by design.
- The server is wired; Wi-Fi (`wlo1`) stays down so the address cannot move to a second interface.
- IPv6 stays link-local; nothing depends on it.
