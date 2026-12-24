import React, { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  KeyRound,
  Lock,
  Mail,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  User,
} from 'lucide-react'
import { apiRequest } from '../../api/client'
import { getDestinationForUser, useAuth } from '../../context/AuthContext'
import { PageBackdrop, SprintFlowLogo } from '../../components/UiPrimitives'
import LoginRocketArt from '../../components/LoginRocketArt'
import GoogleAuthButton from '../../components/GoogleAuthButton'

const glassInputClass =
  'w-full min-h-[44px] rounded-xl bg-white/[0.06] border border-white/15 px-3.5 py-2.5 text-sm text-white placeholder-slate-400/80 outline-none backdrop-blur-md transition focus:bg-white/[0.10] focus:border-indigo-400/70 focus:ring-2 focus:ring-indigo-400/25'

export default function AuthPage() {
  const navigate = useNavigate()
  const { applyAuthPayload, sessionNotice, clearSessionNotice } = useAuth()
  const [tab, setTab] = useState('signin')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [successNotice, setSuccessNotice] = useState('')
  const redirectTimerRef = useRef(null)

  const clearRedirectTimer = () => {
    if (redirectTimerRef.current) {
      window.clearTimeout(redirectTimerRef.current)
      redirectTimerRef.current = null
    }
  }

  useEffect(() => () => clearRedirectTimer(), [])

  const [loginForm, setLoginForm] = useState({ email: '', password: '' })
  const [signupForm, setSignupForm] = useState({
    full_name: '',
    email: '',
    password: '',
    confirm_password: '',
  })

  // Forgot password state
  const [resetStep, setResetStep] = useState('email')
  const [resetForm, setResetForm] = useState({
    email: '',
    code: '',
    new_password: '',
    confirm_password: '',
  })
  const [devPreviewCode, setDevPreviewCode] = useState('')
  const [deliveryMode, setDeliveryMode] = useState('')
  const [resendCooldown, setResendCooldown] = useState(0)

  useEffect(() => {
    if (resendCooldown <= 0) return undefined
    const timer = setTimeout(() => setResendCooldown((c) => Math.max(0, c - 1)), 1000)
    return () => clearTimeout(timer)
  }, [resendCooldown])

  function handleExistingAccountRedirect(message, existingEmail) {
    clearRedirectTimer()
    setSuccessNotice('')
    clearSessionNotice()
    setError(`${message || 'An account with this email already exists.'} Redirecting to Sign In...`)
    if (existingEmail) {
      setLoginForm((prev) => ({ ...prev, email: existingEmail, password: '' }))
    }
    redirectTimerRef.current = window.setTimeout(() => {
      redirectTimerRef.current = null
      setTab('signin')
      setError('This account is already registered. Please sign in below.')
    }, 1800)
  }

  async function handleSignIn(e) {
    e.preventDefault()
    clearRedirectTimer()
    setError('')
    setSuccessNotice('')
    clearSessionNotice()
    setSubmitting(true)
    try {
      const data = await apiRequest('/auth/login', {
        method: 'POST',
        body: loginForm,
        token: null,
      })
      const user = applyAuthPayload(data)
      navigate(getDestinationForUser(user), { replace: true })
    } catch (err) {
      setError(err.message || 'Sign in failed')
    } finally {
      setSubmitting(false)
    }
  }

  async function handleSignUp(e) {
    e.preventDefault()
    clearRedirectTimer()
    setError('')
    setSuccessNotice('')
    clearSessionNotice()
    if (signupForm.password.length < 8) {
      setError('Password must be at least 8 characters long.')
      return
    }
    if (signupForm.password !== signupForm.confirm_password) {
      setError('Passwords do not match.')
      return
    }
    setSubmitting(true)
    try {
      const data = await apiRequest('/auth/signup', {
        method: 'POST',
        body: signupForm,
        token: null,
      })
      const user = applyAuthPayload(data)
      navigate(getDestinationForUser(user), { replace: true })
    } catch (err) {
      if (err?.status === 409 || err?.data?.code === 'ACCOUNT_EXISTS') {
        handleExistingAccountRedirect(err.message, err?.data?.email || signupForm.email.trim())
      } else {
        setError(err.message || 'Could not create account')
      }
    } finally {
      setSubmitting(false)
    }
  }

  function handleGoogleSuccess(data) {
    clearRedirectTimer()
    setError('')
    setSuccessNotice('')
    clearSessionNotice()
    const user = applyAuthPayload(data)
    navigate(getDestinationForUser(user), { replace: true })
  }

  function handleGoogleError(message, err) {
    setSuccessNotice('')
    clearSessionNotice()
    if (tab === 'signup' && (err?.status === 409 || err?.data?.code === 'ACCOUNT_EXISTS')) {
      handleExistingAccountRedirect(message, err?.data?.email)
      return
    }
    clearRedirectTimer()
    setError(message || 'Google sign-in failed.')
  }

  function openForgotPassword() {
    setError('')
    setSuccessNotice('')
    clearSessionNotice()
    setDevPreviewCode('')
    setDeliveryMode('')
    setResetStep('email')
    setResetForm((f) => ({
      ...f,
      email: loginForm.email || f.email,
      code: '',
      new_password: '',
      confirm_password: '',
    }))
    setTab('forgot')
  }

  function backToSignIn() {
    setError('')
    setDevPreviewCode('')
    setResetStep('email')
    setTab('signin')
  }

  async function requestResetCode(targetEmail) {
    setError('')
    setSuccessNotice('')
    clearSessionNotice()
    setSubmitting(true)
    try {
      const data = await apiRequest('/auth/forgot-password/request', {
        method: 'POST',
        body: { email: targetEmail.trim() },
        token: null,
      })
      setDeliveryMode(data.delivery_mode || '')
      setDevPreviewCode(data.dev_code || '')
      setResendCooldown(30)
      setSuccessNotice(data.message || 'Verification code sent.')
      setResetStep('code')
    } catch (err) {
      setError(err.message || 'Could not send verification code')
    } finally {
      setSubmitting(false)
    }
  }

  async function handleRequestResetCode(e) {
    e.preventDefault()
    await requestResetCode(resetForm.email)
  }

  async function handleVerifyResetCode(e) {
    e.preventDefault()
    setError('')
    setSuccessNotice('')
    clearSessionNotice()
    if (resetForm.code.trim().length !== 6) {
      setError('Please enter the 6-digit verification code sent to your email.')
      return
    }
    setSubmitting(true)
    try {
      const data = await apiRequest('/auth/forgot-password/verify', {
        method: 'POST',
        body: { email: resetForm.email.trim(), code: resetForm.code.trim() },
        token: null,
      })
      setSuccessNotice(data.message || 'Verification code confirmed.')
      setResetStep('password')
    } catch (err) {
      setError(err.message || 'Invalid verification code')
    } finally {
      setSubmitting(false)
    }
  }

  async function handleConfirmResetPassword(e) {
    e.preventDefault()
    setError('')
    setSuccessNotice('')
    clearSessionNotice()
    if (resetForm.new_password.length < 8) {
      setError('Password must be at least 8 characters long.')
      return
    }
    if (resetForm.new_password !== resetForm.confirm_password) {
      setError('Passwords do not match.')
      return
    }
    setSubmitting(true)
    try {
      const data = await apiRequest('/auth/forgot-password/confirm', {
        method: 'POST',
        body: {
          email: resetForm.email.trim(),
          code: resetForm.code.trim(),
          new_password: resetForm.new_password,
          confirm_password: resetForm.confirm_password,
        },
        token: null,
      })
      setLoginForm({ email: resetForm.email.trim(), password: '' })
      setResetForm({ email: '', code: '', new_password: '', confirm_password: '' })
      setResetStep('email')
      setDevPreviewCode('')
      setDeliveryMode('')
      setTab('signin')
      setSuccessNotice(data.message || 'Password updated successfully.')
    } catch (err) {
      setError(err.message || 'Could not reset password')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="relative min-h-[100dvh] flex items-center justify-center p-3 sm:p-6 lg:p-10 overflow-x-clip">
      <PageBackdrop image="/images/bg-auth.png" />

      {/* Full-Card Frosted Glass Container */}
      <div className="relative z-10 w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 rounded-2xl sm:rounded-[28px] overflow-hidden border border-white/15 bg-[#0D0F26]/45 backdrop-blur-2xl shadow-[0_24px_80px_rgba(3,5,20,0.75),inset_0_1px_0_rgba(255,255,255,0.16)]">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-indigo-200/50 to-transparent z-20" />

        {/* Left Hero Panel (placed below auth form on mobile so Sign In is immediately above the fold) */}
        <div className="order-2 lg:order-1 lg:col-span-6 p-6 sm:p-8 lg:p-11 bg-gradient-to-br from-indigo-500/[0.10] via-white/[0.02] to-violet-600/[0.08] border-t lg:border-t-0 lg:border-r border-white/10 flex flex-col justify-center relative overflow-hidden">
          <div className="absolute -top-24 -right-24 w-72 h-72 rounded-full bg-indigo-500/20 blur-3xl pointer-events-none" />
          <div className="absolute -bottom-24 -left-16 w-64 h-64 rounded-full bg-violet-500/20 blur-3xl pointer-events-none" />

          <div className="relative z-10 flex flex-col items-center text-center gap-5 sm:gap-6">
            <div className="hidden lg:block">
              <SprintFlowLogo size="lg" />
            </div>

            <div className="max-w-md space-y-2.5 sm:space-y-3">
              <h1 className="text-2xl sm:text-3xl lg:text-[2.2rem] font-extrabold tracking-tight text-white leading-[1.15]">
                Turn conversations into{' '}
                <span className="bg-gradient-to-r from-indigo-200 via-violet-200 to-sky-200 bg-clip-text text-transparent">
                  clear actions.
                </span>
              </h1>
              <p className="text-sm lg:text-[15px] text-slate-200/85 leading-relaxed">
                SprintFlow AI transforms client voice notes and meeting transcripts into structured
                engineering tasks while guarding your sprint against unbilled scope creep.
              </p>
            </div>

            {/* Rocket Illustration */}
            <div className="w-full max-w-xs sm:max-w-sm mt-1">
              <div className="rounded-2xl overflow-hidden border border-white/15 bg-[#080A1F]/75 shadow-[0_14px_45px_rgba(99,102,241,0.28)] ring-1 ring-inset ring-white/10">
                <LoginRocketArt />
              </div>
            </div>
          </div>
        </div>

        {/* Right Auth Panel */}
        <div className="order-1 lg:order-2 lg:col-span-6 p-5 sm:p-8 lg:p-11 flex flex-col justify-center bg-[#090B20]/35">
          <div className="w-full max-w-md mx-auto">
            <div className="lg:hidden flex justify-center mb-5">
              <SprintFlowLogo size="md" />
            </div>
            <div className="mb-5 sm:mb-7 text-center">
              <h2 className="text-xl sm:text-2xl lg:text-[1.7rem] font-bold tracking-tight text-white">
                {tab === 'signin'
                  ? 'Welcome back'
                  : tab === 'signup'
                    ? 'Create your account'
                    : 'Reset your password'}
              </h2>
              <p className="text-sm text-slate-300/80 mt-1.5">
                {tab === 'signin'
                  ? 'Sign in to open your SprintFlow AI workspace.'
                  : tab === 'signup'
                    ? 'New here? Sign up to unlock your workspace. It’s free and only takes a few seconds.'
                    : resetStep === 'email'
                      ? 'Enter your account email to receive a 6-digit verification code.'
                      : resetStep === 'code'
                        ? 'Enter the 6-digit verification code sent to your email.'
                        : 'Choose a strong new password for your SprintFlow AI account.'}
              </p>
            </div>

            {tab !== 'forgot' ? (
              <div className="flex p-1.5 rounded-2xl bg-white/[0.05] border border-white/10 backdrop-blur-md mb-6">
                <button
                  type="button"
                  onClick={() => {
                    clearRedirectTimer()
                    setTab('signin')
                    setError('')
                    setSuccessNotice('')
                    clearSessionNotice()
                  }}
                  className={`flex-1 py-2.5 text-sm font-semibold rounded-xl transition ${tab === 'signin'
                    ? 'bg-gradient-to-r from-[#6366F1] to-[#8B5CF6] text-white shadow-lg shadow-indigo-500/30'
                    : 'text-slate-300/80 hover:text-white'
                    }`}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => {
                    clearRedirectTimer()
                    setTab('signup')
                    setError('')
                    setSuccessNotice('')
                    clearSessionNotice()
                  }}
                  className={`flex-1 py-2.5 text-sm font-semibold rounded-xl transition ${tab === 'signup'
                    ? 'bg-gradient-to-r from-[#6366F1] to-[#8B5CF6] text-white shadow-lg shadow-indigo-500/30'
                    : 'text-slate-300/80 hover:text-white'
                    }`}
                >
                  Sign Up
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-3 gap-1.5 sm:gap-2 p-1.5 rounded-2xl bg-white/[0.05] border border-white/10 backdrop-blur-md mb-6 text-center">
                {[
                  { id: 'email', label: '1. Email', shortLabel: '1. Email' },
                  { id: 'code', label: '2. Code', shortLabel: '2. Code' },
                  { id: 'password', label: '3. New Password', shortLabel: '3. Reset' },
                ].map((step) => {
                  const active = resetStep === step.id
                  const stepOrder = { email: 0, code: 1, password: 2 }
                  const done = stepOrder[step.id] < stepOrder[resetStep]
                  return (
                    <div
                      key={step.id}
                      className={`py-2 px-1.5 sm:px-2 rounded-xl text-[11px] sm:text-xs font-semibold transition ${active
                        ? 'bg-gradient-to-r from-[#6366F1] to-[#8B5CF6] text-white shadow-md shadow-indigo-500/25'
                        : done
                          ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-400/25'
                          : 'text-slate-400'
                        }`}
                    >
                      <span className="sm:hidden">{step.shortLabel}</span>
                      <span className="hidden sm:inline">{step.label}</span>
                    </div>
                  )
                })}
              </div>
            )}

            {sessionNotice && !error && (
              <div className="mb-5 flex items-start gap-2.5 rounded-xl bg-amber-500/15 border border-amber-400/35 backdrop-blur-md px-4 py-3 text-sm text-amber-100">
                <ShieldAlert className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
                <span>{sessionNotice}</span>
              </div>
            )}

            {successNotice && !error && (
              <div className="mb-5 flex items-start gap-2.5 rounded-xl bg-emerald-500/15 border border-emerald-400/35 backdrop-blur-md px-4 py-3 text-sm text-emerald-100">
                <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0 mt-0.5" />
                <span>{successNotice}</span>
              </div>
            )}

            {error && (
              <div className="mb-5 flex items-start gap-2.5 rounded-xl bg-rose-500/15 border border-rose-400/35 backdrop-blur-md px-4 py-3 text-sm text-rose-200">
                <ShieldAlert className="w-4 h-4 text-rose-300 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            {tab === 'signin' ? (
              <form onSubmit={handleSignIn} className="space-y-5">
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-300/80 mb-2">
                    Email Address
                  </label>
                  <div className="relative group">
                    <Mail className="w-4 h-4 text-slate-400 group-focus-within:text-indigo-300 transition-colors absolute left-3.5 top-3" />
                    <input
                      type="email"
                      required
                      value={loginForm.email}
                      onChange={(e) => setLoginForm({ ...loginForm, email: e.target.value })}
                      placeholder="abc@gmail.com"
                      className={`${glassInputClass} pl-10`}
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-2">
                    <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-300/80">
                      Password
                    </label>
                    <button
                      type="button"
                      onClick={openForgotPassword}
                      className="text-xs font-medium text-indigo-300 hover:text-indigo-200 transition-colors"
                    >
                      Forgot password?
                    </button>
                  </div>
                  <div className="relative group">
                    <Lock className="w-4 h-4 text-slate-400 group-focus-within:text-indigo-300 transition-colors absolute left-3.5 top-3" />
                    <input
                      type="password"
                      required
                      value={loginForm.password}
                      onChange={(e) => setLoginForm({ ...loginForm, password: e.target.value })}
                      placeholder="••••••••"
                      className={`${glassInputClass} pl-10`}
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="sf-btn-primary w-full py-3 mt-2 rounded-xl shadow-lg shadow-indigo-500/30"
                >
                  {submitting ? 'Signing in...' : 'Sign In to Workspace'}
                  <ArrowRight className="w-4 h-4" />
                </button>

                <div className="flex items-center gap-3 pt-1">
                  <div className="flex-1 h-px bg-white/10" />
                  <span className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                    or continue with
                  </span>
                  <div className="flex-1 h-px bg-white/10" />
                </div>

                <GoogleAuthButton
                  mode="signin"
                  disabled={submitting}
                  onSuccess={handleGoogleSuccess}
                  onError={handleGoogleError}
                />
              </form>
            ) : tab === 'signup' ? (
              <form onSubmit={handleSignUp} className="space-y-4">
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-300/80 mb-2">
                    Full Name
                  </label>
                  <div className="relative group">
                    <User className="w-4 h-4 text-slate-400 group-focus-within:text-indigo-300 transition-colors absolute left-3.5 top-3" />
                    <input
                      type="text"
                      required
                      minLength={2}
                      value={signupForm.full_name}
                      onChange={(e) => setSignupForm({ ...signupForm, full_name: e.target.value })}
                      placeholder="John Doe"
                      className={`${glassInputClass} pl-10`}
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-300/80 mb-2">
                    Email Address
                  </label>
                  <div className="relative group">
                    <Mail className="w-4 h-4 text-slate-400 group-focus-within:text-indigo-300 transition-colors absolute left-3.5 top-3" />
                    <input
                      type="email"
                      required
                      value={signupForm.email}
                      onChange={(e) => setSignupForm({ ...signupForm, email: e.target.value })}
                      placeholder="abc@gmail.com"
                      className={`${glassInputClass} pl-10`}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-300/80 mb-2">
                      Password (min 8)
                    </label>
                    <input
                      type="password"
                      required
                      minLength={8}
                      value={signupForm.password}
                      onChange={(e) => setSignupForm({ ...signupForm, password: e.target.value })}
                      placeholder="Minimum 8 characters"
                      className={glassInputClass}
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-300/80 mb-2">
                      Confirm Password
                    </label>
                    <input
                      type="password"
                      required
                      minLength={8}
                      value={signupForm.confirm_password}
                      onChange={(e) => setSignupForm({ ...signupForm, confirm_password: e.target.value })}
                      placeholder="Repeat password"
                      className={glassInputClass}
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="sf-btn-primary w-full py-3 mt-2 rounded-xl shadow-lg shadow-indigo-500/30"
                >
                  {submitting ? 'Creating account...' : 'Create Account & Continue'}
                  <ArrowRight className="w-4 h-4" />
                </button>

                <div className="flex items-center gap-3 pt-1">
                  <div className="flex-1 h-px bg-white/10" />
                  <span className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                    or sign up with
                  </span>
                  <div className="flex-1 h-px bg-white/10" />
                </div>

                <GoogleAuthButton
                  mode="signup"
                  disabled={submitting}
                  onSuccess={handleGoogleSuccess}
                  onError={handleGoogleError}
                />
              </form>
            ) : (
              <div className="space-y-4">
                {resetStep === 'email' && (
                  <form onSubmit={handleRequestResetCode} className="space-y-5">
                    <div>
                      <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-300/80 mb-2">
                        Account Email Address
                      </label>
                      <div className="relative group">
                        <Mail className="w-4 h-4 text-slate-400 group-focus-within:text-indigo-300 transition-colors absolute left-3.5 top-3" />
                        <input
                          type="email"
                          required
                          value={resetForm.email}
                          onChange={(e) => setResetForm({ ...resetForm, email: e.target.value })}
                          placeholder="abc@gmail.com"
                          className={`${glassInputClass} pl-10`}
                        />
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={submitting}
                      className="sf-btn-primary w-full py-3 rounded-xl shadow-lg shadow-indigo-500/30"
                    >
                      {submitting ? 'Sending verification code...' : 'Send Verification Code'}
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </form>
                )}

                {resetStep === 'code' && (
                  <form onSubmit={handleVerifyResetCode} className="space-y-4">
                    <div className="flex items-center justify-between rounded-xl bg-white/[0.04] border border-white/10 px-3.5 py-2.5 text-xs">
                      <span className="text-slate-300 truncate pr-2">
                        Code for <strong className="text-white">{resetForm.email}</strong>
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setError('')
                          setSuccessNotice('')
                          setResetStep('email')
                        }}
                        className="text-indigo-300 hover:text-indigo-200 font-semibold shrink-0"
                      >
                        Change email
                      </button>
                    </div>

                    {devPreviewCode && deliveryMode === 'dev_preview' && (
                      <div className="rounded-xl bg-indigo-500/15 border border-indigo-400/35 backdrop-blur-md px-4 py-3 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-semibold text-indigo-200 flex items-center gap-1.5">
                            <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                            Local Dev Email Preview (SMTP not configured in backend/.env)
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-3">
                          <span className="font-mono text-lg font-extrabold tracking-[0.28em] text-white tabular-nums">
                            {devPreviewCode}
                          </span>
                          <button
                            type="button"
                            onClick={() => setResetForm((f) => ({ ...f, code: devPreviewCode }))}
                            className="rounded-lg bg-white/10 hover:bg-white/20 border border-white/15 px-3 py-1.5 text-xs font-semibold text-white transition"
                          >
                            Use code
                          </button>
                        </div>
                      </div>
                    )}

                    <div>
                      <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-300/80 mb-2">
                        6-Digit Verification Code
                      </label>
                      <div className="relative group">
                        <KeyRound className="w-4 h-4 text-slate-400 group-focus-within:text-indigo-300 transition-colors absolute left-3.5 top-3.5" />
                        <input
                          type="text"
                          required
                          maxLength={6}
                          inputMode="numeric"
                          autoComplete="one-time-code"
                          value={resetForm.code}
                          onChange={(e) =>
                            setResetForm({
                              ...resetForm,
                              code: e.target.value.replace(/\D/g, '').slice(0, 6),
                            })
                          }
                          placeholder="000000"
                          className={`${glassInputClass} pl-10 text-center font-mono text-lg font-bold tracking-[0.35em] tabular-nums`}
                        />
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={submitting}
                      className="sf-btn-primary w-full py-3 rounded-xl shadow-lg shadow-indigo-500/30"
                    >
                      {submitting ? 'Verifying code...' : 'Verify Code'}
                      <ArrowRight className="w-4 h-4" />
                    </button>

                    <button
                      type="button"
                      disabled={resendCooldown > 0 || submitting}
                      onClick={() => requestResetCode(resetForm.email)}
                      className="sf-btn-secondary w-full py-2.5 text-xs"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      {resendCooldown > 0 ? `Resend in ${resendCooldown}s` : 'Resend code'}
                    </button>
                  </form>
                )}

                {resetStep === 'password' && (
                  <form onSubmit={handleConfirmResetPassword} className="space-y-4">
                    <div className="flex items-center gap-2 rounded-xl bg-emerald-500/10 border border-emerald-400/25 px-3.5 py-2 text-xs text-emerald-200">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                      <span className="truncate">Verified email: {resetForm.email}</span>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-300/80 mb-2">
                        New Password (min 8)
                      </label>
                      <div className="relative group">
                        <Lock className="w-4 h-4 text-slate-400 group-focus-within:text-indigo-300 transition-colors absolute left-3.5 top-3" />
                        <input
                          type="password"
                          required
                          minLength={8}
                          value={resetForm.new_password}
                          onChange={(e) => setResetForm({ ...resetForm, new_password: e.target.value })}
                          placeholder="Min 8 chars"
                          className={`${glassInputClass} pl-10`}
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-300/80 mb-2">
                        Confirm New Password
                      </label>
                      <div className="relative group">
                        <Lock className="w-4 h-4 text-slate-400 group-focus-within:text-indigo-300 transition-colors absolute left-3.5 top-3" />
                        <input
                          type="password"
                          required
                          minLength={8}
                          value={resetForm.confirm_password}
                          onChange={(e) =>
                            setResetForm({ ...resetForm, confirm_password: e.target.value })
                          }
                          placeholder="Repeat new password"
                          className={`${glassInputClass} pl-10`}
                        />
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={submitting}
                      className="sf-btn-primary w-full py-3 rounded-xl shadow-lg shadow-indigo-500/30"
                    >
                      {submitting ? 'Updating password...' : 'Update Password & Sign In'}
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </form>
                )}

                <button
                  type="button"
                  onClick={backToSignIn}
                  className="w-full flex items-center justify-center gap-1.5 text-xs font-semibold text-slate-300 hover:text-white py-2 transition-colors"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  Back to Sign In
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
