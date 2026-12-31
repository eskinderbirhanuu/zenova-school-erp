import { fireEvent, render, screen } from "@testing-library/react"
import { beforeAll, describe, expect, it, vi } from "vitest"
import { ChatConversation, ChatThreadList } from "./chat-panel"
import type { ChatMessage, ChatThread } from "@/services/spine"

beforeAll(() => {
  Element.prototype.scrollIntoView = vi.fn()
})

const LABELS = {
  threads: "Conversations",
  pickThread: "Pick a conversation to read it.",
  empty: "No conversations yet",
  emptyHint: "A conversation starts when someone opens one with you.",
  noMessages: "Nothing has been said yet.",
  placeholder: "Write a message…",
  send: "Send",
  typing: "Sending…",
  count: "{count} messages",
}

const THREADS: ChatThread[] = [
  {
    id: "t1",
    thread_type: "parent_teacher",
    title: "Hanna's maths",
    student_id: "s1",
    last_message: "She did well today",
    last_message_at: "2026-12-31T08:00:00",
    message_count: 2,
  },
  {
    id: "t2",
    thread_type: "parent_teacher",
    title: "Grade 8 outing",
    student_id: null,
    last_message: "",
    last_message_at: null,
    message_count: 0,
  },
]

const MESSAGES: ChatMessage[] = [
  { id: "m1", sender_id: "u1", sender_name: "Ms. Bekele", body: "Hello", kind: "text", created_at: null },
  { id: "m2", sender_id: "u2", sender_name: "Parent", body: "Thank you", kind: "text", created_at: null },
]

describe("ChatThreadList", () => {
  it("renders the empty state when there is nothing to read", () => {
    render(<ChatThreadList threads={[]} labels={LABELS} onSelect={() => {}} />)
    expect(screen.getByText("No conversations yet")).toBeDefined()
    expect(screen.getByText(LABELS.emptyHint)).toBeDefined()
  })

  it("shows each conversation with its message count and last line", () => {
    render(<ChatThreadList threads={THREADS} activeId="t1" labels={LABELS} onSelect={() => {}} />)
    expect(screen.getByText("Hanna's maths")).toBeDefined()
    expect(screen.getByText("She did well today")).toBeDefined()
    expect(screen.getByText("2 messages")).toBeDefined()
    expect(screen.getByText("0 messages")).toBeDefined()
  })

  it("reports the picked conversation", () => {
    const onSelect = vi.fn()
    render(<ChatThreadList threads={THREADS} labels={LABELS} onSelect={onSelect} />)
    fireEvent.click(screen.getByText("Grade 8 outing"))
    expect(onSelect).toHaveBeenCalledWith("t2")
  })
})

describe("ChatConversation", () => {
  it("reads the messages in order", () => {
    render(<ChatConversation messages={MESSAGES} onSend={() => {}} labels={LABELS} />)
    expect(screen.getByText("Hello")).toBeDefined()
    expect(screen.getByText("Thank you")).toBeDefined()
    expect(screen.getByText("Ms. Bekele")).toBeDefined()
  })

  it("says so when a conversation is empty", () => {
    render(<ChatConversation messages={[]} onSend={() => {}} labels={LABELS} />)
    expect(screen.getByText(LABELS.noMessages)).toBeDefined()
  })

  it("does not send a blank message and clears the draft after sending", () => {
    const onSend = vi.fn()
    render(<ChatConversation messages={MESSAGES} onSend={onSend} labels={LABELS} />)
    const box = screen.getByPlaceholderText(LABELS.placeholder)
    fireEvent.change(box, { target: { value: "   " } })
    fireEvent.keyDown(box, { key: "Enter" })
    expect(onSend).not.toHaveBeenCalled()

    fireEvent.change(box, { target: { value: "  See you Monday  " } })
    fireEvent.keyDown(box, { key: "Enter" })
    expect(onSend).toHaveBeenCalledWith("See you Monday")
    expect((box as HTMLTextAreaElement).value).toBe("")
  })

  it("surfaces a failed send", () => {
    render(<ChatConversation messages={MESSAGES} onSend={() => {}} error="Try again" labels={LABELS} />)
    expect(screen.getByText("Try again")).toBeDefined()
  })
})
