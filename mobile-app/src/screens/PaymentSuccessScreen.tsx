import { Share, StyleSheet, Text, View } from "react-native"
import { DetailRow } from "../components/PortalScreen"
import { PrimaryButton, SecondaryButton } from "../components/ui/button"
import { Icon } from "../components/ui/icon"
import { useI18n, type Language } from "../i18n"
import { formatDisplayDate } from "../lib/ethiopian-date"
import type { MakePaymentResult } from "../services/parent"
import { control, radius as radiusTokens, space, type as typeScale } from "../theme/tokens"
import { useTheme } from "../theme/theme"

interface PaymentSuccessScreenProps {
  result: MakePaymentResult
  onDone: () => void
}

/**
 * The receipt screen the pay flow lands on once the school accepts the
 * payment: the green check, the amount that landed, its reference and how it
 * was paid, then one action back to the invoices. Every figure comes from the
 * server's own response.
 */
export default function PaymentSuccessScreen({ result, onDone }: PaymentSuccessScreenProps) {
  const { t, language } = useI18n()
  const ui = useTheme()

  return (
    <View style={[styles.container, { backgroundColor: ui.canvas }]}>
      <View style={styles.frame}>
        <View style={[styles.disc, { backgroundColor: ui.success }]}>
          <Icon name="check" size={44} color={ui.accentText} />
        </View>
        <Text accessibilityRole="header" style={[styles.received, { color: ui.success }]}>
          {t("paymentReceived")}
        </Text>
        <Text style={[styles.amount, { color: ui.text }]} numberOfLines={1} adjustsFontSizeToFit>
          {formatMoney(result.amount)}
        </Text>
        {result.receipt_number || result.payment_number ? (
          <Text style={[styles.reference, { color: ui.textMuted }]}>
            {t("receiptRef")} {result.receipt_number ?? result.payment_number}
          </Text>
        ) : null}

        <View style={[styles.card, { backgroundColor: ui.surface, borderColor: ui.border }]}>
          <DetailRow label={t("paidWith")} value={result.payment_method} />
          {formatPaidDate(result.payment_date, language) ? (
            <DetailRow label={t("date")} value={formatPaidDate(result.payment_date, language)} />
          ) : null}
          <DetailRow label={t("status")} value={result.status} strong />
        </View>

        <PrimaryButton label={t("done")} onPress={onDone} style={styles.action} />
        <SecondaryButton
          label={t("shareReceipt")}
          onPress={() =>
            Share.share({
              message: [
                t("paymentReceived"),
                formatMoney(result.amount),
                result.receipt_number || result.payment_number
                  ? `${t("receiptRef")} ${result.receipt_number ?? result.payment_number}`
                  : "",
                `${t("paidWith")}: ${result.payment_method}`,
                formatPaidDate(result.payment_date, language),
              ]
                .filter(Boolean)
                .join("\n"),
            }).catch(() => {})
          }
          style={styles.action}
        />
      </View>
    </View>
  )
}

function formatMoney(amount: number): string {
  return `${amount.toLocaleString()} ETB`
}

function formatPaidDate(value: string | null | undefined, lang: Language): string {
  if (!value) return ""
  const date = formatDisplayDate(value, lang)
  const time = value.length >= 16 ? value.slice(11, 16) : ""
  return time ? `${date}, ${time}` : date
}

const styles = StyleSheet.create({
  container: { width: "100%", alignItems: "center", paddingBottom: space.xl },
  frame: { width: "100%", maxWidth: control.maxContentWidth, alignItems: "center", gap: space.sm },
  disc: {
    width: 96,
    height: 96,
    borderRadius: 48,
    alignItems: "center",
    justifyContent: "center",
    marginTop: space.xl,
    marginBottom: space.md,
  },
  received: { ...typeScale.bodyStrong, fontWeight: "700" },
  amount: { ...typeScale.figure },
  reference: { ...typeScale.label, fontWeight: "400" },
  card: {
    width: "100%",
    borderRadius: radiusTokens.card,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: space.lg,
    paddingVertical: space.sm,
    marginTop: space.lg,
    marginBottom: space.lg,
  },
  action: { width: "100%" },
})
