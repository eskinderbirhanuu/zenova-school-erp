import { Platform, StyleSheet, Text, View } from "react-native"
import { radius, space, type as typeScale } from "../theme/tokens"
import { useTheme } from "../theme/theme"

/**
 * Fixed-size single-use backup-code grid.
 *
 * Deliberately NOT virtualised: the backend always issues exactly 10 codes,
 * so this is a bounded display grid (a FlatList nested inside the MFA form's
 * ScrollView would buy nothing and degrade keyboard scroll behaviour).
 */
export function BackupCodesGrid({ codes }: { codes: string[] }) {
  const ui = useTheme()
  return (
    <View style={styles.codesGrid}>
      {codes.map((c) => (
        <Text
          key={c}
          selectable
          style={[styles.backupCode, { color: ui.text, backgroundColor: ui.sunken, borderColor: ui.border }]}
        >
          {c}
        </Text>
      ))}
    </View>
  )
}

const styles = StyleSheet.create({
  codesGrid: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: space.sm, marginBottom: space.xs },
  backupCode: {
    fontFamily: Platform.select({ ios: "Menlo", android: "monospace", default: "monospace" }),
    ...typeScale.caption,
    fontWeight: "700",
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.sm,
    paddingVertical: space.sm,
    paddingHorizontal: space.md,
  },
})
