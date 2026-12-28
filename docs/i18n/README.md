# Translation guide (አማርኛ / Afaan Oromoo)

Three languages are shipped: `en`, `am`, `om`. The helper is the same in the
school frontend (`frontend/src/lib/i18n.ts`) and the Control Center
(`control-center/frontend/src/lib/i18n.ts`):

```tsx
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: { title: "Schools" },
  am: { title: "ትምህርት ቤቶች" },
  om: { title: "Manneen Barnootaa" },
}

export function Page() {
  const [lang] = useLang()
  const t = pick(COPY, lang)   // falls back to `en` when a key is missing
  return <h1>{t.title}</h1>
}
```

Rules:

- Every locale object carries the same keys. `pick` falls back to English, so a
  missing key is visible in the audit, never a blank screen.
- The language is stored on the device (`zenova-lang` for the school app,
  `zenova-cc-lang` for the Control Center) and survives a reload.
- Translate labels and messages; do not translate data, routes, licence keys or
  technical identifiers (`cc_token`, `NEXT_PUBLIC_API_URL`).
- Placeholders in the English string use `{name}` and are filled with
  `.replace("{name}", value)` — the wording may move them around in Amharic.

## Where the work stands

- `node scripts/i18n_audit.mjs` regenerates `AUDIT.md` (totals) and `WORKLIST.md`
  (every file, most strings first). The audit skips the locale dictionaries
  themselves, so the number is the untranslated UI budget.
- `GLOSSARY.md` holds the agreed terms; use it so the same word is used in both
  apps.
- `REVIEW_AM.csv` and `REVIEW_OM.csv` list the copy already translated. A native
  speaker approves those rows before release; add new rows as copy is added.
- Control Center: login, sidebar, header, dashboard, schools, licenses,
  settings, monitoring, updates, the detail pages and the team pages are
  translated. School frontend: login, 404 and offline are translated; the rest
  is in `WORKLIST.md`.
