import React, { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  ArrowLeft,
  Building2,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  FileAudio,
  Link2,
  LogOut,
  Mic,
  RefreshCw,
  Send,
  Square,
  Upload,
  Video,
  XCircle,
} from 'lucide-react'
import { apiRequest } from '../api/client'
import { useAuth } from '../context/AuthContext'
import {
  AuthorizedAudioPlayer,
  DashboardSkeleton,
  EmptyStateCard,
  formatDate,
  formatDateTime,
  formatHours,
  PageBackdrop,
  Spinner,
  SprintFlowLogo,
  StatusBadge,
  Toast,
} from '../components/UiPrimitives'

export default function ClientDashboard() {
  const { user, applyAuthPayload, logout } = useAuth()
  const navigate = useNavigate()
  const [projectsPayload, setProjectsPayload] = useState(null)
  const [selectedProjectId, setSelectedProjectId] = useState(null)
  const [dashboard, setDashboard] = useState(null)
  const [loading, setLoading] = useState(true)
  const [toast, setToast] = useState(null)
  const [expandedQuoteId, setExpandedQuoteId] = useState(null)
  const [decidingAlertId, setDecidingAlertId] = useState(null)

  // Organization link form (when client has no projects yet)
  const [linkForm, setLinkForm] = useState({ org_code: '', company_name: user?.company_name || '' })
  const [linkingOrg, setLinkingOrg] = useState(false)
  const [showOrgForm, setShowOrgForm] = useState(false)

  // Voice Note / Request Bridge
  const [voiceText, setVoiceText] = useState('')
  const [audioBlobFile, setAudioBlobFile] = useState(null)
  const [recording, setRecording] = useState(false)
  const [recordSeconds, setRecordSeconds] = useState(0)
  const [sendingVoice, setSendingVoice] = useState(false)
  const recorderRef = useRef(null)
  const timerRef = useRef(null)
  const chunksRef = useRef([])

  // Meeting request form
  const [meetingForm, setMeetingForm] = useState({ topic: '', requested_datetime: '', notes: '' })
  const [bookingMeeting, setBookingMeeting] = useState(false)

  const showToast = useCallback((message, type = 'success') => {
    setToast({ message, type })
  }, [])

  const loadClientData = useCallback(
    async (projectIdOverride) => {
      try {
        const list = await apiRequest('/client/projects')
        setProjectsPayload(list)
        const pid =
          projectIdOverride === null
            ? (list.projects?.[0]?.id ?? null)
            : (projectIdOverride ?? selectedProjectId ?? list.projects?.[0]?.id ?? null)
        if (pid !== selectedProjectId) setSelectedProjectId(pid)
        if (pid) {
          const dash = await apiRequest(`/client/projects/${pid}/dashboard`)
          setDashboard(dash)
        } else {
          setDashboard(null)
        }
      } catch (err) {
        showToast(err.message || 'Could not load Client Portal', 'error')
      } finally {
        setLoading(false)
      }
    },
    [selectedProjectId, showToast]
  )

  useEffect(() => {
    loadClientData()
    return () => {
      if (timerRef.current) clearInterval(timerRef.current)
    }
  }, [selectedProjectId])

  async function handleLinkOrg(e) {
    e.preventDefault()
    setLinkingOrg(true)
    try {
      const authPayload = await apiRequest('/client/link-organization', {
        method: 'POST',
        body: {
          org_code: linkForm.org_code.trim().toUpperCase(),
          company_name: linkForm.company_name.trim() || undefined,
        },
      })
      applyAuthPayload(authPayload)
      setSelectedProjectId(null)
      showToast(`Linked to ${authPayload.user.organization?.name || linkForm.org_code.toUpperCase()}!`)
      await loadClientData(null)
      setShowOrgForm(false)
    } catch (err) {
      showToast(err.message, 'error')
    } finally {
      setLinkingOrg(false)
    }
  }

  async function handleQuoteDecision(alertId, decision) {
    setDecidingAlertId(alertId)
    try {
      await apiRequest(`/client/alerts/${alertId}/decision`, {
        method: 'POST',
        body: { decision },
      })
      showToast(
        decision === 'APPROVE'
          ? 'Change request approved and unlocked into the active sprint!'
          : 'Change request declined.'
      )
      await loadClientData()
    } catch (err) {
      showToast(err.message, 'error')
    } finally {
      setDecidingAlertId(null)
    }
  }

  async function startRecording() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      const recorder = new MediaRecorder(stream)
      chunksRef.current = []
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data)
      }
      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' })
        const file = new File([blob], `client-voice-${Date.now()}.webm`, { type: blob.type })
        setAudioBlobFile(file)
        stream.getTracks().forEach((tr) => tr.stop())
      }
      recorder.start()
      recorderRef.current = recorder
      setRecordSeconds(0)
      setRecording(true)
      timerRef.current = setInterval(() => setRecordSeconds((s) => s + 1), 1000)
    } catch {
      showToast('Microphone permission denied or unavailable. You can upload an audio file instead.', 'error')
    }
  }

  function stopRecording() {
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop()
    }
    if (timerRef.current) clearInterval(timerRef.current)
    setRecording(false)
  }

  async function handleSendVoiceNote(e) {
    e.preventDefault()
    if (!dashboard?.project?.id) return
    if (!voiceText.trim() && !audioBlobFile) {
      showToast('Record audio, upload an audio file, or enter a message.', 'error')
      return
    }
    setSendingVoice(true)
    try {
      const fd = new FormData()
      fd.append('notes', voiceText.trim())
      if (recordSeconds > 0) fd.append('duration_seconds', String(recordSeconds))
      if (audioBlobFile) fd.append('audio', audioBlobFile)
      await apiRequest(`/client/projects/${dashboard.project.id}/voice-notes`, {
        method: 'POST',
        body: fd,
        isFormData: true,
      })
      showToast('Request sent to your Project Manager!')
      setVoiceText('')
      setAudioBlobFile(null)
      setRecordSeconds(0)
      await loadClientData()
    } catch (err) {
      showToast(err.message, 'error')
    } finally {
      setSendingVoice(false)
    }
  }

  async function handleBookMeeting(e) {
    e.preventDefault()
    if (!dashboard?.project?.id) return
    setBookingMeeting(true)
    try {
      await apiRequest(`/client/projects/${dashboard.project.id}/meetings`, {
        method: 'POST',
        body: meetingForm,
      })
      showToast('Meeting request sent to your Project Manager.')
      setMeetingForm({ topic: '', requested_datetime: '', notes: '' })
      await loadClientData()
    } catch (err) {
      showToast(err.message, 'error')
    } finally {
      setBookingMeeting(false)
    }
  }

  const projects = projectsPayload?.projects || []
  const org = projectsPayload?.organization || user?.organization

  return (
    <div className="relative min-h-[100dvh] flex flex-col">
      <PageBackdrop image="/images/bg-client.png" />

      {/* Clean Glass Client Header */}
      <header className="sticky top-0 z-30 glass-header border-b px-3.5 sm:px-5 lg:px-10 py-3 sm:py-4">
        <div className="max-w-7xl mx-auto space-y-2.5 md:space-y-0">
          <div className="flex items-center justify-between gap-2 sm:gap-4">
            <div className="flex items-center gap-2 sm:gap-4 min-w-0">
              <button
                type="button"
                onClick={() => {
                  logout()
                  navigate('/auth')
                }}
                title="Back to Sign In"
                className="sf-btn-secondary py-1.5 sm:py-2 px-2.5 sm:px-3 text-xs shrink-0"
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
              {org?.name && (
                <div className="hidden lg:flex items-center gap-2.5 rounded-xl bg-gradient-to-b from-[#1A1D3D] to-[#141632] border border-[#2B2F5E] px-3 py-1.5 shadow-sm">
                  <div className="w-7 h-7 rounded-lg bg-emerald-500/15 border border-emerald-400/25 flex items-center justify-center shrink-0">
                    <Building2 className="w-3.5 h-3.5 text-emerald-300" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[9px] font-semibold uppercase tracking-wider text-slate-400 leading-none">
                      Workspace
                    </p>
                    <p className="text-xs font-semibold text-white leading-tight truncate max-w-[200px] mt-0.5" title={org.name}>
                      {org.name}
                    </p>
                  </div>
                </div>
              )}
            </div>

            <div className="flex items-center gap-2 sm:gap-3 shrink-0">
              {projects.length > 0 && (
                <select
                  value={selectedProjectId || ''}
                  onChange={(e) => setSelectedProjectId(Number(e.target.value))}
                  className="hidden md:block sf-input w-auto max-w-[260px] py-2 text-xs font-semibold"
                >
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              )}

              <div className="text-right hidden xl:block">
                <p className="text-sm font-semibold text-white">{user?.full_name}</p>
                <p className="text-xs text-emerald-300">
                  {user?.company_name || projectsPayload?.company_name || org?.name || 'Client Stakeholder'}
                </p>
              </div>

              <button type="button" onClick={() => logout()} className="sf-btn-secondary py-1.5 sm:py-2 px-2.5 sm:px-3 text-xs shrink-0">
                <LogOut className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Sign Out</span>
              </button>
            </div>
          </div>

          {projects.length > 0 && (
            <div className="md:hidden">
              <select
                aria-label="Select project"
                value={selectedProjectId || ''}
                onChange={(e) => setSelectedProjectId(Number(e.target.value))}
                className="sf-input w-full py-2 text-xs font-semibold"
              >
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
      </header>

      <main className="relative z-10 flex-1 max-w-7xl w-full mx-auto p-3.5 sm:p-5 lg:p-8 space-y-5 sm:space-y-6">
        {loading ? (
          <DashboardSkeleton cards={3} />
        ) : !dashboard ? (
          <div className="max-w-2xl mx-auto space-y-6">
            <EmptyStateCard
              icon={Building2}
              title={org ? `Connected to ${org.name} (${org.org_code})` : 'Link to Your Delivery Agency'}
              description={
                org
                  ? `No active projects were found yet for ${org.name}. Once your Project Manager creates or publishes a project in this workspace, click Refresh Projects to open your Client Portal.`
                  : `Enter your agency's Workspace Code (for example HYPECODE) and share your email (${user?.email}) with your Project Manager to access live deliverables.`
              }
              action={
                org ? (
                  <div className="flex flex-wrap items-center justify-center gap-3">
                    <button
                      type="button"
                      onClick={() => loadClientData(null)}
                      className="sf-btn-primary text-xs py-2.5"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      Refresh Projects
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowOrgForm((v) => !v)}
                      className="sf-btn-secondary text-xs py-2.5"
                    >
                      <Link2 className="w-3.5 h-3.5" />
                      {showOrgForm ? 'Hide Workspace Code' : 'Change Workspace Code'}
                    </button>
                  </div>
                ) : null
              }
            />

            {(showOrgForm || !org) && (
              <form onSubmit={handleLinkOrg} className="sf-card p-6 space-y-4">
                <h3 className="text-base font-bold text-white flex items-center gap-2">
                  <Link2 className="w-4 h-4 text-emerald-400" />
                  {org ? 'Update Linked Organization Code' : 'Connect Organization Workspace Code'}
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                      Workspace Code *
                    </label>
                    <input
                      type="text"
                      required
                      minLength={3}
                      value={linkForm.org_code}
                      onChange={(e) => setLinkForm({ ...linkForm, org_code: e.target.value.toUpperCase() })}
                      placeholder="HYPECODE"
                      className="sf-input uppercase font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                      Company Name
                    </label>
                    <input
                      type="text"
                      value={linkForm.company_name}
                      onChange={(e) => setLinkForm({ ...linkForm, company_name: e.target.value })}
                      placeholder="LankaMart Retail"
                      className="sf-input"
                    />
                  </div>
                </div>
                <button type="submit" disabled={linkingOrg} className="sf-btn-primary">
                  {linkingOrg ? 'Linking...' : 'Link Organization'}
                </button>
              </form>
            )}
          </div>
        ) : (
          <>
            {/* Project Hero */}
            <div className="sf-card p-4 sm:p-6 flex flex-wrap items-center justify-between gap-3 sm:gap-4">
              <div className="min-w-0">
                <p className="text-xs font-semibold uppercase tracking-wider text-emerald-300">
                  {dashboard.project.organization_name} · PM: {dashboard.project.pm_name || 'Assigned PM'}
                </p>
                <h1 className="text-xl sm:text-2xl font-bold text-white mt-1">{dashboard.project.name}</h1>
                {dashboard.project.description && (
                  <p className="text-sm text-slate-400 mt-1 max-w-3xl">{dashboard.project.description}</p>
                )}
              </div>
              <StatusBadge status={dashboard.kpis.contract_status} />
            </div>

            {/* Top 3 Glass Client KPI Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 sm:gap-5 sf-fade-in">
              <div className="glass-card p-4 sm:p-5 bg-gradient-to-br from-emerald-500/20 via-transparent to-transparent border-emerald-400/30">
                <p className="text-[11px] sm:text-xs font-semibold uppercase tracking-wider text-emerald-300">
                  Overall Project Progress
                </p>
                <p className="text-2xl sm:text-3xl font-extrabold text-white mt-1.5 sm:mt-2 tabular-nums">{dashboard.kpis.progress_pct}%</p>
                <p className="text-xs text-slate-300/80 mt-1 tabular-nums">
                  {dashboard.kpis.completed_count} of {dashboard.kpis.total_count} visible deliverables completed
                </p>
              </div>

              <div className="glass-card p-4 sm:p-5 bg-gradient-to-br from-indigo-500/20 via-transparent to-transparent border-indigo-400/30">
                <p className="text-[11px] sm:text-xs font-semibold uppercase tracking-wider text-indigo-300">Contract Status</p>
                <div className="mt-2">
                  <StatusBadge status={dashboard.kpis.contract_status} />
                </div>
                <p className="text-xs text-slate-300/80 mt-2">
                  Target Deadline: <strong className="text-slate-100">{formatDate(dashboard.kpis.target_deadline)}</strong>
                </p>
              </div>

              <div className="glass-scope-alert rounded-2xl p-4 sm:p-5">
                <p className="text-[11px] sm:text-xs font-semibold uppercase tracking-wider text-amber-300">
                  Pending Change Requests
                </p>
                <p className="text-2xl sm:text-3xl font-extrabold text-white mt-1.5 sm:mt-2 tabular-nums">{dashboard.kpis.pending_cr_count}</p>
                <p className="text-xs text-amber-200/85 mt-1 tabular-nums">
                  +{formatHours(dashboard.kpis.pending_cr_hours)} awaiting your approval
                </p>
              </div>
            </div>

            {/* Project Milestone Timeline */}
            <div className="sf-card p-4 sm:p-6">
              <h2 className="text-sm font-bold uppercase tracking-wider text-slate-400 mb-4 sm:mb-5">
                Project Milestone Timeline
              </h2>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-4">
                {dashboard.timeline.phases.map((phase, idx) => {
                  const done = idx < dashboard.timeline.current_index
                  const current = idx === dashboard.timeline.current_index
                  return (
                    <div
                      key={phase}
                      className={`rounded-xl border p-3 sm:p-3.5 flex items-center gap-2.5 sm:gap-3 ${current
                        ? 'bg-emerald-500/20 border-emerald-400/55 text-white backdrop-blur-md'
                        : done
                          ? 'bg-indigo-500/15 border-indigo-400/40 text-indigo-100 backdrop-blur-md'
                          : 'glass-subcard text-slate-400'
                        }`}
                    >
                      <CheckCircle2
                        className={`w-4 h-4 sm:w-5 sm:h-5 shrink-0 ${current ? 'text-emerald-400' : done ? 'text-indigo-400' : 'text-slate-600'
                          }`}
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-bold truncate">{phase}</p>
                        <p className="text-[11px] opacity-80">
                          {done ? 'Completed' : current ? 'Current Phase' : 'Upcoming'}
                        </p>
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>

            {/* Change Request Quotes & Approvals */}
            {dashboard.quotes.length > 0 && (
              <div className="sf-card p-4 sm:p-6 space-y-4">
                <h2 className="text-base sm:text-lg font-bold text-white">Change Request Quotes &amp; Approvals</h2>
                <div className="space-y-3">
                  {dashboard.quotes.map((q) => {
                    const expanded = expandedQuoteId === q.id
                    return (
                      <div
                        key={q.id}
                        className={`rounded-2xl p-4 sm:p-5 space-y-3 ${q.approval_status === 'SENT_TO_CLIENT'
                          ? 'glass-scope-alert'
                          : 'glass-subcard'
                          }`}
                      >
                        <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-start justify-between gap-3.5 sm:gap-4">
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="rounded-lg bg-amber-500/20 border border-amber-500/40 px-2.5 py-0.5 text-xs font-bold text-amber-300">
                                +{formatHours(q.extra_hours)}
                              </span>
                              <h3 className="text-base font-bold text-white">{q.title}</h3>
                              <StatusBadge status={q.approval_status} />
                            </div>
                            <p className="text-sm text-slate-300 mt-1.5">{q.summary}</p>
                          </div>

                          <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2 w-full sm:w-auto">
                            <button
                              type="button"
                              onClick={() => setExpandedQuoteId(expanded ? null : q.id)}
                              className="sf-btn-secondary py-2 px-3 text-xs w-full sm:w-auto"
                            >
                              {expanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                              {expanded ? 'Hide PM Email' : 'Read PM Message'}
                            </button>

                            {q.approval_status === 'SENT_TO_CLIENT' && (
                              <>
                                <button
                                  type="button"
                                  disabled={decidingAlertId === q.id}
                                  onClick={() => handleQuoteDecision(q.id, 'APPROVE')}
                                  className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 px-3.5 py-2 min-h-[40px] text-xs font-semibold text-white hover:brightness-110 disabled:opacity-50 disabled:cursor-not-allowed"
                                >
                                  {decidingAlertId === q.id ? <Spinner className="w-4 h-4" /> : <CheckCircle2 className="w-4 h-4" />}
                                  {decidingAlertId === q.id ? 'Processing...' : 'Approve Quote & Add to Sprint'}
                                </button>
                                <button
                                  type="button"
                                  disabled={decidingAlertId === q.id}
                                  onClick={() => handleQuoteDecision(q.id, 'DECLINE')}
                                  className="sf-btn-secondary py-2 px-3 text-xs text-rose-300 hover:border-rose-500/40 w-full sm:w-auto"
                                >
                                  <XCircle className="w-4 h-4" />
                                  Decline
                                </button>
                              </>
                            )}
                          </div>
                        </div>

                        {expanded && q.drafted_client_email && (
                          <pre className="rounded-xl glass-subcard p-4 text-xs text-slate-200 whitespace-pre-wrap font-sans leading-relaxed">
                            {q.drafted_client_email}
                          </pre>
                        )}
                      </div>
                    )
                  })}
                </div>
              </div>
            )}

            {/* Approved Scope Checklist + Live Deliverables */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6">
              <div className="lg:col-span-5 sf-card p-4 sm:p-6 space-y-4">
                <h2 className="text-base sm:text-lg font-bold text-white">Approved Scope Checklist</h2>
                <p className="text-xs text-slate-400 leading-relaxed">{dashboard.project.baseline_scope_summary}</p>
                <ul className="space-y-2">
                  {dashboard.scope_items.map((item) => (
                    <li
                      key={item.id}
                      className="flex items-center gap-3 rounded-xl glass-subcard px-3.5 py-2.5 text-sm"
                    >
                      <CheckCircle2
                        className={`w-4 h-4 shrink-0 ${item.is_completed ? 'text-emerald-400' : 'text-slate-600'}`}
                      />
                      <span className={item.is_completed ? 'text-emerald-200' : 'text-slate-200'}>
                        {item.feature_name}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="lg:col-span-7 sf-card p-4 sm:p-6 space-y-4">
                <h2 className="text-base sm:text-lg font-bold text-white">
                  Live Deliverable Tracker ({dashboard.deliverables.length})
                </h2>
                <div className="space-y-3 max-h-[420px] overflow-y-auto pr-1">
                  {dashboard.deliverables.map((d) => {
                    const statusLabel =
                      d.status === 'DONE' ? 'Completed' : d.status === 'IN_PROGRESS' ? 'In Progress' : 'Scheduled'
                    const pct = d.status === 'DONE' ? 100 : d.completion_pct
                    return (
                      <div key={d.id} className="rounded-xl glass-subcard p-4 space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="text-sm font-semibold text-white">{d.title}</p>
                          <div className="flex items-center gap-2">
                            <span className="text-xs text-slate-400">{formatHours(d.estimated_hours)}</span>
                            <span
                              className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${d.status === 'DONE'
                                ? 'bg-emerald-500/15 text-emerald-300'
                                : d.status === 'IN_PROGRESS'
                                  ? 'bg-sky-500/15 text-sky-300'
                                  : 'bg-slate-500/15 text-slate-300'
                                }`}
                            >
                              {statusLabel}
                            </span>
                          </div>
                        </div>
                        <div className="h-1.5 rounded-full bg-[#171936] overflow-hidden">
                          <div
                            className="h-full bg-gradient-to-r from-emerald-500 to-indigo-500"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>
            </div>

            {/* Client -> PM Bridge: Voice Notes & Meetings */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6">
              {/* Send Voice Note / Request */}
              <div className="lg:col-span-6 sf-card p-4 sm:p-6 space-y-4 sm:space-y-5">
                <div>
                  <h2 className="text-base sm:text-lg font-bold text-white">Send Voice Note / Request to PM</h2>
                  <p className="text-xs text-slate-400 mt-1">
                    Record directly from your microphone, upload an audio file, or type a request.
                  </p>
                </div>

                <form onSubmit={handleSendVoiceNote} className="space-y-4">
                  <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2.5 sm:gap-3">
                    {!recording ? (
                      <button
                        type="button"
                        onClick={startRecording}
                        className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl bg-rose-500/20 border border-rose-500/40 px-4 py-2 min-h-[40px] text-xs font-semibold text-rose-200 hover:bg-rose-500/30"
                      >
                        <Mic className="w-4 h-4" />
                        Record Voice Note
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={stopRecording}
                        className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl bg-rose-600 px-4 py-2 min-h-[40px] text-xs font-semibold text-white animate-pulse"
                      >
                        <Square className="w-3.5 h-3.5" />
                        Stop ({recordSeconds}s)
                      </button>
                    )}

                    <label className="sf-btn-secondary py-2 px-3 text-xs cursor-pointer w-full sm:w-auto">
                      <Upload className="w-3.5 h-3.5" />
                      Upload Audio (.mp3/.wav)
                      <input
                        type="file"
                        accept=".mp3,.wav,.webm,.ogg,.m4a,audio/*"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0] || null
                          e.target.value = ''
                          if (!f) return
                          if (f.size > 10 * 1024 * 1024) {
                            showToast('Audio file exceeds the 10 MB limit.', 'error')
                            return
                          }
                          setAudioBlobFile(f)
                        }}
                      />
                    </label>
                  </div>

                  {audioBlobFile && (
                    <div className="flex items-center justify-between rounded-xl bg-[#10122A] border border-emerald-500/35 px-3.5 py-2 text-xs">
                      <span className="flex items-center gap-2 text-emerald-300 truncate">
                        <FileAudio className="w-4 h-4 shrink-0" />
                        {audioBlobFile.name}
                      </span>
                      <button
                        type="button"
                        onClick={() => setAudioBlobFile(null)}
                        className="text-rose-400 hover:underline ml-2"
                      >
                        Clear
                      </button>
                    </div>
                  )}

                  <textarea
                    rows={3}
                    value={voiceText}
                    onChange={(e) => setVoiceText(e.target.value)}
                    placeholder="Add context or type your feature / feedback request..."
                    className="sf-input"
                  />

                  <button type="submit" disabled={sendingVoice} className="sf-btn-primary w-full">
                    <Send className="w-4 h-4" />
                    {sendingVoice ? 'Sending to PM...' : 'Send Request to PM'}
                  </button>
                </form>

                {dashboard.voice_notes.length > 0 && (
                  <div className="pt-4 border-t border-[#262952] space-y-2.5">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                      Your Submitted Requests
                    </h3>
                    {dashboard.voice_notes.map((vn) => (
                      <div key={vn.id} className="rounded-xl glass-subcard p-3 text-xs space-y-1">
                        <div className="flex items-center justify-between">
                          <span className="text-slate-400">{formatDateTime(vn.created_at)}</span>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${vn.ai_processed
                              ? 'bg-emerald-500/15 text-emerald-300'
                              : 'bg-amber-500/15 text-amber-300'
                              }`}
                          >
                            {vn.ai_processed ? 'Reviewed' : 'Pending PM Review'}
                          </span>
                        </div>
                        {vn.raw_notes && <p className="text-slate-200">{vn.raw_notes}</p>}
                        {vn.has_audio && <AuthorizedAudioPlayer path={`/client/voice-notes/${vn.id}/audio`} />}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Request a Meeting with PM */}
              <div className="lg:col-span-6 sf-card p-4 sm:p-6 space-y-4 sm:space-y-5">
                <div>
                  <h2 className="text-base sm:text-lg font-bold text-white flex items-center gap-2">
                    <Calendar className="w-5 h-5 text-emerald-400" />
                    Request a Meeting with PM
                  </h2>
                  <p className="text-xs text-slate-400 mt-1">
                    Schedule a sprint demo or scope discussion. Join link appears once confirmed.
                  </p>
                </div>

                <form onSubmit={handleBookMeeting} className="space-y-3.5">
                  <div>
                    <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1">
                      Meeting Topic *
                    </label>
                    <input
                      type="text"
                      required
                      minLength={3}
                      value={meetingForm.topic}
                      onChange={(e) => setMeetingForm({ ...meetingForm, topic: e.target.value })}
                      placeholder="Checkout demo & Avurudu launch review"
                      className="sf-input"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1">
                      Preferred Date &amp; Time *
                    </label>
                    <input
                      type="datetime-local"
                      required
                      value={meetingForm.requested_datetime}
                      onChange={(e) => setMeetingForm({ ...meetingForm, requested_datetime: e.target.value })}
                      className="sf-input"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1">
                      Agenda / Notes (Optional)
                    </label>
                    <textarea
                      rows={2}
                      value={meetingForm.notes}
                      onChange={(e) => setMeetingForm({ ...meetingForm, notes: e.target.value })}
                      placeholder="Topics you want to cover..."
                      className="sf-input"
                    />
                  </div>
                  <button type="submit" disabled={bookingMeeting} className="sf-btn-primary w-full">
                    <Clock className="w-4 h-4" />
                    {bookingMeeting ? 'Requesting...' : 'Request Meeting'}
                  </button>
                </form>

                {dashboard.meetings.length > 0 && (
                  <div className="pt-4 border-t border-[#262952] space-y-2.5">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                      Scheduled &amp; Requested Meetings
                    </h3>
                    {dashboard.meetings.map((m) => (
                      <div key={m.id} className="rounded-xl glass-subcard p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div>
                          <p className="font-semibold text-white">{m.topic}</p>
                          <p className="text-slate-400 mt-0.5">{formatDateTime(m.requested_datetime)}</p>
                        </div>
                        <div className="flex items-center gap-2">
                          <StatusBadge status={m.status} />
                          {m.status === 'CONFIRMED' && m.meeting_link && (
                            <a
                              href={m.meeting_link}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/20 border border-emerald-500/40 px-2.5 py-1 font-semibold text-emerald-200 hover:bg-emerald-500/30"
                            >
                              <Video className="w-3.5 h-3.5" /> Join Meeting
                            </a>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </>
        )}
      </main>

      <Toast toast={toast} onDismiss={() => setToast(null)} />
    </div>
  )
}
