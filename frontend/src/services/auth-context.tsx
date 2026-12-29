"use client"

import { createContext, useContext, useCallback, useState, type ReactNode } from "react"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { authService } from "./api"
import { pick, readStoredLang } from "@/lib/i18n"

const COPY = {
  en: {
    passkeyFailed: "Passkey authentication failed",
    providerRequired: "useAuth must be used within AuthProvider",
  },
  am: {
    passkeyFailed: "በPasskey መግባት አልተሳካም",
    providerRequired: "useAuth በAuthProvider ውስጥ መጠቀም አለበት",
  },
  om: {
    passkeyFailed: "Passkey'n seenuun hin milkoofne",
    providerRequired: "useAuth AuthProvider keessatti fayyadamuu qaba",
  },
  ti: {
    passkeyFailed: "ብPasskey ምእታው ኣይተሳኸየን",
    providerRequired: "useAuth ኣብ ውሽጢ AuthProvider ክጥቀመሉ ኣለዎ",
  },
}

export interface User {
  id: string
  email: string
  full_name: string
  role_name: string
  roles: string[]
  permissions: string[]
  school_id: string
  role?: string
  [key: string]: any
}

function normalizeUser(u: any): User {
  const roles = u.roles || (u.role_name ? [u.role_name] : [])
  return {
    ...u,
    role: u.role_name || u.role || (roles.length > 0 ? roles[0] : ""),
    roles,
    permissions: u.permissions || [],
  }
}

function getCookie(name: string): string | undefined {
  if (typeof document === "undefined") return undefined
  const match = document.cookie.match(new RegExp(`(^| )${name}=([^;]+)`))
  return match ? decodeURIComponent(match[2]) : undefined
}

interface AuthContextType {
  user: User | null
  loading: boolean
  login: (email: string, password: string, employee_id?: string) => Promise<LoginResult>
  mfaLogin: (mfaToken: string, code: string) => Promise<void>
  mfaBootstrapSetup: (mfaToken: string) => Promise<{ secret: string; qr_code_url: string }>
  mfaBootstrapVerify: (mfaToken: string, code: string) => Promise<string[]>
  passkeyLogin: () => Promise<void>
  logout: () => void
  isAuthenticated: boolean
  /** True when /auth/me failed for a transient reason (network, CSRF, aborted
   *  bootstrap) rather than a definitive 401. Guards must NOT treat this as
   *  signed-out — doing so bounced valid sessions to /login (QA bug B6). */
  authError: boolean
  refreshAuth: () => void
  activeRole: string
  setActiveRole: (role: string) => void
  hasPermission: (permission: string) => boolean
  hasAnyPermission: (...permissions: string[]) => boolean
  hasRole: (role: string) => boolean
}

export interface LoginResult {
  mfaRequired: boolean
  mfaSetupRequired: boolean
  mfaToken: string | null
}

const AuthContext = createContext<AuthContextType | undefined>(undefined)

function eraseCookie(name: string) {
  if (typeof document === "undefined") return
  document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/; SameSite=Strict`
}

const AUTH_QUERY_KEY = ["auth", "me"] as const

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  const [activeRole, setActiveRoleState] = useState<string>("")

  const {
    data: user = null,
    isPending,
    isFetching,
    isError,
    refetch,
  } = useQuery<User | null>({
    queryKey: AUTH_QUERY_KEY,
    queryFn: async () => {
      try {
        const res = await authService.me()
        return normalizeUser(res.data) as User
      } catch (err) {
        // A definitive 401 means signed out. Everything else (403 CSRF, network
        // failure, request aborted mid-navigation) is transient and must not be
        // reported as "not signed in".
        const status = (err as { response?: { status?: number } })?.response?.status
        if (status === 401) return null
        throw err
      }
    },
    staleTime: 60 * 1000,
    retry: 2,
    retryDelay: (attempt) => 400 * attempt,
  })

  const loading = (isPending || isFetching) && user == null
  const authError = isError && user == null
  const refreshAuth = useCallback(() => {
    void refetch()
  }, [refetch])

  const login = async (email: string, password: string, employee_id?: string): Promise<LoginResult> => {
    const res = await authService.login(email, password, employee_id)
    const data = res.data as any
    if (data?.mfa_required) {
      return {
        mfaRequired: true,
        mfaSetupRequired: !!data.mfa_setup_required,
        mfaToken: data.mfa_token ?? null,
      }
    }
    const meRes = await authService.me()
    const normalized = normalizeUser(meRes.data)
    queryClient.setQueryData(AUTH_QUERY_KEY, normalized)
    return { mfaRequired: false, mfaSetupRequired: false, mfaToken: null }
  }

  const mfaLogin = async (mfaToken: string, code: string) => {
    await authService.mfaLogin(mfaToken, code)
    const meRes = await authService.me()
    const normalized = normalizeUser(meRes.data)
    queryClient.setQueryData(AUTH_QUERY_KEY, normalized)
  }

  const mfaBootstrapSetup = async (mfaToken: string) => {
    const res = await authService.mfaBootstrapSetup(mfaToken)
    return res.data
  }

  const mfaBootstrapVerify = async (mfaToken: string, code: string) => {
    const res = await authService.mfaBootstrapVerify(mfaToken, code)
    return res.data?.backup_codes ?? []
  }

  const passkeyLogin = async () => {
    const { authenticateWithPasskey } = await import("@/lib/webauthn")
    const result = await authenticateWithPasskey()
    if (!result.access_token) throw new Error(pick(COPY, readStoredLang()).passkeyFailed)
    const meRes = await authService.me()
    const normalized = normalizeUser(meRes.data)
    queryClient.setQueryData(AUTH_QUERY_KEY, normalized)
  }

  const logout = useCallback(async () => {
    try {
      await authService.logout()
    } catch {
    } finally {
      eraseCookie("user_role")
      eraseCookie("user_roles")
      eraseCookie("csrf_token")
      queryClient.setQueryData(AUTH_QUERY_KEY, null)
      queryClient.clear()
      if (typeof window !== "undefined") {
        window.location.href = "/login"
      }
    }
  }, [queryClient])

  const setActiveRole = useCallback((role: string) => {
    // ZEN-008: this used to write the `user_role` cookie from JavaScript, which
    // made page authorisation forgeable by any script on the page. The
    // middleware now reads roles from the signed HttpOnly access token, so the
    // active role is client-side UI state only.
    setActiveRoleState(role)
  }, [])

  const hasPermission = useCallback(
    (permission: string): boolean => {
      if (!user) return false
      return user.permissions?.includes(permission) ?? false
    },
    [user],
  )

  const hasAnyPermission = useCallback(
    (...permissions: string[]): boolean => {
      if (!user) return false
      return permissions.some((p) => user.permissions?.includes(p))
    },
    [user],
  )

  const hasRole = useCallback(
    (role: string): boolean => {
      if (!user) return false
      return user.roles?.includes(role) ?? false
    },
    [user],
  )

  const effectiveRole = activeRole || user?.role || ""

  return (
    <AuthContext.Provider
      value={{
        user: user ?? null,
        loading,
        login,
        mfaLogin,
        mfaBootstrapSetup,
        mfaBootstrapVerify,
        passkeyLogin,
        logout,
        isAuthenticated: !!user,
        authError,
        refreshAuth,
        activeRole: effectiveRole,
        setActiveRole,
        hasPermission,
        hasAnyPermission,
        hasRole,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) throw new Error(pick(COPY, readStoredLang()).providerRequired)
  return context
}

/**
 * Like useAuth but tolerates rendering outside an AuthProvider — returns
 * undefined instead of throwing. For hooks that must also run on signed-out
 * surfaces (e.g. use-theme's per-user preference keys).
 */
export function useOptionalAuth(): AuthContextType | undefined {
  return useContext(AuthContext)
}
