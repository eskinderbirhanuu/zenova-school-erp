import { useFonts } from "expo-font"

import { setEthiopicFontsReady } from "./theme"

/**
 * Load the bundled Ethiopic family once for the app's lifetime.
 *
 * Returns whether the fonts are ready. Until then the app renders with the
 * platform font rather than an unresolved family name, so an unavailable font
 * degrades instead of breaking layout. A load failure is not fatal: Amharic then
 * falls back to the device font (which carries Ge'ez on Android).
 */
export function useAppFonts(): boolean {
  const [loaded, error] = useFonts({
    NotoSansEthiopic_400Regular: require("../../assets/fonts/NotoSansEthiopic-Regular.ttf"),
    NotoSansEthiopic_600SemiBold: require("../../assets/fonts/NotoSansEthiopic-SemiBold.ttf"),
    NotoSansEthiopic_700Bold: require("../../assets/fonts/NotoSansEthiopic-Bold.ttf"),
  })

  const ready = loaded && !error
  // Resolved during render (before children render) so a stylesheet read in the
  // same pass already sees the loaded family; the returned value is state, so
  // the caller re-renders the tree when loading finishes.
  setEthiopicFontsReady(ready)

  return ready
}
