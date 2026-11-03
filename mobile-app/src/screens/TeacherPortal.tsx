import { useCallback, useEffect, useRef, useState } from "react"
import { FlatList, StyleSheet, Text, View } from "react-native"
import PortalScreen, { LoadingState, ErrorState, FreshnessBadge, SectionCard } from "../components/PortalScreen"
import { TapPressable } from "../components/ui/pressable"
import { useCachedResource } from "../hooks/useCachedResource"
import {
  fetchTeacherSubjects,
  fetchTeacherTimetable,
  fetchTeacherRoster,
  fetchMarksheet,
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
import { colors, type SchoolTheme } from "../theme/colors"
import { SessionExpiredError } from "../services/api"
import QrScanScreen, { type MarkOutcome } from "./QrScanScreen"
import type { ScannedStudent } from "../services/qr"
import { space, type as typeScale } from "../theme/tokens"
import { createThemedStyles, useTheme } from "../theme/theme"

interface TeacherPortalProps {
  schoolUrl: string
  theme: SchoolTheme
  onBack: () => void
  onSessionExpired: () => void
  initialView?: PortalView
  /** Open straight into the card scanner (home-screen "Scan card" entry). */
  initialScan?: boolean
}

type PortalView = "subjects" | "roster" | "timetable" | "attendance" | "marksheet"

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
  const { t } = useI18n()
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
    [schoolUrl, onSessionExpired, t, refreshQueue],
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
            : t("marksheet")

  if (scanOpen) {
    return (
      <QrScanScreen
        baseUrl={schoolUrl}
        theme={theme}
        contextLabel={scanContextLabel}
        onBack={() => setScanOpen(false)}
        onMarkPresent={selectedSubject && selectedSection ? markPresentByScan : undefined}
        onSessionExpired={onSessionExpired}
      />
    )
  }

  return (
    <PortalScreen theme={theme} title={title} onBack={onBack}>
      <TapPressable
        label={t("recheckConnection")}
        onPress={probeConnection}
        style={({ pressed }) => [styles.connectionRow, pressed && styles.dim]}
      >
        <View
          style={[
            styles.connectionDot,
            connection === "offline" && styles.connectionDotOffline,
            connection === "checking" && styles.connectionDotChecking,
          ]}
        />
        <Text style={styles.connectionText} numberOfLines={1}>
          {t(connectionLabelKey(connection) as TKey)}
        </Text>
        <Text style={styles.connectionAction}>{t("recheckConnection")}</Text>
      </TapPressable>
      {pendingCount > 0 ? (
        <TapPressable
          label={syncing ? t("syncing") : t("queuedItems").replace("{count}", String(pendingCount))}
          onPress={syncNow}
          style={({ pressed }) => [styles.syncBanner, pressed && styles.dim]}
        >
          <Text style={styles.syncBannerText}>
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
            <Text style={styles.syncBannerDetail} numberOfLines={2}>
              {t("queueFailed").replace("{reason}", queueError)}
            </Text>
          ) : null}
        </TapPressable>
      ) : null}
      <View style={styles.tabs}>
        <Tab active={view === "subjects"} label={t("mySubjects")} onPress={() => setView("subjects")} />
        <Tab active={view === "roster"} label={t("roster")} onPress={() => setView("roster")} />
        <Tab active={view === "timetable"} label={t("timetable")} onPress={() => setView("timetable")} />
        <Tab active={view === "attendance"} label={t("markAttendance")} onPress={() => setView("attendance")} />
        <Tab active={view === "marksheet"} label={t("marksheet")} onPress={() => setView("marksheet")} />
      </View>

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
  const { t } = useI18n()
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

function Tab({ active, label, onPress }: { active: boolean; label: string; onPress: () => void }) {
  return (
    <TapPressable label={label} selected={active} onPress={onPress} style={[styles.tab, active && styles.tabActive]}>
      <Text style={[styles.tabText, active && styles.tabTextActive]} numberOfLines={1}>
        {label}
      </Text>
    </TapPressable>
  )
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
  const { t } = useI18n()
  if (loading && !data) return <LoadingState />
  if (error && !data) return <ErrorState message={error} onRetry={onRetry} />
  if (!data) return null
  return (
    <>
      <FreshnessBadge freshness={freshness} />
      {data.length === 0 ? (
        <SectionCard>
          <Text style={styles.empty}>{t("noSubjects")}</Text>
        </SectionCard>
      ) : (
        data.map((s) => (
          <SectionCard key={s.id}>
            <Text style={styles.name}>{s.name}</Text>
            <Text style={styles.meta}>{s.code}</Text>
          </SectionCard>
        ))
      )}
    </>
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
  const { t } = useI18n()
  if (!subjects || subjects.length === 0) return null
  return (
    <View style={styles.chips}>
      <Text style={styles.chipLabel}>{t("selectSubject")}</Text>
      <FlatList
        horizontal
        data={subjects}
        keyExtractor={(s) => s.id}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chipsRow}
        renderItem={({ item: s }) => (
          <TapPressable
            label={s.name}
            selected={subjectId === s.id}
            onPress={() => onSubject(s.id)}
            style={[styles.chip, subjectId === s.id && styles.chipActive]}
          >
            <Text style={[styles.chipText, subjectId === s.id && styles.chipTextActive]}>{s.name}</Text>
          </TapPressable>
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
  const { t } = useI18n()
  if (sections.length === 0) return null
  return (
    <View style={styles.chips}>
      <Text style={styles.chipLabel}>{t("filterSection")}</Text>
      <FlatList
        horizontal
        data={sections}
        keyExtractor={(s) => s.id}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chipsRow}
        ListHeaderComponent={
          <TapPressable
            label={t("allSections")}
            selected={!sectionId}
            onPress={() => onSection("")}
            style={[styles.chip, !sectionId && styles.chipActive]}
          >
            <Text style={[styles.chipText, !sectionId && styles.chipTextActive]}>{t("allSections")}</Text>
          </TapPressable>
        }
        renderItem={({ item: s }) => (
          <TapPressable
            label={s.name}
            selected={sectionId === s.id}
            onPress={() => onSection(s.id)}
            style={[styles.chip, sectionId === s.id && styles.chipActive]}
          >
            <Text style={[styles.chipText, sectionId === s.id && styles.chipTextActive]}>{s.name}</Text>
          </TapPressable>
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
  const { t } = useI18n()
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
      {roster.sessionExpired ? <Text style={styles.empty}>{t("sessionExpired")}</Text> : null}
      {roster.loading && !roster.data ? <LoadingState /> : null}
      {roster.error && !roster.data ? <ErrorState message={roster.error} onRetry={roster.reload} /> : null}
      {roster.data ? (
        roster.data.length === 0 ? (
          <SectionCard>
            <Text style={styles.empty}>{t("noStudents")}</Text>
          </SectionCard>
        ) : (
          roster.data.map((s) => (
            <SectionCard key={s.id}>
              <Text style={styles.name}>
                {s.first_name} {s.last_name}
              </Text>
              <Text style={styles.meta}>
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
  const { t } = useI18n()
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
                <Text style={styles.time}>
                  {e.start_time.slice(0, 5)}–{e.end_time.slice(0, 5)}
                </Text>
                <Text style={styles.subject} numberOfLines={1}>
                  {subjectName(e.subject_id)}
                </Text>
                <Text style={styles.room}>{e.section_id.slice(0, 8)}</Text>
              </View>
            ))}
          </SectionCard>
        )
      })}
      {data.length === 0 ? (
        <SectionCard>
          <Text style={styles.empty}>{t("noTimetable")}</Text>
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
  const { t } = useI18n()
  const { accentText } = useTheme()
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
        <TapPressable
          label={t("markMode")}
          selected={mode === "mark"}
          onPress={() => setMode("mark")}
          style={[styles.modeChip, mode === "mark" && styles.modeChipActive]}
        >
          <Text style={[styles.modeChipText, mode === "mark" && styles.modeChipTextActive]}>{t("markMode")}</Text>
        </TapPressable>
        <TapPressable
          label={t("fixMode")}
          selected={mode === "fix"}
          onPress={() => setMode("fix")}
          style={[styles.modeChip, mode === "fix" && styles.modeChipActive]}
        >
          <Text style={[styles.modeChipText, mode === "fix" && styles.modeChipTextActive]}>{t("fixMode")}</Text>
        </TapPressable>
        <TapPressable
          label={t("scanTitle")}
          accessibilityHint={t("scanFrameHint")}
          onPress={onScan}
          style={[styles.modeChip, styles.scanChip]}
        >
          <Text style={[styles.modeChipText, styles.scanChipText]}>{t("scanTitle")}</Text>
        </TapPressable>
      </View>
      {/* Feedback belongs to both modes: a corrected mark needs its confirmation
          just as much as a saved register does. */}
      {error ? <Text role="alert" style={styles.error}>{error}</Text> : null}
      {message ? <Text role="alert" style={styles.success}>{message}</Text> : null}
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
          {roster.sessionExpired ? <Text style={styles.empty}>{t("sessionExpired")}</Text> : null}
          {roster.loading && !roster.data ? <LoadingState /> : null}
          {roster.error && !roster.data ? <ErrorState message={roster.error} onRetry={roster.reload} /> : null}
          {roster.data ? (
            roster.data.length === 0 ? (
              <SectionCard>
                <Text style={styles.empty}>{t("noStudents")}</Text>
              </SectionCard>
            ) : (
              <>
                {roster.data.map((s) => (
                  <SectionCard key={s.id}>
                    <Text style={styles.name}>
                      {s.first_name} {s.last_name}
                    </Text>
                    <Text style={styles.meta}>{s.student_id}</Text>
                    <StatusRow studentId={s.id} value={marks[s.id] ?? "present"} onChange={(v) => setMarks((m) => ({ ...m, [s.id]: v }))} />
                  </SectionCard>
                ))}
                <TapPressable
                  label={t("saveAttendance")}
                  onPress={save}
                  disabled={busy}
                  style={({ pressed }) => [styles.button, { backgroundColor: colors.primary }, (busy || pressed) && styles.dim]}
                >
                  <Text style={[styles.buttonText, { color: accentText }]}>
                    {busy ? t("syncing") : t("saveAttendance")}
                  </Text>
                </TapPressable>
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
  const { t } = useI18n()
  if (sessionExpired) return <Text style={styles.empty}>{t("sessionExpired")}</Text>
  if (loading && !data) return <LoadingState />
  if (error && !data) return <ErrorState message={error} onRetry={onRetry} />
  if (!data) return null
  if (data.length === 0) {
    return (
      <SectionCard>
        <Text style={styles.empty}>{t("noMarksToFix")}</Text>
      </SectionCard>
    )
  }
  return (
    <>
      {data.map((r) => (
        <SectionCard key={r.id}>
          <Text style={styles.name}>{r.student_name || r.student_id || "—"}</Text>
          <Text style={styles.meta}>{r.date}</Text>
          <StatusRow studentId={r.id} value={r.status} onChange={(v) => !busy && onFix(r.id, v)} />
        </SectionCard>
      ))}
    </>
  )
}

function StatusRow({ studentId, value, onChange }: { studentId: string; value: string; onChange: (v: string) => void }) {
  const { t } = useI18n()
  const options = [
    { key: "present", label: t("present") },
    { key: "absent", label: t("absent") },
    { key: "late", label: t("late") },
    { key: "excused", label: t("excused") },
  ]
  return (
    <View style={styles.statusRow}>
      {options.map((o) => (
        <TapPressable
          key={o.key}
          label={o.label}
          selected={value === o.key}
          onPress={() => onChange(o.key)}
          style={[styles.statusChip, value === o.key && styles.statusChipActive]}
        >
          <Text style={[styles.statusText, value === o.key && styles.statusTextActive]}>{o.label}</Text>
        </TapPressable>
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
  const { t } = useI18n()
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
          <Text style={styles.empty}>{t("chooseClassFirst")}</Text>
        </SectionCard>
      ) : marksheet.loading ? (
        <LoadingState />
      ) : marksheet.error ? (
        <ErrorState message={marksheet.error} onRetry={marksheet.reload} />
      ) : marksheet.data ? (
        <MarksheetBody data={marksheet.data} />
      ) : null}
    </>
  )
}

function MarksheetBody({ data }: { data: Marksheet }) {
  const { t } = useI18n()
  if (data.exams.length === 0) {
    return (
      <SectionCard>
        <Text style={styles.empty}>{t("noMarksheet")}</Text>
      </SectionCard>
    )
  }
  return (
    <SectionCard title={data.section_name}>
      {data.students.map((s) => (
        <View key={s.id} style={styles.marksheetRow}>
          <Text style={styles.marksheetName} numberOfLines={1}>
            {s.full_name}
          </Text>
          {data.exams.map((e) => (
            <Text key={e.id} style={styles.marksheetScore}>
              {s.results[e.id] != null ? s.results[e.id] : "—"}
            </Text>
          ))}
          <Text style={styles.marksheetAvg}>{s.average != null ? s.average : "—"}</Text>
        </View>
      ))}
      <View style={styles.marksheetRow}>
        <Text style={styles.marksheetLabel}>{t("student")}</Text>
        {data.exams.map((e) => (
          <Text key={e.id} style={styles.marksheetScore} numberOfLines={1}>
            {e.name.length > 4 ? e.name.slice(0, 4) : e.name}
          </Text>
        ))}
        <Text style={styles.marksheetLabel}>{t("average")}</Text>
      </View>
    </SectionCard>
  )
}

const styles = createThemedStyles({
  tabs: {
    flexDirection: "row",
    backgroundColor: colors.sunken,
    borderRadius: 12,
    padding: 4,
    marginBottom: space.md,
  },
  tab: { flex: 1, paddingVertical: space.sm, borderRadius: 9, alignItems: "center" },
  tabActive: { backgroundColor: colors.accentSurface },
  tabText: { ...typeScale.caption, fontWeight: "600", color: colors.textSecondary },
  tabTextActive: { color: colors.primary },
  syncBanner: {
    backgroundColor: colors.warningSurface,
    borderRadius: 10,
    padding: space.sm,
    marginBottom: space.sm,
    alignItems: "center",
  },
  syncBannerDetail: { ...typeScale.caption, fontWeight: "400", color: colors.warning, marginTop: 4 },
  connectionRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginBottom: space.sm,
  },
  connectionDot: { width: 9, height: 9, borderRadius: 5, backgroundColor: colors.success },
  connectionDotOffline: { backgroundColor: colors.error },
  connectionDotChecking: { backgroundColor: colors.warning },
  connectionText: { ...typeScale.caption, fontWeight: "700", color: colors.textPrimary, flexShrink: 1 },
  connectionAction: { ...typeScale.caption, fontWeight: "400", color: colors.primary, marginLeft: "auto" },
  syncBannerText: { ...typeScale.caption, fontWeight: "700", color: colors.warning },
  name: { ...typeScale.body, fontWeight: "800", color: colors.textPrimary },
  meta: { ...typeScale.caption, fontWeight: "400", color: colors.textSecondary, marginTop: 2 },
  empty: { ...typeScale.caption, fontWeight: "400", color: colors.textSecondary, paddingVertical: space.xs },
  chips: { marginBottom: space.sm },
  chipLabel: { ...typeScale.caption, fontWeight: "600", color: colors.textSecondary, marginBottom: space.xs },
  chipsRow: { gap: 8, paddingRight: 8 },
  chip: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: space.xs,
  },
  chipActive: { backgroundColor: colors.accentSurface, borderColor: colors.primary },
  chipText: { ...typeScale.caption, fontWeight: "600", color: colors.textPrimary },
  chipTextActive: { color: colors.primary, fontWeight: "700" },
  rowBetween: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingVertical: 4 },
  time: { ...typeScale.caption, fontWeight: "700", color: colors.textSecondary, width: 58 },
  subject: { ...typeScale.label, fontWeight: "400", color: colors.textPrimary, flex: 1, marginHorizontal: 8 },
  room: { ...typeScale.caption, fontWeight: "400", color: colors.textSecondary },
  statusRow: { flexDirection: "row", gap: space.xs, marginTop: space.sm, flexWrap: "wrap" },
  modeRow: { flexDirection: "row", gap: 8, marginBottom: space.sm },
  modeChip: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 999,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
  },
  modeChipActive: { backgroundColor: colors.accentSurface, borderColor: colors.primary },
  modeChipText: { ...typeScale.caption, fontWeight: "600", color: colors.textSecondary },
  modeChipTextActive: { color: colors.primary, fontWeight: "700" },
  scanChip: { borderWidth: 1, borderColor: colors.borderStrong },
  scanChipText: { color: colors.primary },
  statusChip: {
    backgroundColor: colors.surface,
    borderRadius: 999,
    paddingHorizontal: space.sm,
    paddingVertical: space.xs,
  },
  statusChipActive: { backgroundColor: colors.accentSurface, borderWidth: 1, borderColor: colors.primary },
  statusText: { ...typeScale.caption, fontWeight: "400", color: colors.textSecondary },
  statusTextActive: { fontWeight: "700" },
  button: {
    borderRadius: 12,
    paddingVertical: space.md,
    alignItems: "center",
    marginTop: 12,
  },
  buttonText: { ...typeScale.bodyStrong },
  error: { ...typeScale.caption, fontWeight: "400", color: colors.error, marginTop: 8 },
  success: { ...typeScale.caption, fontWeight: "700", color: colors.success, marginTop: 8 },
  dim: { opacity: 0.7 },
  marksheetRow: { flexDirection: "row", alignItems: "center", paddingVertical: 4, gap: space.xs },
  marksheetName: { flex: 2, ...typeScale.caption, fontWeight: "400", color: colors.textPrimary },
  marksheetScore: { width: 32, textAlign: "center", ...typeScale.caption, fontWeight: "400", color: colors.textSecondary },
  marksheetAvg: { width: 40, textAlign: "center", ...typeScale.caption, fontWeight: "700", color: colors.textPrimary },
  marksheetLabel: { flex: 2, ...typeScale.caption, fontWeight: "700", color: colors.textSecondary },
})
