import { useCallback, useRef } from "react"
import { ActivityIndicator, Modal, StyleSheet, Text, View } from "react-native"
import { CameraView, useCameraPermissions } from "expo-camera"
import { useI18n } from "../i18n"
import { useTheme } from "../theme/theme"
import { radius as radiusTokens, space, type as typeScale } from "../theme/tokens"
import { Icon } from "./ui/icon"
import { PrimaryButton, SecondaryButton } from "./ui/button"
import { TapPressable } from "./ui/pressable"

interface SchoolQrScannerProps {
  /** Message from the last rejected scan (invalid QR); the camera stays open. */
  error?: string
  onScanned: (data: string) => void
  onClose: () => void
}

/**
 * Full-screen camera sheet for scanning a school QR code. The camera is only
 * requested while this sheet is open; nothing is recorded or uploaded — the
 * decoded string goes back to the parent, which validates it with
 * `parseSchoolQrPayload` and resolves the school through the normal flow.
 */
export function SchoolQrScanner({ error, onScanned, onClose }: SchoolQrScannerProps) {
  const { t } = useI18n()
  const theme = useTheme()
  const [permission, requestPermission] = useCameraPermissions()
  const lastScan = useRef<{ data: string; at: number } | null>(null)

  const handleBarcode = useCallback(
    ({ data }: { data: string }) => {
      if (!data) return
      const now = Date.now()
      // Ignore the same code re-read while the camera keeps pointing at it.
      if (lastScan.current && lastScan.current.data === data && now - lastScan.current.at < 2000) return
      lastScan.current = { data, at: now }
      onScanned(data)
    },
    [onScanned],
  )

  return (
    <Modal visible animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <View style={[styles.container, { backgroundColor: theme.canvas }]}>
        <View style={[styles.header, { borderBottomColor: theme.divider }]}>
          <Text accessibilityRole="header" style={[styles.title, { color: theme.text }]}>
            {t("scanSchoolQrTitle")}
          </Text>
          <TapPressable label={t("close")} onPress={onClose} style={styles.closeButton}>
            <Icon name="close" color={theme.text} />
          </TapPressable>
        </View>

        {!permission ? (
          <View style={styles.centered}>
            <ActivityIndicator
              color={theme.accent}
              accessibilityRole="progressbar"
              accessibilityLabel={t("loading")}
            />
          </View>
        ) : !permission.granted ? (
          <View style={styles.centered}>
            <Text style={[styles.message, { color: theme.text }]}>{t("scanSchoolQrDenied")}</Text>
            {permission.canAskAgain ? (
              <PrimaryButton
                label={t("scanSchoolQrAllow")}
                onPress={() => {
                  void requestPermission()
                }}
                style={styles.action}
              />
            ) : null}
            <SecondaryButton label={t("close")} onPress={onClose} style={styles.action} />
          </View>
        ) : (
          <View style={styles.flex}>
            <View style={styles.flex}>
              <CameraView
                style={styles.flex}
                facing="back"
                onBarcodeScanned={handleBarcode}
                barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
              />
              <View style={[styles.frame, { borderColor: theme.accent }]} pointerEvents="none" />
            </View>
            <View style={[styles.footer, { borderTopColor: theme.divider }]}>
              <Text style={[styles.hint, { color: theme.textMuted }]}>{t("scanSchoolQrHint")}</Text>
              {error ? (
                <Text role="alert" accessibilityLiveRegion="assertive" style={[styles.error, { color: theme.danger }]}>
                  {error}
                </Text>
              ) : null}
            </View>
          </View>
        )}
      </View>
    </Modal>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  flex: { flex: 1 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: space.sm,
    paddingHorizontal: space.xl,
    paddingVertical: space.lg,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  title: { ...typeScale.heading, flex: 1 },
  closeButton: {
    width: 48,
    height: 48,
    alignItems: "center",
    justifyContent: "center",
  },
  centered: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: space.md,
    paddingHorizontal: space.xxl,
  },
  message: { ...typeScale.body, textAlign: "center" },
  action: { alignSelf: "stretch" },
  frame: {
    position: "absolute",
    alignSelf: "center",
    top: "26%",
    width: 240,
    height: 240,
    borderWidth: 2,
    borderRadius: radiusTokens.xl,
  },
  footer: {
    gap: space.xs,
    paddingHorizontal: space.xl,
    paddingVertical: space.lg,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  hint: { ...typeScale.body, textAlign: "center" },
  error: { ...typeScale.label, textAlign: "center" },
})
