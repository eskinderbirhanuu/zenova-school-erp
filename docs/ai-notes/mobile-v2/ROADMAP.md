# Mobile v2.0.0 — roadmap

## Release 2.0.0 (this branch)

- Version 2.0.0, four roles (Parent, Student, Teacher, Director), four languages.
- Role dashboards wired to real endpoints: periods, attendance by section,
  behaviour, at-risk list, report cards, chat, ID card QR, parent attendance note.
- Offline queue for teacher attendance, licence lock, update/maintenance gates.
- Floating pill tab bar + "More" sheet on the parent, student and teacher portals.
- Data-saver setting (no marquee, less background traffic).
- Release APK 2.0.0 / versionCode 3 (arm64-v8a, signed), built 2027-01-01,
  sha256 83e8e57532b01083642dc69480eb418fbc0cd21e64dce74b6b81ff452941faae,
  39.9 MB, `EXPO_PUBLIC_CONTROL_CENTER_URL=http://192.168.1.240:8080` baked in.

## Release 2.1 (needs backend work — see BACKEND_GAPS.md)

- Absence notice, approval queue, assignment submission, homework creation.
- Push relay with a school-scoped credential (one Firebase project for all schools).
- Marksheet entry for teachers (currently view-only).

## Release 2.2

- Pickup authorisation and gate-arrival alerts.
- Wallet limits set by parents.
- Data-saver refinement (per-screen toggles, image budget).
