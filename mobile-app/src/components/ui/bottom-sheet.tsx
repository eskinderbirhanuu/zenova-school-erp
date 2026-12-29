import type { ReactNode } from "react"
import { Modal, StyleSheet, Text, View } from "react-native"
import { control, radius as radiusTokens, space, type as typeScale } from "../../theme/tokens"
import { useTheme } from "../../theme/theme"
import { Icon } from "./icon"
import { TapPressable } from "./pressable"

interface BottomSheetProps {
  visible: boolean
  title: string
  /** Accessible label for the backdrop and the close button. */
  closeLabel: string
  onClose: () => void
  children: ReactNode
  footer?: ReactNode
  testID?: string
}

/**
 * Bottom sheet over the current screen (no navigation stack in this app).
 * Sits above the screen content inside the screen's root View: scrim backdrop
 * (tap to close), grab handle, titled header with a 48-pt close target, and the
 * content/footer. Content is capped at 480 pt and centred on tablets.
 */
export function BottomSheet({ visible, title, closeLabel, onClose, children, footer, testID }: BottomSheetProps) {
  const theme = useTheme()
  if (!visible) return null

  return (
    <Modal visible transparent animationType="none" onRequestClose={onClose} statusBarTranslucent>
      <View style={styles.overlay} testID={testID}>
        <TapPressable
          label={closeLabel}
          onPress={onClose}
          style={[styles.backdrop, { backgroundColor: theme.scrim }]}
        />
        <View
          accessibilityViewIsModal
          onAccessibilityEscape={onClose}
          style={[styles.sheet, { backgroundColor: theme.elevated, borderColor: theme.border }]}
        >
          <View style={styles.handleRow}>
            <View style={[styles.handle, { backgroundColor: theme.borderStrong }]} />
          </View>
          <View style={styles.headerRow}>
            <Text accessibilityRole="header" style={[styles.title, { color: theme.text }]}>
              {title}
            </Text>
            <TapPressable label={closeLabel} onPress={onClose} style={styles.closeButton}>
              <Icon name="close" color={theme.textMuted} />
            </TapPressable>
          </View>
          <View style={styles.body}>{children}</View>
          {footer ? <View style={styles.footer}>{footer}</View> : null}
        </View>
      </View>
    </Modal>
  )
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: "flex-end",
    alignItems: "center",
  },
  backdrop: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  sheet: {
    width: "100%",
    maxWidth: control.maxContentWidth,
    borderTopLeftRadius: radiusTokens.xl,
    borderTopRightRadius: radiusTokens.xl,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: space.xl,
    paddingTop: space.sm,
    paddingBottom: space.xxl,
  },
  handleRow: { alignItems: "center", paddingVertical: space.sm },
  handle: { width: 40, height: 4, borderRadius: radiusTokens.pill },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: space.sm,
  },
  title: { ...typeScale.heading, flex: 1 },
  closeButton: {
    minWidth: control.targetComfortable,
    minHeight: control.targetComfortable,
    alignItems: "center",
    justifyContent: "center",
  },
  body: { gap: space.md, paddingTop: space.sm },
  footer: { gap: space.sm, paddingTop: space.lg },
})
