import { Platform } from "react-native"
import * as SecureStore from "expo-secure-store"

const webValues = new Map<string, string>()

/**
 * Web builds persist app state (school URL, branding, cache, session marker)
 * in localStorage so a page reload keeps the user signed in. Real session
 * tokens never reach web storage — they live in HttpOnly cookies.
 * Falls back to the in-memory map where localStorage is unavailable.
 */
function webStorage(): Storage | null {
  try {
    if (typeof localStorage !== "undefined") return localStorage
  } catch {
    // Storage can be blocked (private mode, sandboxed iframe).
  }
  return null
}

export async function kvGet(key: string): Promise<string | null> {
  if (Platform.OS === "web") {
    const store = webStorage()
    return store ? store.getItem(key) : webValues.get(key) ?? null
  }
  return SecureStore.getItemAsync(key)
}

export async function kvSet(key: string, value: string): Promise<void> {
  if (Platform.OS === "web") {
    const store = webStorage()
    if (store) store.setItem(key, String(value))
    else webValues.set(key, value)
    return
  }
  await SecureStore.setItemAsync(key, value)
}

export async function kvDelete(key: string): Promise<void> {
  if (Platform.OS === "web") {
    const store = webStorage()
    if (store) store.removeItem(key)
    else webValues.delete(key)
    return
  }
  await SecureStore.deleteItemAsync(key)
}
