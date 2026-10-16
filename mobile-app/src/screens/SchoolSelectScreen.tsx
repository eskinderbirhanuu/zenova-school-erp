import { useEffect, useRef, useState } from "react"
import {
  FlatList,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native"
import { searchSchools } from "../services/schools"
import { resolveSchool, type ResolvedSchool } from "../services/resolve"
import { isSchoolLocked, schoolLockMessage } from "../services/schoolLock"
import type { School } from "../services/schools"
import { setStoredLocalUrl, getStoredControlCenterUrl, setStoredControlCenterUrl } from "../services/storage"
import { controlCenterUrl, setControlCenterUrlOverride, isControlCenterConfigured } from "../config/app"
import { useI18n } from "../i18n"
import { TapPressable } from "../components/ui/pressable"
import { colors } from "../theme/colors"
import { type as typeScale, space, radius, elevation } from "../theme/tokens"
import { createThemedStyles } from "../theme/theme"

interface SchoolSelectScreenProps {
  onSelect: (schoolUrl: string, schoolName: string) => void
  onSelectResolved: (school: ResolvedSchool) => void
}

export default function SchoolSelectScreen({ onSelect, onSelectResolved }: SchoolSelectScreenProps) {
  const { t } = useI18n()
  const [query, setQuery] = useState("")
  const [results, setResults] = useState<School[]>([])
  const [manual, setManual] = useState("")
  const [schoolId, setSchoolId] = useState("")
  const [localAddress, setLocalAddress] = useState("")
  const [resolving, setResolving] = useState(false)
  const [resolveError, setResolveError] = useState("")
  const [loading, setLoading] = useState(false)
  const [showAdvanced, setShowAdvanced] = useState(false)
  const [ccInput, setCcInput] = useState("")
  const [ccSaved, setCcSaved] = useState(false)
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    ;(async () => {
      const storedCc = await getStoredControlCenterUrl()
      if (storedCc) setCcInput(storedCc)
    })()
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

  const handleManual = () => {
    if (!manualReady) return
    onSelect(`https://${normalizedManual}`, normalizedManual)
  }

  const handleSaveCcUrl = async () => {
    setCcSaved(false)
    setControlCenterUrlOverride(ccInput)
    await setStoredControlCenterUrl(ccInput)
    setCcSaved(true)
  }

  const handleResolve = async () => {
    if (!schoolId.trim()) return
    setResolving(true)
    setResolveError("")
    const result = await resolveSchool(schoolId)
    setResolving(false)
    if (result.found && result.school) {
      // A suspended, revoked or expired licence means every call from this app
      // would fail; stop here with the operator's own reason instead of
      // pretending the school is reachable.
      if (isSchoolLocked(result.school)) {
        setResolveError(schoolLockMessage(result.school) ?? t("schoolLocked"))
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
  }

  return (
    <View style={styles.container}>
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={styles.flex}
      >
        <View style={styles.header}>
          <Text style={styles.title}>{t("appName")}</Text>
          <Text style={styles.subtitle}>{t("tagline")}</Text>
        </View>

        <View style={styles.card}>
          <Text style={styles.heading}>{t("schoolId")}</Text>
          <TextInput
            value={schoolId}
            onChangeText={setSchoolId}
            placeholder={t("schoolIdPlaceholder")}
            placeholderTextColor={colors.textSecondary}
            style={styles.input}
            autoCorrect={false}
            autoCapitalize="none"
            accessibilityLabel={t("schoolId")}
          />
          {resolveError ? <Text style={styles.hint}>{resolveError}</Text> : null}
          <TextInput
            value={localAddress}
            onChangeText={setLocalAddress}
            placeholder={t("localAddressPlaceholder")}
            placeholderTextColor={colors.textSecondary}
            style={styles.input}
            autoCorrect={false}
            autoCapitalize="none"
            keyboardType="url"
            accessibilityLabel={t("localAddressPlaceholder")}
          />
          <TapPressable
            label={t("resolveSchool")}
            onPress={handleResolve}
            disabled={resolving || !schoolId.trim()}
            style={({ pressed }) => [
              styles.button,
              (resolving || !schoolId.trim() || pressed) && styles.buttonDim,
            ]}
          >
            <Text style={styles.buttonText}>{resolving ? t("resolving") : t("resolveSchool")}</Text>
          </TapPressable>

          <View style={styles.divider}>
            <View style={styles.dividerLine} />
            <Text style={styles.dividerText}>{t("or")}</Text>
            <View style={styles.dividerLine} />
          </View>

          <Text style={styles.heading}>{t("findSchool")}</Text>
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder={t("searchPlaceholder")}
            placeholderTextColor={colors.textSecondary}
            style={styles.input}
            autoCorrect={false}
            autoCapitalize="words"
            accessibilityLabel={t("searchPlaceholder")}
          />

          {loading ? (
            <Text style={styles.hint}>...</Text>
          ) : results.length > 0 ? (
            <FlatList
              data={results}
              keyExtractor={(item) => item.domain}
              keyboardShouldPersistTaps="handled"
              style={styles.list}
              renderItem={({ item }) => (
                <TapPressable
                  label={item.name}
                  onPress={() => onSelect(`https://${item.domain}`, item.name)}
                  style={styles.result}
                >
                  <Text style={styles.resultText}>{item.name}</Text>
                  <Text style={styles.resultDomain}>{item.domain}</Text>
                </TapPressable>
              )}
            />
          ) : query.trim() && !loading ? (
            <Text style={styles.hint}>{t("noSchoolsFound")}</Text>
          ) : null}

          <View style={styles.divider}>
            <View style={styles.dividerLine} />
            <Text style={styles.dividerText}>{t("orEnterManually")}</Text>
            <View style={styles.dividerLine} />
          </View>

          <TextInput
            value={manual}
            onChangeText={setManual}
            placeholder={t("manualPlaceholder")}
            placeholderTextColor={colors.textSecondary}
            style={styles.input}
            autoCorrect={false}
            autoCapitalize="none"
            keyboardType="url"
            accessibilityLabel={t("manualPlaceholder")}
          />
          <TapPressable
            label={t("continue")}
            onPress={handleManual}
            disabled={!manualReady}
            style={({ pressed }) => [
              styles.button,
              (!manualReady || pressed) && styles.buttonDim,
            ]}
          >
            <Text style={styles.buttonText}>{t("continue")}</Text>
          </TapPressable>

          <TapPressable
            label={t("advancedSettings")}
            role="tab"
            selected={showAdvanced}
            onPress={() => setShowAdvanced(!showAdvanced)}
            style={styles.advancedToggle}
          >
            <Text style={styles.advancedToggleText}>{t("advancedSettings")}</Text>
          </TapPressable>
          {showAdvanced ? (
            <View>
              <Text style={styles.advancedLabel}>
                {t("controlCenterUrl")}
                {isControlCenterConfigured() ? ` (${controlCenterUrl()})` : ""}
              </Text>
              <TextInput
                value={ccInput}
                onChangeText={(v) => {
                  setCcInput(v)
                  setCcSaved(false)
                }}
                placeholder={t("controlCenterPlaceholder")}
                placeholderTextColor={colors.textSecondary}
                style={styles.input}
                autoCorrect={false}
                autoCapitalize="none"
                keyboardType="url"
                accessibilityLabel={t("controlCenterUrl")}
              />
              <TapPressable
                label={t("saveControlCenter")}
                onPress={handleSaveCcUrl}
                style={({ pressed }) => [styles.button, pressed && styles.buttonDim]}
              >
                <Text style={styles.buttonText}>{t("saveControlCenter")}</Text>
              </TapPressable>
              {ccSaved ? <Text style={styles.hint}>{t("controlCenterSaved")}</Text> : null}
            </View>
          ) : null}
        </View>
      </KeyboardAvoidingView>
    </View>
  )
}

const styles = createThemedStyles({
  container: { flex: 1, backgroundColor: colors.primary },
  flex: { flex: 1, justifyContent: "center", padding: space.xl },
  header: { alignItems: "center", marginBottom: space.xxl + space.xs },
  title: { ...typeScale.display, fontWeight: "800", color: colors.textOnDark, letterSpacing: 1 },
  subtitle: { ...typeScale.caption, color: colors.onBandSoft, marginTop: space.xs, letterSpacing: 2 },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    padding: space.xl,
    ...elevation.overlay,
  },
  heading: { ...typeScale.bodyStrong, color: colors.textPrimary, marginBottom: space.md },
  input: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: space.md + 2,
    paddingVertical: space.md,
    ...typeScale.body,
    fontWeight: "400",
    color: colors.textPrimary,
    marginBottom: space.md,
  },
  list: { maxHeight: 220, marginBottom: space.xs },
  result: {
    paddingVertical: space.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  resultText: { ...typeScale.body, fontWeight: "600", color: colors.textPrimary },
  resultDomain: { ...typeScale.caption, fontWeight: "400", color: colors.textSecondary, marginTop: 2 },
  hint: { ...typeScale.caption, fontWeight: "400", color: colors.textSecondary, marginBottom: space.md, paddingVertical: space.xs },
  divider: { flexDirection: "row", alignItems: "center", marginVertical: space.md + 2 },
  dividerLine: { flex: 1, height: StyleSheet.hairlineWidth, backgroundColor: colors.border },
  dividerText: { marginHorizontal: space.md, ...typeScale.caption, fontWeight: "400", color: colors.textSecondary },
  button: {
    backgroundColor: colors.primary,
    borderRadius: radius.md,
    paddingVertical: space.md + 2,
    alignItems: "center",
    marginTop: space.xs,
  },
  advancedToggle: { alignItems: "center", paddingVertical: space.md, marginTop: space.xs },
  advancedToggleText: { ...typeScale.caption, fontWeight: "400", color: colors.textSecondary },
  advancedLabel: { ...typeScale.caption, fontWeight: "600", color: colors.textPrimary, marginBottom: space.sm },
  buttonDim: { opacity: 0.5 },
  buttonText: { ...typeScale.bodyStrong, color: colors.textOnDark },
})
