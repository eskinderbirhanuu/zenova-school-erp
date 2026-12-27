# CAPY DECISIONS

1. Login restore = the 3fb6063 file, not a redesign. The only additions are the i18n lookups (same strings in English, so the visual result is unchanged) and the corner LanguageSwitch, which the task explicitly asks for.
2. The language control is the existing LanguageSwitch component (en/am today). Adding Afaan Oromoo belongs to Task 3, where the locale list is extended in one place.
3. The error box keeps role="alert" (accessibility) and the two fields keep id + htmlFor so the accessibility tests still pass.
