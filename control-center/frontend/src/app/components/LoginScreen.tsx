"use client"

import { FormEvent, useState } from "react"
import { Shield, Eye, EyeOff } from "lucide-react"
import { useAuth } from "@/app/hooks/useAuth"
import { useToast } from "./Toast"

export function LoginScreen() {
  const { login } = useAuth()
  const { showToast } = useToast()
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [totpCode, setTotpCode] = useState("")
  const [showPassword, setShowPassword] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState("")

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError("")
    if (!email.trim() || !password) {
      setError("Email and password are required.")
      return
    }
    setSubmitting(true)
    const result = await login(email.trim(), password, totpCode)
    setSubmitting(false)
    if (result.ok) {
      // The token-state sync in useAuth() makes the parent page re-render
      // from LoginScreen to the dashboard — no navigation needed (we are at "/").
      showToast({ type: "success", title: "Signed in", message: "Welcome to the ZENOVA Control Center." })
    } else {
      setError(result.error || "Login failed.")
    }
  }

  return (
    <div className="login-shell flex min-h-screen items-center justify-center bg-slate-50 p-4 dark:bg-slate-900">
      <div className="w-full max-w-md">
        <div className="mb-8 flex flex-col items-center text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-600 shadow-sm">
            <Shield className="h-6 w-6 text-white" />
          </div>
          <h1 className="mt-4 text-h3 text-slate-900 dark:text-white">ZENOVA Control Center</h1>
          <p className="mt-1 text-body-sm text-slate-500 dark:text-slate-400">
            Central administration for schools, licenses, and monitoring
          </p>
        </div>

        <div className="card p-8">
          <form onSubmit={handleSubmit} noValidate>
            <div className="space-y-4">
              <div>
                <label htmlFor="login-email" className="form-label">
                  Email <span className="text-error-500" aria-hidden="true">*</span>
                </label>
                <input
                  id="login-email"
                  type="email"
                  autoComplete="username"
                  className="form-input"
                  placeholder="admin@zenova.app"
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  required
                />
              </div>
              <div>
                <label htmlFor="login-password" className="form-label">
                  Password <span className="text-error-500" aria-hidden="true">*</span>
                </label>
                <div className="relative">
                  <input
                    id="login-password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    className="form-input pr-10"
                    placeholder="••••••••••••"
                    value={password}
                    onChange={e => setPassword(e.target.value)}
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(s => !s)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-300"
                    aria-label={showPassword ? "Hide password" : "Show password"}
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label htmlFor="login-totp" className="form-label">
                  Authenticator code (6 digits)
                </label>
                <input
                  id="login-totp"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  className="form-input"
                  placeholder="123456"
                  maxLength={6}
                  value={totpCode}
                  onChange={e => setTotpCode(e.target.value.replace(/\D/g, ""))}
                />
              </div>

              {error && (
                <p className="form-error" role="alert">
                  {error}
                </p>
              )}

              <button type="submit" className="btn btn-primary w-full" disabled={submitting}>
                {submitting ? (
                  <>
                    <svg className="h-4 w-4 animate-spin mr-2" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                    </svg>
                    Signing in…
                  </>
                ) : (
                  "Sign In"
                )}
              </button>
            </div>
          </form>
        </div>

        <p className="mt-6 text-center text-caption text-slate-400 dark:text-slate-400">
          Authorized administrators only. All actions are audited.
        </p>
      </div>
    </div>
  )
}
