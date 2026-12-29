# Skills exam — UI_RULES.md applied to the CURRENT first screen

Subject: `mobile-app/src/screens/SchoolSelectScreen.tsx` at base `ba462ec` (374 lines).
Mode: dark first, Expo web readings. Consistent with PART 2 §1; `+` marks new findings.

| Rule | Verdict | Evidence in the current screen |
|---|---|---|
| V1 | FAIL | Four competing paths on one screen: School ID + Resolve, search, manual URL + Continue, local address input. No single primary action. |
| V2 | FAIL | No headline/welcome; title is a small 28pt "ZENOVA" + tagline; everything sits in one card. |
| V3 | FAIL | Plain text title, no brand mark, no reference layout; ~25% of the screen empty above the card. |
| V4 | PASS | No emoji, no gradient, no nested cards. |
| V5 | FAIL | "ZENOVA" is only plain text; no logo mark + wordmark. |
| V6 | FAIL | Nothing anchored at the bottom; footer actions float after content, empty space below. |
| S1 | PASS | Uses `space` tokens. |
| S2 | PASS | Uses `type` scale (`typeScale.*`). |
| S3 | FAIL | Inputs are `paddingVertical: space.md` (~44pt), not 56pt; button height ~46pt. |
| S4 | FAIL | No max-width container for tablet; card stretches full width. |
| S5 | PASS | No obvious clipping at normal size (Ethiopic not offered on this screen). |
| C1 | PASS | No raw hex in the screen (audit clean). |
| C2 | PASS | Palette roles are contrast-checked. |
| C3 | FAIL | Disabled button uses `opacity: 0.5` on the dark fill with dark-mode accent text → far below 4.5:1; partial opacity also hits the label. |
| C4 | FAIL | Placeholder uses `colors.textSecondary` from legacy `colors` (not role `placeholder`), too dim in dark mode. |
| C5 | PASS | Status colours not misused. |
| T1 | FAIL | "Advanced settings" and "ZENOVA Staff" are `paddingVertical: space.md` text links (≈36–40pt tall) — under 44pt. |
| T2 | PARTIAL | Buttons dim on press; links have no visible pressed feedback. |
| T3 | FAIL | Nothing bottom-anchored; primary action sits mid-screen after two inputs. |
| T4 | FAIL | No language switch on this screen at all. |
| K1 | PARTIAL | `autoCapitalize="none"`, `keyboardType="url"` set for some; `returnKeyType="next"` on the last field of the card + `submitBehavior="submit"` (no next field). |
| K2 | PARTIAL | `KeyboardAvoidingView` present, but the FlatList header holds the inputs so the scroll position does not guarantee the button stays visible. |
| K3 | PASS | Error shown under the ID input, input preserved. |
| K4 | FAIL | `FlatList` has no `keyboardShouldPersistTaps` — first tap on a button only dismisses the keyboard. |
| K5 | PASS | `accessibilityLabel` present on inputs. |
| M1 | PASS | No animation in the screen. |
| M2/M3/M4 | N/A | No motion here. |
| L1 | PASS | Results use `FlatList`. |
| L2 | PASS | — |
| L3 | FAIL | Partner strip not offered on this screen (it exists only on LoginScreen as a JS-driven marquee — `PartnerTicker`). |
| N1 | FAIL | No language switch on the first screen. |
| N2 | FAIL | "Local server address (optional)" is on the main path; "Control Center URL" is in Advanced, but the local address is not. |
| N3 | PASS | Existing handlers kept. |
| N4 | N/A | No sheet today. |
| A1 | PASS | `TapPressable` supplies role/label/state; FlatList rows labelled. |
| A2 | PASS | — |
| A3 | PARTIAL | No `maxFontSizeMultiplier`; links can clip at large scale; no test at 1.3. |
| A4 | PARTIAL | `role="alert"` on error; no `accessibilityRole="header"` on "School ID"/"Find your school" headings (plain Text). |
| A5 | FAIL | Partner disclosure absent (strip not rendered here). |
| E1 | PASS | Spinner with label while searching. |
| E2 | PASS | "No schools found" hint exists. |
| E3 | PASS | Resolve errors mapped (network/config/not found/locked). |
| E4 | N/A | No cached content on this screen. |
| E5 | PASS | `schoolLockMessage` shown on locked resolve. |
| W1 | FAIL | Jargon: "Resolve school", "Local server address", "Advanced settings", "Find your school" label above a search box; `orEnterManually` divider. |
| W2 | PARTIAL | Strings go through `t()`; only `en`/`am` exist (no `om`). |
| W3 | PASS | Copy has no "..." issues on this screen. |
| Q1–Q5 | FAIL | No render tests exist for `SchoolSelectScreen` (only `App`-level/service tests); no screenshots. |

## Summary of what the redesign must fix on this screen
1. Single primary path: School code (56pt) → **Continue**; **Scan QR code** as the full-width secondary action; search collapsed under "Search by school name ›".
2. Readable disabled state (solid muted surface + readable text) and readable placeholders (role `placeholder`).
3. Language segmented control (አማ | EN | OM) top-right, persisted, present on every pre-login screen.
4. Hide technical fields (local server address, manual school address, Control Center URL) inside the "Advanced settings" bottom sheet.
5. 48pt footer actions with icon + text; partner strip pinned at the bottom above safe area; hidden while the keyboard is open.
6. Brand mark + wordmark; "Find your school" headline + helper line.
7. QR scanning reachable from the first screen (reuse existing QR payload/resolve code; add school-QR payload type if needed).
8. New findings: no `keyboardShouldPersistTaps`, input heights under 56pt, missing header roles, no tablet max-width, no `om` strings.
