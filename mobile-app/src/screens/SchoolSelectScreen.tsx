import { useCallback, useEffect, useRef, useState } from "react"
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  Text,
  View,
} from "react-native"
import { searchSchools } from "../services/schools"
import { resolveSchool, type ResolvedSchool } from "../services/resolve"
import { isSchoolLocked, schoolLockMessage } from "../services/schoolLock"
import type { School } from "../services/schools"
import { setStoredLocalUrl, getStoredControlCenterUrl, setStoredControlCenterUrl } from "../services/storage"
import { controlCenterUrl, setControlCenterUrlOverride, isControlCenterConfigured } from "../config/app"
import type { Partner } from "../config/partners"
import { canShowPartnerStrip, fetchPartnerFeedData } from "../services/partners"
import { parseSchoolQrPayload } from "../services/qrPayload"
import { useI18n } from "../i18n"
import { useTheme } from "../theme/theme"
import { control, space, type as typeScale } from "../theme/tokens"
import { TapPressable } from "../components/ui/pressable"
import { Card } from "../components/ui/card"
import { TextField } from "../components/ui/text-field"
import { PrimaryButton, SecondaryButton } from "../components/ui/button"
import { LanguageSwitch } from "../components/ui/language-switch"
import { ListRow } from "../components/ui/list-row"
import { Badge } from "../components/ui/badge"
import { BottomSheet } from "../components/ui/bottom-sheet"
import { Icon } from "../components/ui/icon"
import { AnnouncementBar } from "../components/AnnouncementBar"
import { PartnerStrip } from "../components/PartnerTicker"
import { SchoolQrScanner } from "../components/school-qr-scanner"
import SchoolLockedScreen from "./SchoolLockedScreen"

interface SchoolSelectScreenProps {
  onSelect: (schoolUrl: string, schoolName: string) => void
  onSelectResolved: (school: ResolvedSchool) => void
  onStaffSignIn?: () => void
}

/**
 * First screen: one primary path (school code -> Continue) with QR scanning as
 * the full-width secondary action. Search is a collapsed row, and every
 * technical option (local server address, manual school address, Control
 * Center URL) lives in the "Advanced settings" bottom sheet. The partner strip
 * is pinned at the bottom, outside the scroll view.
 */
export default function SchoolSelectScreen({ onSelect, onSelectResolved, onStaffSignIn }: SchoolSelectScreenProps) {
  const { t } = useI18n()
  const theme = useTheme()
  const [query, setQuery] = useState("")
  const [results, setResults] = useState<School[]>([])
  const [manual, setManual] = useState("")
  const [schoolId, setSchoolId] = useState("")
  const [localAddress, setLocalAddress] = useState("")
  const [resolving, setResolving] = useState(false)
  const [resolveError, setResolveError] = useState("")
  const [loading, setLoading] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [lockedMessage, setLockedMessage] = useState<string | null>(null)
  const [locked, setLocked] = useState(false)
  const [sheetOpen, setSheetOpen] = useState(false)
  const [scannerOpen, setScannerOpen] = useState(false)
  const [scannerError, setScannerError] = useState("")
  const [ccInput, setCcInput] = useState("")
  const [ccSaved, setCcSaved] = useState(false)
  const [partners, setPartners] = useState<Partner[]>([])
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    ;(async () => {
      const storedCc = await getStoredControlCenterUrl()
      if (storedCc) setCcInput(storedCc)
    })()
  }, [])

  useEffect(() => {
    let cancelled = false
    fetchPartnerFeedData()
      .then((feed) => {
        if (!cancelled) setPartners(feed.partners)
      })
      .catch(() => {
        // The strip simply stays empty; the first screen never depends on it.
      })
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current)
    if (!query.trim()) {
      setResults([])
      return
    }
    setLoading(true)
    debounceRef.current = setTimeout(async () => {
      const schools = await searchSchools(query.trim())
      setResults(schools)
      setLoading(false)
    }, 400)
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current)
    }
  }, [query])

  const normalizedManual = manual.trim().replace(/^https?:\/\//i, "").replace(/\/+$/, "").toLowerCase()
  const manualReady = normalizedManual.includes(".")

  const handleManual = useCallback(() => {
    if (!manualReady) return
    setSheetOpen(false)
    onSelect(`https://${normalizedManual}`, normalizedManual)
  }, [manualReady, normalizedManual, onSelect])

  const handleSaveCcUrl = async () => {
    setCcSaved(false)
    setControlCenterUrlOverride(ccInput)
    await setStoredControlCenterUrl(ccInput)
    setCcSaved(true)
  }

  /** Resolve a school code through the existing resolution path. */
  const runResolve = useCallback(
    async (rawCode: string) => {
      const code = rawCode.trim()
      if (!code) return
      setResolving(true)
      setResolveError("")
      const result = await resolveSchool(code)
      setResolving(false)
      if (result.found && result.school) {
        // A suspended, revoked or expired licence means every call from this app
        // would fail; stop here with the operator's own reason instead of
        // pretending the school is reachable.
        if (isSchoolLocked(result.school)) {
          setLockedMessage(schoolLockMessage(result.school))
          setLocked(true)
          return
        }
        if (localAddress.trim()) {
          await setStoredLocalUrl(result.school.code, localAddress.trim())
        }
        onSelectResolved(result.school)
      } else if (result.kind === "network") {
        setResolveError(t("resolveError"))
      } else if (result.kind === "config") {
        setResolveError(t("resolveConfigError"))
      } else {
        setResolveError(t("schoolNotFound"))
      }
    },
    [localAddress, onSelectResolved, t],
  )

  const handleResolve = useCallback(() => {
    void runResolve(schoolId)
  }, [runResolve, schoolId])

  const handleSchoolQr = useCallback(
    (data: string) => {
      const parsed = parseSchoolQrPayload(data)
      if (parsed.kind === "invalid") {
        setScannerError(t("scanSchoolQrInvalid"))
        return
      }
      setScannerError("")
      setScannerOpen(false)
      if (parsed.kind === "address") {
        onSelect(parsed.url, parsed.url.replace(/^https?:\/\//i, ""))
        return
      }
      setSchoolId(parsed.code)
      void runResolve(parsed.code)
    },
    [onSelect, runResolve, t],
  )

  const stripVisible = canShowPartnerStrip({ screen: "school" })

  if (locked) {
    return (
      <SchoolLockedScreen
        message={lockedMessage}
        onRetry={() => {
          setLocked(false)
          void runResolve(schoolId)
        }}
        onChangeSchool={() => {
          setLocked(false)
          setResolveError("")
        }}
      />
    )
  }

  return (
    <View style={[styles.container, { backgroundColor: theme.canvas }]}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={styles.flex}>
        <View style={styles.content}>
          <View style={styles.topBar}>
            <View style={styles.brand}>
              <View style={[styles.mark, { backgroundColor: theme.accent }]}>
                <Text style={[styles.markText, { color: theme.accentText }]}>
                  {t("appName").slice(0, 1)}
                </Text>
              </View>
              <Text style={[styles.wordmark, { color: theme.text }]}>{t("appName")}</Text>
            </View>
            <LanguageSwitch />
          </View>

          <FlatList
            style={styles.flex}
            data={searchOpen ? results : []}
            keyExtractor={(item) => item.domain}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.scrollContent}
            renderItem={({ item }) => (
              <ListRow
                title={item.name}
                subtitle={item.domain}
                accessibilityLabel={`${t("useThisSchool")}: ${item.name}`}
                onPress={() => onSelect(`https://${item.domain}`, item.name)}
              />
            )}
            ListHeaderComponent={
              <View style={styles.headerBlock}>
                <Text accessibilityRole="header" style={[styles.headline, { color: theme.text }]}>
                  {t("findSchool")}
                </Text>
                <Text style={[styles.helper, { color: theme.textMuted }]}>{t("findSchoolHelper")}</Text>

                <Card style={styles.card}>
              <TextField
                label={t("schoolCode")}
                value={schoolId}
                onChangeText={(value) => {
                  setSchoolId(value)
                  if (resolveError) setResolveError("")
                }}
                placeholder={t("schoolCodePlaceholder")}
                autoCorrect={false}
                autoCapitalize="none"
                autoComplete="off"
                returnKeyType="go"
                onSubmitEditing={handleResolve}
                error={resolveError || undefined}
              />
              <PrimaryButton
                label={resolving ? t("resolving") : t("continue")}
                onPress={handleResolve}
                disabled={!schoolId.trim()}
                loading={resolving}
                style={styles.primaryAction}
              />
              <SecondaryButton
                label={t("scanSchoolQr")}
                onPress={() => {
                  setScannerError("")
                  setScannerOpen(true)
                }}
                icon={<Icon name="camera" size={18} color={theme.text} />}
                style={styles.secondaryAction}
              />

              <View style={[styles.searchDivider, { borderTopColor: theme.border }]}>
                <TapPressable
                  label={t("searchByName")}
                  role="tab"
                  selected={searchOpen}
                  onPress={() => setSearchOpen((open) => !open)}
                  style={styles.searchToggle}
                >
                  <View style={styles.searchToggleInner}>
                    <Icon name="search" size={18} color={theme.textMuted} />
                    <Text style={[styles.searchToggleText, { color: theme.text }]}>
                      {t("searchByName")} ›
                    </Text>
                  </View>
                </TapPressable>
              </View>

              {searchOpen ? (
                <View style={styles.searchArea}>
                  <TextField
                    label={t("searchPlaceholder")}
                    value={query}
                    onChangeText={setQuery}
                    placeholder={t("searchPlaceholder")}
                    autoCorrect={false}
                    autoCapitalize="words"
                    autoComplete="off"
                    returnKeyType="search"
                  />
                  {loading ? (
                    <View style={styles.searching}>
                      <ActivityIndicator
                        size="small"
                        color={theme.accent}
                        accessibilityRole="progressbar"
                        accessibilityLabel={t("loading")}
                      />
                    </View>
                  ) : null}
                  {query.trim() && !loading && results.length === 0 ? (
                    <Text style={[styles.hint, { color: theme.textMuted }]}>{t("noSchoolsFound")}</Text>
                  ) : null}
                </View>
              ) : null}
                </Card>
              </View>
            }
            ListFooterComponent={
            <View style={styles.footActions}>
              <TapPressable
                label={t("advancedSettings")}
                onPress={() => setSheetOpen(true)}
                style={styles.footAction}
              >
                <Icon name="sliders" size={18} color={theme.textMuted} />
                <Text style={[styles.footActionText, { color: theme.textMuted }]}>
                  {t("advancedSettings")}
                </Text>
              </TapPressable>
              {onStaffSignIn ? (
                <TapPressable label={t("staffEntry")} onPress={onStaffSignIn} style={styles.footAction}>
                  <Icon name="staff" size={18} color={theme.textMuted} />
                  <Text style={[styles.footActionText, { color: theme.textMuted }]}>
                    {t("staffEntry")}
                </Text>
              </TapPressable>
              ) : null}
            </View>
            }
          />

          <AnnouncementBar visible={stripVisible} />
          <PartnerStrip items={partners} visible={stripVisible} label={t("partnersLabel")} />
        </View>
      </KeyboardAvoidingView>

      <BottomSheet
        visible={sheetOpen}
        title={t("advancedSettings")}
        closeLabel={t("close")}
        onClose={() => setSheetOpen(false)}
      >
        <Text style={[styles.sheetHint, { color: theme.textMuted }]}>{t("advancedHint")}</Text>
        <TextField
          label={t("localServerAddress")}
          value={localAddress}
          onChangeText={setLocalAddress}
          placeholder={t("localAddressPlaceholder")}
          autoCorrect={false}
          autoCapitalize="none"
          autoComplete="off"
          keyboardType="url"
          returnKeyType="done"
        />
        <TextField
          label={t("manualSchoolAddress")}
          value={manual}
          onChangeText={setManual}
          placeholder={t("manualPlaceholder")}
          autoCorrect={false}
          autoCapitalize="none"
          autoComplete="off"
          keyboardType="url"
          returnKeyType="go"
          onSubmitEditing={handleManual}
        />
        <SecondaryButton
          label={t("continue")}
          onPress={handleManual}
          disabled={!manualReady}
        />
        <TextField
          label={
            isControlCenterConfigured()
              ? `${t("controlCenterUrl")} (${controlCenterUrl()})`
              : t("controlCenterUrl")
          }
          value={ccInput}
          onChangeText={(value) => {
            setCcInput(value)
            setCcSaved(false)
          }}
          placeholder={t("controlCenterPlaceholder")}
          autoCorrect={false}
          autoCapitalize="none"
          autoComplete="off"
          keyboardType="url"
          returnKeyType="done"
        />
        {ccSaved ? <Badge label={t("controlCenterSaved")} tone="success" /> : null}
        <SecondaryButton label={t("saveControlCenter")} onPress={handleSaveCcUrl} />
      </BottomSheet>

      {scannerOpen ? (
        <SchoolQrScanner
          error={scannerError}
          onScanned={handleSchoolQr}
          onClose={() => setScannerOpen(false)}
        />
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  flex: { flex: 1 },
  content: {
    flex: 1,
    width: "100%",
    maxWidth: control.maxContentWidth,
    alignSelf: "center",
  },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: space.sm,
    paddingHorizontal: space.xxl,
    paddingTop: space.xl,
    paddingBottom: space.sm,
  },
  brand: { flexDirection: "row", alignItems: "center", gap: space.sm },
  mark: {
    width: control.brandMark,
    height: control.brandMark,
    borderRadius: 11,
    alignItems: "center",
    justifyContent: "center",
  },
  markText: { ...typeScale.heading, fontWeight: "800" },
  wordmark: { ...typeScale.title, letterSpacing: 0.5, fontWeight: "800" },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: space.xxl,
    paddingTop: space.xl,
    paddingBottom: space.sm,
  },
  headerBlock: { flexGrow: 1 },
  headline: { ...typeScale.display, fontWeight: "800" },
  helper: { ...typeScale.body, marginTop: space.sm },
  card: { marginTop: space.xxl, gap: space.md },
  primaryAction: { marginTop: space.xs },
  secondaryAction: { marginTop: 0 },
  searchDivider: { borderTopWidth: StyleSheet.hairlineWidth, marginTop: space.xs },
  searchToggle: { minHeight: control.targetComfortable, justifyContent: "center" },
  searchToggleInner: { flexDirection: "row", alignItems: "center", gap: space.sm },
  searchToggleText: { ...typeScale.body, fontWeight: "500" },
  searchArea: { gap: space.sm },
  searching: { alignItems: "center", paddingVertical: space.sm },
  hint: { ...typeScale.caption },
  footActions: {
    flexDirection: "row",
    justifyContent: "center",
    gap: space.sm,
    paddingTop: space.lg,
  },
  footAction: {
    minHeight: control.targetComfortable,
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
  },
  footActionText: { ...typeScale.label, fontWeight: "500" },
  sheetHint: { ...typeScale.body },
})
