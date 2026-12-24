# A1 — Read-only checks on real Control Center (U) — 2026-12-25

Identity (via `ssh -F .ssh-config.local zenova-u`, alias config git-ignored): `hostname`=john, `whoami`=john,
`/etc/zenova-role` absent, `who` empty (no other session), containers:
`zenova-u-cc-backend` (healthy), `zenova-u-license` (healthy), `zenova-u-cc-frontend` (healthy),
`zenova-u-caddy` (Up), `zenova-u-cc-db` (healthy), `zenova-u-dnsmasq` (Up).
Nothing was changed on U; only GET/OPTIONS probes and public POST validation/unknown-school probes (no writes).

How W reached the names: W DNS does not resolve `www.control.zenova.test` (DNS server failure); U's dnsmasq
(192.168.1.2:53) resolves both names to 192.168.1.2. From W used `curl --resolve <name>:443:192.168.1.2`
and `--cacert deploy/certs/zenova-local-root.crt --ssl-no-revoke` (Schannel cannot check revocation of local CA).

## Results

| # | Test | Expected | Actual | Evidence | Verdict |
|---|---|---|---|---|---|
| 1 | Login page by name `https://www.control.zenova.test/` | 200, login screen | 200 HTML, title "ZENOVA Directorate", client-rendered LoginScreen (root `/` shows login when no token); `/login` path is 404 (no such route) | https443_root_headers.txt | PASS |
| 2 | TLS chain verification with local root CA | verify=0 | status 200, ssl_verify_result=0 for `www` and `control` names | verify_tls3.sh output (run) | PASS |
| 3 | HTTPS lock: HTTP :80 | 301 -> https, no HSTS on HTTP | 301 `Location: https://www.control.zenova.test/`; no Strict-Transport-Security on :80 | http80_root_headers.txt | PASS |
| 4 | TLS versions / ALPN | modern only | TLSv1.3 + h2 ALPN; TLSv1.2 accepted; TLSv1.0/1.1 refused (client: no protocols available) | openssl s_client outputs | PASS |
| 5 | Certificate | valid cert for names | subject `CN=www.control.zenova.test, O=ZENOVA`; issuer `CN=ZENOVA Local Root CA, O=ZENOVA`; notBefore Dec 20 2026, notAfter Mar 24 2029; SAN DNS:www.control.zenova.test, DNS:control.zenova.test, IP:10.152.48.6 (old IP) | openssl x509 on cc-chain.pem | PASS (SAN note) |
| 6 | `/api/v1/health/live` | 200 ok | 200 `{"status":"ok"}` | api_health_headers.txt | PASS |
| 7 | `/api/v1/health/ready` | 200, DB ok | 200 `{"status":"ok","database":"ok"}` | command output | PASS |
| 8 | Security headers on HTTPS | HSTS, XFO, nosniff, Referrer-Policy, CSP | HSTS `max-age=31536000; includeSubDomains`; `X-Frame-Options: SAMEORIGIN`; `X-Content-Type-Options: nosniff`; `Referrer-Policy: strict-origin-when-cross-origin`; `Server` removed on 443; **no CSP**; `X-Powered-By: Next.js` on HTML; `Server: Caddy` only on :80 redirect | https443_root_headers.txt, api_health_headers.txt | PASS except CSP -> F-A1-1 |
| 9 | Cookies | flags checked | no `Set-Cookie` on any probe; CC SPA stores bearer token in `localStorage` (`useAuth.ts`) | header files | PASS (n/a) |
| 10 | CORS preflight | allow only configured origin | `Origin: https://www.control.zenova.test` -> 200 with exact ACAO + credentials true; `Origin: https://evil.example` -> 400, no ACAO | command output | PASS |
| 11 | Version info | check exposure | no server version header; `public/config` exposes app `minimum_version`/`recommended_version` 1.0.0 + features; `updates/latest` -> `{"update_available":false}`; build id only in HTML | a1_public_post_probe.txt, command output | PASS (info) |
| 12 | Schema/docs hidden | 404 | `/docs` 404, `/openapi.json` 404, `/redoc` 404 | a1_unauth_probe.txt | PASS |
| 13 | Protected endpoints without login | 401/403 | 27 protected route probes (customers, licenses, monitoring, updates, health/services, auth/me, auth/verify) all -> 401 | a1_unauth_probe.txt, a1_unauth_probe_extra.txt | PASS |
| 14 | Public endpoints without login | only public/health answer | health/live 200, health/ready 200, public/partners 200, public/schools 200, public/config 200, updates/latest 200, licenses/validate-public fake key -> 200 `valid:false`, public/schools/resolve unknown -> 200 `found:false`, public/schools/heartbeat unknown -> 200 `found:false` | a1_public_post_probe.txt | PASS |

`POST /api/v1/auth/login` was intentionally NOT called on U in A1 (rate limit is 5/300s per IP; kept for A2).

## Findings (to fix/decide in later phases)

- F-A1-1 (Medium): **CSP missing** on Control Center responses. Caddy sets HSTS/XFO/nosniff/Referrer-Policy but no
  Content-Security-Policy; Next.js HTML uses inline scripts (`self.__next_f.push`), so a CSP needs `'unsafe-inline'`
  for scripts or a nonce strategy. Candidate small fix: add CSP header in the CC Caddyfile (same pattern as
  `deploy/nginx.conf`: `script-src 'self' 'unsafe-inline'`, styles `'self' 'unsafe-inline' https://fonts.googleapis.com`,
  fonts `'self' data: https://fonts.gstatic.com`, connect-src 'self', frame-ancestors 'none'). Verify UI still renders.
- F-A1-2 (Low): `X-Powered-By: Next.js` present on HTML responses (framework fingerprint).
- F-A1-3 (Info): leaf cert SAN contains old IP 10.152.48.6, not the current LAN IP; name-based TLS valid. Cert files live
  on U in the caddy container `/etc/caddy/certs/` (private key never read). Changing certs = user/ops step.
- F-A1-4 (Info): HTTP :80 301 response exposes `Server: Caddy` (no HSTS/headers there) — expected Caddy default on :80.
- F-A1-5 (Info/Env): W DNS cannot resolve the CC names; use `--resolve`/browser host-resolver rules, or user points W DNS to
  U's dnsmasq / adds hosts entries (I did not edit hosts/DNS).
