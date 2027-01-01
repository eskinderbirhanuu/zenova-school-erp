"use client"

import { useEffect, useRef, useState } from "react"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { Loader2, Send } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { EmptyState } from "@/components/ui/empty-state"
import { ErrorState } from "@/components/ui/error-state"
import { LoadingState } from "@/components/ui/loading-state"
import { useChatMessages, useChatThreads } from "@/hooks/spine"
import { spineService, type ChatMessage, type ChatThread } from "@/services/spine"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    threads: "Conversations",
    pickThread: "Pick a conversation to read it.",
    empty: "No conversations yet",
    emptyHint: "A conversation starts when a teacher, parent or the school office opens one with you.",
    noMessages: "Nothing has been said yet.",
    placeholder: "Write a message…",
    send: "Send",
    sendFailed: "The message was not sent. Try again.",
    you: "You",
    typing: "Sending…",
    count: "{count} messages",
  },
  am: {
    threads: "ውይይቶች",
    pickThread: "ለማንበብ ውይይት ይምረጡ።",
    empty: "እስካሁን ውይይት የለም",
    emptyHint: "መምህር፣ ወላጅ ወይም የትምህርት ቤቱ ጽ/ቤት ውይይት ሲጀምር እዚህ ይታያል።",
    noMessages: "እስካሁን መልእክት አልተለዋወጠም።",
    placeholder: "መልእክት ይጻፉ…",
    send: "ላክ",
    sendFailed: "መልእክቱ አልተላከም። እንደገና ይሞክሩ።",
    you: "እርስዎ",
    typing: "በመላክ ላይ…",
    count: "{count} መልእክቶች",
  },
  om: {
    threads: "Mariiwwan",
    pickThread: "Marii dubbachuuf filadhu.",
    empty: "Ammaaf marii hin jiru",
    emptyHint: "Barsiisaan, maatiin yookaan waajjirri mana barumsaa marii yeroo banaa asitti mul'ata.",
    noMessages: "Ammaaf ergaa hin jiru.",
    placeholder: "Ergaa barreessi…",
    send: "Ergi",
    sendFailed: "Ergaan hin ergamne. Irra deebi'ii yaali.",
    you: "Ati",
    typing: "Ergaa jira…",
    count: "Ergaawwan {count}",
  },
  ti: {
    threads: "ዝርርባት",
    pickThread: "ንምንባብ ዝርርብ ምረጽ።",
    empty: "ክሳብ ሕጂ ዝርርብ የለን",
    emptyHint: "መምህር፣ ወላዲ ወይ ቤት ጽሕፈት ትምህርቲ ዝርርብ ምስ ከፈተ ኣብዚ ይርአ።",
    noMessages: "ክሳብ ሕጂ መልእኽቲ ኣልተለዋወጠን።",
    placeholder: "መልእኽቲ ጻሓፍ…",
    send: "ስደድ",
    sendFailed: "መልእኽቲ ኣይተላእከን። እንደገና ፈትን።",
    you: "ንስኻ",
    typing: "ይስደድ ኣሎ…",
    count: "{count} መልእኽትታት",
  },
} as const

interface ThreadListProps {
  threads: ChatThread[]
  activeId?: string
  onSelect: (id: string) => void
  labels: { threads: string; pickThread: string; empty: string; emptyHint: string; count: string }
}

export function ChatThreadList({ threads, activeId, onSelect, labels }: ThreadListProps) {
  if (threads.length === 0) {
    return <EmptyState title={labels.empty} description={labels.emptyHint} />
  }
  return (
    <ul className="space-y-1">
      {threads.map((thread) => (
        <li key={thread.id}>
          <button
            type="button"
            onClick={() => onSelect(thread.id)}
            className={`w-full rounded-lg border px-3 py-2 text-left transition-colors ${
              thread.id === activeId ? "border-primary bg-primary/5" : "border-transparent hover:bg-muted"
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="truncate text-sm font-medium">{thread.title || labels.threads}</span>
              <Badge variant="secondary">{labels.count.replace("{count}", String(thread.message_count))}</Badge>
            </div>
            {thread.last_message && (
              <p className="truncate text-xs text-muted-foreground">{thread.last_message}</p>
            )}
          </button>
        </li>
      ))}
    </ul>
  )
}

interface ConversationProps {
  messages: ChatMessage[]
  onSend: (body: string) => void
  sending?: boolean
  error?: string
  labels: { noMessages: string; placeholder: string; send: string; typing: string }
}

export function ChatConversation({ messages, onSend, sending, error, labels }: ConversationProps) {
  const [draft, setDraft] = useState("")
  const endRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" })
  }, [messages.length])

  const submit = () => {
    const body = draft.trim()
    if (!body) return
    onSend(body)
    setDraft("")
  }

  return (
    <div className="flex h-full flex-col gap-3">
      <div className="min-h-[16rem] flex-1 space-y-3 overflow-y-auto pr-1">
        {messages.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">{labels.noMessages}</p>
        ) : (
          messages.map((message) => (
            <div key={message.id} className="rounded-lg border bg-card px-3 py-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-muted-foreground">{message.sender_name}</span>
                <span className="text-xs text-muted-foreground">
                  {message.created_at ? new Date(message.created_at).toLocaleString() : ""}
                </span>
              </div>
              <p className="whitespace-pre-wrap text-sm">{message.body}</p>
            </div>
          ))
        )}
        <div ref={endRef} />
      </div>

      {error && <p className="text-sm text-destructive">{error}</p>}

      <div className="flex items-end gap-2">
        <textarea
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey) {
              event.preventDefault()
              submit()
            }
          }}
          rows={2}
          placeholder={labels.placeholder}
          className="flex-1 resize-none rounded-lg border px-3 py-2 text-sm"
        />
        <Button type="button" onClick={submit} disabled={sending || draft.trim().length === 0}>
          {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
          <span className="ml-2">{sending ? labels.typing : labels.send}</span>
        </Button>
      </div>
    </div>
  )
}

/** The shared chat surface: thread list on the left, the open conversation on the right. */
export function ChatPanel() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const queryClient = useQueryClient()
  const threadsQuery = useChatThreads()
  const threads = threadsQuery.data?.items ?? []
  const [selectedId, setSelectedId] = useState<string | undefined>(undefined)
  // Fall back to the first thread when nothing is selected or the selection vanished.
  const activeId = threads.some((thread) => thread.id === selectedId) ? selectedId : threads[0]?.id

  const messagesQuery = useChatMessages(activeId)
  const messages = messagesQuery.data?.items ?? []

  const send = useMutation({
    mutationFn: (body: string) => spineService.postChatMessage(activeId as string, body),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["spine", "chat", "messages", activeId ?? ""] })
      queryClient.invalidateQueries({ queryKey: ["spine", "chat", "threads"] })
    },
  })

  if (threadsQuery.isLoading) return <LoadingState />
  if (threadsQuery.isError) return <ErrorState onRetry={() => threadsQuery.refetch()} />

  return (
    <div className="grid gap-4 lg:grid-cols-[18rem_1fr]">
      <Card>
        <CardHeader>
          <CardTitle>{t.threads}</CardTitle>
        </CardHeader>
        <CardContent>
          <ChatThreadList threads={threads} activeId={activeId} onSelect={setSelectedId} labels={t} />
        </CardContent>
      </Card>

      <Card>
        <CardContent className="pt-6">
          {!activeId ? (
            <p className="py-16 text-center text-sm text-muted-foreground">{t.pickThread}</p>
          ) : messagesQuery.isLoading ? (
            <LoadingState />
          ) : messagesQuery.isError ? (
            <ErrorState onRetry={() => messagesQuery.refetch()} />
          ) : (
            <ChatConversation
              messages={messages}
              onSend={(body) => send.mutate(body)}
              sending={send.isPending}
              error={send.isError ? t.sendFailed : undefined}
              labels={t}
            />
          )}
        </CardContent>
      </Card>
    </div>
  )
}
