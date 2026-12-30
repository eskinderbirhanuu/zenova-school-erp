# Decisions — licence-remote (particle1)

1. **Public surface = one new listener, not the existing Caddy site.**
   `deploy/caddy/Caddyfile.public` is a separate container/listener (:8088) so
   the Control Center UI/API and the licence admin routes can never become
   reachable through the tunnel. Cost if wrong: two Caddy configs to keep in
   sync (the route list is asserted by a test).

2. **Tunnel = Cloudflare Tunnel, named in production, quick only for the test.**
   Port forwarding is impossible with CGNAT; the quick `trycloudflare.com`
   URL used in `EVIDENCE/kenya/` is explicitly temporary and was stopped.

3. **Cloudflare terminates HTTPS.** Caddy stays plain HTTP on :8088. That gives
   a certificate every client trusts without installing the ZENOVA local CA.

4. **Reveal permission kept out of the team permission matrix.**
   `team_permissions.TEAMS` is asserted to have exactly one permission per
   team; instead `can_reveal_license_key()` holds an explicit allow-list
   (owner/admin, support, sales) so finance and developer can never read a key.

5. **Encrypted copy, not a plaintext removal.**
   `licenses.license_key` stays the lookup/unique column; an encrypted copy
   (`license_key_encrypted`, Fernet from `secret_box`) is written on every
   insert/update by a model hook and backfilled on startup. Removing the
   plaintext column would touch every query by key — too risky in this pass.

6. **School status carries authority_url/checked_at in the cached status**, not
   a new endpoint, so the existing `/licenses/status/current` consumers get it
   with no API break.
