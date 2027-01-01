# Design index — mobile vision frames (390×844)

Every screen is rendered in **English light** and **Amharic dark**.

The source of each frame is the HTML file named in its row; open it in a browser with
`?lang=am&theme=dark` to switch language and theme.

| Screen | Source file | English (light) | አማርኛ (dark) |
|---|---|---|---|
| Director · Approval detail (fee waiver) | `director.html` | [PNG](exports/director-approval-detail-en-light.png) | [PNG](exports/director-approval-detail-am-dark.png) |
| Director · Approvals queue | `director.html` | [PNG](exports/director-approvals-en-light.png) | [PNG](exports/director-approvals-am-dark.png) |
| Director · Broadcast composer (4-language preview) | `director.html` | [PNG](exports/director-broadcast-en-light.png) | [PNG](exports/director-broadcast-am-dark.png) |
| Director · 17:00 digest | `director.html` | [PNG](exports/director-digest-en-light.png) | [PNG](exports/director-digest-am-dark.png) |
| Director · Students who need help | `director.html` | [PNG](exports/director-early-warning-en-light.png) | [PNG](exports/director-early-warning-am-dark.png) |
| Director · Finance snapshot | `director.html` | [PNG](exports/director-finance-en-light.png) | [PNG](exports/director-finance-am-dark.png) |
| Director · Home (pulse + needs you + early warning) | `director.html` | [PNG](exports/director-home-en-light.png) | [PNG](exports/director-home-am-dark.png) |
| Parent · Absence notice | `parent.html` | [PNG](exports/parent-absence-en-light.png) | [PNG](exports/parent-absence-am-dark.png) |
| Parent · Arrival alert | `parent.html` | [PNG](exports/parent-arrival-en-light.png) | [PNG](exports/parent-arrival-am-dark.png) |
| Parent · AI assistant | `parent.html` | [PNG](exports/parent-assistant-en-light.png) | [PNG](exports/parent-assistant-am-dark.png) |
| Parent · Home (ZENOVA PAY home) | `parent.html` | [PNG](exports/parent-home-en-light.png) | [PNG](exports/parent-home-am-dark.png) |
| Parent · Child progress insights | `parent.html` | [PNG](exports/parent-insights-en-light.png) | [PNG](exports/parent-insights-am-dark.png) |
| Parent · Pay with installments | `parent.html` | [PNG](exports/parent-pay-plan-en-light.png) | [PNG](exports/parent-pay-plan-am-dark.png) |
| Parent · Pickup authorisation QR | `parent.html` | [PNG](exports/parent-pickup-en-light.png) | [PNG](exports/parent-pickup-am-dark.png) |
| Parent · Bank-slip upload | `parent.html` | [PNG](exports/parent-slip-en-light.png) | [PNG](exports/parent-slip-am-dark.png) |
| Shared · Licence lock screen | `shared.html` | [PNG](exports/shared-licence-lock-en-light.png) | [PNG](exports/shared-licence-lock-am-dark.png) |
| Shared · Module not included | `shared.html` | [PNG](exports/shared-module-off-en-light.png) | [PNG](exports/shared-module-off-am-dark.png) |
| Shared · Offline / empty / error states | `shared.html` | [PNG](exports/shared-offline-en-light.png) | [PNG](exports/shared-offline-am-dark.png) |
| Student · Assignments + submit | `student.html` | [PNG](exports/student-assignments-en-light.png) | [PNG](exports/student-assignments-am-dark.png) |
| Student · Exam countdown + results trend | `student.html` | [PNG](exports/student-exams-en-light.png) | [PNG](exports/student-exams-am-dark.png) |
| Student · Digital ID | `student.html` | [PNG](exports/student-id-en-light.png) | [PNG](exports/student-id-am-dark.png) |
| Student · Speak up (anonymous) | `student.html` | [PNG](exports/student-speakup-en-light.png) | [PNG](exports/student-speakup-am-dark.png) |
| Student · Today | `student.html` | [PNG](exports/student-today-en-light.png) | [PNG](exports/student-today-am-dark.png) |
| Student · Wallet + menu | `student.html` | [PNG](exports/student-wallet-en-light.png) | [PNG](exports/student-wallet-am-dark.png) |
| Teacher · Take attendance | `teacher.html` | [PNG](exports/teacher-attendance-en-light.png) | [PNG](exports/teacher-attendance-am-dark.png) |
| Teacher · Gradebook entry | `teacher.html` | [PNG](exports/teacher-gradebook-en-light.png) | [PNG](exports/teacher-gradebook-am-dark.png) |
| Teacher · Home (next class + later today) | `teacher.html` | [PNG](exports/teacher-home-en-light.png) | [PNG](exports/teacher-home-am-dark.png) |
| Teacher · Create homework | `teacher.html` | [PNG](exports/teacher-homework-en-light.png) | [PNG](exports/teacher-homework-am-dark.png) |
| Teacher · Class message templates | `teacher.html` | [PNG](exports/teacher-messages-en-light.png) | [PNG](exports/teacher-messages-am-dark.png) |
| Teacher · Scan a student card | `teacher.html` | [PNG](exports/teacher-scan-en-light.png) | [PNG](exports/teacher-scan-am-dark.png) |

Total: **60 frames** (30 screens × 2 language/theme variants).

## Files

- `design.css` — the token layer (light + dark) used by every frame.
- `render.js` — swaps the language (`data-en` / `data-am`) and the theme.
- `director.html`, `teacher.html`, `student.html`, `parent.html`, `shared.html` — the frames.
- `exports/` — the PNG exports referenced above.
