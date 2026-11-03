// In-memory `expo-font` stub for the unit suite.
//
// `useAppFonts` calls the real `useFonts` (which loads bundled TTFs through the
// native font loader). Tests only need the same `[loaded, error]` contract, with
// the load outcome controllable per test — published on globalThis following the
// same pattern as the SecureStore reset handle, so a `.ts` test never has to
// import a `.mjs` stub directly.
const controls = (globalThis.__zenovaExpoFontTest ??= { loaded: true, error: null });

export function useFonts(_map) {
  const current = globalThis.__zenovaExpoFontTest;
  return [current.loaded, current.error];
}

export default { useFonts };
