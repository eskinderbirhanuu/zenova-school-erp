import { Platform } from "react-native"
import * as SecureStore from "expo-secure-store"

const webValues = new Map<string, string>()

export async function kvGet(key: string): Promise<string | null> {
  if (Platform.OS === "web") return webValues.get(key) ?? null
  return SecureStore.getItemAsync(key)
}

export async function kvSet(key: string, value: string): Promise<void> {
  if (Platform.OS === "web") {
    webValues.set(key, value)
    return
  }
  await SecureStore.setItemAsync(key, value)
}

export async function kvDelete(key: string): Promise<void> {
  if (Platform.OS === "web") {
    webValues.delete(key)
    return
  }
  await SecureStore.deleteItemAsync(key)
}
