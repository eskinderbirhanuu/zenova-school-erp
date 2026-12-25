# 01 — Server Inspection (read-only)

**Host:** `192.168.128.140` (hostname `john`)
**Access:** SSH as `john`, password authentication (key auth not yet installed — see §8)
**Inspection date:** 2026-11-29, 14:12–14:20 UTC
**Method:** read-only commands only. Nothing was installed, removed, restarted, reconfigured or migrated. No files were written outside `/tmp`.

> This report contains no credentials, keys or `.env` contents. All values below were read from the live host.

---

## 1. Bottom line

The server is a **clean, freshly installed Ubuntu 26.04 LTS laptop** with **no ZENOVA software, no Docker, no database, no web server and no listening application ports**. There is nothing to preserve or de-duplicate, and nothing that can conflict with a new deployment.

That is good news for the deployment (no migration risk, no unknown services) and it also means every prerequisite has to be installed in Phase 6.

| Question | Answer |
|---|---|
| Is ZENOVA already deployed here? | **No** — no `zenova` directory, container, service, database or certificate anywhere on disk |
| Is Docker installed? | **No** |
| Is a database installed/running? | **No** (no PostgreSQL, MySQL, SQLite service; `postgres` user absent) |
| Is a reverse proxy installed? | **No** (no nginx, no Caddy, no Apache) |
| Is a firewall active? | **No** — UFW installed but `inactive`; iptables policy ACCEPT with 0 rules |
| Is anything listening on the network? | Only **SSH (22)** and the local DNS stub (127.0.0.53/54) |
| Is there an existing licence server or Control Center? | **No** |

---

## 2. Operating system

| Item | Value |
|---|---|
| Distribution | Ubuntu 26.04 LTS (*Resolute Raccoon*) |
| Kernel | `7.0.0-14-generic` x86_64 |
| Uptime at inspection | 51 minutes |
| Hostname (static) | `john` |
| Machine ID | `301e8c2f69f6457996ff43e24a50bbdf` |
| Chassis | **laptop** (HP Inc.) |
| Timezone | `Etc/UTC` (UTC+0) |
| Clock sync | `systemd-timesyncd`/NTP active, clock synchronised |
| Pending updates | **245 packages upgradable** (EFM message: 191 security updates) |

> Two consequences are called out in the plans: the machine is **UTC** while the school operates in Ethiopia (UTC+3), and it is a **laptop**, so lid handling and power behaviour matter (§7).

## 3. Hardware and capacity

| Item | Value |
|---|---|
| CPU | Intel Core i5-8265U @ 1.60 GHz, **8 logical CPUs**, VT-x present |
| RAM | **7.1 GiB** total, 551 MiB used, 6.3 GiB available at inspection |
| Swap | 4.0 GiB configured, 0 B used |
| Disk (physical) | 465.8 GB disk `sda` |
| Disk (logical) | LVM `ubuntu-vg/ubuntu-lv` → **98 GB** mounted on `/`, **7.0 GB used (8 %)**, 86 GB free |
| Boot partitions | `/boot` 2.0 GB (6 % used), `/boot/efi` 1.1 GB |
| Unallocated | ~362 GB inside the volume group is **not yet assigned** to any logical volume |
| Filesystem | ext4 |
| Load average | 0.01 / 0.05 / 0.08 |
| Temperature | 63 °C |
| Battery | 81 %, **charging** (acts as a short-term UPS) |

**Capacity verdict for the target architecture:** comfortable. The three stacks (ERP + Control Center + licence server) are expected to need roughly 2.5–4 GB RAM and 12–15 GB of image/volume storage. 86 GB free and 6.3 GiB available RAM are sufficient, with headroom for PostgreSQL growth.

## 4. Network interfaces and addressing

| Item | Value |
|---|---|
| Active interface | `eno1` — Realtek RTL8111 (PCIe), **100 Mbps full duplex**, MTU 1500 |
| Wi-Fi | `wlo1` present but **down / disconnected** (not in use) |
| MAC address | `84:2a:fd:cb:6a:3f` |
| IPv4 | **192.168.128.140/24** — obtained by **DHCP** from `192.168.128.1` |
| IPv6 | link-local only (`fe80::862a:fdff:fecb:6a3f`) |
| Default gateway | `192.168.128.1` (via `eno1`) |
| DNS resolver | `127.0.0.53` (systemd-resolved stub) |
| Netplan | `/etc/netplan/00-installer-config.yaml` — `dhcp4: true`, renderer `NetworkManager`, matched by MAC |
| Neighbour seen | `192.168.128.157` (the administrator workstation used for this session), gateway `192.168.128.1` |

**The address is leased, not fixed.** It can change after a lease expiry or reboot. See `02_NETWORK_ARCHITECTURE.md` §3 for the DHCP-reservation plan (preferred) with a static-IP fallback.

Note: `eno1` negotiated **100 Mbps**, not 1 Gbps. Image transfer over the LAN will therefore cap at roughly 11 MB/s; the ~600 MB image payload is a ~1–2 minute transfer, not seconds.

## 5. SSH configuration

| Item | Value |
|---|---|
| Service | `ssh.service` running, `openssh-server` |
| Listening | `0.0.0.0:22` and `[::]:22` |
| Authentication | **Password auth is enabled and was used for this session**; public-key auth also offered |
| `KbdInteractiveAuthentication` | `no` |
| `PermitRootLogin` | not set explicitly → OpenSSH default (`prohibit-password`) |
| `sshd_config.d/` | empty (no drop-in overrides) |
| Authorized keys | none installed for `john` yet (`~/.ssh` contains no `authorized_keys`) |
| Local key material tried | `~/.ssh/zenova_server` and `zenova_server_old` on the workstation are **not** authorised on this host |

Password-only SSH from the whole LAN is the weakest point of the current state and is addressed in `06_SECURITY_REVIEW.md` §2.

## 6. Users, privileges and installed runtimes

`john` — uid 1000, groups: `john, adm, cdrom, sudo, dip, plugdev, users, lxd`. `sudo` requires the account password (no NOPASSWD rules) and works.

| Runtime / tool | State |
|---|---|
| `python3` | **3.14.4** (system) |
| `git` | 2.53.0 |
| `ufw` | 0.36.2 (installed, **inactive**) |
| `docker` / `docker compose` | **not installed** |
| `node` / `npm` | **not installed** |
| `psql` / PostgreSQL | **not installed** |
| `redis-cli` / Redis | **not installed** |
| `nginx` / `caddy` | **not installed** |
| `certbot` | **not installed** |
| `fail2ban-client` | **not installed** |

Python 3.14 is the system interpreter. The application stacks run in containers, so this does not affect them; it only matters if we ever run the licence server natively (we do not plan to).

## 7. Existing services, ports and security posture

**Listening sockets (all interfaces):**

```
0.0.0.0:22      sshd
[::]:22         sshd
127.0.0.53:53   systemd-resolved (local stub)
127.0.0.54:53   systemd-resolved (local stub)
```

**Running services** are the stock minimal set: `ssh`, `NetworkManager`, `systemd-{networkd,resolved,logind,udevd,hostnamed}`, `chrony`, `cron`, `dbus`, `polkit`, `rsyslog`, `udisks2`, `upower`, `unattended-upgrades`, `multipathd`, `thermald`, `wpa_supplicant`, `ModemManager`, two getty/user sessions. No application services.

**Firewall:** UFW `Status: inactive`. `iptables -S` shows only `-P INPUT ACCEPT`, `-P FORWARD ACCEPT`, `-P OUTPUT ACCEPT` and zero rules. The host is currently reachable from any device on the LAN on every port that is open.

**Laptop-specific risks confirmed:**

- `/etc/systemd/logind.conf` has **no** non-comment settings, so `HandleLidSwitch` is the default **`suspend`**: closing the lid puts the whole server to sleep and takes the ERP offline.
- Battery is charging at 81 %, which gives minutes-to-hours of ride-through on a power cut — useful, but not a substitute for clean shutdown.
- Only one disk, no RAID and no separate backup volume: the backup plan in `07_BACKUP_AND_RECOVERY.md` is therefore mandatory, not optional.

## 8. What was *not* determined

Honest gaps, all of which are resolved in later phases or need the router:

1. **Router/DHCP lease table** — not accessible from the host; the reservation in Phase 3 is done on the router's admin page by you.
2. **Upstream DNS servers** — resolved via the stub; the actual upstreams come from DHCP and were not printed.
3. **Disk SMART health** — `smartctl` requires root and is not installed; a health read is recommended before the server goes live.
4. **Whether the router's subnet is stable** — the deployment assumes `192.168.128.0/24` stays as observed.
5. **Public exposure** — no information about whether the router forwards ports to this host. The plan assumes **no** inbound forwarding and is designed for LAN-only operation.

## 9. Consequences for the deployment plan

1. **Everything must be installed** in Phase 6: Docker Engine + Compose plugin, then the three stacks from pre-built images. No compilation on the server is required (the repository already ships the ERP images, and the Control Center + licence server images will be built once and shipped).
2. **No existing data to migrate** — the ERP starts empty and goes through its installer (School ID + licence key), which is exactly the flow to validate.
3. **Address stability and lid behaviour must be fixed before go-live**, otherwise the ERP will vanish on a reboot or a closed lid.
4. **Firewall must be enabled** during Phase 6, narrowly scoped to the LAN, before any stack is started.
5. **Time zone** should be set to `Africa/Addis_Ababa` for log/report readability. (Attendance gating already computes Ethiopian time internally, so this is not a functional dependency.)
