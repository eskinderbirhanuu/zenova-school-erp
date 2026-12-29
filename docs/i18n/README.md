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
  themselves, so the number is the untranslated UI budget. It also skips things
  that are never copy: TypeScript type fragments, e-mail placeholders, serial
  examples (`SCH-0001`, `ZNV-XXXX`), brand/tech tokens (`ZENOVA`, `MIFARE`,
  `DESFire`, `Chapa`), timezone ids and endpoint hints.
- `node scripts/i18n_review_export.mjs` regenerates `REVIEW_AM.csv` and
  `REVIEW_OM.csv` from every `en/am/om` copy block: 3740 Amharic rows and 3736
  Afaan Oromoo rows, each with the file and key so a reviewer can open the same
  screen. A native speaker reads those rows before release; the wording is
  machine-written and not yet approved.
- `GLOSSARY.md` holds the agreed terms; use it so the same word is used in both
  apps.

## Where the work stands

Every screen in the three apps carries `en`, `am` and `om` copy. The budget
after the last pass: school frontend **12**, Control Center **0**, mobile app
**0**. The 12 left are placeholder examples (`Abebe`, `Kebede`, `Girma`,
`TEACHER, PARENT, STUDENT`), the option names `English/Spanish/French/German`
and one regex artefact — no sentence is left in English.

- School frontend: every page and shared component (`registrar/students/new`
  and `[id]/edit` are good examples of the pattern).
- Control Center: every page and component, plus `/team/<team>` and
  `/team/staff`.
- Mobile app: `mobile-app/src/i18n/index.tsx` holds the three dictionaries
  (263 keys each); the language cycles en → am → om on the login screen and can
  be set on the security screen.
