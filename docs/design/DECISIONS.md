# UI/UX design decisions

## 2026-12-26 — S1 login is the reference design

- **Decision:** `design/s1-login.html` is the reference design for the login and school-select screen.
- **Not done yet:** the real Next.js login page is NOT changed in this step.
- **Why not:** the login page is part of authentication. The standing rule is that auth-related changes need an explicit owner approval (a chosen option, not a free-text reply). The owner has not given that approval yet.
- **Next step, when approved:** port the S1 design into the existing login page as presentation only (JSX and CSS, one commit). Login logic, auth, routes, MFA handling and licence checks stay unchanged. Then run the existing tests, plus a Playwright screenshot and axe check at 360, 768 and 1280 px in light and dark, EN and AM.
- **Until then:** new screens (S2 onward) can be designed as static HTML in `design/`, which does not touch the app.
