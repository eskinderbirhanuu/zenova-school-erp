# Backend gaps — mobile v2.0.0

Features the app hides because no school-backend endpoint exists yet. Nothing
here is faked: the block is simply not rendered.

| Feature | Role | What is missing | Suggested endpoint | Priority |
| --- | --- | --- | --- | --- |
| Absence notice (2 taps) | PARENT | no endpoint to report an absence | `POST /parent-portal/absence-notice` | P2 |
| Approval queue (leave, discounts, grade changes) | DIRECTOR | no approvals resource | `GET /director/approvals` + `POST /director/approvals/{id}/decide` | P2 |
| Assignment submission with photo | STUDENT | assignments are read-only | `POST /assignments/{id}/submissions` | P2 |
| Pickup authorisation + gate arrival | PARENT | no gate events | `GET /parent-portal/gate-events` | P2 |
| Push relay (one app, many schools) | ALL | no school-scoped relay credential | `POST /push/register` on the school + ZENOVA relay | P1 |
| Homework creation | TEACHER | assignments are read-only | `POST /assignments` | P2 |
| Leave request | TEACHER | HR leave exists for staff but has no self-service route exposed to the app role | `POST /leave-requests` (self) | P3 |
| Wallet limits (parent-controlled) | STUDENT | wallet has no limit model | `GET/PUT /wallet/{id}/limits` | P3 |
