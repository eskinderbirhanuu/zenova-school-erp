import { useCallback, useEffect, useRef, useState } from "react"
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, View } from "react-native"
import { login } from "../services/auth"
import { canShowPartnerStrip, fetchPartnerFeedData } from "../services/partners"
import { AnnouncementBar } from "../components/AnnouncementBar"
import { PartnerStrip } from "../components/PartnerTicker"
import { TapPressable } from "../components/ui/pressable"
import { Card } from "../components/ui/card"
import { TextField } from "../components/ui/text-field"
import { PrimaryButton, SecondaryButton } from "../components/ui/button"
import { SegmentedControl, type SegmentedOption } from "../components/ui/segmented-control"
import { LanguageSwitch } from "../components/ui/language-switch"
import { useI18n } from "../i18n"
import type { Partner } from "../config/partners"
import type { SchoolTheme } from "../theme/colors"
import { control, space, type as typeScale } from "../theme/tokens"
import { useTheme } from "../theme/theme"

interface LoginScreenProps {
  schoolUrl: string
  schoolName: string
  theme: SchoolTheme
  onSignedIn: (roleName: string | null) => void
  onMfaRequired: (mfaToken: string, setupRequired: boolean) => void
  onChangeSchool: () => void
}

type Mode = "email" | "employee"

/**
 * Sign-in screen: brand bar with the language switch, one card (email /
 * employee-ID toggle, 56-pt fields with inline error, one primary Sign in
 * button), "Change school" as the single quiet secondary action, and the
 * partner strip pinned at the bottom (hidden while the keyboard is open or for
 * the day after "Hide for today").
 */
export default function LoginScreen({ schoolUrl, schoolName, theme, onSignedIn, onMfaRequired, onChangeSchool }: LoginScreenProps) {
  const { t } = useI18n()
  const ui = useTheme()
  const [mode, setMode] = useState<Mode>("email")
  const [identifier, setIdentifier] = useState("")
  const [password, setPassword] = useState("")
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")
  const [partners, setPartners] = useState<Partner[]>([])
  const passwordRef = useRef<React.ElementRef<typeof TextInput>>(null)

  useEffect(() => {
    let cancelled = false
    fetchPartnerFeedData()
      .then((feed) => {
        if (!cancelled) setPartners(feed.partners)
      })
      .catch(() => {
        // The strip simply stays empty; sign-in never depends on it.
      })
    return () => {
      cancelled = true
    }
  }, [])

  const handleSubmit = useCallback(async () => {
    if (loading || !identifier || !password) return
    setError("")
    setLoading(true)
    try {
      const result = await login(schoolUrl, identifier, password, mode === "employee")
      if (result.mfaRequired) {
        if (result.mfaToken) {
          onMfaRequired(result.mfaToken, result.mfaSetupRequired)
        } else {
          setError(t("invalidCredentials"))
        }
        setLoading(false)
        return
      }
      onSignedIn(result.roleName)
    } catch (err) {
      setError(err instanceof Error ? err.message : t("invalidCredentials"))
    } finally {
      setLoading(false)
    }
  }, [schoolUrl, identifier, password, mode, onSignedIn, onMfaRequired, loading, t])

  const modeOptions: SegmentedOption<Mode>[] = [
    { value: "email", label: t("email"), accessibilityLabel: t("email") },
    { value: "employee", label: t("employeeId"), accessibilityLabel: t("employeeId") },
  ]
  const identifierLabel = mode === "email" ? t("email") : t("employeeId")
  const canSubmit = Boolean(identifier && password)

  return (
    <View style={[styles.container, { backgroundColor: ui.canvas }]}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={styles.flex}>
        <View style={styles.frame}>
          <View style={styles.topBar}>
            <LanguageSwitch />
          </View>

          <ScrollView
            style={styles.flex}
            contentContainerStyle={styles.scrollContent}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <View style={styles.schoolRow}>
              <View style={[styles.schoolMark, { backgroundColor: theme.primary }]}>
                <Text style={[styles.schoolMarkText, { color: theme.primaryText }]} numberOfLines={1}>
                  {schoolName.trim().slice(0, 1).toUpperCase()}
                </Text>
              </View>
              <View style={styles.schoolText}>
                <Text style={[styles.schoolName, { color: ui.text }]} numberOfLines={2}>
                  {schoolName}
                </Text>
                {theme.tagline ? (
                  <Text style={[styles.schoolTagline, { color: ui.textMuted }]} numberOfLines={1}>
                    {theme.tagline}
                  </Text>
                ) : null}
              </View>
            </View>

            <Text accessibilityRole="header" style={[styles.headline, { color: ui.text }]}>
              {t("signIn")}
            </Text>
            <Text style={[styles.subhead, { color: ui.textMuted }]} numberOfLines={2}>
              {t("signInTo")} {schoolName}
            </Text>

            <Card style={styles.card}>
              <SegmentedControl
                options={modeOptions}
                value={mode}
                onChange={(next) => {
                  setMode(next)
                  if (error) setError("")
                }}
                groupLabel={t("signIn")}
                style={styles.modeRow}
              />

              <TextField
                label={identifierLabel}
                value={identifier}
                onChangeText={(value) => {
                  setIdentifier(value)
                  if (error) setError("")
                }}
                placeholder={mode === "email" ? t("emailPlaceholder") : t("employeeIdPlaceholder")}
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete={mode === "email" ? "email" : "username"}
                textContentType={mode === "email" ? "emailAddress" : "username"}
                keyboardType={mode === "email" ? "email-address" : "default"}
                returnKeyType="next"
                submitBehavior="submit"
                onSubmitEditing={() => passwordRef.current?.focus()}
              />

              <TextField
                label={t("password")}
                inputRef={passwordRef}
                value={password}
                onChangeText={(value) => {
                  setPassword(value)
                  if (error) setError("")
                }}
                placeholder={t("passwordPlaceholder")}
                secureTextEntry={!showPassword}
                autoCapitalize="none"
                autoComplete="current-password"
                textContentType="password"
                returnKeyType="go"
                onSubmitEditing={handleSubmit}
                error={error || undefined}
                rightAccessory={
                  <TapPressable
                    label={showPassword ? t("hide") : t("show")}
                    onPress={() => setShowPassword((value) => !value)}
                    style={styles.eye}
                  >
                    <Text style={[styles.eyeText, { color: ui.accent }]}>{showPassword ? t("hide") : t("show")}</Text>
                  </TapPressable>
                }
              />

              <PrimaryButton
                label={loading ? t("signingIn") : t("signIn")}
                onPress={handleSubmit}
                disabled={!canSubmit}
                loading={loading}
                style={styles.submit}
              />
              <SecondaryButton label={t("changeSchool")} onPress={onChangeSchool} style={styles.changeSchool} />
            </Card>

            <Text style={[styles.poweredBy, { color: ui.textSubtle }]}>
              {t("poweredBy")} {t("appName")}
            </Text>
          </ScrollView>

          <AnnouncementBar visible={canShowPartnerStrip({ screen: "login" })} />
          <PartnerStrip items={partners} visible={canShowPartnerStrip({ screen: "login" })} label={t("partnersLabel")} />
        </View>
      </KeyboardAvoidingView>
    </View>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  flex: { flex: 1 },
  frame: { flex: 1, width: "100%", maxWidth: control.maxContentWidth, alignSelf: "center" },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: space.md,
    paddingHorizontal: space.xl,
    paddingTop: space.xl,
    paddingBottom: space.sm,
  },
  schoolRow: { flexDirection: "row", alignItems: "center", gap: space.md, marginBottom: space.lg },
  schoolMark: {
    width: 60,
    height: 60,
    borderRadius: 19,
    alignItems: "center",
    justifyContent: "center",
  },
  schoolMarkText: { ...typeScale.title, fontWeight: "800" },
  schoolText: { flex: 1, minWidth: 0 },
  schoolName: { ...typeScale.title },
  schoolTagline: { ...typeScale.caption, marginTop: space.hair },
  scrollContent: { paddingHorizontal: space.xl, paddingTop: space.md, paddingBottom: space.xxxl },
  headline: { ...typeScale.display, fontWeight: "700" },
  subhead: { ...typeScale.body, marginTop: space.xs, marginBottom: space.xl },
  card: { gap: space.xl },
  modeRow: { alignSelf: "stretch" },
  eye: { minWidth: control.targetComfortable, minHeight: control.targetComfortable, alignItems: "center", justifyContent: "center" },
  eyeText: { ...typeScale.label, fontWeight: "700" },
  submit: { marginTop: space.xs },
  changeSchool: { marginTop: space.xs },
  poweredBy: { ...typeScale.caption, textAlign: "center", marginTop: space.xl },
})
