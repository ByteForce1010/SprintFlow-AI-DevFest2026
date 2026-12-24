import React, { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowLeft, ArrowRight, Building2, Code2, ClipboardCheck, LogOut, ShieldAlert } from 'lucide-react'
import { apiRequest } from '../../api/client'
import { getDestinationForUser, useAuth } from '../../context/AuthContext'
import { PageBackdrop, Spinner, SprintFlowLogo } from '../../components/UiPrimitives'

const SPECIALTIES = ['Frontend', 'Backend', 'Full-Stack', 'Mobile', 'Database', 'DevOps', 'QA']

export default function SelectOrgRole() {
  const navigate = useNavigate()
  const { user, applyAuthPayload, logout } = useAuth()
  const [role, setRole] = useState('PROJECT_MANAGER')
  const [specialty, setSpecialty] = useState('Full-Stack')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  async function handleComplete(e) {
    e.preventDefault()
    setError('')
    setSubmitting(true)
    try {
      const body =
        role === 'DEVELOPER'
          ? { role: 'DEVELOPER', specialty }
          : { role: 'PROJECT_MANAGER' }
      const data = await apiRequest('/onboarding/role', {
        method: 'POST',
        body,
      })
      const updated = applyAuthPayload(data)
      navigate(getDestinationForUser(updated), { replace: true })
    } catch (err) {
      setError(err.message || 'Could not finalize role')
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
      navigate('/onboarding/organization')
    } catch (err) {
      setError(err.message || 'Could not go back')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="relative min-h-[100dvh] flex flex-col items-center justify-center p-3.5 sm:p-6 lg:p-8">
      <PageBackdrop image="/images/bg-auth.png" />
      <div className="relative z-10 w-full max-w-4xl sf-fade-in">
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
          <button type="button" onClick={logout} className="sf-btn-secondary py-1.5 px-2.5 sm:px-3 text-xs shrink-0">
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </div>

        <form onSubmit={handleComplete} className="sf-card p-5 sm:p-10">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-5 sm:mb-6">
            <div className="flex items-center gap-3">
              <span className="rounded-full bg-indigo-500/20 border border-indigo-500/40 px-3 py-1 text-xs font-semibold text-indigo-300">
                Step 3 of 3
              </span>
              <div className="h-1.5 w-24 sm:w-32 rounded-full bg-[#262952] overflow-hidden">
                <div className="h-full w-full bg-gradient-to-r from-[#6366F1] to-[#8B5CF6]" />
              </div>
            </div>

            {user?.organization && (
              <div className="inline-flex items-center gap-2 rounded-full glass-subcard px-3 py-1.5 text-xs max-w-full">
                <Building2 className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
                <span className="font-semibold text-white truncate">{user.organization.name}</span>
                <span className="font-mono text-indigo-300 shrink-0">({user.organization.org_code})</span>
              </div>
            )}
          </div>

          <div className="text-center max-w-xl mx-auto">
            <h1 className="text-xl sm:text-3xl font-bold text-white">Select your role in the organization</h1>
            <p className="text-sm text-slate-400 mt-2">
              This configures strict role-based access control and opens your tailored dashboard.
            </p>
          </div>

          {error && (
            <div className="mt-6 flex items-start gap-2.5 rounded-xl bg-rose-500/15 border border-rose-500/40 px-4 py-3 text-sm text-rose-200">
              <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5 mt-6 sm:mt-8">
            {/* Project Manager Card */}
            <div
              onClick={() => setRole('PROJECT_MANAGER')}
              className={`cursor-pointer rounded-2xl p-5 sm:p-6 border backdrop-blur-xl transition-all ${
                role === 'PROJECT_MANAGER'
                  ? 'bg-violet-500/15 border-violet-400/70 shadow-[0_0_28px_rgba(139,92,246,0.22)]'
                  : 'glass-subcard hover:border-violet-400/40'
              }`}
            >
              <div className="flex items-center justify-between mb-4">
                <div className="w-12 h-12 rounded-xl bg-violet-500/20 border border-violet-500/40 flex items-center justify-center">
                  <ClipboardCheck className="w-6 h-6 text-violet-300" />
                </div>
                <span className="rounded-full bg-violet-500/15 border border-violet-500/40 px-2.5 py-0.5 text-xs font-semibold text-violet-300">
                  Command Center
                </span>
              </div>
              <h2 className="text-lg font-bold text-white">Project Manager</h2>
              <p className="text-sm text-slate-400 mt-2 leading-relaxed">
                Create projects, define baseline scope, run AI meeting analysis, review scope-creep
                alerts, approve client emails, assign tasks &amp; confirm meetings.
              </p>
            </div>

            {/* Developer Card */}
            <div
              onClick={() => setRole('DEVELOPER')}
              className={`cursor-pointer rounded-2xl p-5 sm:p-6 border backdrop-blur-xl transition-all ${
                role === 'DEVELOPER'
                  ? 'bg-sky-500/15 border-sky-400/70 shadow-[0_0_28px_rgba(56,189,248,0.2)]'
                  : 'glass-subcard hover:border-sky-400/40'
              }`}
            >
              <div className="flex items-center justify-between mb-4">
                <div className="w-12 h-12 rounded-xl bg-sky-500/20 border border-sky-500/40 flex items-center justify-center">
                  <Code2 className="w-6 h-6 text-sky-300" />
                </div>
                <span className="rounded-full bg-sky-500/15 border border-sky-500/40 px-2.5 py-0.5 text-xs font-semibold text-sky-300">
                  Execution Workspace
                </span>
              </div>
              <h2 className="text-lg font-bold text-white">Developer</h2>
              <p className="text-sm text-slate-400 mt-2 leading-relaxed">
                View assigned sprint tasks, update Kanban execution status, log progress, read
                technical acceptance criteria &amp; submit daily standup updates.
              </p>

              <div className="mt-4" onClick={(e) => e.stopPropagation()}>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                  Engineering Specialty
                </label>
                <select
                  value={specialty}
                  onChange={(e) => {
                    setRole('DEVELOPER')
                    setSpecialty(e.target.value)
                  }}
                  className="sf-input py-2"
                >
                  {SPECIALTIES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          <button type="submit" disabled={submitting} className="sf-btn-primary w-full py-3 sm:py-3.5 mt-6 sm:mt-8 text-sm sm:text-base">
            {submitting && <Spinner />}
            {submitting ? 'Configuring Workspace...' : 'Complete Setup & Open Dashboard'}
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>
      </div>
    </div>
  )
}
