// In-memory `expo` root stub for the unit suite.
//
// `push.ts` checks `isRunningInExpoGo()` so a Debug build in Expo Go (which
// cannot receive FCM push) stays quiet. Tests control the value through the
// globalThis handle (same pattern as the SecureStore reset).
(globalThis.__zenovaExpoTest ??= { isExpoGo: false });

export function isRunningInExpoGo() {
  return globalThis.__zenovaExpoTest.isExpoGo;
}

export default { isRunningInExpoGo };
