import { useCallback, useEffect, useRef, useState } from "react"
import { FlatList, StyleSheet, Text, View } from "react-native"
import PortalScreen, {
  EmptyNote,
  ErrorState,
  FreshnessBadge,
  LoadingState,
  SectionCard,
} from "../components/PortalScreen"
import { PrimaryButton, SecondaryButton } from "../components/ui/button"
import { Hero } from "../components/ui/hero"
import { Avatar } from "../components/ui/avatar"
import { BottomSheet } from "../components/ui/bottom-sheet"
import { TabBar, type TabItem } from "../components/ui/tab-bar"
import { TapPressable } from "../components/ui/pressable"
import { TextField } from "../components/ui/text-field"
import { useCachedResource } from "../hooks/useCachedResource"
import {
  fetchTeacherSubjects,
  fetchTeacherTimetable,
  fetchTeacherRoster,
  fetchMarksheet,
  saveExamResult,
  fetchSectionAttendance,
  submitAttendance,
  fixAttendance,
  type TeacherSubject,
  type TimetableEntry,
  type Marksheet,
  type AttendanceRecord,
} from "../services/teacher"
import { enqueueAttendance, drainAttendanceQueue, getPendingAttendance } from "../services/queue"
import { checkConnection, type ConnectionState } from "../services/connection"
import { connectionLabelKey } from "../services/connectionMode"
import { useI18n } from "../i18n"
import { formatDisplayDate } from "../lib/ethiopian-date"
import type { SchoolTheme } from "../theme/colors"
import { SessionExpiredError } from "../services/api"
import QrScanScreen, { type MarkOutcome } from "./QrScanScreen"
import ChatView from "../components/ChatView"
import type { ScannedStudent } from "../services/qr"
import { radius as radiusTokens, space, type as typeScale } from "../theme/tokens"
import { useTheme } from "../theme/theme"

interface TeacherPortalProps {
  schoolUrl: string
  theme: SchoolTheme
  onBack: () => void
  onSessionExpired: () => void
  initialView?: PortalView
  /** Open straight into the card scanner (home-screen "Scan card" entry). */
  initialScan?: boolean
}

type PortalView = "subjects" | "roster" | "timetable" | "attendance" | "marksheet" | "chat"

const SUBJECTS_CACHE = "zenova.cache.teacher.subjects"
const TIMETABLE_CACHE = "zenova.cache.teacher.timetable"

type TKey = Parameters<ReturnType<typeof useI18n>["t"]>[0]

const DAY_KEYS: Record<number, TKey> = {
  0: "dayMonday",
  1: "dayTuesday",
  2: "dayWednesday",
  3: "dayThursday",
  4: "dayFriday",
  5: "daySaturday",
  6: "daySunday",
}

const WEEKDAYS = [0, 1, 2, 3, 4, 5, 6]

export default function TeacherPortal({
  schoolUrl,
  theme,
  onBack,
  onSessionExpired,
  initialView,
  initialScan,
}: TeacherPortalProps) {
  const { t, language } = useI18n()
  const ui = useTheme()
  const [view, setView] = useState<PortalView>(initialView ?? "subjects")
  const [selectedSubject, setSelectedSubject] = useState<string>("")
  const [selectedSection, setSelectedSection] = useState<string>("")
  const [pendingCount, setPendingCount] = useState(0)
  const [syncing, setSyncing] = useState(false)
  const [queueError, setQueueError] = useState("")
  const [nextRetryAt, setNextRetryAt] = useState<number | null>(null)
  const [retryTick, setRetryTick] = useState(Date.now())
  const [connection, setConnection] = useState<ConnectionState>("checking")
  const syncingRef = useRef(false)
  const probingRef = useRef(false)
  const [scanOpen, setScanOpen] = useState(initialScan ?? false)
  const [moreOpen, setMoreOpen] = useState(false)
  // Bumped after a scan marks someone so the attendance list re-reads the day's
  // records instead of showing a stale pre-scan list.
  const [attendanceEpoch, setAttendanceEpoch] = useState(0)

  const subjects = useCachedResource(
    useCallback(() => fetchTeacherSubjects(schoolUrl), [schoolUrl]),
    SUBJECTS_CACHE,
  )
  const timetable = useCachedResource(
    useCallback(() => fetchTeacherTimetable(schoolUrl), [schoolUrl]),
    TIMETABLE_CACHE,
  )

  const refreshQueue = useCallback(async () => {
    const pending = await getPendingAttendance()
    setPendingCount(pending.length)
  }, [])

  useEffect(() => {
    refreshQueue()
  }, [refreshQueue])

  /**
   * Show the teacher what the app is actually talking to (school LAN server vs
   * cloud) and whether it is reachable at all. A transport failure flips this
   * to "offline", which is what makes "queued for sync" believable.
   */
  const probeConnection = useCallback(async () => {
    if (probingRef.current) return
    probingRef.current = true
    setConnection("checking")
    try {
      setConnection(await checkConnection(schoolUrl))
    } finally {
      probingRef.current = false
    }
  }, [schoolUrl])

  useEffect(() => {
    probeConnection()
    const timer = setInterval(() => { probeConnection() }, 60_000)
    return () => { clearInterval(timer) }
  }, [probeConnection])

  useEffect(() => {
    if (view === "attendance" || view === "roster" || view === "marksheet") {
      if (!selectedSubject && subjects.data && subjects.data.length > 0) {
        setSelectedSubject(subjects.data[0].id)
      }
    }
  }, [view, selectedSubject, subjects.data])

  const sections = useMemoSections(timetable.data, selectedSubject)
  const scanContextLabel = (() => {
    const subject = subjects.data?.find((s) => s.id === selectedSubject)?.name
    const section = sections.find((s) => s.id === selectedSection)?.name
    return [subject, section].filter(Boolean).join(" · ") || null
  })()

  /**
   * Mark one scanned student present for today.
   * A single-record submission keyed by a unique idempotency key per scan, so a
   * repeated scan body cannot create a second attendance row (the backend
   * rejects the duplicate), and nothing is written on a failed verification.
   */
  const markPresentByScan = useCallback(
    async (student: ScannedStudent): Promise<MarkOutcome> => {
      const today = new Date().toISOString().slice(0, 10)
      const records = [{ student_id: student.id, date: today, status: "present" }]
      try {
        const result = await submitAttendance(
          schoolUrl,
          records,
          `scan-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`,
        )
        if (result.errors && result.errors.length > 0) {
          throw new Error(result.errors[0].reason)
        }
        setAttendanceEpoch((n) => n + 1)
        return "marked"
      } catch (err) {
        if (err instanceof SessionExpiredError) {
          onSessionExpired()
          throw new Error(t("sessionExpired"))
        }
        const status = err && typeof err === "object" && "status" in err
          ? (err as { status?: number }).status
          : undefined
        if (status === 403) throw new Error(t("attendanceWindow"))
        if (status !== undefined && status >= 400 && status < 500) {
          throw new Error(err instanceof Error ? err.message : t("loadFailed"))
        }
        // Transport failure: queue it, and say so rather than claiming it saved.
        await enqueueAttendance(schoolUrl, records)
        refreshQueue()
        void probeConnection()
        return "queued"
      }
    },
    [schoolUrl, onSessionExpired, t, refreshQueue, probeConnection],
  )

  const syncNow = useCallback(async () => {
    if (syncingRef.current) return
    syncingRef.current = true
    setSyncing(true)
    try {
      const status = await drainAttendanceQueue(schoolUrl)
      setPendingCount(status.pending)
      setQueueError(status.pending > 0 ? status.error : "")
      setNextRetryAt(status.pending > 0 ? status.nextAttemptAt ?? null : null)
      if (status.error) void probeConnection()
    } catch (err) {
      if (err instanceof SessionExpiredError) onSessionExpired()
    } finally {
      syncingRef.current = false
      setSyncing(false)
    }
  }, [schoolUrl, onSessionExpired, probeConnection])

  useEffect(() => {
    syncNow().catch(() => {})
  }, [syncNow])

  /**
   * Automatic retry. The queue applies bounded exponential backoff, so the
   * teacher only has to keep the app open: when the window elapses we try
   * again, and the 1s tick keeps the countdown honest without polling storage.
   */
  useEffect(() => {
    if (pendingCount === 0 || nextRetryAt === null) return
    const delay = Math.max(1_000, nextRetryAt - Date.now())
    const timer = setTimeout(() => { syncNow().catch(() => {}) }, delay)
    return () => { clearTimeout(timer) }
  }, [pendingCount, nextRetryAt, syncNow])

  useEffect(() => {
    if (pendingCount === 0) return
    const tick = setInterval(() => setRetryTick(Date.now()), 1_000)
    return () => { clearInterval(tick) }
  }, [pendingCount])

  if (subjects.sessionExpired || timetable.sessionExpired) {
    onSessionExpired()
  }

  const title =
    view === "subjects"
      ? t("mySubjects")
      : view === "roster"
        ? t("roster")
        : view === "timetable"
          ? t("timetable")
          : view === "attendance"
            ? t("markAttendance")
            : view === "marksheet"
              ? t("marksheet")
              : t("conversations")

  if (scanOpen) {
    return (
      <QrScanScreen
        baseUrl={schoolUrl}
        theme={theme}
        contextLabel={scanContextLabel}
        onBack={() => setScanOpen(false)}
        onMarkPresent={selectedSubject && selectedSection ? markPresentByScan : undefined}
        canRecordBehavior
        onSessionExpired={onSessionExpired}
      />
    )
  }

  // The floating pill bar carries the three things a teacher does every
  // lesson; the rest sit behind "More" so nothing became unreachable.
  const barItems: TabItem[] = [
    { key: "subjects", label: t("mySubjects"), icon: "home" },
    { key: "attendance", label: t("attendance"), icon: "check" },
    { key: "marksheet", label: t("marksheet"), icon: "book" },
    { key: "more", label: t("moreActions"), icon: "more" },
  ]
  const activeKey =
    view === "subjects" || view === "attendance" || view === "marksheet" ? view : "more"
  const moreDestinations: { value: PortalView; label: string }[] = [
    { value: "roster", label: t("roster") },
    { value: "timetable", label: t("timetable") },
    { value: "chat", label: t("conversations") },
  ]
  const tabBar = (
    <>
      <TabBar
        items={barItems}
        active={activeKey}
        onSelect={(key) => {
          if (key === "more") {
            setMoreOpen(true)
            return
          }
          setView(key as PortalView)
        }}
      />
      <BottomSheet
        visible={moreOpen}
        title={t("moreActions")}
        closeLabel={t("close")}
        onClose={() => setMoreOpen(false)}
      >
        {moreDestinations.map((destination) => (
          <TapPressable
            key={destination.value}
            label={destination.label}
            onPress={() => {
              setMoreOpen(false)
              setView(destination.value)
            }}
            style={styles.moreRow}
          >
            <Text style={[styles.moreLabel, { color: ui.text }]}>{destination.label}</Text>
          </TapPressable>
        ))}
      </BottomSheet>
    </>
  )

  const connectionColor =
    connection === "offline" ? ui.danger : connection === "checking" ? ui.warning : ui.success

  const today = new Date().getDay()
  const todaysEntries = (timetable.data ?? [])
    .filter((e) => e.day_of_week === WEEKDAYS[today])
    .sort((a, b) => (a.start_time > b.start_time ? 1 : -1))
  const nowMinutes = new Date().getHours() * 60 + new Date().getMinutes()
  const nextClass =
    todaysEntries.find((e) => Number(e.end_time.slice(0, 2)) * 60 + Number(e.end_time.slice(3, 5)) >= nowMinutes) ??
    todaysEntries[0]
  const laterToday = nextClass
    ? todaysEntries.slice(todaysEntries.findIndex((e) => e.id === nextClass.id) + 1)
    : []

  return (
    <PortalScreen title={title} onBack={onBack} tabBar={tabBar}>
      {nextClass ? (
        <Hero
          label={`${nextClass.start_time.slice(0, 5)}–${nextClass.end_time.slice(0, 5)}`}
          value={subjects.data?.find((s) => s.id === nextClass.subject_id)?.name ?? t("timetable")}
          detail={nextClass.section_id.slice(0, 8)}
          action={{
            label: t("markAttendance"),
            icon: "check",
            onPress: () => {
              setSelectedSubject(nextClass.subject_id)
              setSelectedSection(nextClass.section_id)
              setView("attendance")
            },
          }}
        />
      ) : null}
      {laterToday.length > 0 ? (
        <SectionCard title={t("laterToday")}>
          {laterToday.map((e) => (
            <View key={e.id} style={[styles.laterRow, { borderBottomColor: ui.divider }]}>
              <Text style={[styles.laterTime, { color: ui.textSubtle }]}>{e.start_time.slice(0, 5)}</Text>
              <Text style={[styles.laterSubject, { color: ui.text }]} numberOfLines={1}>
                {subjects.data?.find((s) => s.id === e.subject_id)?.name ?? t("timetable")}
              </Text>
            </View>
          ))}
        </SectionCard>
      ) : null}
      <TapPressable
        label={t("recheckConnection")}
        onPress={probeConnection}
        style={({ pressed }) => [
          styles.connectionRow,
          { backgroundColor: ui.surface, borderColor: ui.border },
          pressed ? styles.dim : undefined,
        ]}
      >
        <View style={[styles.connectionDot, { backgroundColor: connectionColor }]} />
        <Text style={[styles.connectionText, { color: ui.text }]} numberOfLines={1}>
          {t(connectionLabelKey(connection) as TKey)}
        </Text>
        <Text style={[styles.connectionAction, { color: ui.accent }]}>{t("recheckConnection")}</Text>
      </TapPressable>
      {pendingCount > 0 ? (
        <TapPressable
          label={syncing ? t("syncing") : t("queuedItems").replace("{count}", String(pendingCount))}
          onPress={syncNow}
          style={({ pressed }) => [
            styles.syncBanner,
            { backgroundColor: ui.warningSurface },
            pressed ? styles.dim : undefined,
          ]}
        >
          <Text style={[styles.syncBannerText, { color: ui.warning }]}>
            {syncing
              ? t("syncing")
              : nextRetryAt && nextRetryAt > retryTick
                ? t("retryWaiting").replace(
                    "{seconds}",
                    String(Math.max(1, Math.ceil((nextRetryAt - retryTick) / 1000))),
                  )
                : t("queuedItems").replace("{count}", String(pendingCount))}
          </Text>
          {queueError && !syncing ? (
            <Text style={[styles.syncBannerDetail, { color: ui.warning }]} numberOfLines={2}>
              {t("queueFailed").replace("{reason}", queueError)}
            </Text>
          ) : null}
        </TapPressable>
      ) : null}

      {view === "subjects" ? (
        <SubjectsView
          data={subjects.data}
          loading={subjects.loading}
          error={subjects.error}
          onRetry={subjects.reload}
          freshness={subjects.freshness}
        />
      ) : null}
      {view === "roster" ? (
        <RosterView
          schoolUrl={schoolUrl}
          subjects={subjects.data}
          subjectId={selectedSubject}
          onSubject={setSelectedSubject}
          sectionId={selectedSection}
          onSection={setSelectedSection}
          sections={sections}
          loading={subjects.loading}
        />
      ) : null}
      {view === "timetable" ? (
        <TimetableView
          data={timetable.data}
          subjects={subjects.data}
          loading={timetable.loading}
          error={timetable.error}
          onRetry={timetable.reload}
          freshness={timetable.freshness}
        />
      ) : null}
      {view === "attendance" ? (
        <AttendanceView
          key={attendanceEpoch}
          onScan={() => setScanOpen(true)}
          schoolUrl={schoolUrl}
          subjects={subjects.data}
          subjectId={selectedSubject}
          onSubject={setSelectedSubject}
          sectionId={selectedSection}
          onSection={setSelectedSection}
          sections={sections}
          onQueued={() => refreshQueue()}
          onSynced={() => refreshQueue()}
        />
      ) : null}
      {view === "chat" ? <ChatView baseUrl={schoolUrl} /> : null}
      {view === "marksheet" ? (
        <MarksheetView
          schoolUrl={schoolUrl}
          subjects={subjects.data}
          subjectId={selectedSubject}
          onSubject={setSelectedSubject}
          sectionId={selectedSection}
          onSection={setSelectedSection}
          sections={sections}
        />
      ) : null}
    </PortalScreen>
  )
}

function useMemoSections(timetable: TimetableEntry[] | null, subjectId: string): { id: string; name: string }[] {
  const { t, language } = useI18n()
  if (!timetable) return []
  const seen = new Set<string>()
  const out: { id: string; name: string }[] = []
  for (const e of timetable) {
    if (subjectId && e.subject_id !== subjectId) continue
    if (e.section_id && !seen.has(e.section_id)) {
      seen.add(e.section_id)
      out.push({ id: e.section_id, name: `${t("section")} ${e.section_id.slice(0, 8)}` })
    }
  }
  return out
}

function SubjectsView({
  data,
  loading,
  error,
  onRetry,
  freshness,
}: {
  data: TeacherSubject[] | null
  loading: boolean
  error: string
  onRetry: () => void
  freshness: number | null
}) {
  const { t, language } = useI18n()
  const ui = useTheme()
  if (loading && !data) return <LoadingState />
  if (error && !data) return <ErrorState message={error} onRetry={onRetry} />
  if (!data) return null
  return (
    <>
      <FreshnessBadge freshness={freshness} />
      {data.length === 0 ? (
        <SectionCard>
          <EmptyNote>{t("noSubjects")}</EmptyNote>
        </SectionCard>
      ) : (
        data.map((s) => (
          <SectionCard key={s.id}>
            <Text style={[styles.name, { color: ui.text }]}>{s.name}</Text>
            <Text style={[styles.meta, { color: ui.textMuted }]}>{s.code}</Text>
          </SectionCard>
        ))
      )}
    </>
  )
}

function SelectChip({
  label,
  active,
  onPress,
}: {
  label: string
  active: boolean
  onPress: () => void
}) {
  const ui = useTheme()
  return (
    <TapPressable
      label={label}
      selected={active}
      onPress={onPress}
      style={[
        styles.chip,
        {
          backgroundColor: active ? ui.accentSurface : ui.surface,
          borderColor: active ? ui.accent : ui.border,
        },
      ]}
    >
      <Text style={[styles.chipText, { color: active ? ui.accent : ui.text }]}>{label}</Text>
    </TapPressable>
  )
}

function SubjectPicker({
  subjects,
  subjectId,
  onSubject,
}: {
  subjects: TeacherSubject[] | null
  subjectId: string
  onSubject: (id: string) => void
}) {
  const { t, language } = useI18n()
  const ui = useTheme()
  if (!subjects || subjects.length === 0) return null
  return (
    <View style={styles.picker}>
      <Text style={[styles.pickerLabel, { color: ui.textMuted }]}>{t("selectSubject")}</Text>
      <FlatList
        horizontal
        data={subjects}
        keyExtractor={(s) => s.id}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chipsRow}
        renderItem={({ item: s }) => (
          <SelectChip label={s.name} active={subjectId === s.id} onPress={() => onSubject(s.id)} />
        )}
      />
    </View>
  )
}

function SectionPicker({
  sections,
  sectionId,
  onSection,
}: {
  sections: { id: string; name: string }[]
  sectionId: string
  onSection: (id: string) => void
}) {
  const { t, language } = useI18n()
  const ui = useTheme()
  if (sections.length === 0) return null
  return (
    <View style={styles.picker}>
      <Text style={[styles.pickerLabel, { color: ui.textMuted }]}>{t("filterSection")}</Text>
      <FlatList
        horizontal
        data={sections}
        keyExtractor={(s) => s.id}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chipsRow}
        ListHeaderComponent={
          <SelectChip label={t("allSections")} active={!sectionId} onPress={() => onSection("")} />
        }
        renderItem={({ item: s }) => (
          <SelectChip label={s.name} active={sectionId === s.id} onPress={() => onSection(s.id)} />
        )}
      />
    </View>
  )
}

function RosterView({
  schoolUrl,
  subjects,
  subjectId,
  onSubject,
  sectionId,
  onSection,
  sections,
  loading,
}: {
  schoolUrl: string
  subjects: TeacherSubject[] | null
  subjectId: string
  onSubject: (id: string) => void
  sectionId: string
  onSection: (id: string) => void
  sections: { id: string; name: string }[]
  loading: boolean
}) {
  const { t, language } = useI18n()
  const ui = useTheme()
  const roster = useCachedResource(
    useCallback(
      () => fetchTeacherRoster(schoolUrl, sectionId || undefined, subjectId || undefined),
      [schoolUrl, sectionId, subjectId],
    ),
    null,
  )
  if (loading) return <LoadingState />
  return (
    <>
      <SubjectPicker subjects={subjects} subjectId={subjectId} onSubject={onSubject} />
      <SectionPicker sections={sections} sectionId={sectionId} onSection={onSection} />
      {roster.sessionExpired ? <EmptyNote>{t("sessionExpired")}</EmptyNote> : null}
      {roster.loading && !roster.data ? <LoadingState /> : null}
      {roster.error && !roster.data ? <ErrorState message={roster.error} onRetry={roster.reload} /> : null}
      {roster.data ? (
        roster.data.length === 0 ? (
          <SectionCard>
            <EmptyNote>{t("noStudents")}</EmptyNote>
          </SectionCard>
        ) : (
          roster.data.map((s) => (
            <SectionCard key={s.id}>
              <Text style={[styles.name, { color: ui.text }]}>
                {s.first_name} {s.last_name}
              </Text>
              <Text style={[styles.meta, { color: ui.textMuted }]}>
                {s.student_id} • {s.grade_name}
                {s.section_name ? ` • ${s.section_name}` : ""}
              </Text>
            </SectionCard>
          ))
        )
      ) : null}
    </>
  )
}

function TimetableView({
  data,
  subjects,
  loading,
  error,
  onRetry,
  freshness,
}: {
  data: TimetableEntry[] | null
  subjects: TeacherSubject[] | null
  loading: boolean
  error: string
  onRetry: () => void
  freshness: number | null
}) {
  const { t, language } = useI18n()
  const ui = useTheme()
  if (loading && !data) return <LoadingState />
  if (error && !data) return <ErrorState message={error} onRetry={onRetry} />
  if (!data) return null
  const subjectName = (id: string) => subjects?.find((s) => s.id === id)?.name ?? id
  return (
    <>
      <FreshnessBadge freshness={freshness} />
      {WEEKDAYS.map((day) => {
        const entries = data.filter((e) => e.day_of_week === day).sort((a, b) => (a.start_time > b.start_time ? 1 : -1))
        if (entries.length === 0) return null
        const dayKey = DAY_KEYS[day] ?? "dayMonday"
        return (
          <SectionCard key={day} title={t(dayKey)}>
            {entries.map((e) => (
              <View key={e.id} style={styles.rowBetween}>
                <Text style={[styles.time, { color: ui.textMuted }]}>
                  {e.start_time.slice(0, 5)}–{e.end_time.slice(0, 5)}
                </Text>
                <Text style={[styles.subject, { color: ui.text }]} numberOfLines={1}>
                  {subjectName(e.subject_id)}
                </Text>
                <Text style={[styles.room, { color: ui.textMuted }]}>{e.section_id.slice(0, 8)}</Text>
              </View>
            ))}
          </SectionCard>
        )
      })}
      {data.length === 0 ? (
        <SectionCard>
          <EmptyNote>{t("noTimetable")}</EmptyNote>
        </SectionCard>
      ) : null}
    </>
  )
}

function AttendanceView({
  schoolUrl,
  subjects,
  subjectId,
  onSubject,
  sectionId,
  onSection,
  sections,
  onQueued,
  onSynced,
  onScan,
}: {
  schoolUrl: string
  subjects: TeacherSubject[] | null
  subjectId: string
  onSubject: (id: string) => void
  sectionId: string
  onSection: (id: string) => void
  sections: { id: string; name: string }[]
  onQueued: () => void
  onSynced: () => void
  /** Open the camera scanner (verify a card, and mark the student present). */
  onScan: () => void
}) {
  const { t, language } = useI18n()
  const ui = useTheme()
  const [mode, setMode] = useState<"mark" | "fix">("mark")
  const [marks, setMarks] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState("")
  const [error, setError] = useState("")

  const roster = useCachedResource(
    useCallback(
      () => fetchTeacherRoster(schoolUrl, sectionId || undefined, subjectId || undefined),
      [schoolUrl, sectionId, subjectId],
    ),
    null,
  )

  const today = new Date().toISOString().slice(0, 10)
  const existing = useCachedResource(
    useCallback(
      () => (mode === "fix" && sectionId ? fetchSectionAttendance(schoolUrl, sectionId, today) : Promise.resolve(null)),
      [schoolUrl, sectionId, mode, today],
    ),
    null,
  )

  useEffect(() => {
    if (roster.data) {
      const next: Record<string, string> = {}
      for (const s of roster.data) next[s.id] = "present"
      setMarks(next)
    }
  }, [roster.data])

  useEffect(() => {
    setError("")
    setMessage("")
  }, [mode])

  const save = useCallback(async () => {
    if (busy || !roster.data || roster.data.length === 0) return
    setBusy(true)
    setError("")
    setMessage("")
    const records = roster.data.map((s) => ({ student_id: s.id, date: today, status: marks[s.id] ?? "present" }))
    try {
      const result = await submitAttendance(schoolUrl, records, `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`)
      if (result.errors && result.errors.length > 0) {
        setError(result.errors[0].reason)
      } else {
        setMessage(t("attendanceSaved"))
        onSynced()
      }
    } catch (err) {
      if (err instanceof SessionExpiredError) {
        setError(t("sessionExpired"))
        return
      }
      const status = err && typeof err === "object" && "status" in err ? (err as { status?: number }).status : undefined
      if (status === 403) {
        setError(t("attendanceWindow"))
      } else {
        await enqueueAttendance(schoolUrl, records)
        setMessage(t("attendanceOfflineQueued"))
        onQueued()
      }
    } finally {
      setBusy(false)
    }
  }, [busy, roster.data, marks, schoolUrl, t, onQueued, onSynced, today])

  const fix = useCallback(
    async (recordId: string, status: string) => {
      if (busy) return
      setBusy(true)
      setError("")
      setMessage("")
      try {
        await fixAttendance(schoolUrl, recordId, { status })
        setMessage(t("markFixed"))
        existing.reload()
      } catch (err) {
        if (err instanceof SessionExpiredError) {
          setError(t("sessionExpired"))
          return
        }
        const statusCode = err && typeof err === "object" && "status" in err ? (err as { status?: number }).status : undefined
        if (statusCode === 403) setError(t("attendanceWindow"))
        else setError(err instanceof Error ? err.message : t("loadFailed"))
      } finally {
        setBusy(false)
      }
    },
    [busy, schoolUrl, t, existing],
  )

  return (
    <>
      <SubjectPicker subjects={subjects} subjectId={subjectId} onSubject={onSubject} />
      <SectionPicker sections={sections} sectionId={sectionId} onSection={onSection} />
      <View style={styles.modeRow}>
        <SelectChip label={t("markMode")} active={mode === "mark"} onPress={() => setMode("mark")} />
        <SelectChip label={t("fixMode")} active={mode === "fix"} onPress={() => setMode("fix")} />
        <TapPressable
          label={t("scanTitle")}
          accessibilityHint={t("scanFrameHint")}
          onPress={onScan}
          style={[styles.chip, { backgroundColor: ui.surface, borderColor: ui.borderStrong }]}
        >
          <Text style={[styles.chipText, { color: ui.accent }]}>{t("scanTitle")}</Text>
        </TapPressable>
      </View>
      {/* Feedback belongs to both modes: a corrected mark needs its confirmation
          just as much as a saved register does. */}
      {error ? (
        <Text role="alert" style={[styles.feedback, { color: ui.danger }]}>
          {error}
        </Text>
      ) : null}
      {message ? (
        <Text role="alert" style={[styles.feedback, { color: ui.success }]}>
          {message}
        </Text>
      ) : null}
      {mode === "fix" ? (
        <FixMarksView
          data={existing.data?.items ?? null}
          loading={existing.loading}
          error={existing.error}
          sessionExpired={existing.sessionExpired}
          onRetry={existing.reload}
          onFix={fix}
          busy={busy}
        />
      ) : null}
      {mode === "mark" ? (
        <>
          {roster.sessionExpired ? <EmptyNote>{t("sessionExpired")}</EmptyNote> : null}
          {roster.loading && !roster.data ? <LoadingState /> : null}
          {roster.error && !roster.data ? <ErrorState message={roster.error} onRetry={roster.reload} /> : null}
          {roster.data ? (
            roster.data.length === 0 ? (
              <SectionCard>
                <EmptyNote>{t("noStudents")}</EmptyNote>
              </SectionCard>
            ) : (
              <>
                {roster.data.map((s) => (
                  <SectionCard key={s.id}>
                    <View style={styles.rosterBody}>
                    <View style={styles.rosterRow}>
                      <Avatar initials={`${s.first_name?.slice(0, 1) ?? ""}${s.last_name?.slice(0, 1) ?? ""}`} />
                      <View style={styles.rosterText}>
                        <Text style={[styles.name, { color: ui.text }]} numberOfLines={1}>
                          {s.first_name} {s.last_name}
                        </Text>
                        <Text style={[styles.meta, { color: ui.textMuted }]} numberOfLines={1}>
                          {s.student_id}
                        </Text>
                      </View>
                    </View>
                    <StatusRow studentId={s.id} value={marks[s.id] ?? "present"} onChange={(v) => setMarks((m) => ({ ...m, [s.id]: v }))} />
                    </View>
                  </SectionCard>
                ))}
                <PrimaryButton
                  label={busy ? t("syncing") : t("saveAttendance")}
                  accessibilityLabel={t("saveAttendance")}
                  onPress={save}
                  disabled={busy}
                  loading={busy}
                  style={styles.saveButton}
                />
              </>
            )
          ) : null}
        </>
      ) : null}
    </>
  )
}

function FixMarksView({
  data,
  loading,
  error,
  sessionExpired,
  onRetry,
  onFix,
  busy,
}: {
  data: AttendanceRecord[] | null
  loading: boolean
  error: string
  sessionExpired: boolean
  onRetry: () => void
  onFix: (recordId: string, status: string) => void
  busy: boolean
}) {
  const { t, language } = useI18n()
  const ui = useTheme()
  if (sessionExpired) return <EmptyNote>{t("sessionExpired")}</EmptyNote>
  if (loading && !data) return <LoadingState />
  if (error && !data) return <ErrorState message={error} onRetry={onRetry} />
  if (!data) return null
  if (data.length === 0) {
    return (
      <SectionCard>
        <EmptyNote>{t("noMarksToFix")}</EmptyNote>
      </SectionCard>
    )
  }
  return (
    <>
      {data.map((r) => (
        <SectionCard key={r.id}>
          <Text style={[styles.name, { color: ui.text }]}>{r.student_name || r.student_id || "—"}</Text>
          <Text style={[styles.meta, { color: ui.textMuted }]}>{formatDisplayDate(r.date, language)}</Text>
          <StatusRow studentId={r.id} value={r.status} onChange={(v) => !busy && onFix(r.id, v)} />
        </SectionCard>
      ))}
    </>
  )
}

function StatusRow({ studentId, value, onChange }: { studentId: string; value: string; onChange: (v: string) => void }) {
  const { t, language } = useI18n()
  const options = [
    { key: "present", label: t("present") },
    { key: "absent", label: t("absent") },
    { key: "late", label: t("late") },
    { key: "excused", label: t("excused") },
  ]
  return (
    <View style={styles.statusRow} testID={`status-${studentId}`}>
      {options.map((o) => (
        <SelectChip key={o.key} label={o.label} active={value === o.key} onPress={() => onChange(o.key)} />
      ))}
    </View>
  )
}

function MarksheetView({
  schoolUrl,
  subjects,
  subjectId,
  onSubject,
  sectionId,
  onSection,
  sections,
}: {
  schoolUrl: string
  subjects: TeacherSubject[] | null
  subjectId: string
  onSubject: (id: string) => void
  sectionId: string
  onSection: (id: string) => void
  sections: { id: string; name: string }[]
}) {
  const { t, language } = useI18n()
  const marksheet = useCachedResource(
    useCallback(
      () => (subjectId && sectionId ? fetchMarksheet(schoolUrl, subjectId, sectionId) : Promise.resolve(null)),
      [schoolUrl, subjectId, sectionId],
    ),
    null,
  )
  return (
    <>
      <SubjectPicker subjects={subjects} subjectId={subjectId} onSubject={onSubject} />
      <SectionPicker sections={sections} sectionId={sectionId} onSection={onSection} />
      {!subjectId || !sectionId ? (
        <SectionCard>
          <EmptyNote>{t("chooseClassFirst")}</EmptyNote>
        </SectionCard>
      ) : marksheet.loading ? (
        <LoadingState />
      ) : marksheet.error ? (
        <ErrorState message={marksheet.error} onRetry={marksheet.reload} />
      ) : marksheet.data ? (
        <MarksheetBody data={marksheet.data} schoolUrl={schoolUrl} onSaved={marksheet.reload} />
      ) : null}
    </>
  )
}

function MarksheetBody({
  data,
  schoolUrl,
  onSaved,
}: {
  data: Marksheet
  schoolUrl: string
  onSaved: () => void
}) {
  const { t } = useI18n()
  const ui = useTheme()
  const [editing, setEditing] = useState<{ studentId: string; examId: string; value: string } | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState("")

  if (data.exams.length === 0) {
    return (
      <SectionCard>
        <EmptyNote>{t("noMarksheet")}</EmptyNote>
      </SectionCard>
    )
  }

  const save = async () => {
    if (!editing || saving) return
    const score = Number(editing.value.replace(",", "."))
    if (!editing.value.trim() || Number.isNaN(score)) {
      setError(t("enterScore"))
      return
    }
    setSaving(true)
    setError("")
    try {
      await saveExamResult(schoolUrl, {
        exam_id: editing.examId,
        student_id: editing.studentId,
        score,
      })
      setEditing(null)
      onSaved()
    } catch {
      setError(t("scoreNotSaved"))
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <SectionCard title={data.section_name}>
        {data.students.map((s) => (
          <View key={s.id} style={[styles.marksheetRow, { borderBottomColor: ui.divider }]}>
            <Text style={[styles.marksheetName, { color: ui.text }]} numberOfLines={1}>
              {s.full_name}
            </Text>
            {data.exams.map((e) => (
              <TapPressable
                key={e.id}
                label={t("enterScore")}
                onPress={() => {
                  setError("")
                  setEditing({ studentId: s.id, examId: e.id, value: String(s.results[e.id] ?? "") })
                }}
                style={styles.marksheetScoreTap}
              >
                <Text style={[styles.marksheetScore, { color: ui.accent }]}>
                  {s.results[e.id] != null ? s.results[e.id] : "—"}
                </Text>
              </TapPressable>
            ))}
            <Text style={[styles.marksheetAvg, { color: ui.text }]}>{s.average != null ? s.average : "—"}</Text>
          </View>
        ))}
        <View style={styles.marksheetRow}>
          <Text style={[styles.marksheetLabel, { color: ui.textMuted }]}>{t("student")}</Text>
          {data.exams.map((e) => (
            <Text key={e.id} style={[styles.marksheetScore, { color: ui.textMuted }]} numberOfLines={1}>
              {e.name.length > 4 ? e.name.slice(0, 4) : e.name}
            </Text>
          ))}
          <Text style={[styles.marksheetLabel, { color: ui.textMuted }]}>{t("average")}</Text>
        </View>
      </SectionCard>

      {editing ? (
        <SectionCard title={t("enterScore")}>
          <TextField
            label={t("score")}
            value={editing.value}
            onChangeText={(value) => setEditing({ ...editing, value })}
            keyboardType="decimal-pad"
            error={error || undefined}
          />
          <PrimaryButton
            label={t("save")}
            onPress={save}
            loading={saving}
            disabled={editing.value.trim().length === 0}
          />
          <SecondaryButton label={t("cancel")} onPress={() => setEditing(null)} />
        </SectionCard>
      ) : null}
    </>
  )
}

const styles = StyleSheet.create({
  moreRow: { paddingVertical: space.md },
  moreLabel: { ...typeScale.label },
  laterRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    paddingVertical: space.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  laterTime: { ...typeScale.caption, width: 48 },
  laterSubject: { ...typeScale.label, flex: 1 },
  rosterBody: { gap: space.sm },
  rosterRow: { flexDirection: "row", alignItems: "center", gap: space.md },
  rosterText: { flex: 1, minWidth: 0 },
  dim: { opacity: 0.7 },
  connectionRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radiusTokens.md,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    marginBottom: space.sm,
  },
  connectionDot: { width: 9, height: 9, borderRadius: radiusTokens.pill },
  connectionText: { ...typeScale.caption, fontWeight: "700", flexShrink: 1 },
  connectionAction: { ...typeScale.caption, marginLeft: "auto" },
  syncBanner: {
    borderRadius: radiusTokens.md,
    padding: space.sm,
    marginBottom: space.sm,
    alignItems: "center",
    gap: space.xs,
  },
  syncBannerText: { ...typeScale.caption, fontWeight: "700", textAlign: "center" },
  syncBannerDetail: { ...typeScale.caption, fontWeight: "400", textAlign: "center" },
  picker: { marginBottom: space.sm },
  pickerLabel: { ...typeScale.caption, marginBottom: space.xs },
  chipsRow: { gap: space.sm, paddingRight: space.sm },
  chip: {
    minHeight: 36,
    justifyContent: "center",
    borderWidth: 1,
    borderRadius: radiusTokens.pill,
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
  },
  chipText: { ...typeScale.caption, fontWeight: "600" },
  modeRow: { flexDirection: "row", flexWrap: "wrap", gap: space.sm, marginBottom: space.sm },
  name: { ...typeScale.bodyStrong, fontWeight: "800" },
  meta: { ...typeScale.caption, fontWeight: "400", marginTop: space.hair },
  feedback: { ...typeScale.caption, fontWeight: "600", marginTop: space.xs, marginBottom: space.xs },
  rowBetween: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: space.xs,
    gap: space.sm,
  },
  time: { ...typeScale.caption, fontWeight: "700", width: 58 },
  subject: { ...typeScale.label, fontWeight: "400", flex: 1 },
  room: { ...typeScale.caption, fontWeight: "400" },
  statusRow: { flexDirection: "row", gap: space.xs, marginTop: space.sm, flexWrap: "wrap" },
  saveButton: { marginTop: space.md },
  marksheetRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: space.xs,
    gap: space.xs,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  marksheetName: { flex: 2, ...typeScale.caption },
  marksheetScoreTap: { minWidth: 44, alignItems: "center" },
  marksheetScore: { width: 32, textAlign: "center", ...typeScale.caption },
  marksheetAvg: { width: 40, textAlign: "center", ...typeScale.caption, fontWeight: "700" },
  marksheetLabel: { flex: 2, ...typeScale.caption, fontWeight: "700" },
})
