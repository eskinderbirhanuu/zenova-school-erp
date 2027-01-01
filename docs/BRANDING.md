# ZENOVA Brand & Logo

The official ZENOVA logo is the **ram-head mark** (navy / white ram head inside a gold orbited horn arc) with the "Zenova" wordmark. This replaced the old placeholder "Z + star" artwork everywhere in the product.

## Colours

| Role | Hex |
|------|-----|
| Brand navy (primary) | `#0B1F4D` |
| Brand gold (accent) | `#F2B705` |
| On dark surfaces | `#FFFFFF` |

## Source kit

The complete logo kit (extracted from `Zenova_logo_kit.zip`) is kept in [`docs/branding/kit/`](branding/kit/) so future changes can be re-derived from the original files:

- `logo_transparent/` — square mark, transparent background: `light_*` (navy + gold, for light backgrounds) and `dark_*` (white + gold, for dark backgrounds), 512 / 1024 / 2048 px.
- `web/` — favicons (16–512 + `.ico`), `apple_touch_180`, `maskable_512`, and header lockups `header_light_*` / `header_dark_*` (400×100, 800×200, 1600×400).
- `android/` — launcher icons, `adaptive_foreground_432`, `adaptive_background_432`, `playstore_512`.
- `ios/` — app icons 40–180 px and `appstore_1024`.
- `splash/` — phone (1290×2796) and tablet (2048×2732) splash screens.
- `social/` — cover, link preview, post, profile and story artwork.

## What is used where

| Repo file | Kit source | Used by |
|-----------|-----------|---------|
| `frontend/public/assets/branding/zenova-logo.png` | `web/header_light_800x200.png` | `Logo` component on light backgrounds (lockup, 4:1) |
| `frontend/public/assets/branding/zenova-logo-dark.png` | `web/header_dark_800x200.png` | `Logo` component on dark backgrounds (lockup, 4:1) |
| `frontend/public/assets/branding/zenova-mark.png` | `logo_transparent/light_512.png` | Square mark on light surfaces (sidebar, avatars) |
| `frontend/public/assets/branding/zenova-mark-dark.png` | `logo_transparent/dark_512.png` | Square mark on dark surfaces (navy chips, dark sidebars) |
| `frontend/public/favicon.ico`, `frontend/src/app/favicon.ico` | `web/favicon.ico` | Browser tab icon |
| `frontend/public/favicon-{16,32,48,192}x*.png`, `icon-512.png` | `web/favicon_*` | Metadata icons / PWA manifest |
| `frontend/public/apple-touch-icon.png` | `web/apple_touch_180.png` | iOS home-screen icon |
| `frontend/public/icons/maskable-512.png` | `web/maskable_512.png` | PWA maskable icon |
| `control-center/frontend/public/assets/branding/*` | same as frontend | Control Center sidebar + login screens |
| `control-center/frontend/public/favicon.ico`, `src/app/favicon.ico` | `web/favicon.ico` | Control Center tab icon |
| `mobile-app/assets/icon.png` | `ios/appstore_1024.png` | Expo app icon |
| `mobile-app/assets/android-icon-foreground.png` | `android/adaptive_foreground_432.png` | Android adaptive icon foreground |
| `mobile-app/assets/android-icon-background.png` | `android/adaptive_background_432.png` | Android adaptive icon background |
| `mobile-app/assets/android-icon-monochrome.png` | derived from `adaptive_foreground_432.png` (white, alpha preserved) | Android themed icon |
| `mobile-app/assets/favicon.png` | `web/favicon_48.png` | Expo web favicon |
| `mobile-app/assets/splash-icon.png` | `logo_transparent/light_1024.png` | Expo splash icon |
| `zenova-docs/site/assets/images/favicon.png` | `web/favicon_48.png` | Docs site favicon |

`frontend/src/components/branding/Logo.tsx` is the single component to use for ZENOVA branding in the web app (`variant`: `full` / `compact` / `wordmark` lockup, `mark` square; `dark` switches to the white-on-transparent artwork).

## Rules

- Use the **light** artwork (navy + gold) on white/light surfaces and the **dark** artwork (white + gold) on navy/dark surfaces. Do not place the light mark on a dark background or vice versa.
- Keep the aspect ratio: the lockup is 4:1 (`header_*`), the mark is 1:1. Never stretch, crop the horn, or recolor it.
- Do not recreate or reuse the old "Z + star" / "Z letterform" SVGs, the shield icon, or a "Z" letter tile as a logo. Those were placeholders and were removed.
- The docs favicon is a copy of the kit file — if the mark changes, update the kit in `docs/branding/kit/` first, then re-copy the mapped files.
