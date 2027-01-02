"use client"

import { useCallback, useEffect, useState, useSyncExternalStore } from "react"
import { api, getToken, onTokenChange, setToken, type TeamMe } from "./api"

/**
 * Session store: one token + one `/team/me` profile shared by every mounted
 * component. Sign-in and sign-out in any component update all of them.
 */
interface SessionState {
  ready: boolean
  token: string
  me: TeamMe | null
  offline: boolean
}

let state: SessionState = { ready: false, token: "", me: null, offline: false }
const listeners = new Set<() => void>()
let booted = false
let meInflight: Promise<void> | null = null

function emit(next: Partial<SessionState>): void {
  state = { ...state, ...next }
  listeners.forEach((l) => l())
}

async function loadMe(): Promise<void> {
  if (!state.token) return
  if (meInflight) return meInflight
  meInflight = (async () => {
    const res = await api<TeamMe>("/team/me")
    if (res.ok && res.data) emit({ me: res.data, offline: false })
    else if (res.status === 401) emit({ token: "", me: null, offline: false })
    else emit({ offline: true })
  })().finally(() => {
    meInflight = null
  })
  return meInflight
}

function syncFromToken(): void {
  const token = getToken()
  if (token !== state.token) {
    emit({ token, me: token ? state.me : null })
  }
  if (token) void loadMe()
  else emit({ me: null, offline: false })
}

async function boot(): Promise<void> {
  if (booted) return
  booted = true
  const token = getToken()
  if (!token) {
    emit({ ready: true, token: "" })
    return
  }
  emit({ token })
  await loadMe()
  emit({ ready: true })
}

function subscribe(onChange: () => void): () => void {
  listeners.add(onChange)
  void boot()
  const off = onTokenChange(() => {
    syncFromToken()
  })
  return () => {
    listeners.delete(onChange)
    off()
  }
}

export function useSession(): SessionState {
  return useSyncExternalStore(
    subscribe,
    () => state,
    () => ({ ready: false, token: "", me: null, offline: false }),
  )
}

/** Save a full-access token and load the profile. */
export function signIn(token: string): void {
  setToken(token)
  emit({ token, ready: true })
  void loadMe()
}

export function signOut(): void {
  setToken("")
  emit({ token: "", me: null, offline: false, ready: true })
}

/** Data hook: GET `path` with the session token. Refetches when token changes. */
export interface ApiState<T> {
  data: T | null
  loading: boolean
  error: string
  status: number
  reload: () => void
  setData: (value: T | null) => void
}

export function useApi<T = any>(path: string | null, deps: unknown[] = []): ApiState<T> {
  const { token } = useSession()
  const [data, setData] = useState<T | null>(null)
  const [loading, setLoading] = useState<boolean>(!!path)
  const [error, setError] = useState("")
  const [status, setStatus] = useState(0)
  const [tick, setTick] = useState(0)

  useEffect(() => {
    if (!path || !token) {
      setLoading(false)
      return
    }
    let alive = true
    setLoading(true)
    setError("")
    api<T>(path).then((res) => {
      if (!alive) return
      setStatus(res.status)
      if (res.ok) {
        setData(res.data)
        setError("")
      } else {
        setError(res.detail)
        if (res.status === 403) setData(null)
      }
      setLoading(false)
    })
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path, token, tick, ...deps])

  const reload = useCallback(() => setTick((t) => t + 1), [])
  return { data, loading, error, status, reload, setData }
}

/** Imperative POST/PATCH/PUT/DELETE helper with pending + error state. */
export function useMutate() {
  const [pending, setPending] = useState(false)
  const run = useCallback(
    async (path: string, init: RequestInit & { json?: unknown }): Promise<{ ok: boolean; data: any; detail: string; status: number }> => {
      setPending(true)
      try {
        const res = await api<any>(path, init)
        return { ok: res.ok, data: res.data, detail: res.detail, status: res.status }
      } finally {
        setPending(false)
      }
    },
    [],
  )
  return { pending, run }
}
