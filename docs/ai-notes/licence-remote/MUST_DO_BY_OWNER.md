# What only the owner can do (licence from anywhere)

Nothing below needs to be done by an agent; each block is copy-paste on the
machine named. Never paste secrets into a chat.

## 1. A real domain (needed before a permanent public licence URL exists)

`.test` names can never resolve on the internet. Use a domain you own
(`.com`, `.net`, …): add it to Cloudflare (free plan is enough) and let
Cloudflare hold the DNS.

On **U** (`john@192.168.1.240`) — install the tunnel binary (already done in
this session at `~/bin/cloudflared`) and create a *named* tunnel:

```bash
/home/john/bin/cloudflared tunnel login          # opens a browser: pick the zone
/home/john/bin/cloudflared tunnel create zenova-licence
/home/john/bin/cloudflared tunnel route dns zenova-licence control.<your-domain>
```

Copy `deploy/cloudflare/tunnel.example.yml` to
`/home/john/zenova-deploy/cloudflare/tunnel.yml`, replace `<TUNNEL_ID…>` and
`control.<your-domain>`, then:

```bash
/home/john/bin/cloudflared tunnel --config /home/john/zenova-deploy/cloudflare/tunnel.yml run
```

The tunnel points at `http://localhost:8088` — the allow-listed front door
(`deploy/caddy/Caddyfile.public`, already running on U as container
`zenova-u-licence-public`). It must never point at 3001/8001/8000 directly.

Then set, in `deploy/names.env` (tracked, no secrets):

```
PUBLIC_DOMAIN=<your-domain>
CC_PUBLIC_HOST=control.${PUBLIC_DOMAIN}
```

and on **every school** in `.env.vps`:

```
ZENOVA_AUTHORITY_URLS=https://control.<your-domain>,https://www.control.zenova.test,https://control.zenova.test
```

(public name first, LAN names as fallback), then restart the backend.

## 2. Run the tunnel at boot (after step 1 works)

```bash
sudo cp ~/zenova-deploy/cloudflare/zenova-licence-tunnel.service /etc/systemd/system/
sudo systemctl daemon-reload && sudo systemctl enable --now zenova-licence-tunnel
```

(Unit file: `deploy/systemd/zenova-licence-tunnel.service`; it runs
`cloudflared tunnel --config … run` as user `john`.)

## 3. Keep the Control Center private while the licence API is public

The public listener only answers four paths and 404s the rest (verified in
`EVIDENCE/kenya/public-tunnel-test.txt`). Nothing else is exposed by it, so no
Cloudflare Access rule is required for the licence routes — but if you ever
add a hostname for the Control Center UI, put it behind Cloudflare Access + MFA.

## 4. School S could not be reached from W this session

`192.168.1.6` timed out. When S is back on the network, the school-side change
is only the `.env.vps` edit above + restart. Report the new IP/hostname in the
next session.
