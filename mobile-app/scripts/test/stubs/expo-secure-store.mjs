// In-memory `expo-secure-store` stub for the unit suite.
//
// The real module encrypts into the iOS keychain / Android keystore. Tests only
// need the same read/write/delete semantics so `kv.ts` and everything layered on
// it (storage, api, queue) can be exercised without a device.
//
// Tests must be able to start from a clean store without importing this file
// (a `.mjs` import from a `.ts` test has no types). The reset handle is therefore
// published on globalThis, and is a no-op in suites that never load this module.
const store = new Map();

export async function getItemAsync(key) {
  return store.has(key) ? store.get(key) : null;
}

export async function setItemAsync(key, value) {
  store.set(key, String(value));
}

export async function deleteItemAsync(key) {
  store.delete(key);
}

export async function isAvailableAsync() {
  return true;
}

globalThis.__zenovaSecureStoreReset = () => {
  store.clear();
};

globalThis.__zenovaSecureStoreKeys = () => [...store.keys()];

export default { getItemAsync, setItemAsync, deleteItemAsync, isAvailableAsync };
