import { useCallback, useEffect, useState } from "react"
import { StyleSheet, Text, View } from "react-native"
import { DetailRow, EmptyNote, ErrorState, LoadingState, SectionCard } from "./PortalScreen"
import { PrimaryButton } from "./ui/button"
import { TapPressable } from "./ui/pressable"
import { TextField } from "./ui/text-field"
import { useCachedResource } from "../hooks/useCachedResource"
import { fetchChatMessages, fetchChatThreads, postChatMessage, type ChatMessage } from "../services/spine"
import { useI18n } from "../i18n"
import { formatDisplayDate } from "../lib/ethiopian-date"
import { space, type as typeScale } from "../theme/tokens"
import { useTheme } from "../theme/theme"

const THREADS_CACHE = "zenova.cache.chat.threads"

/**
 * The shared chat surface: the conversations this account is part of, then
 * the open thread with a composer. Every role sees the same component; the
 * server decides which threads come back.
 */
export default function ChatView({ baseUrl }: { baseUrl: string }) {
  const { t, language } = useI18n()
  const ui = useTheme()
  const threads = useCachedResource(
    useCallback(() => fetchChatThreads(baseUrl), [baseUrl]),
    THREADS_CACHE,
  )
  const [activeId, setActiveId] = useState<string | null>(null)
  const [messages, setMessages] = useState<ChatMessage[] | null>(null)
  const [loadingMessages, setLoadingMessages] = useState(false)
  const [messagesError, setMessagesError] = useState("")
  const [draft, setDraft] = useState("")
  const [sending, setSending] = useState(false)
  const [sendError, setSendError] = useState("")
  const [reloadTick, setReloadTick] = useState(0)

  useEffect(() => {
    if (!activeId) return
    let cancelled = false
    setLoadingMessages(true)
    setMessagesError("")
    fetchChatMessages(baseUrl, activeId)
      .then((result) => {
        if (!cancelled) setMessages(result.items)
      })
      .catch(() => {
        if (!cancelled) setMessagesError(t("sendFailed"))
      })
      .finally(() => {
        if (!cancelled) setLoadingMessages(false)
      })
    return () => {
      cancelled = true
    }
  }, [baseUrl, activeId, reloadTick, t])

  const send = async () => {
    const body = draft.trim()
    if (!body || !activeId) return
    setSending(true)
    setSendError("")
    try {
      await postChatMessage(baseUrl, activeId, body)
      setDraft("")
      setReloadTick((tick) => tick + 1)
      threads.reload()
    } catch {
      setSendError(t("sendFailed"))
    } finally {
      setSending(false)
    }
  }

  const activeThread = threads.data?.items.find((thread) => thread.id === activeId) ?? null

  if (activeId) {
    return (
      <>
        <TapPressable label={t("conversations")} onPress={() => setActiveId(null)} style={styles.backTap}>
          <Text style={[styles.back, { color: ui.accent }]}>{t("conversations")}</Text>
        </TapPressable>
        <SectionCard title={activeThread?.title || t("conversations")}>
          {loadingMessages && !messages ? <LoadingState /> : null}
          {messagesError && !messages ? <ErrorState message={messagesError} onRetry={() => setReloadTick((n) => n + 1)} /> : null}
          {messages && messages.length === 0 ? <EmptyNote>{t("noMessages")}</EmptyNote> : null}
          {(messages ?? []).map((message) => (
            <View key={message.id} style={[styles.message, { borderBottomColor: ui.divider }]}>
              <View style={styles.messageHead}>
                <Text style={[styles.sender, { color: ui.text }]}>{message.sender_name}</Text>
                <Text style={[styles.when, { color: ui.textSubtle }]}>
                  {message.created_at ? formatDisplayDate(message.created_at, language) : ""}
                </Text>
              </View>
              <Text style={[styles.body, { color: ui.textMuted }]}>{message.body}</Text>
            </View>
          ))}
        </SectionCard>

        <SectionCard>
          <TextField
            label={t("messagePlaceholder")}
            value={draft}
            onChangeText={setDraft}
            multiline
            error={sendError || undefined}
          />
          <PrimaryButton
            label={t("send")}
            onPress={send}
            loading={sending}
            disabled={draft.trim().length === 0}
          />
        </SectionCard>
      </>
    )
  }

  if (threads.loading && !threads.data) return <LoadingState />
  if (threads.error && !threads.data) return <ErrorState message={threads.error} onRetry={threads.reload} />
  const items = threads.data?.items ?? []

  return (
    <>
      {items.length === 0 ? (
        <SectionCard>
          <EmptyNote>{t("noMessages")}</EmptyNote>
        </SectionCard>
      ) : (
        <SectionCard title={t("conversations")}>
          {items.map((thread) => (
            <TapPressable
              key={thread.id}
              label={thread.title || t("conversations")}
              onPress={() => setActiveId(thread.id)}
            >
              <View style={[styles.thread, { borderBottomColor: ui.divider }]}>
                <Text style={[styles.threadTitle, { color: ui.text }]} numberOfLines={1}>
                  {thread.title || t("conversations")}
                </Text>
                {thread.last_message ? (
                  <Text style={[styles.body, { color: ui.textMuted }]} numberOfLines={1}>
                    {thread.last_message}
                  </Text>
                ) : null}
                <DetailRow label={t("messages")} value={`${thread.message_count}`} />
              </View>
            </TapPressable>
          ))}
        </SectionCard>
      )}
    </>
  )
}

const styles = StyleSheet.create({
  back: { ...typeScale.label, paddingVertical: space.xs },
  backTap: { alignSelf: "flex-start" },
  thread: {
    paddingVertical: space.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: space.hair,
  },
  threadTitle: { ...typeScale.bodyStrong },
  message: {
    paddingVertical: space.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: space.hair,
  },
  messageHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: space.sm },
  sender: { ...typeScale.label, fontWeight: "700" },
  when: { ...typeScale.caption },
  body: { ...typeScale.caption },
})
