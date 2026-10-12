import { useEffect, useRef, useState } from "react"
import {
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native"
import { LinearGradient } from "expo-linear-gradient"
import { searchSchools } from "../services/schools"
import { resolveSchool, type ResolvedSchool } from "../services/resolve"
import type { School } from "../services/schools"
import { setStoredLocalUrl, getStoredControlCenterUrl, setStoredControlCenterUrl } from "../services/storage"
import { controlCenterUrl, setControlCenterUrlOverride, isControlCenterConfigured } from "../config/app"
import { useI18n } from "../i18n"
import { colors, gradientColors } from "../theme/colors"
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
    <LinearGradient colors={[...gradientColors] as [string, string, string, string]} style={styles.container}>
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={styles.flex}
      >
        <View style={styles.header}>
          <Text style={styles.title}>ZENOVA</Text>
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
          />
          <Pressable
            onPress={handleResolve}
            disabled={resolving || !schoolId.trim()}
            style={({ pressed }) => [
              styles.button,
              (resolving || !schoolId.trim() || pressed) && styles.buttonDim,
            ]}
          >
            <Text style={styles.buttonText}>{resolving ? t("resolving") : t("resolveSchool")}</Text>
          </Pressable>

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
                <Pressable style={styles.result} onPress={() => onSelect(`https://${item.domain}`, item.name)}>
                  <Text style={styles.resultText}>{item.name}</Text>
                  <Text style={styles.resultDomain}>{item.domain}</Text>
                </Pressable>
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
          />
          <Pressable
            onPress={handleManual}
            disabled={!manualReady}
            style={({ pressed }) => [
              styles.button,
              (!manualReady || pressed) && styles.buttonDim,
            ]}
          >
            <Text style={styles.buttonText}>{t("continue")}</Text>
          </Pressable>

          <Pressable onPress={() => setShowAdvanced(!showAdvanced)} style={styles.advancedToggle}>
            <Text style={styles.advancedToggleText}>
              {showAdvanced ? "▾" : "▸"} {t("advancedSettings")}
            </Text>
          </Pressable>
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
              />
              <Pressable
                onPress={handleSaveCcUrl}
                style={({ pressed }) => [styles.button, pressed && styles.buttonDim]}
              >
                <Text style={styles.buttonText}>{t("saveControlCenter")}</Text>
              </Pressable>
              {ccSaved ? <Text style={styles.hint}>{t("controlCenterSaved")}</Text> : null}
            </View>
          ) : null}
        </View>
      </KeyboardAvoidingView>
    </LinearGradient>
  )
}

const styles = createThemedStyles({
  container: { flex: 1 },
  flex: { flex: 1, justifyContent: "center", padding: 24 },
  header: { alignItems: "center", marginBottom: 28 },
  title: { color: colors.textOnDark, fontSize: 34, fontWeight: "800", letterSpacing: 1 },
  subtitle: { color: "rgba(255,255,255,0.75)", fontSize: 13, marginTop: 6, letterSpacing: 2 },
  card: {
    backgroundColor: "rgba(255,255,255,0.95)",
    borderRadius: 20,
    padding: 20,
    shadowColor: "#000",
    shadowOpacity: 0.25,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 8 },
    elevation: 8,
  },
  heading: { fontSize: 16, fontWeight: "700", color: colors.textPrimary, marginBottom: 12 },
  input: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    color: colors.textPrimary,
    marginBottom: 10,
  },
  list: { maxHeight: 220, marginBottom: 4 },
  result: {
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  resultText: { fontSize: 15, fontWeight: "600", color: colors.textPrimary },
  resultDomain: { fontSize: 12, color: colors.textSecondary, marginTop: 2 },
  hint: { color: colors.textSecondary, fontSize: 13, marginBottom: 10, paddingVertical: 6 },
  divider: { flexDirection: "row", alignItems: "center", marginVertical: 14 },
  dividerLine: { flex: 1, height: StyleSheet.hairlineWidth, backgroundColor: colors.border },
  dividerText: { marginHorizontal: 10, fontSize: 12, color: colors.textSecondary },
  button: {
    backgroundColor: colors.primary,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: "center",
    marginTop: 4,
  },
  advancedToggle: { alignItems: "center", paddingVertical: 10, marginTop: 6 },
  advancedToggleText: { fontSize: 13, color: colors.textSecondary },
  advancedLabel: { fontSize: 13, fontWeight: "600", color: colors.textPrimary, marginBottom: 8 },
  buttonDim: { opacity: 0.5 },
  buttonText: { color: "#fff", fontSize: 16, fontWeight: "700" },
})
