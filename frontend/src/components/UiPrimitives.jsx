import React, { useEffect, useState } from 'react'
import { CheckCircle2, AlertTriangle, Loader2, ShieldCheck, X } from 'lucide-react'
import { fetchAuthorizedBlobUrl } from '../api/client'

export function formatHours(value) {
  const num = Number(value ?? 0)
  if (!Number.isFinite(num)) return '0.0 hrs'
  return `${num.toFixed(1)} hrs`
}

export function formatDate(value) {
  if (!value) return 'No deadline'
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return String(value)
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
}

export function formatDateTime(value) {
  if (!value) return ''
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return String(value)
  return d.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function SprintFlowLogo({ size = 'md' }) {
  const iconSize = size === 'lg' ? 'w-11 h-11' : 'w-9 h-9'
  const textSize = size === 'lg' ? 'text-2xl' : 'text-lg'
  return (
    <div className="inline-flex items-center gap-2.5 select-none">
      <div
        className={`${iconSize} rounded-xl bg-gradient-to-br from-[#6366F1] to-[#8B5CF6] p-2 shadow-lg shadow-indigo-500/30 flex items-center justify-center`}
      >
        <svg viewBox="0 0 24 24" fill="none" className="w-full h-full text-white">
          <path
            d="M14.5 3.5c3.5 0 6 2.5 6 6 0 4.5-4.5 9-9 9l-2.5 2.5-1.5-4.5L3 15l2.5-2.5c0-4.5 4.5-9 9-9Z"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="14.5" cy="9.5" r="2" fill="currentColor" />
          <path d="M5 19l2-2" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
        </svg>
      </div>
      <div className="leading-tight">
        <span className={`${textSize} font-bold tracking-tight bg-gradient-to-r from-white via-indigo-100 to-violet-300 bg-clip-text text-transparent`}>
          SprintFlow AI
        </span>
      </div>
    </div>
  )
}

export function GuardrailsBadge({ className = '' }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 border border-emerald-500/35 px-3 py-1 text-xs font-semibold text-emerald-300 ${className}`}
    >
      <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
      AI Guardrails Active
    </span>
  )
}

export function RoleBadge({ role, specialty }) {
  const styles = {
    PROJECT_MANAGER: {
      label: 'Project Manager',
      cls: 'bg-violet-500/15 text-violet-300 border-violet-500/40',
    },
    DEVELOPER: {
      label: specialty ? `Developer · ${specialty}` : 'Developer',
      cls: 'bg-sky-500/15 text-sky-300 border-sky-500/40',
    },
    CLIENT: {
      label: 'Client Portal',
      cls: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40',
    },
  }
  const cfg = styles[role] || {
    label: role || 'Member',
    cls: 'bg-slate-500/15 text-slate-300 border-slate-500/30',
  }
  return (
    <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${cfg.cls}`}>
      {cfg.label}
    </span>
  )
}

export function StatusBadge({ status }) {
  const map = {
    ON_TRACK: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35',
    COMPLETED: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35',
    DONE: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35',
    APPROVED: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35',
    CONFIRMED: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35',
    PASSED: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35',
    SUCCESS: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35',
    SCOPE_REVIEW: 'bg-amber-500/15 text-amber-300 border-amber-500/40',
    PENDING_PM_REVIEW: 'bg-amber-500/15 text-amber-300 border-amber-500/40',
    SENT_TO_CLIENT: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/40',
    IN_PROGRESS: 'bg-sky-500/15 text-sky-300 border-sky-500/35',
    REQUESTED: 'bg-amber-500/15 text-amber-300 border-amber-500/35',
    PENDING: 'bg-slate-500/15 text-slate-300 border-slate-500/35',
    TODO: 'bg-slate-500/15 text-slate-300 border-slate-500/35',
    AT_RISK: 'bg-rose-500/15 text-rose-300 border-rose-500/40',
    REJECTED: 'bg-rose-500/15 text-rose-300 border-rose-500/40',
    DECLINED: 'bg-rose-500/15 text-rose-300 border-rose-500/40',
    BLOCKED: 'bg-rose-500/15 text-rose-300 border-rose-500/40',
    FAILED: 'bg-rose-500/15 text-rose-300 border-rose-500/40',
    FALLBACK: 'bg-amber-500/15 text-amber-300 border-amber-500/40',
  }
  const cls = map[status] || 'bg-slate-500/15 text-slate-300 border-slate-500/30'
  return (
    <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide ${cls}`}>
      {String(status || '').replace(/_/g, ' ')}
    </span>
  )
}

export function Modal({ open, onClose, title, subtitle, maxWidth = 'max-w-2xl', children }) {
  useEffect(() => {
    if (!open) return
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!open) return null
  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.()
      }}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-sm sf-fade-in"
    >
      <div className={`w-full ${maxWidth} glass-modal rounded-2xl overflow-hidden max-h-[90vh] flex flex-col`}>
        <div className="flex items-start justify-between gap-4 px-6 py-4 border-b border-white/10 bg-white/[0.03]">
          <div>
            <h3 className="text-lg font-semibold text-white">{title}</h3>
            {subtitle && <p className="text-xs text-slate-300/80 mt-0.5">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white transition"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-6 overflow-y-auto">{children}</div>
      </div>
    </div>
  )
}

export function Toast({ toast, onDismiss }) {
  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => onDismiss?.(), 4200)
    return () => clearTimeout(t)
  }, [toast, onDismiss])

  if (!toast) return null
  const isError = toast.type === 'error'
  const isWarning = toast.type === 'warning'
  const toneClass = isError
    ? 'bg-rose-950/85 border-rose-400/45 text-rose-100'
    : isWarning
    ? 'bg-amber-950/85 border-amber-400/45 text-amber-100'
    : 'bg-emerald-950/85 border-emerald-400/45 text-emerald-100'

  return (
    <div className="fixed bottom-5 right-5 z-[60] max-w-md sf-fade-in">
      <div className={`flex items-start gap-3 rounded-xl border px-4 py-3 shadow-2xl backdrop-blur-xl ${toneClass}`}>
        {isError ? (
          <AlertTriangle className="w-5 h-5 text-rose-300 shrink-0 mt-0.5" />
        ) : isWarning ? (
          <AlertTriangle className="w-5 h-5 text-amber-300 shrink-0 mt-0.5" />
        ) : (
          <CheckCircle2 className="w-5 h-5 text-emerald-300 shrink-0 mt-0.5" />
        )}
        <p className="text-sm font-medium flex-1">{toast.message}</p>
        <button type="button" onClick={onDismiss} className="text-slate-300 hover:text-white">
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  )
}

export function Spinner({ className = 'w-4 h-4' }) {
  return <Loader2 className={`animate-spin ${className}`} />
}

export function AuthorizedAudioPlayer({ path }) {
  const [url, setUrl] = useState('')
  const [err, setErr] = useState('')

  useEffect(() => {
    let active = true
    let objUrl = ''
    setUrl('')
    setErr('')
    fetchAuthorizedBlobUrl(path)
      .then((u) => {
        if (!active) {
          URL.revokeObjectURL(u)
          return
        }
        objUrl = u
        setUrl(u)
      })
      .catch(() => {
        if (active) setErr('Audio preview unavailable')
      })
    return () => {
      active = false
      if (objUrl) URL.revokeObjectURL(objUrl)
    }
  }, [path])

  if (err) return <span className="text-xs text-slate-400">{err}</span>
  if (!url) return <span className="text-xs text-slate-400">Loading audio...</span>
  return <audio controls src={url} className="h-9 w-full max-w-sm mt-2" />
}

export function PageBackdrop({ image }) {
  return (
    <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[#070816]" aria-hidden="true">
      <div
        className="absolute inset-0 bg-cover bg-center bg-no-repeat scale-105 opacity-90"
        style={{ backgroundImage: `url(${image})` }}
      />
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 50% 25%, rgba(7, 9, 24, 0.42) 0%, rgba(7, 9, 24, 0.68) 100%)',
        }}
      />
    </div>
  )
}

export const GLASS_TOOLTIP_STYLE = {
  backgroundColor: 'rgba(12, 14, 34, 0.85)',
  backdropFilter: 'blur(16px)',
  borderColor: 'rgba(255, 255, 255, 0.16)',
  borderRadius: '14px',
  boxShadow: '0 12px 32px rgba(0, 0, 0, 0.45)',
  color: '#F8FAFC',
}

export function DashboardSkeleton({ cards = 4 }) {
  return (
    <div className="space-y-6 sf-fade-in">
      <div className={`grid grid-cols-1 sm:grid-cols-2 ${cards === 3 ? 'md:grid-cols-3' : 'xl:grid-cols-4'} gap-6`}>
        {Array.from({ length: cards }).map((_, i) => (
          <div key={i} className="glass-card p-6 space-y-3">
            <div className="h-3 w-24 rounded sf-skeleton" />
            <div className="h-8 w-20 rounded sf-skeleton" />
            <div className="h-3 w-36 rounded sf-skeleton" />
          </div>
        ))}
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="glass-card p-6 h-72 space-y-4">
          <div className="h-4 w-44 rounded sf-skeleton" />
          <div className="h-52 w-full rounded-xl sf-skeleton" />
        </div>
        <div className="glass-card p-6 h-72 space-y-4">
          <div className="h-4 w-44 rounded sf-skeleton" />
          <div className="h-52 w-full rounded-xl sf-skeleton" />
        </div>
      </div>
    </div>
  )
}

export function EmptyStateCard({ icon: Icon, title, description, action }) {
  return (
    <div className="sf-card p-10 text-center max-w-xl mx-auto my-8">
      {Icon && (
        <div className="w-14 h-14 mx-auto rounded-2xl bg-indigo-500/15 border border-indigo-500/30 flex items-center justify-center mb-4">
          <Icon className="w-7 h-7 text-indigo-400" />
        </div>
      )}
      <h3 className="text-lg font-semibold text-white">{title}</h3>
      <p className="text-sm text-slate-400 mt-2 leading-relaxed">{description}</p>
      {action && <div className="mt-6 flex justify-center">{action}</div>}
    </div>
  )
}
