import { useCallback, useRef, useState } from "react"
import { ActivityIndicator, Modal, StyleSheet, Text, View } from "react-native"
import { CameraView, useCameraPermissions } from "expo-camera"
import { useI18n } from "../i18n"
import { useTheme } from "../theme/theme"
import { control, radius as radiusTokens, space, type as typeScale } from "../theme/tokens"
import { Icon } from "./ui/icon"
import { IconButton } from "./ui/icon-button"
import { PrimaryButton, SecondaryButton } from "./ui/button"
import { TapPressable } from "./ui/pressable"

interface SchoolQrScannerProps {
  /** Message from the last rejected scan (invalid QR); the camera stays open. */
  error?: string
  onScanned: (data: string) => void
  onClose: () => void
}

/**
 * Full-screen camera sheet for scanning a school QR code (UX Pilot "Scan
 * School QR"): a close control, the title, a rounded viewfinder with accent
 * corners, the hint under it, then the flashlight and "Enter code instead"
 * actions. The camera is only requested while this sheet is open; nothing is
 * recorded or uploaded — the decoded string goes back to the parent, which
 * validates it with `parseSchoolQrPayload` and resolves the school through the
 * normal flow.
 */
export function SchoolQrScanner({ error, onScanned, onClose }: SchoolQrScannerProps) {
  const { t } = useI18n()
  const theme = useTheme()
  const [permission, requestPermission] = useCameraPermissions()
  const [torch, setTorch] = useState(false)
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
        <View style={styles.frame}>
          <TapPressable label={t("close")} onPress={onClose} style={styles.closeButton}>
            <Icon name="close" color={theme.text} />
          </TapPressable>
          <Text accessibilityRole="header" style={[styles.title, { color: theme.text }]}>
            {t("scanSchoolQrTitle")}
          </Text>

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
              <View style={[styles.viewfinder, { borderColor: theme.border }]}>
                <CameraView
                  style={styles.flex}
                  facing="back"
                  onBarcodeScanned={handleBarcode}
                  barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
                  enableTorch={torch}
                />
                <View style={styles.corners} pointerEvents="none">
                  <View style={[styles.corner, styles.cornerTopLeft, { borderColor: theme.accent }]} />
                  <View style={[styles.corner, styles.cornerTopRight, { borderColor: theme.accent }]} />
                  <View style={[styles.corner, styles.cornerBottomLeft, { borderColor: theme.accent }]} />
                  <View style={[styles.corner, styles.cornerBottomRight, { borderColor: theme.accent }]} />
                </View>
              </View>

              <Text style={[styles.hint, { color: theme.text }]}>{t("scanSchoolQrHint")}</Text>
              {error ? (
                <Text role="alert" accessibilityLiveRegion="assertive" style={[styles.error, { color: theme.danger }]}>
                  {error}
                </Text>
              ) : null}

              <View style={styles.actions}>
                <IconButton
                  icon="flash"
                  label={t("scanSchoolQrTorch")}
                  onPress={() => setTorch((on) => !on)}
                />
                <SecondaryButton
                  label={t("enterCodeInstead")}
                  onPress={onClose}
                  style={styles.enterButton}
                />
              </View>
            </View>
          )}
        </View>
      </View>
    </Modal>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  frame: { flex: 1, width: "100%", maxWidth: control.maxContentWidth, alignSelf: "center" },
  flex: { flex: 1 },
  closeButton: {
    width: control.iconButton,
    height: control.iconButton,
    justifyContent: "center",
    marginLeft: space.lg,
    marginTop: space.lg,
  },
  title: {
    ...typeScale.display,
    fontWeight: "800",
    paddingHorizontal: space.xxl,
    paddingTop: space.sm,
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
  viewfinder: {
    flex: 1,
    marginHorizontal: space.xl,
    marginTop: space.xl,
    borderRadius: radiusTokens.hero,
    borderWidth: 1,
    overflow: "hidden",
  },
  corners: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0 },
  corner: {
    position: "absolute",
    width: 44,
    height: 44,
    borderWidth: 3,
  },
  cornerTopLeft: { top: space.lg, left: space.lg, borderRightWidth: 0, borderBottomWidth: 0, borderTopLeftRadius: 14 },
  cornerTopRight: { top: space.lg, right: space.lg, borderLeftWidth: 0, borderBottomWidth: 0, borderTopRightRadius: 14 },
  cornerBottomLeft: { bottom: space.lg, left: space.lg, borderRightWidth: 0, borderTopWidth: 0, borderBottomLeftRadius: 14 },
  cornerBottomRight: { bottom: space.lg, right: space.lg, borderLeftWidth: 0, borderTopWidth: 0, borderBottomRightRadius: 14 },
  hint: { ...typeScale.bodySm, textAlign: "center", paddingHorizontal: space.xxl, marginTop: space.lg },
  error: { ...typeScale.label, textAlign: "center", paddingHorizontal: space.xxl, marginTop: space.sm },
  actions: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
    paddingHorizontal: space.xl,
    paddingVertical: space.xl,
  },
  enterButton: { flex: 1 },
})
