import React, { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowLeft, ArrowRight, Building2, CheckCircle2, KeyRound, LogOut, ShieldAlert, XCircle } from 'lucide-react'
import { apiRequest } from '../../api/client'
import { getDestinationForUser, useAuth } from '../../context/AuthContext'
import { PageBackdrop, Spinner, SprintFlowLogo } from '../../components/UiPrimitives'

function suggestSlug(name) {
  return name
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 24)
}

export default function OrgRegistration() {
  const navigate = useNavigate()
  const { user, applyAuthPayload, logout } = useAuth()
  const [mode, setMode] = useState('register') // 'register' | 'join'
  const [codeEdited, setCodeEdited] = useState(false)
  const [codeStatus, setCodeStatus] = useState(null) // { valid, available }
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  const [form, setForm] = useState({
    name: '',
    org_code: '',
    address: '',
    city_country: '',
    phone: '',
    industry: 'Software Agency',
    website: '',
    team_size: '11-50',
  })
  const [joinCode, setJoinCode] = useState('')

  useEffect(() => {
    const code = form.org_code.trim().toUpperCase()
    if (mode !== 'register' || code.length < 3) {
      setCodeStatus(null)
      return
    }
    const timer = setTimeout(async () => {
      try {
        const res = await apiRequest(`/onboarding/org-code-available?code=${encodeURIComponent(code)}`)
        setCodeStatus(res)
      } catch {
        setCodeStatus(null)
      }
    }, 280)
    return () => clearTimeout(timer)
  }, [form.org_code, mode])

  function handleNameChange(val) {
    setForm((prev) => ({
      ...prev,
      name: val,
      org_code: codeEdited ? prev.org_code : suggestSlug(val),
    }))
  }

  async function handleRegister(e) {
    e.preventDefault()
    setError('')
    setSubmitting(true)
    try {
      const data = await apiRequest('/onboarding/organization', {
        method: 'POST',
        body: {
          ...form,
          org_code: form.org_code.trim().toUpperCase(),
          website: form.website.trim() || undefined,
          team_size: form.team_size.trim() || undefined,
        },
      })
      const updated = applyAuthPayload(data)
      navigate(getDestinationForUser(updated))
    } catch (err) {
      setError(err.message || 'Could not register organization')
    } finally {
      setSubmitting(false)
    }
  }

  async function handleJoin(e) {
    e.preventDefault()
    setError('')
    setSubmitting(true)
    try {
      const data = await apiRequest('/onboarding/join-organization', {
        method: 'POST',
        body: { org_code: joinCode.trim().toUpperCase() },
      })
      const updated = applyAuthPayload(data)
      navigate(getDestinationForUser(updated))
    } catch (err) {
      setError(err.message || 'Workspace code not found')
    } finally {
      setSubmitting(false)
    }
  }

  async function handleBack() {
    setError('')
    setSubmitting(true)
    try {
      const data = await apiRequest('/onboarding/back', { method: 'POST' })
      applyAuthPayload(data)
      navigate('/onboarding/account-type')
    } catch (err) {
      setError(err.message || 'Could not go back')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="relative min-h-[100dvh] flex flex-col items-center justify-center p-3.5 sm:p-6 lg:p-8">
      <PageBackdrop image="/images/bg-auth.png" />
      <div className="relative z-10 w-full max-w-3xl sf-fade-in">
        <div className="flex flex-wrap items-center justify-between gap-2.5 mb-5 sm:mb-6">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button
              type="button"
              disabled={submitting}
              onClick={handleBack}
              className="sf-btn-secondary py-1.5 px-2.5 sm:px-3 text-xs shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back
            </button>
            <div className="sm:hidden">
              <SprintFlowLogo size="sm" />
            </div>
            <div className="hidden sm:block">
              <SprintFlowLogo />
            </div>
          </div>
          <div className="flex items-center gap-2.5 sm:gap-3">
            <span className="text-xs text-slate-400 hidden md:inline">{user?.email}</span>
            <button type="button" onClick={logout} className="sf-btn-secondary py-1.5 px-2.5 sm:px-3 text-xs shrink-0">
              <LogOut className="w-3.5 h-3.5" />
              Sign Out
            </button>
          </div>
        </div>

        <div className="sf-card p-5 sm:p-10">
          <div className="flex items-center justify-center gap-3 mb-4">
            <span className="rounded-full bg-indigo-500/20 border border-indigo-500/40 px-3 py-1 text-xs font-semibold text-indigo-300">
              Step 2 of 3
            </span>
            <div className="h-1.5 w-28 sm:w-32 rounded-full bg-[#262952] overflow-hidden">
              <div className="h-full w-2/3 bg-gradient-to-r from-[#6366F1] to-[#8B5CF6]" />
            </div>
          </div>

          <div className="text-center mb-5 sm:mb-6">
            <h1 className="text-xl sm:text-3xl font-bold text-white">Organization Workspace Setup</h1>
            <p className="text-sm text-slate-400 mt-1.5">
              Create a new agency workspace or join your team with an invite code.
            </p>
          </div>

          <div className="flex p-1.5 rounded-2xl bg-white/[0.05] border border-white/10 backdrop-blur-md mb-6 gap-1">
            <button
              type="button"
              onClick={() => {
                setMode('register')
                setError('')
              }}
              className={`flex-1 flex items-center justify-center gap-1.5 sm:gap-2 px-2.5 py-2.5 text-xs sm:text-sm font-semibold rounded-xl transition ${mode === 'register'
                  ? 'bg-gradient-to-r from-[#6366F1] to-[#8B5CF6] text-white shadow-lg shadow-indigo-500/25'
                  : 'text-slate-300/80 hover:text-white'
                }`}
            >
              <Building2 className="w-4 h-4 shrink-0" />
              <span className="sm:hidden">Register Org</span>
              <span className="hidden sm:inline">Register New Organization</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('join')
                setError('')
              }}
              className={`flex-1 flex items-center justify-center gap-1.5 sm:gap-2 px-2.5 py-2.5 text-xs sm:text-sm font-semibold rounded-xl transition ${mode === 'join'
                  ? 'bg-gradient-to-r from-[#6366F1] to-[#8B5CF6] text-white shadow-lg shadow-indigo-500/25'
                  : 'text-slate-300/80 hover:text-white'
                }`}
            >
              <KeyRound className="w-4 h-4 shrink-0" />
              <span className="sm:hidden">Join Workspace</span>
              <span className="hidden sm:inline">Join Existing Workspace</span>
            </button>
          </div>

          {error && (
            <div className="mb-5 flex items-start gap-2.5 rounded-xl bg-rose-500/15 border border-rose-500/40 px-4 py-3 text-sm text-rose-200">
              <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {mode === 'register' ? (
            <form onSubmit={handleRegister} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                    Organization Name *
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    value={form.name}
                    onChange={(e) => handleNameChange(e.target.value)}
                    placeholder="LankaTech Digital"
                    className="sf-input"
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400">
                      Workspace Code *
                    </label>
                    {codeStatus && (
                      <span
                        className={`inline-flex items-center gap-1 text-[11px] font-semibold ${codeStatus.available ? 'text-emerald-400' : 'text-rose-400'
                          }`}
                      >
                        {codeStatus.available ? (
                          <>
                            <CheckCircle2 className="w-3.5 h-3.5" /> Available
                          </>
                        ) : (
                          <>
                            <XCircle className="w-3.5 h-3.5" /> {codeStatus.valid ? 'Taken' : 'Invalid'}
                          </>
                        )}
                      </span>
                    )}
                  </div>
                  <input
                    type="text"
                    required
                    minLength={3}
                    maxLength={32}
                    value={form.org_code}
                    onChange={(e) => {
                      setCodeEdited(true)
                      setForm({ ...form, org_code: e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, '') })
                    }}
                    placeholder="LANKATECH"
                    className="sf-input uppercase font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                    Street Address *
                  </label>
                  <input
                    type="text"
                    required
                    minLength={3}
                    value={form.address}
                    onChange={(e) => setForm({ ...form, address: e.target.value })}
                    placeholder="42 Galle Road, Colombo 03"
                    className="sf-input"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                    City &amp; Country *
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    value={form.city_country}
                    onChange={(e) => setForm({ ...form, city_country: e.target.value })}
                    placeholder="Colombo, Sri Lanka"
                    className="sf-input"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                    Business Phone *
                  </label>
                  <input
                    type="text"
                    required
                    minLength={6}
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    placeholder="+94 11 234 5678"
                    className="sf-input"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                    Industry / Domain *
                  </label>
                  <select
                    value={form.industry}
                    onChange={(e) => setForm({ ...form, industry: e.target.value })}
                    className="sf-input"
                  >
                    <option value="Software Agency">Software Agency</option>
                    <option value="SaaS">SaaS</option>
                    <option value="IT Consulting">IT Consulting</option>
                    <option value="FinTech">FinTech</option>
                    <option value="E-Commerce">E-Commerce</option>
                    <option value="Enterprise Engineering">Enterprise Engineering</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                    Company Website (Optional)
                  </label>
                  <input
                    type="url"
                    value={form.website}
                    onChange={(e) => setForm({ ...form, website: e.target.value })}
                    placeholder="https://company.lk"
                    className="sf-input"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                    Team Size (Optional)
                  </label>
                  <select
                    value={form.team_size}
                    onChange={(e) => setForm({ ...form, team_size: e.target.value })}
                    className="sf-input"
                  >
                    <option value="1-10">1-10 members</option>
                    <option value="11-50">11-50 members</option>
                    <option value="51-200">51-200 members</option>
                    <option value="200+">200+ members</option>
                  </select>
                </div>
              </div>

              <button type="submit" disabled={submitting} className="sf-btn-primary w-full py-3 mt-2">
                {submitting && <Spinner />}
                {submitting ? 'Registering Organization...' : 'Save Organization & Continue'}
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          ) : (
            <form onSubmit={handleJoin} className="space-y-4">
              <div className="rounded-xl glass-subcard p-4 text-sm text-slate-300">
                Ask your Project Manager for their Workspace Invite Code (for example{' '}
                <code className="px-1.5 py-0.5 rounded bg-indigo-500/20 text-indigo-300 font-mono">HYPECODE</code>) to
                join their active engineering organization.
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                  Organization Workspace Code
                </label>
                <input
                  type="text"
                  required
                  minLength={3}
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                  placeholder="HYPECODE"
                  className="sf-input uppercase font-mono text-base tracking-wider"
                />
              </div>
              <button type="submit" disabled={submitting} className="sf-btn-primary w-full py-3">
                {submitting && <Spinner />}
                {submitting ? 'Joining Workspace...' : 'Join Workspace & Select Role'}
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  )
}
