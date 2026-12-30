# Public access plan (prepared, not enabled) — 2026-12-27

Status: **BLOCKED: owner must own a real domain.** `deploy/names.env` has only `.test` names; `PUBLIC_DOMAIN` is empty. Nothing was exposed. Use this plan when a domain exists.

## 1. Domain and DNS
- Use a real domain on Cloudflare (`.com` / `.net`). Do not use `.et.com`; `.et` needs local registration.
- Names: `www.control.<domain>` (CC UI + API), `www.<school>.<domain>` (school ERP).
- Keep LAN names (`www.control.zenova.test`, `www.highschool1.zenova.test`) in split-horizon DNS so the school works when the internet is down.

## 2. Cloudflare Tunnel (ISP is behind CGNAT)
- Run `cloudflared` as a systemd service on U (CC) and on S (school). Token stored root-only (0600), never printed.
- Public hostnames only:
  - `www.control.<domain>` → CC (Caddy `:443`), only `/api/*` and the CC frontend.
  - `www.<school>.<domain>` → school nginx (`:443`).
- NEVER public: `zenova-u-license:8000` directly, Postgres, Redis, Docker socket, SSH, admin shells. Note: U's Caddy sends all `/api/*` to `cc-backend:8001`.
- Cloudflare Access with MFA in front of the CC admin UI; rate-limit `/api/v1/auth/login`; HTTPS only; HSTS; cookies `Secure`; CORS (`ALLOWED_ORIGINS`, `CC_ORIGIN`) set to the real names only.

## 3. Certificates
- Use real-domain certificates (Let's Encrypt DNS-01 via Caddy or certbot) so phones and Edge/Chrome trust the names without a local CA.
- Do not use trust-disabling browser flags.

## 4. Authority URLs on S
- `ZENOVA_AUTHORITY_URLS` ordered: public name first, LAN name second, e.g. `https://www.control.<domain>,https://www.control.zenova.test`.
- Keep `SYNC_SECRET` identical on U and S.

## 5. Pre-open checklist (all must PASS)
- From outside (phone on mobile data): only TCP 443 answers; no DB/Redis/SSH/licence port.
- No admin/debug endpoints public (`/docs`, `/openapi.json` blocked).
- Login rate limit works; MFA required for CC admins.
- Security headers present (HSTS, nosniff, X-Frame-Options, Referrer-Policy).
- No secrets in any response.
- "Kenya test": school ERP and CC reachable by name from another network; heartbeat via public name works; LAN-only name still works when public is blocked.

## 6. After setup
- Test from W (Edge + Chrome, no warnings) and from a phone on Wi-Fi and on mobile data.
- Update `deploy/names.env`, `CC_HOST`, `CC_ORIGIN`, `ALLOWED_ORIGINS`, and `ZENOVA_AUTHORITY_URLS`; restart Caddy and backend.
