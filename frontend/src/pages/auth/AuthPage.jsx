import React, { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowRight, CheckCircle2, Lock, Mail, ShieldAlert, Sparkles, User } from 'lucide-react'
import { apiRequest } from '../../api/client'
import { getDestinationForUser, useAuth } from '../../context/AuthContext'
import { GuardrailsBadge, SprintFlowLogo } from '../../components/UiPrimitives'

const DEMO_ACCOUNTS = [
  { label: 'Project Manager', email: 'pm@hypecode.lk', pass: 'Manager@2026', badge: 'text-violet-300 border-violet-500/40 bg-violet-500/10' },
  { label: 'Dev (Frontend)', email: 'dinaya@hypecode.lk', pass: 'Dev@2026', badge: 'text-sky-300 border-sky-500/40 bg-sky-500/10' },
  { label: 'Dev (Backend)', email: 'kasun@hypecode.lk', pass: 'Dev@2026', badge: 'text-sky-300 border-sky-500/40 bg-sky-500/10' },
  { label: 'Client Portal', email: 'nimal@lankamart.lk', pass: 'Client@2026', badge: 'text-emerald-300 border-emerald-500/40 bg-emerald-500/10' },
]

export default function AuthPage() {
  const navigate = useNavigate()
  const { applyAuthPayload } = useAuth()
  const [tab, setTab] = useState('signin')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  const [loginForm, setLoginForm] = useState({ email: '', password: '' })
  const [signupForm, setSignupForm] = useState({
    full_name: '',
    email: '',
    password: '',
    confirm_password: '',
  })

  async function handleSignIn(e) {
    e.preventDefault()
    setError('')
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
    setError('')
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
      setError(err.message || 'Could not create account')
    } finally {
      setSubmitting(false)
    }
  }

  function fillDemo(acc) {
    setTab('signin')
    setError('')
    setLoginForm({ email: acc.email, password: acc.pass })
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-4 lg:p-8">
      <div className="w-full max-w-6xl grid grid-cols-1 lg:grid-cols-12 rounded-3xl overflow-hidden border border-[#262952] bg-[#10122A]/90 backdrop-blur-xl shadow-2xl">
        {/* Left Hero Panel */}
        <div className="lg:col-span-6 p-8 lg:p-12 bg-gradient-to-br from-[#191C47] via-[#131538] to-[#0E1028] border-b lg:border-b-0 lg:border-r border-[#262952] flex flex-col justify-between relative overflow-hidden">
          <div className="absolute -top-24 -right-24 w-72 h-72 rounded-full bg-indigo-600/20 blur-3xl pointer-events-none" />
          <div className="absolute -bottom-24 -left-16 w-64 h-64 rounded-full bg-violet-600/20 blur-3xl pointer-events-none" />

          <div className="relative z-10">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <SprintFlowLogo size="lg" />
              <GuardrailsBadge />
            </div>

            <div className="mt-10">
              <div className="inline-flex items-center gap-2 rounded-full bg-indigo-500/15 border border-indigo-400/30 px-3 py-1 text-xs font-semibold text-indigo-300 mb-4">
                <Sparkles className="w-3.5 h-3.5" />
                AI Kasthiram · DevFest Sri Lanka 2026
              </div>
              <h1 className="text-3xl lg:text-4xl font-extrabold tracking-tight text-white leading-tight">
                Turn conversations into clear actions.
              </h1>
              <p className="mt-4 text-sm lg:text-base text-slate-300 leading-relaxed">
                SprintFlow AI transforms client voice notes and meeting transcripts into structured
                engineering tasks while guarding your sprint against unbilled scope creep.
              </p>
            </div>

            {/* Vector Rocket Illustration */}
            <div className="my-8 flex items-center justify-center">
              <div className="w-full max-w-sm rounded-2xl bg-[#10122A]/80 border border-[#2B2F60] p-6 shadow-glow">
                <svg viewBox="0 0 320 150" className="w-full h-32" fill="none">
                  <defs>
                    <linearGradient id="rocketGrad" x1="0" y1="0" x2="1" y2="1">
                      <stop offset="0%" stopColor="#6366F1" />
                      <stop offset="100%" stopColor="#8B5CF6" />
                    </linearGradient>
                    <linearGradient id="trailGrad" x1="0" y1="0" x2="1" y2="0">
                      <stop offset="0%" stopColor="#6366F1" stopOpacity="0" />
                      <stop offset="100%" stopColor="#38BDF8" stopOpacity="0.85" />
                    </linearGradient>
                  </defs>
                  <circle cx="48" cy="30" r="2" fill="#818CF8" opacity="0.7" />
                  <circle cx="275" cy="24" r="2.5" fill="#A78BFA" opacity="0.8" />
                  <circle cx="290" cy="112" r="2" fill="#34D399" opacity="0.7" />
                  <circle cx="92" cy="122" r="1.5" fill="#38BDF8" opacity="0.6" />
                  <path d="M24 108 C72 104, 110 88, 154 74" stroke="url(#trailGrad)" strokeWidth="4" strokeLinecap="round" />
                  <path d="M40 120 C84 114, 118 98, 158 84" stroke="url(#trailGrad)" strokeWidth="2.5" strokeLinecap="round" opacity="0.6" />
                  <g transform="translate(152,22) rotate(22)">
                    <path
                      d="M42 4 C64 16, 74 44, 62 72 L30 72 C18 44, 28 16, 42 4 Z"
                      fill="url(#rocketGrad)"
                      stroke="#C4B5FD"
                      strokeWidth="1.5"
                    />
                    <circle cx="46" cy="36" r="10" fill="#0C0D1E" stroke="#38BDF8" strokeWidth="2.5" />
                    <path d="M28 52 L14 68 L30 68 Z" fill="#4F46E5" />
                    <path d="M64 52 L78 68 L62 68 Z" fill="#4F46E5" />
                    <path d="M36 72 L46 92 L56 72 Z" fill="#F59E0B" />
                  </g>
                  <rect x="20" y="18" width="96" height="32" rx="8" fill="#171936" stroke="#2D3163" />
                  <text x="32" y="38" fill="#34D399" fontSize="11" fontWeight="600" fontFamily="Inter, sans-serif">
                    Scope Guard: ON
                  </text>
                  <rect x="196" y="102" width="110" height="32" rx="8" fill="#171936" stroke="#2D3163" />
                  <text x="208" y="122" fill="#FBBF24" fontSize="11" fontWeight="600" fontFamily="Inter, sans-serif">
                    +26.0 hrs Blocked
                  </text>
                </svg>
              </div>
            </div>
          </div>

          <div className="relative z-10 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs text-slate-300">
            <div className="rounded-xl bg-[#10122A]/80 border border-[#262952] p-3">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 mb-1.5" />
              <p className="font-semibold text-white">Multimodal Gemini</p>
              <p className="text-slate-400 mt-0.5">Audio &amp; notes to sprint tasks</p>
            </div>
            <div className="rounded-xl bg-[#10122A]/80 border border-[#262952] p-3">
              <CheckCircle2 className="w-4 h-4 text-amber-400 mb-1.5" />
              <p className="font-semibold text-white">Baseline Radar</p>
              <p className="text-slate-400 mt-0.5">Human-reviewed client quotes</p>
            </div>
            <div className="rounded-xl bg-[#10122A]/80 border border-[#262952] p-3">
              <CheckCircle2 className="w-4 h-4 text-sky-400 mb-1.5" />
              <p className="font-semibold text-white">3 Role Portals</p>
              <p className="text-slate-400 mt-0.5">PM, Developer &amp; Client isolation</p>
            </div>
          </div>
        </div>

        {/* Right Auth Card */}
        <div className="lg:col-span-6 p-8 lg:p-12 flex flex-col justify-between bg-[#11132E]">
          <div>
            <div className="flex p-1 rounded-xl bg-[#0C0D1E] border border-[#262952] mb-7">
              <button
                type="button"
                onClick={() => {
                  setTab('signin')
                  setError('')
                }}
                className={`flex-1 py-2.5 text-sm font-semibold rounded-lg transition ${
                  tab === 'signin'
                    ? 'bg-gradient-to-r from-[#6366F1] to-[#8B5CF6] text-white shadow'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setTab('signup')
                  setError('')
                }}
                className={`flex-1 py-2.5 text-sm font-semibold rounded-lg transition ${
                  tab === 'signup'
                    ? 'bg-gradient-to-r from-[#6366F1] to-[#8B5CF6] text-white shadow'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Sign Up
              </button>
            </div>

            {error && (
              <div className="mb-5 flex items-start gap-2.5 rounded-xl bg-rose-500/15 border border-rose-500/40 px-4 py-3 text-sm text-rose-200">
                <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            {tab === 'signin' ? (
              <form onSubmit={handleSignIn} className="space-y-4">
                <div>
                  <h2 className="text-xl font-bold text-white">Welcome back</h2>
                  <p className="text-sm text-slate-400 mt-1">Sign in to open your SprintFlow AI workspace.</p>
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                    Email Address
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
                    <input
                      type="email"
                      required
                      value={loginForm.email}
                      onChange={(e) => setLoginForm({ ...loginForm, email: e.target.value })}
                      placeholder="you@company.lk"
                      className="sf-input pl-10"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                    Password
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
                    <input
                      type="password"
                      required
                      value={loginForm.password}
                      onChange={(e) => setLoginForm({ ...loginForm, password: e.target.value })}
                      placeholder="••••••••"
                      className="sf-input pl-10"
                    />
                  </div>
                </div>

                <button type="submit" disabled={submitting} className="sf-btn-primary w-full py-3 mt-2">
                  {submitting ? 'Signing in...' : 'Sign In to Workspace'}
                  <ArrowRight className="w-4 h-4" />
                </button>
              </form>
            ) : (
              <form onSubmit={handleSignUp} className="space-y-4">
                <div>
                  <h2 className="text-xl font-bold text-white">Create your account</h2>
                  <p className="text-sm text-slate-400 mt-1">
                    Guided 3-step setup for agencies, engineering teams, and clients.
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                    Full Name
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
                    <input
                      type="text"
                      required
                      minLength={2}
                      value={signupForm.full_name}
                      onChange={(e) => setSignupForm({ ...signupForm, full_name: e.target.value })}
                      placeholder="Sahiru Perera"
                      className="sf-input pl-10"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                    Email Address
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
                    <input
                      type="email"
                      required
                      value={signupForm.email}
                      onChange={(e) => setSignupForm({ ...signupForm, email: e.target.value })}
                      placeholder="name@organization.lk"
                      className="sf-input pl-10"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                      Password (min 8)
                    </label>
                    <input
                      type="password"
                      required
                      minLength={8}
                      value={signupForm.password}
                      onChange={(e) => setSignupForm({ ...signupForm, password: e.target.value })}
                      placeholder="Min 8 chars"
                      className="sf-input"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                      Confirm Password
                    </label>
                    <input
                      type="password"
                      required
                      minLength={8}
                      value={signupForm.confirm_password}
                      onChange={(e) => setSignupForm({ ...signupForm, confirm_password: e.target.value })}
                      placeholder="Repeat password"
                      className="sf-input"
                    />
                  </div>
                </div>

                <button type="submit" disabled={submitting} className="sf-btn-primary w-full py-3 mt-2">
                  {submitting ? 'Creating account...' : 'Create Account & Continue'}
                  <ArrowRight className="w-4 h-4" />
                </button>
              </form>
            )}
          </div>

          {/* Subtle Demo Account Footer */}
          <div className="mt-8 rounded-2xl bg-[#0C0D1E]/90 border border-[#262952] p-4">
            <div className="flex items-center justify-between mb-2.5">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Demo Quick-Fill (HYPECODE / LankaMart)
              </span>
              <span className="text-[11px] text-slate-500">Click to fill Sign In</span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {DEMO_ACCOUNTS.map((acc) => (
                <button
                  key={acc.email}
                  type="button"
                  onClick={() => fillDemo(acc)}
                  className="text-left rounded-xl bg-[#171936] border border-[#262952] hover:border-indigo-500/50 px-3 py-2 transition"
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className={`inline-block rounded-md border px-1.5 py-0.5 text-[10px] font-semibold ${acc.badge}`}>
                      {acc.label}
                    </span>
                  </div>
                  <p className="text-xs font-medium text-slate-200 mt-1 truncate">{acc.email}</p>
                  <p className="text-[11px] text-slate-500 font-mono">{acc.pass}</p>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
