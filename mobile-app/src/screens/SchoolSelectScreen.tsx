import { useEffect, useRef, useState } from "react"
import {
  ActivityIndicator,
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
import { createThemedStyles, useTheme } from "../theme/theme"

interface SchoolSelectScreenProps {
  onSelect: (schoolUrl: string, schoolName: string) => void
  onSelectResolved: (school: ResolvedSchool) => void
  onStaffSignIn?: () => void
}

export default function SchoolSelectScreen({ onSelect, onSelectResolved, onStaffSignIn }: SchoolSelectScreenProps) {
  const { t } = useI18n()
  const { accentText } = useTheme()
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
        <FlatList
          data={results}
          keyExtractor={(item) => item.domain}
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
          ListHeaderComponent={
            <>
              <View style={styles.header}>
                <Text accessibilityRole="header" style={styles.title}>{t("appName")}</Text>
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
                  autoComplete="off"
                  returnKeyType="next"
                  submitBehavior="submit"
                  accessibilityLabel={t("schoolId")}
                />
                {resolveError ? <Text role="alert" style={styles.error}>{resolveError}</Text> : null}
                <TextInput
                  value={localAddress}
                  onChangeText={setLocalAddress}
                  placeholder={t("localAddressPlaceholder")}
                  placeholderTextColor={colors.textSecondary}
                  style={styles.input}
                  autoCorrect={false}
                  autoCapitalize="none"
                  autoComplete="off"
                  keyboardType="url"
                  returnKeyType="go"
                  onSubmitEditing={handleResolve}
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
                  <Text style={[styles.buttonText, { color: accentText }]}>
                    {resolving ? t("resolving") : t("resolveSchool")}
                  </Text>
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
                  autoComplete="off"
                  returnKeyType="search"
                  clearButtonMode="while-editing"
                  accessibilityLabel={t("searchPlaceholder")}
                />
                {loading ? (
                  <View style={styles.searching}>
                    <ActivityIndicator
                      size="small"
                      color={colors.primary}
                      accessibilityRole="progressbar"
                      accessibilityLabel={t("loading")}
                    />
                  </View>
                ) : null}
                {query.trim() && !loading && results.length === 0 ? (
                  <Text style={styles.hint}>{t("noSchoolsFound")}</Text>
                ) : null}
              </View>
            </>
          }
          ListFooterComponent={
            <View style={styles.card}>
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
                autoComplete="off"
                keyboardType="url"
                returnKeyType="go"
                onSubmitEditing={handleManual}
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
                <Text style={[styles.buttonText, { color: accentText }]}>{t("continue")}</Text>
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
                    <Text style={[styles.buttonText, { color: accentText }]}>
                      {t("saveControlCenter")}
                    </Text>
                  </TapPressable>
                  {ccSaved ? <Text role="alert" style={styles.hint}>{t("controlCenterSaved")}</Text> : null}
                </View>
              ) : null}

              {onStaffSignIn ? (
                <TapPressable
                  label={t("staffSignIn")}
                  onPress={onStaffSignIn}
                  style={styles.staffEntry}
                >
                  <Text style={styles.staffEntryText}>{t("staffEntry")}</Text>
                </TapPressable>
              ) : null}
            </View>
          }
          style={styles.flex}
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode={Platform.OS === "ios" ? "interactive" : "on-drag"}
          showsVerticalScrollIndicator={false}
        />
      </KeyboardAvoidingView>
    </View>
  )
}

const styles = createThemedStyles({
  container: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1 },
  content: { flexGrow: 1, justifyContent: "center", padding: space.xl, paddingVertical: space.xxl },
  header: { alignItems: "center", marginBottom: space.xl },
  title: { ...typeScale.display, fontWeight: "800", color: colors.textPrimary, letterSpacing: 1 },
  subtitle: { ...typeScale.caption, color: colors.textSecondary, marginTop: space.xs },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    padding: space.xl,
    marginBottom: space.md,
    ...elevation.overlay,
  },
  heading: { ...typeScale.bodyStrong, color: colors.textPrimary, marginBottom: space.md },
  input: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.inputBorder,
    borderRadius: radius.md,
    paddingHorizontal: space.md + 2,
    paddingVertical: space.md,
    ...typeScale.body,
    fontWeight: "400",
    color: colors.textPrimary,
    marginBottom: space.md,
  },
  result: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    padding: space.md,
    marginBottom: space.sm,
    ...elevation.card,
  },
  resultText: { ...typeScale.body, fontWeight: "600", color: colors.textPrimary },
  resultDomain: { ...typeScale.caption, fontWeight: "400", color: colors.textSecondary, marginTop: 2 },
  hint: { ...typeScale.caption, fontWeight: "400", color: colors.textSecondary, marginBottom: space.md, paddingVertical: space.xs },
  error: { ...typeScale.caption, fontWeight: "400", color: colors.error, marginBottom: space.md, paddingVertical: space.xs },
  searching: { alignItems: "center", paddingVertical: space.sm },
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
  buttonText: { ...typeScale.bodyStrong },
  staffEntry: { alignItems: "center", paddingVertical: space.md, marginTop: space.xs },
  staffEntryText: { ...typeScale.caption, fontWeight: "400", color: colors.textSecondary, textDecorationLine: "underline" },
})
