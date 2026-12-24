import React, { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowLeft, ArrowRight, Building2, LogOut, ShieldAlert, UserCheck } from 'lucide-react'
import { apiRequest } from '../../api/client'
import { getDestinationForUser, useAuth } from '../../context/AuthContext'
import { PageBackdrop, Spinner, SprintFlowLogo } from '../../components/UiPrimitives'

export default function SelectAccountType() {
  const navigate = useNavigate()
  const { user, applyAuthPayload, logout } = useAuth()
  const [selected, setSelected] = useState('ORGANIZATION')
  const [companyName, setCompanyName] = useState('')
  const [orgCode, setOrgCode] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  async function handleSubmit(accountType) {
    setError('')
    setSubmitting(true)
    try {
      const payload =
        accountType === 'CLIENT'
          ? {
            account_type: 'CLIENT',
            company_name: companyName.trim() || undefined,
            org_code: orgCode.trim().toUpperCase() || undefined,
          }
          : { account_type: 'ORGANIZATION' }

      const data = await apiRequest('/onboarding/account-type', {
        method: 'POST',
        body: payload,
      })
      const updatedUser = applyAuthPayload(data)
      navigate(getDestinationForUser(updatedUser), {
        replace: updatedUser.onboarding_step === 'COMPLETED',
      })
    } catch (err) {
      setError(err.message || 'Could not save account type')
    } finally {
      setSubmitting(false)
    }
  }

  function handleBackToAuth() {
    logout()
    navigate('/auth')
  }

  return (
    <div className="relative min-h-[100dvh] flex flex-col items-center justify-center p-3.5 sm:p-6 lg:p-8">
      <PageBackdrop image="/images/bg-auth.png" />
      <div className="relative z-10 w-full max-w-4xl sf-fade-in">
        <div className="flex flex-wrap items-center justify-between gap-2.5 mb-5 sm:mb-6">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={handleBackToAuth}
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
            <span className="text-xs text-slate-400 hidden md:inline">Signed in as {user?.email}</span>
            <button type="button" onClick={logout} className="sf-btn-secondary py-1.5 px-2.5 sm:px-3 text-xs shrink-0">
              <LogOut className="w-3.5 h-3.5" />
              Sign Out
            </button>
          </div>
        </div>

        <div className="sf-card p-5 sm:p-10">
          {/* Stepper */}
          <div className="flex items-center justify-center gap-3 mb-4">
            <span className="rounded-full bg-indigo-500/20 border border-indigo-500/40 px-3 py-1 text-xs font-semibold text-indigo-300">
              Step 1 of 3
            </span>
            <div className="h-1.5 w-28 sm:w-32 rounded-full bg-[#262952] overflow-hidden">
              <div className="h-full w-1/3 bg-gradient-to-r from-[#6366F1] to-[#8B5CF6]" />
            </div>
          </div>

          <div className="text-center max-w-xl mx-auto">
            <h1 className="text-xl sm:text-3xl font-bold text-white">Choose how you&apos;ll use SprintFlow AI</h1>
            <p className="text-sm text-slate-400 mt-2">
              Your selection tailors your workspace, permissions, and onboarding path.
            </p>
          </div>

          {error && (
            <div className="mt-6 flex items-start gap-2.5 rounded-xl bg-rose-500/15 border border-rose-500/40 px-4 py-3 text-sm text-rose-200">
              <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5 mt-6 sm:mt-8">
            {/* Organization Card */}
            <div
              onClick={() => setSelected('ORGANIZATION')}
              className={`cursor-pointer rounded-2xl p-5 sm:p-6 border backdrop-blur-xl transition-all flex flex-col justify-between ${selected === 'ORGANIZATION'
                  ? 'bg-indigo-500/15 border-indigo-400/70 shadow-glow'
                  : 'glass-subcard hover:border-indigo-400/40'
                }`}
            >
              <div>
                <div className="w-12 h-12 rounded-xl bg-indigo-500/20 border border-indigo-500/40 flex items-center justify-center mb-4">
                  <Building2 className="w-6 h-6 text-indigo-300" />
                </div>
                <h2 className="text-lg font-bold text-white">Organization</h2>
                <p className="text-sm text-slate-400 mt-2 leading-relaxed">
                  For software teams, agencies, project managers &amp; developers. Create or join a
                  workspace and manage sprints with AI Scope Radar.
                </p>
              </div>
              <button
                type="button"
                disabled={submitting}
                onClick={(e) => {
                  e.stopPropagation()
                  handleSubmit('ORGANIZATION')
                }}
                className="sf-btn-primary w-full mt-6"
              >
                {submitting && selected === 'ORGANIZATION' ? <Spinner /> : null}
                Continue as Organization
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>

            {/* Client Card */}
            <div
              onClick={() => setSelected('CLIENT')}
              className={`cursor-pointer rounded-2xl p-5 sm:p-6 border backdrop-blur-xl transition-all flex flex-col justify-between ${selected === 'CLIENT'
                  ? 'bg-emerald-500/15 border-emerald-400/70 shadow-[0_0_28px_rgba(16,185,129,0.2)]'
                  : 'glass-subcard hover:border-emerald-400/40'
                }`}
            >
              <div>
                <div className="w-12 h-12 rounded-xl bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center mb-4">
                  <UserCheck className="w-6 h-6 text-emerald-300" />
                </div>
                <h2 className="text-lg font-bold text-white">Client</h2>
                <p className="text-sm text-slate-400 mt-2 leading-relaxed">
                  For project stakeholders tracking deliverables, submitting voice requests &amp;
                  approving change-request quotes.
                </p>

                <div className="mt-4 space-y-3" onClick={(e) => e.stopPropagation()}>
                  <div>
                    <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1">
                      Company Name
                    </label>
                    <input
                      type="text"
                      value={companyName}
                      onChange={(e) => {
                        setSelected('CLIENT')
                        setCompanyName(e.target.value)
                      }}
                      placeholder="e.g. LankaMart Retail"
                      className="sf-input py-2"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1">
                      Agency Workspace Code
                    </label>
                    <input
                      type="text"
                      value={orgCode}
                      onChange={(e) => {
                        setSelected('CLIENT')
                        setOrgCode(e.target.value.toUpperCase())
                      }}
                      placeholder="e.g. HYPECODE"
                      className="sf-input py-2 uppercase font-mono"
                    />
                  </div>
                </div>
              </div>

              <button
                type="button"
                disabled={submitting}
                onClick={(e) => {
                  e.stopPropagation()
                  handleSubmit('CLIENT')
                }}
                className="mt-6 w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 px-4 py-2.5 text-sm font-semibold text-white shadow-lg shadow-emerald-500/20 transition hover:brightness-110 disabled:opacity-50"
              >
                Continue to Client Dashboard
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
