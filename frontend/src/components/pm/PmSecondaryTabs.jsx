import React, { useEffect, useState } from 'react'
import {
  AlertTriangle,
  Calendar,
  Check,
  CheckCircle2,
  Copy,
  FileAudio,
  Lock,
  Mail,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  Video,
  Volume2,
  XCircle,
} from 'lucide-react'
import { apiRequest } from '../../api/client'
import { AuthorizedAudioPlayer, formatDateTime, formatHours, GuardrailsBadge, Spinner, StatusBadge } from '../UiPrimitives'

export function PmAiAnalysisTab({ project, onAnalysisComplete, onOpenAlerts, showToast }) {
  const [notes, setNotes] = useState('')
  const [audioFile, setAudioFile] = useState(null)
  const [dragOver, setDragOver] = useState(false)
  const [analyzing, setAnalyzing] = useState(false)
  const [guardrailError, setGuardrailError] = useState('')
  const [result, setResult] = useState(null)

  function handleFile(file) {
    if (!file) return
    if (file.size > 10 * 1024 * 1024) {
      setGuardrailError('Audio file exceeds the 10 MB security limit.')
      return
    }
    setGuardrailError('')
    setAudioFile(file)
  }

  async function handleAnalyze(e) {
    e.preventDefault()
    if (!notes.trim() && !audioFile) {
      setGuardrailError('Provide meeting notes, an audio recording, or both.')
      return
    }
    setGuardrailError('')
    setAnalyzing(true)
    try {
      const fd = new FormData()
      fd.append('notes', notes)
      if (audioFile) fd.append('audio', audioFile)
      const data = await apiRequest(`/pm/projects/${project.id}/analyze`, {
        method: 'POST',
        body: fd,
        isFormData: true,
      })
      setResult(data)
      showToast(`Extracted ${data.tasks_created} tasks via ${data.model_used}.`)
      onAnalysisComplete()
    } catch (err) {
      setGuardrailError(err.message || 'Analysis failed')
    } finally {
      setAnalyzing(false)
    }
  }

  return (
    <div className="space-y-5 sm:space-y-6">
      <div className="sf-card p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
          <div>
            <h2 className="text-lg font-bold text-white flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-indigo-400" />
              AI Meeting &amp; Voice Note Analyzer
            </h2>
            <p className="text-sm text-slate-400 mt-1">
              Runs Prompt-Injection Firewall &rarr; PII Redaction &rarr; Gemini Multimodal Extraction against{' '}
              <span className="text-slate-200 font-medium">{project.name}</span>.
            </p>
          </div>
          <GuardrailsBadge />
        </div>

        {guardrailError && (
          <div className="mb-5 flex items-start gap-3 rounded-xl bg-rose-500/15 border border-rose-500/50 px-4 py-3.5 text-sm text-rose-200">
            <ShieldAlert className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold text-rose-300">Guardrail / Validation Notice</p>
              <p className="mt-0.5">{guardrailError}</p>
            </div>
          </div>
        )}

        <form onSubmit={handleAnalyze} className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-5">
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">
              Client Meeting Audio (Optional, max 10 MB)
            </label>
            <div
              onDragOver={(e) => {
                e.preventDefault()
                setDragOver(true)
              }}
              onDragLeave={() => setDragOver(false)}
              onDrop={(e) => {
                e.preventDefault()
                setDragOver(false)
                handleFile(e.dataTransfer.files?.[0])
              }}
              className={`rounded-2xl border-2 border-dashed p-6 text-center transition ${dragOver
                ? 'border-indigo-400 bg-indigo-500/15'
                : 'border-white/15 glass-subcard hover:border-indigo-400/50'
                }`}
            >
              <FileAudio className="w-9 h-9 text-indigo-400 mx-auto mb-3" />
              {audioFile ? (
                <div className="space-y-2">
                  <p className="text-sm font-semibold text-white truncate">{audioFile.name}</p>
                  <p className="text-xs text-slate-400">{(audioFile.size / 1024 / 1024).toFixed(2)} MB</p>
                  <button
                    type="button"
                    onClick={() => setAudioFile(null)}
                    className="text-xs text-rose-400 hover:text-rose-300 underline"
                  >
                    Remove file
                  </button>
                </div>
              ) : (
                <>
                  <p className="text-sm text-slate-300 font-medium">Drag &amp; drop meeting recording</p>
                  <p className="text-xs text-slate-500 mt-1">.mp3, .wav, .webm, .ogg, .m4a</p>
                  <label className="sf-btn-secondary mt-4 cursor-pointer text-xs py-2">
                    <Upload className="w-3.5 h-3.5" />
                    Choose Audio File
                    <input
                      type="file"
                      accept=".mp3,.wav,.webm,.ogg,.m4a,audio/*"
                      className="hidden"
                      onChange={(e) => handleFile(e.target.files?.[0])}
                    />
                  </label>
                </>
              )}
            </div>
          </div>

          <div className="lg:col-span-7 flex flex-col">
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">
              Meeting Transcript / Client Notes
            </label>
            <textarea
              rows={7}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Paste client call transcript or meeting notes here... (Emails, NICs, cards &amp; LK phone numbers are automatically masked before Gemini inference)"
              className="sf-input flex-1"
            />
            <div className="mt-4 flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-3">
              <span className="text-xs text-slate-400">
                Exclusions watched: <span className="text-amber-300">{project.explicit_exclusions || 'Baseline contract only'}</span>
              </span>
              <button type="submit" disabled={analyzing} className="sf-btn-primary w-full sm:w-auto">
                <Sparkles className="w-4 h-4" />
                {analyzing ? 'Running Guardrails & Gemini...' : 'Analyze & Extract Sprint Tasks'}
              </button>
            </div>
          </div>
        </form>
      </div>

      {result && (
        <div className="sf-card p-4 sm:p-6 space-y-5 border-indigo-500/40">
          <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-white">Analysis Complete</h3>
              <p className="text-xs text-slate-400 mt-0.5 leading-relaxed">
                Model: <span className="text-indigo-300 font-mono">{result.model_used}</span> · Latency:{' '}
                <span className="text-slate-200">{result.latency_ms} ms</span> · PII Masked:{' '}
                <span className="text-emerald-300 font-semibold">{result.pii_redacted_count}</span> · PM Time Saved:{' '}
                <span className="text-violet-300 font-semibold">{result.admin_minutes_saved} mins</span>
              </p>
            </div>
            {result.scope_alert && (
              <button type="button" onClick={onOpenAlerts} className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl bg-amber-500/20 border border-amber-500/45 px-3.5 py-2 text-xs font-semibold text-amber-300 hover:bg-amber-500/30">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                Scope Alert Flagged (+{formatHours(result.scope_alert.extra_hours)}) &rarr; Review Email
              </button>
            )}
          </div>

          <div className="rounded-xl glass-subcard p-4 text-sm text-slate-200">
            {result.transcript_summary}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {result.tasks?.map((t, idx) => (
              <div
                key={idx}
                className={`rounded-xl border p-4 ${t.is_scope_creep
                  ? 'glass-scope-alert'
                  : 'glass-subcard'
                  }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-indigo-300">{t.role_tag}</span>
                  <span className="text-xs font-semibold text-slate-300">{formatHours(t.estimated_hours)}</span>
                </div>
                <p className="text-sm font-semibold text-white mt-1.5">{t.title}</p>
                <p className="text-xs text-slate-400 mt-1">{t.description}</p>
                {t.is_scope_creep && (
                  <p className="mt-2 text-xs font-semibold text-amber-300">
                    SCOPE CREEP · {t.violated_clause}
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

export function PmInboxTab({ project, onChanged, showToast }) {
  const [inbox, setInbox] = useState({ voice_notes: [], meetings: [] })
  const [loading, setLoading] = useState(true)
  const [processingId, setProcessingId] = useState(null)
  const [busyMeetingId, setBusyMeetingId] = useState(null)
  const [meetingLinks, setMeetingLinks] = useState({})

  async function loadInbox() {
    setLoading(true)
    try {
      const data = await apiRequest(`/pm/projects/${project.id}/inbox`)
      setInbox(data)
    } catch (err) {
      showToast(err.message, 'error')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadInbox()
  }, [project.id])

  async function handleProcessNote(noteId) {
    setProcessingId(noteId)
    try {
      const res = await apiRequest(`/pm/voice-notes/${noteId}/process`, { method: 'POST' })
      showToast(`Processed client note: ${res.tasks_created} tasks created.`)
      await loadInbox()
      onChanged()
    } catch (err) {
      showToast(err.message, 'error')
    } finally {
      setProcessingId(null)
    }
  }

  async function handleMeeting(meetingId, action) {
    const link = meetingLinks[meetingId] || 'https://meet.google.com/sprintflow-sync'
    setBusyMeetingId(meetingId)
    try {
      await apiRequest(`/pm/meetings/${meetingId}`, {
        method: 'PATCH',
        body: action === 'CONFIRM' ? { action, meeting_link: link } : { action },
      })
      showToast(action === 'CONFIRM' ? 'Meeting confirmed & link shared with client.' : 'Meeting declined.')
      await loadInbox()
      onChanged()
    } catch (err) {
      showToast(err.message, 'error')
    } finally {
      setBusyMeetingId(null)
    }
  }

  if (loading) return <div className="sf-card p-8 text-center text-slate-400">Loading Client Inbox...</div>

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Voice Notes & Client Text Requests */}
      <div className="lg:col-span-7 space-y-4">
        <h2 className="text-lg font-bold text-white flex items-center gap-2">
          <Volume2 className="w-5 h-5 text-indigo-400" />
          Client Voice Notes &amp; Requests ({inbox.voice_notes.length})
        </h2>

        {inbox.voice_notes.length === 0 ? (
          <div className="sf-card p-8 text-center text-sm text-slate-400">No client voice notes submitted yet.</div>
        ) : (
          inbox.voice_notes.map((vn) => (
            <div key={vn.id} className="sf-card p-4 sm:p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-semibold text-white">
                    {vn.from_name || 'Client'}{' '}
                    {vn.company_name && <span className="text-xs text-slate-400 font-normal">· {vn.company_name}</span>}
                  </p>
                  <p className="text-xs text-slate-400">{formatDateTime(vn.created_at)}</p>
                </div>
                <div className="flex items-center gap-2">
                  <StatusBadge status={vn.ai_processed ? 'COMPLETED' : 'PENDING'} />
                  <StatusBadge status={vn.guardrail_status} />
                </div>
              </div>

              {vn.raw_notes && (
                <p className="text-sm text-slate-200 rounded-xl glass-subcard p-3.5 leading-relaxed">
                  {vn.raw_notes}
                </p>
              )}

              {vn.has_audio && <AuthorizedAudioPlayer path={`/pm/voice-notes/${vn.id}/audio`} />}

              {vn.transcript_summary && (
                <p className="text-xs text-indigo-300">
                  <span className="font-semibold">AI Summary:</span> {vn.transcript_summary}
                </p>
              )}

              {!vn.ai_processed && vn.guardrail_status !== 'BLOCKED' && (
                <div className="pt-1">
                  <button
                    type="button"
                    disabled={processingId === vn.id}
                    onClick={() => handleProcessNote(vn.id)}
                    className="sf-btn-primary text-xs py-2 w-full sm:w-auto"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    {processingId === vn.id ? 'Processing with Gemini...' : 'Extract Tasks & Check Scope'}
                  </button>
                </div>
              )}
            </div>
          ))
        )}
      </div>

      {/* Client Meeting Requests */}
      <div className="lg:col-span-5 space-y-4">
        <h2 className="text-lg font-bold text-white flex items-center gap-2">
          <Calendar className="w-5 h-5 text-violet-400" />
          Client Meeting Requests ({inbox.meetings.length})
        </h2>

        {inbox.meetings.length === 0 ? (
          <div className="sf-card p-8 text-center text-sm text-slate-400">No meeting requests yet.</div>
        ) : (
          inbox.meetings.map((m) => (
            <div key={m.id} className="sf-card p-4 sm:p-5 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-white">{m.topic}</p>
                  <p className="text-xs text-slate-400 mt-0.5">
                    {m.client_name || 'Client'} · {formatDateTime(m.requested_datetime)}
                  </p>
                </div>
                <StatusBadge status={m.status} />
              </div>

              {m.notes && <p className="text-xs text-slate-300">{m.notes}</p>}

              {m.status === 'REQUESTED' ? (
                <div className="space-y-2.5 pt-2 border-t border-[#262952]">
                  <input
                    type="url"
                    value={meetingLinks[m.id] ?? 'https://meet.google.com/sprintflow-sync'}
                    onChange={(e) => setMeetingLinks({ ...meetingLinks, [m.id]: e.target.value })}
                    placeholder="https://meet.google.com/..."
                    className="sf-input py-2 text-xs"
                  />
                  <div className="flex flex-col sm:flex-row gap-2">
                    <button
                      type="button"
                      disabled={busyMeetingId === m.id}
                      onClick={() => handleMeeting(m.id, 'CONFIRM')}
                      className="sf-btn-primary flex-1 py-2 text-xs w-full sm:w-auto"
                    >
                      {busyMeetingId === m.id ? <Spinner className="w-3.5 h-3.5" /> : <Video className="w-3.5 h-3.5" />}
                      {busyMeetingId === m.id ? 'Saving...' : 'Confirm & Send Link'}
                    </button>
                    <button
                      type="button"
                      disabled={busyMeetingId === m.id}
                      onClick={() => handleMeeting(m.id, 'DECLINE')}
                      className="sf-btn-secondary py-2 px-3 text-xs text-rose-300 hover:border-rose-500/40 w-full sm:w-auto"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      Decline
                    </button>
                  </div>
                </div>
              ) : (
                m.meeting_link && (
                  <a
                    href={m.meeting_link}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs text-emerald-300 hover:underline break-all"
                  >
                    <Video className="w-3.5 h-3.5 shrink-0" />
                    {m.meeting_link}
                  </a>
                )
              )}
            </div>
          ))
        )}
      </div>
    </div>
  )
}

export function PmScopeAlertsTab({ project, onOpenEmailModal, onChanged, showToast }) {
  const [data, setData] = useState({ client: null, alerts: [] })
  const [loading, setLoading] = useState(true)
  const [withdrawingAlertId, setWithdrawingAlertId] = useState(null)

  async function loadAlerts() {
    setLoading(true)
    try {
      const res = await apiRequest(`/pm/projects/${project.id}/alerts`)
      setData(res)
    } catch (err) {
      showToast(err.message, 'error')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadAlerts()
  }, [project.id])

  async function handleWithdraw(alertId) {
    setWithdrawingAlertId(alertId)
    try {
      await apiRequest(`/pm/alerts/${alertId}/withdraw`, { method: 'POST' })
      showToast('Scope alert withdrawn and blocked tasks removed.')
      await loadAlerts()
      onChanged()
    } catch (err) {
      showToast(err.message, 'error')
    } finally {
      setWithdrawingAlertId(null)
    }
  }

  if (loading) return <div className="sf-card p-8 text-center text-slate-400">Loading Scope Alerts...</div>

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-white flex items-center gap-2">
            <AlertTriangle className="w-5 h-5 text-amber-400" />
            Scope Creep Radar &amp; Change-Request Quotes
          </h2>
          <p className="text-sm text-slate-400 mt-0.5">
            AI never emails clients automatically. Review, edit, and approve quotes below.
          </p>
        </div>
      </div>

      {data.alerts.length === 0 ? (
        <div className="sf-card p-10 text-center text-sm text-slate-400">
          No scope creep alerts detected for this project. Baseline scope is 100% protected.
        </div>
      ) : (
        <div className="space-y-4">
          {data.alerts.map((alert) => (
            <div
              key={alert.id}
              className={`p-4 sm:p-6 space-y-4 ${alert.approval_status === 'PENDING_PM_REVIEW' ? 'glass-scope-alert rounded-2xl' : 'sf-card'
                }`}
            >
              <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-start justify-between gap-4">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-lg bg-amber-500/20 border border-amber-500/40 px-2.5 py-1 text-xs font-bold text-amber-300">
                      +{formatHours(alert.extra_hours)}
                    </span>
                    <h3 className="text-base font-bold text-white">{alert.title}</h3>
                    <StatusBadge status={alert.approval_status} />
                  </div>
                  <p className="text-sm text-slate-300 mt-2">{alert.summary}</p>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 mt-2.5 text-xs text-slate-400">
                    <span>
                      Violated Clause:{' '}
                      <strong className="text-amber-300">{alert.violated_baseline_clause || 'Baseline Scope'}</strong>
                    </span>
                    <span>
                      AI Confidence:{' '}
                      <strong className="text-indigo-300">{Math.round((alert.confidence_score || 0) * 100)}%</strong>
                    </span>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2 w-full sm:w-auto">
                  <button
                    type="button"
                    onClick={() => onOpenEmailModal(alert, data.client, loadAlerts)}
                    className="sf-btn-primary text-xs py-2 w-full sm:w-auto"
                  >
                    <Mail className="w-3.5 h-3.5" />
                    {alert.approval_status === 'PENDING_PM_REVIEW' ? 'Review & Send Quote' : 'View Sent Email'}
                  </button>
                  {alert.approval_status === 'PENDING_PM_REVIEW' && (
                    <button
                      type="button"
                      disabled={withdrawingAlertId === alert.id}
                      onClick={() => handleWithdraw(alert.id)}
                      className="sf-btn-secondary text-xs py-2 text-rose-300 hover:border-rose-500/40 w-full sm:w-auto"
                    >
                      {withdrawingAlertId === alert.id ? <Spinner className="w-3.5 h-3.5" /> : <Trash2 className="w-3.5 h-3.5" />}
                      {withdrawingAlertId === alert.id ? 'Withdrawing...' : 'Withdraw'}
                    </button>
                  )}
                </div>
              </div>

              {alert.tasks?.length > 0 && (
                <div className="pt-3 border-t border-white/10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {alert.tasks.map((t) => (
                    <div key={t.id} className="rounded-xl glass-subcard px-3 py-2 text-xs flex items-center justify-between gap-2">
                      <span className="text-slate-200 truncate">{t.title}</span>
                      <span className="text-amber-300 font-semibold shrink-0">{formatHours(t.estimated_hours)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

export function PmStandupTab({ project, showToast }) {
  const [digest, setDigest] = useState(null)
  const [loading, setLoading] = useState(true)
  const [copied, setCopied] = useState(false)

  async function loadDigest(refresh = false) {
    setLoading(true)
    try {
      const data = await apiRequest(`/projects/${project.id}/standup-digest${refresh ? '?refresh=true' : ''}`)
      setDigest(data)
    } catch (err) {
      showToast(err.message, 'error')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadDigest(false)
  }, [project.id])

  async function copyDigest() {
    if (!digest) return
    const text = [
      `SprintFlow AI Daily Standup — ${project.name}`,
      `Summary: ${digest.summary}`,
      `Sprint Progress: ${digest.sprint_progress_pct}% | Health: ${digest.sprint_health_pct}% | Remaining: ${formatHours(digest.remaining_hours)}`,
      '',
      "Today's Highlights:",
      ...digest.highlights.map((h) => `- ${h}`),
      '',
      'Next Steps:',
      ...digest.next_steps.map((n) => `- ${n}`),
      '',
      'Blockers / Scope Watchlist:',
      ...digest.blockers.map((b) => `- ${b}`),
    ].join('\n')
    await navigator.clipboard.writeText(text)
    setCopied(true)
    showToast('Daily standup digest copied to clipboard.')
    setTimeout(() => setCopied(false), 2000)
  }

  if (loading && !digest) return <div className="sf-card p-8 text-center text-slate-400">Generating AI Standup Digest...</div>

  return (
    <div className="space-y-5 sm:space-y-6">
      <div className="sf-card p-4 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-3 sm:gap-4 mb-5">
          <div>
            <h2 className="text-lg font-bold text-white">AI Daily Standup Digest</h2>
            <p className="text-xs text-slate-400 mt-1">
              Synthesized from live Kanban status &amp; developer notes · Model:{' '}
              <span className="font-mono text-indigo-300">{digest?.model_used}</span>
            </p>
          </div>
          <div className="flex items-center gap-2 w-full sm:w-auto">
            <button type="button" onClick={copyDigest} className="sf-btn-secondary text-xs py-2 flex-1 sm:flex-none">
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? 'Copied' : 'Copy Digest'}
            </button>
            <button type="button" disabled={loading} onClick={() => loadDigest(true)} className="sf-btn-primary text-xs py-2 flex-1 sm:flex-none">
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              Regenerate
            </button>
          </div>
        </div>

        {digest && (
          <div className="space-y-5">
            <div className="rounded-xl glass-subcard p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <p className="text-sm font-semibold text-white">{digest.summary}</p>
                <p className="text-xs text-slate-400 mt-1 tabular-nums">
                  Remaining Effort: <strong className="text-slate-200">{formatHours(digest.remaining_hours)}</strong> ·
                  Sprint Progress: <strong className="text-indigo-300">{digest.sprint_progress_pct}%</strong>
                </p>
              </div>
              <div className="w-full sm:w-56">
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-slate-400">Sprint Health</span>
                  <span className="font-semibold text-emerald-300 tabular-nums">{digest.sprint_health_pct}%</span>
                </div>
                <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-emerald-500 to-indigo-500"
                    style={{ width: `${Math.min(100, digest.sprint_health_pct)}%` }}
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="rounded-2xl glass-subcard p-4">
                <h4 className="text-xs font-bold uppercase tracking-wider text-emerald-300 mb-3">
                  Today&apos;s Highlights
                </h4>
                <ul className="space-y-2 text-sm text-slate-200">
                  {digest.highlights.map((item, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="rounded-2xl glass-subcard p-4">
                <h4 className="text-xs font-bold uppercase tracking-wider text-sky-300 mb-3">Next Steps</h4>
                <ul className="space-y-2 text-sm text-slate-200">
                  {digest.next_steps.map((item, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <span className="w-1.5 h-1.5 rounded-full bg-sky-400 shrink-0 mt-2" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="rounded-2xl glass-scope-alert p-4">
                <h4 className="text-xs font-bold uppercase tracking-wider text-amber-300 mb-3">
                  Blockers / Scope Watchlist
                </h4>
                <ul className="space-y-2 text-sm text-slate-200">
                  {digest.blockers.map((item, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            {digest.team_updates?.length > 0 && (
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-3">
                  Recent Developer Updates
                </h4>
                <div className="space-y-2">
                  {digest.team_updates.map((u) => (
                    <div key={u.id} className="rounded-xl glass-subcard px-4 py-3 text-sm">
                      <div className="flex items-center justify-between text-xs text-slate-400 mb-1">
                        <span className="font-semibold text-sky-300">
                          {u.full_name} {u.specialty ? `(${u.specialty})` : ''}
                        </span>
                        <span>{formatDateTime(u.created_at)}</span>
                      </div>
                      <p className="text-slate-200 whitespace-pre-line">{u.raw_notes}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

export function PmAuditTab({ showToast }) {
  const [audit, setAudit] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    apiRequest('/pm/audit')
      .then(setAudit)
      .catch((err) => showToast(err.message, 'error'))
      .finally(() => setLoading(false))
  }, [])

  if (loading) return <div className="sf-card p-8 text-center text-slate-400">Loading Guardrails &amp; Security Audit...</div>
  if (!audit) return null

  return (
    <div className="space-y-5 sm:space-y-6">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="sf-card p-3.5 sm:p-5">
          <p className="text-[10px] sm:text-xs uppercase tracking-wider text-slate-400 font-semibold">Total AI Inferences</p>
          <p className="text-2xl sm:text-3xl font-bold text-white mt-1.5 sm:mt-2 tabular-nums">{audit.metrics.total_inferences}</p>
        </div>
        <div className="sf-card p-3.5 sm:p-5">
          <p className="text-[10px] sm:text-xs uppercase tracking-wider text-slate-400 font-semibold">Avg Latency</p>
          <p className="text-2xl sm:text-3xl font-bold text-indigo-300 mt-1.5 sm:mt-2 tabular-nums">{audit.metrics.avg_latency_ms} ms</p>
        </div>
        <div className="sf-card p-3.5 sm:p-5">
          <p className="text-[10px] sm:text-xs uppercase tracking-wider text-slate-400 font-semibold">PII Entities Masked</p>
          <p className="text-2xl sm:text-3xl font-bold text-emerald-300 mt-1.5 sm:mt-2 tabular-nums">{audit.metrics.pii_masked}</p>
        </div>
        <div className="sf-card p-3.5 sm:p-5">
          <p className="text-[10px] sm:text-xs uppercase tracking-wider text-slate-400 font-semibold">Injection Blocks</p>
          <p className="text-2xl sm:text-3xl font-bold text-rose-300 mt-1.5 sm:mt-2 tabular-nums">{audit.metrics.injection_blocks}</p>
        </div>
      </div>

      <div className="sf-card p-4 sm:p-5 flex flex-wrap items-center gap-2 sm:gap-3">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 border border-emerald-500/35 px-3 py-1 text-xs font-semibold text-emerald-300">
          <ShieldCheck className="w-3.5 h-3.5 shrink-0" /> Prompt-Injection Firewall
        </span>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 border border-emerald-500/35 px-3 py-1 text-xs font-semibold text-emerald-300">
          <Lock className="w-3.5 h-3.5 shrink-0" /> PII Redaction (Email, Card, NIC, LK Mobile)
        </span>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-500/15 border border-indigo-500/35 px-3 py-1 text-xs font-semibold text-indigo-300">
          Audio Gate: {audit.guardrails.audio_validation}
        </span>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-violet-500/15 border border-violet-500/35 px-3 py-1 text-xs font-semibold text-violet-300">
          Human-in-the-Loop Email Approval
        </span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6">
        <div className="sf-card p-4 sm:p-5 min-w-0">
          <h3 className="text-sm font-bold text-white mb-4">AI Guardrails Audit Log</h3>

          {/* Mobile Stacked Cards */}
          <div className="md:hidden space-y-2.5">
            {audit.ai_logs.length === 0 ? (
              <p className="text-xs text-slate-400 text-center py-4">No AI audit entries yet.</p>
            ) : (
              audit.ai_logs.map((l) => (
                <div key={l.id} className="rounded-xl glass-subcard p-3 space-y-1.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-100 truncate">{l.action_type}</span>
                    <StatusBadge status={l.status} />
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <span className="font-mono text-indigo-300 truncate">{l.model_used || '—'}</span>
                    <span className="text-emerald-300 font-semibold tabular-nums">PII Masked: {l.pii_redacted_count}</span>
                  </div>
                  {l.notes && <p className="text-slate-400 leading-relaxed break-words">{l.notes}</p>}
                </div>
              ))
            )}
          </div>

          {/* Desktop Table */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full min-w-[480px] text-xs text-left">
              <thead className="text-slate-400 border-b border-[#262952]">
                <tr>
                  <th className="pb-2 pr-3">Action</th>
                  <th className="pb-2 pr-3">Model</th>
                  <th className="pb-2 pr-3">PII</th>
                  <th className="pb-2 pr-3">Status</th>
                  <th className="pb-2">Notes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#262952]/70">
                {audit.ai_logs.map((l) => (
                  <tr key={l.id}>
                    <td className="py-2.5 pr-3 font-medium text-slate-200">{l.action_type}</td>
                    <td className="py-2.5 pr-3 font-mono text-indigo-300">{l.model_used || '—'}</td>
                    <td className="py-2.5 pr-3 text-emerald-300">{l.pii_redacted_count}</td>
                    <td className="py-2.5 pr-3">
                      <StatusBadge status={l.status} />
                    </td>
                    <td className="py-2.5 text-slate-400 max-w-[200px] truncate">{l.notes}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="sf-card p-4 sm:p-5 min-w-0">
          <h3 className="text-sm font-bold text-white mb-4">Security &amp; RBAC Audit Log</h3>

          {/* Mobile Stacked Cards */}
          <div className="md:hidden space-y-2.5">
            {audit.security_logs.length === 0 ? (
              <p className="text-xs text-slate-400 text-center py-4">No security audit entries yet.</p>
            ) : (
              audit.security_logs.map((s) => (
                <div key={s.id} className="rounded-xl glass-subcard p-3 space-y-1 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-100 truncate">{s.event_type}</span>
                    <span className="font-mono text-[11px] text-slate-400 shrink-0">{s.ip_address}</span>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
                    <span className="text-slate-300 font-medium">{s.user_name}</span>
                    <span>{formatDateTime(s.created_at)}</span>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Desktop Table */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full min-w-[440px] text-xs text-left">
              <thead className="text-slate-400 border-b border-[#262952]">
                <tr>
                  <th className="pb-2 pr-3">Event</th>
                  <th className="pb-2 pr-3">User</th>
                  <th className="pb-2 pr-3">IP</th>
                  <th className="pb-2">When</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#262952]/70">
                {audit.security_logs.map((s) => (
                  <tr key={s.id}>
                    <td className="py-2.5 pr-3 font-medium text-slate-200">{s.event_type}</td>
                    <td className="py-2.5 pr-3 text-slate-300">{s.user_name}</td>
                    <td className="py-2.5 pr-3 font-mono text-slate-400">{s.ip_address}</td>
                    <td className="py-2.5 text-slate-400">{formatDateTime(s.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  )
}
