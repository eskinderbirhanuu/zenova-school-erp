import { apiGet, apiPost } from "./api"

/** A conversation between a parent and a teacher (or teacher ↔ director). */
export interface ChatThreadItem {
  id: string
  thread_type: string
  parent_id?: string | null
  student_id?: string | null
  teacher_id?: string | null
  director_id?: string | null
  subject?: string | null
  last_message_at?: string | null
  last_message_preview?: string | null
  created_at?: string | null
}

export interface ChatMessageItem {
  id: string
  thread_id: string
  sender_id: string
  sender_role?: string | null
  message_kind: string
  body: string
  created_at?: string | null
  read_at?: string | null
}

export interface ChatThreadCreate {
  thread_type?: "parent_teacher" | "teacher_director" | "class_group"
  parent_id?: string | null
  student_id?: string | null
  teacher_id?: string | null
  subject?: string | null
  message?: string | null
}

/** All conversations the signed-in user takes part in. */
export function fetchChatThreads(baseUrl: string): Promise<ChatThreadItem[]> {
  return apiGet<ChatThreadItem[]>(baseUrl, "/chat/threads")
}

/** Full history of one conversation. */
export function fetchChatMessages(baseUrl: string, threadId: string): Promise<ChatMessageItem[]> {
  return apiGet<ChatMessageItem[]>(baseUrl, `/chat/threads/${threadId}/messages`)
}

/** Post a message (plain chat text or a structured teacher note). */
export function sendChatMessage(
  baseUrl: string,
  threadId: string,
  body: string,
  messageKind: "text" | "note" = "text",
): Promise<ChatMessageItem> {
  return apiPost<ChatMessageItem>(baseUrl, `/chat/threads/${threadId}/messages`, {
    body,
    message_kind: messageKind,
  })
}

/** Open (or reuse) a conversation. */
export function createChatThread(
  baseUrl: string,
  payload: ChatThreadCreate,
): Promise<ChatThreadItem> {
  return apiPost<ChatThreadItem>(baseUrl, "/chat/threads", payload)
}
