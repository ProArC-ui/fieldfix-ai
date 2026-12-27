import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  ShieldCheck,
  User,
  Wrench,
} from 'lucide-react'
import { type FormEvent, useState } from 'react'
import {
  ApiError,
  forgotPassword,
  loginAccount,
  registerAccount,
  resetPassword,
} from '../api/client'
import type { AuthUserInfo } from '../types/api'
import { AmbientVideoBackground } from './AmbientVideoBackground'
import { BrandLogo } from './BrandLogo'

export type AuthUser = AuthUserInfo

interface LoginPageProps {
  onLogin: (user: AuthUser, token: string | null, remember: boolean) => void
}

type AuthMode = 'signin' | 'signup' | 'forgot' | 'reset'

export function LoginPage({ onLogin }: LoginPageProps) {
  const [mode, setMode] = useState<AuthMode>('signin')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [role, setRole] = useState<'technician' | 'operator' | 'viewer'>('technician')
  const [resetCode, setResetCode] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [devCodeHint, setDevCodeHint] = useState<string | null>(null)
  const [showPassword, setShowPassword] = useState(false)
  const [remember, setRemember] = useState(true)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [info, setInfo] = useState<string | null>(null)

  const switchMode = (next: AuthMode) => {
    setMode(next)
    setError(null)
    setInfo(null)
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    setInfo(null)

    const cleanEmail = email.trim().toLowerCase()
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setError('Please enter a valid email address.')
      return
    }

    setLoading(true)
    try {
      if (mode === 'signin') {
        if (password.length < 1) {
          setError('Please enter your password.')
          return
        }
        const res = await loginAccount(cleanEmail, password)
        onLogin(res.user, res.token, remember)
        return
      }

      if (mode === 'signup') {
        if (!name.trim()) {
          setError('Please enter your full name.')
          return
        }
        if (password.length < 6) {
          setError('Password must be at least 6 characters.')
          return
        }
        const res = await registerAccount(name.trim(), cleanEmail, password, role)
        onLogin(res.user, res.token, remember)
        return
      }

      if (mode === 'forgot') {
        const res = await forgotPassword(cleanEmail)
        setDevCodeHint(res.reset_code ?? null)
        setInfo(
          res.smtp_sent
            ? `A 6-digit reset code was sent to ${res.email}.`
            : `Reset code generated for ${res.email}. Enter it below to set a new password.`,
        )
        setMode('reset')
        return
      }

      if (mode === 'reset') {
        if (!resetCode.trim()) {
          setError('Please enter the 6-digit reset code.')
          return
        }
        if (newPassword.length < 6) {
          setError('New password must be at least 6 characters.')
          return
        }
        const res = await resetPassword(cleanEmail, resetCode.trim(), newPassword)
        setInfo(res.message)
        setPassword(newPassword)
        setResetCode('')
        setNewPassword('')
        setDevCodeHint(null)
        setMode('signin')
      }
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message)
      } else {
        setError('Unable to reach authentication service. Check backend connection.')
      }
    } finally {
      setLoading(false)
    }
  }

  const handleDemoFill = () => {
    switchMode('signin')
    setEmail('operator@fieldfix.ai')
    setPassword('fieldfix123')
  }

  return (
    <div className="relative flex min-h-screen w-full items-center justify-center overflow-hidden bg-[#0c0a0a] px-4 py-10 text-white">
      <AmbientVideoBackground opacityClass="opacity-25" />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-0 bg-[radial-gradient(circle_at_center,rgba(12,10,10,0.45)_0%,#0c0a0a_82%)]"
      />
      <div className="flare flare-top opacity-75" aria-hidden="true" />
      <div className="flare flare-bottom opacity-60" aria-hidden="true" />
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 75% 22%, rgba(255, 135, 46, 0.14), transparent 45%), radial-gradient(circle at 20% 80%, rgba(201, 82, 0, 0.12), transparent 42%)',
        }}
        aria-hidden="true"
      />

      {/* Top-right BETA + v1.0.0 badge */}
      <div className="fixed right-4 top-4 z-20 flex items-center gap-2 rounded-full border border-amber-500/35 bg-[#161414]/90 px-3 py-1 text-[11px] font-semibold backdrop-blur-md">
        <span className="rounded-full bg-[#ff872e] px-2 py-0.5 text-[10px] font-bold tracking-wider text-[#160a02]">
          BETA
        </span>
        <span className="text-[#d8d4d2]">v1.0.0</span>
      </div>

      <div className="ff-panel-anim relative z-10 w-full max-w-md">
        <div className="mb-7 flex justify-center">
          <BrandLogo size={48} subtitle="4-Agent Autonomous Repair Assistant" />
        </div>

        <div className="ff-glass-card ff-card-3d rounded-3xl border border-white/[0.1] bg-[#141212]/90 p-6 shadow-[0_24px_60px_rgba(0,0,0,0.6)] backdrop-blur-xl sm:p-8">
          {(mode === 'signin' || mode === 'signup') && (
            <div className="mb-6 grid grid-cols-2 rounded-2xl border border-white/[0.08] bg-[#0c0a0a]/80 p-1">
              <button
                type="button"
                onClick={() => switchMode('signin')}
                className={`rounded-xl py-2 text-xs font-semibold transition ${
                  mode === 'signin'
                    ? 'bg-[#ff872e] text-[#160a02] shadow-sm'
                    : 'text-[#bdb6b3] hover:text-white'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => switchMode('signup')}
                className={`rounded-xl py-2 text-xs font-semibold transition ${
                  mode === 'signup'
                    ? 'bg-[#ff872e] text-[#160a02] shadow-sm'
                    : 'text-[#bdb6b3] hover:text-white'
                }`}
              >
                Create Account
              </button>
            </div>
          )}

          {(mode === 'forgot' || mode === 'reset') && (
            <button
              type="button"
              onClick={() => switchMode('signin')}
              className="mb-4 inline-flex items-center gap-1.5 text-xs font-medium text-[#ff872e] hover:underline"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to Sign In
            </button>
          )}

          <h1 className="text-lg font-semibold text-white">
            {mode === 'signin' && 'Welcome back, operator'}
            {mode === 'signup' && 'Create your operator account'}
            {mode === 'forgot' && 'Forgot your password?'}
            {mode === 'reset' && 'Reset your password'}
          </h1>
          <p className="mt-1 text-xs text-[#9CA3AF]">
            {mode === 'signin' && 'Sign in to access diagnostics, phase permissions, and local shop lookup.'}
            {mode === 'signup' && 'Register an account with role-based phase access.'}
            {mode === 'forgot' && 'Enter your registered email to receive a 6-digit password reset code.'}
            {mode === 'reset' && 'Enter the 6-digit reset code and choose a new password.'}
          </p>

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            {mode === 'signup' && (
              <>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[#d8d4d2]">Full Name</label>
                  <div className="flex items-center gap-2.5 rounded-xl border border-white/[0.1] bg-[#0c0a0a]/90 px-3.5 py-2.5 transition focus-within:border-[#ff872e]/70">
                    <User className="h-4 w-4 shrink-0 text-[#ff872e]" />
                    <input
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="e.g. Alex Rivera"
                      className="w-full bg-transparent text-sm text-white placeholder-[#71717A] focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[#d8d4d2]">
                    Role &amp; Phase Permissions
                  </label>
                  <select
                    value={role}
                    onChange={(e) => setRole(e.target.value as 'technician' | 'operator' | 'viewer')}
                    className="w-full rounded-xl border border-white/[0.1] bg-[#0c0a0a]/90 px-3.5 py-2.5 text-sm text-white focus:border-[#ff872e]/70 focus:outline-none"
                  >
                    <option value="technician">Technician (All 4 Phases)</option>
                    <option value="operator">Operator (Diagnosis, Research &amp; Parts)</option>
                    <option value="viewer">Viewer (Diagnosis Only)</option>
                  </select>
                </div>
              </>
            )}

            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#d8d4d2]">Email Address</label>
              <div className="flex items-center gap-2.5 rounded-xl border border-white/[0.1] bg-[#0c0a0a]/90 px-3.5 py-2.5 transition focus-within:border-[#ff872e]/70">
                <Mail className="h-4 w-4 shrink-0 text-[#ff872e]" />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="operator@fieldfix.ai"
                  autoComplete="email"
                  className="w-full bg-transparent text-sm text-white placeholder-[#71717A] focus:outline-none"
                />
              </div>
            </div>

            {(mode === 'signin' || mode === 'signup') && (
              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label className="text-xs font-medium text-[#d8d4d2]">Password</label>
                  {mode === 'signin' && (
                    <button
                      type="button"
                      onClick={() => switchMode('forgot')}
                      className="text-xs font-medium text-[#ff872e] hover:underline"
                    >
                      Forgot Password?
                    </button>
                  )}
                </div>
                <div className="flex items-center gap-2.5 rounded-xl border border-white/[0.1] bg-[#0c0a0a]/90 px-3.5 py-2.5 transition focus-within:border-[#ff872e]/70">
                  <Lock className="h-4 w-4 shrink-0 text-[#ff872e]" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                    className="w-full bg-transparent text-sm text-white placeholder-[#71717A] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="text-[#9CA3AF] transition hover:text-white"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>
            )}

            {mode === 'reset' && (
              <>
                {devCodeHint && (
                  <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 px-3.5 py-2 text-xs text-amber-200">
                    Dev Reset Code: <strong className="font-mono text-white">{devCodeHint}</strong>
                  </div>
                )}
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[#d8d4d2]">
                    6-Digit Reset Code
                  </label>
                  <div className="flex items-center gap-2.5 rounded-xl border border-white/[0.1] bg-[#0c0a0a]/90 px-3.5 py-2.5 transition focus-within:border-[#ff872e]/70">
                    <KeyRound className="h-4 w-4 shrink-0 text-[#ff872e]" />
                    <input
                      type="text"
                      value={resetCode}
                      onChange={(e) => setResetCode(e.target.value)}
                      placeholder="123456"
                      maxLength={12}
                      className="w-full bg-transparent font-mono text-sm text-white placeholder-[#71717A] focus:outline-none"
                    />
                  </div>
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[#d8d4d2]">
                    New Password
                  </label>
                  <div className="flex items-center gap-2.5 rounded-xl border border-white/[0.1] bg-[#0c0a0a]/90 px-3.5 py-2.5 transition focus-within:border-[#ff872e]/70">
                    <Lock className="h-4 w-4 shrink-0 text-[#ff872e]" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="At least 6 characters"
                      className="w-full bg-transparent text-sm text-white placeholder-[#71717A] focus:outline-none"
                    />
                  </div>
                </div>
              </>
            )}

            {mode === 'signin' && (
              <div className="flex items-center justify-between text-xs">
                <label className="flex cursor-pointer items-center gap-2 text-[#bdb6b3]">
                  <input
                    type="checkbox"
                    checked={remember}
                    onChange={(e) => setRemember(e.target.checked)}
                    className="h-3.5 w-3.5 rounded border-white/20 bg-[#0c0a0a] accent-[#ff872e]"
                  />
                  Keep me signed in
                </label>
                <button
                  type="button"
                  onClick={handleDemoFill}
                  className="font-medium text-[#ff872e] transition hover:underline"
                >
                  Use Demo Credentials
                </button>
              </div>
            )}

            {info && (
              <div className="flex items-start gap-2 rounded-xl border border-emerald-500/40 bg-emerald-950/40 px-3.5 py-2.5 text-xs text-emerald-200">
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>{info}</span>
              </div>
            )}

            {error && (
              <div className="rounded-xl border border-rose-500/40 bg-rose-950/40 px-3.5 py-2.5 text-xs text-rose-200">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="ff-amber-btn flex w-full items-center justify-center gap-2 rounded-xl bg-[#ff872e] px-4 py-3 text-sm font-semibold text-[#160a02] shadow-[0_6px_22px_rgba(255,135,46,0.3)] transition hover:brightness-110 disabled:opacity-60"
            >
              {loading
                ? 'Please wait…'
                : mode === 'signin'
                  ? 'Sign In to Workspace'
                  : mode === 'signup'
                    ? 'Create Account & Continue'
                    : mode === 'forgot'
                      ? 'Send Reset Code'
                      : 'Reset Password'}
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>

          {(mode === 'signin' || mode === 'signup') && (
            <div className="mt-5 border-t border-white/[0.08] pt-4">
              <button
                type="button"
                onClick={() =>
                  onLogin(
                    {
                      name: 'Guest Technician',
                      email: 'guest@fieldfix.ai',
                      role: 'guest',
                      allowed_phases: ['diagnosis', 'research', 'parts', 'service'],
                    },
                    null,
                    false,
                  )
                }
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-white/[0.1] bg-white/[0.03] px-4 py-2.5 text-xs font-medium text-[#d8d4d2] transition hover:border-amber-500/40 hover:text-white"
              >
                <Wrench className="h-3.5 w-3.5 text-[#ff872e]" />
                Continue as Guest
              </button>
            </div>
          )}
        </div>

        <p className="mt-5 flex items-center justify-center gap-1.5 text-[11px] text-[#71717A]">
          <ShieldCheck className="h-3.5 w-3.5 text-[#ff872e]/80" />
          FieldFix AI v1.0.0 BETA • Role-Based Phase Access
        </p>
      </div>
    </div>
  )
}
