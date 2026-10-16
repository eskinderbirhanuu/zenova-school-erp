import { Platform, StyleSheet, Text, View } from "react-native"
import { colors } from "../theme/colors"
import { type as typeScale, space, radius } from "../theme/tokens"
import { createThemedStyles } from "../theme/theme"

/**
 * Fixed-size single-use backup-code grid.
 *
 * Deliberately NOT virtualised: the backend always issues exactly 10 codes,
 * so this is a bounded display grid (a FlatList nested inside the MFA form's
 * ScrollView would buy nothing and degrade keyboard scroll behaviour).
 */
export function BackupCodesGrid({ codes }: { codes: string[] }) {
  return (
    <View style={styles.codesGrid}>
      {codes.map((c) => (
        <Text key={c} selectable style={styles.backupCode}>
          {c}
        </Text>
      ))}
    </View>
  )
}

const styles = createThemedStyles({
  codesGrid: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: space.sm, marginBottom: space.xs },
  backupCode: {
    fontFamily: Platform.select({ ios: "Menlo", android: "monospace", default: "monospace" }),
    ...typeScale.caption,
    fontWeight: "700",
    color: colors.textPrimary,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.sm,
    paddingVertical: space.sm,
    paddingHorizontal: space.md + 2,
  },
})
