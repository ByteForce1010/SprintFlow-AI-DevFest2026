import React, { useEffect, useState } from 'react'
import { Check, Copy, Plus, Send, ShieldAlert } from 'lucide-react'
import { apiRequest } from '../../api/client'
import { formatHours, Modal, StatusBadge } from '../UiPrimitives'

const ROLE_TAGS = ['Frontend', 'Backend', 'Database', 'QA', 'DevOps', 'Mobile', 'Full-Stack']

export function CreateProjectModal({ open, onClose, clients, onCreated, showToast }) {
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [form, setForm] = useState({
    name: '',
    description: '',
    client_id: '',
    target_deadline: '',
    baseline_scope_summary: '',
    explicit_exclusions: '',
    scope_items_text: '',
  })

  const parsedItems = form.scope_items_text
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean)

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    setSubmitting(true)
    try {
      const created = await apiRequest('/pm/projects', {
        method: 'POST',
        body: {
          name: form.name.trim(),
          description: form.description.trim() || null,
          client_id: form.client_id ? Number(form.client_id) : null,
          target_deadline: form.target_deadline || null,
          baseline_scope_summary: form.baseline_scope_summary.trim(),
          explicit_exclusions: form.explicit_exclusions.trim() || null,
          scope_items: parsedItems,
        },
      })
      showToast(`Project "${created.name}" created with Baseline Scope Guard active.`)
      setForm({
        name: '',
        description: '',
        client_id: '',
        target_deadline: '',
        baseline_scope_summary: '',
        explicit_exclusions: '',
        scope_items_text: '',
      })
      onCreated(created)
      onClose()
    } catch (err) {
      setError(err.message || 'Could not create project')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Create Project & Baseline Scope"
      subtitle="Define agreed deliverables and explicit exclusions to power the AI Scope Radar."
      maxWidth="max-w-4xl"
    >
      <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6">
        <div className="lg:col-span-7 space-y-4">
          {error && (
            <div className="flex items-start gap-2 rounded-xl bg-rose-500/15 border border-rose-500/40 px-3.5 py-2.5 text-sm text-rose-200">
              <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
              Project Name *
            </label>
            <input
              type="text"
              required
              minLength={2}
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="e.g. LankaMart E-Commerce Web Portal"
              className="sf-input"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                Assigned Client
              </label>
              <select
                value={form.client_id}
                onChange={(e) => setForm({ ...form, client_id: e.target.value })}
                className="sf-input"
              >
                <option value="">-- Unassigned (Assign later) --</option>
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.full_name} {c.company_name ? `(${c.company_name})` : ''}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                Target Deadline
              </label>
              <input
                type="date"
                value={form.target_deadline}
                onChange={(e) => setForm({ ...form, target_deadline: e.target.value })}
                className="sf-input"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
              Project Description
            </label>
            <textarea
              rows={2}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="Brief overview of goals and stakeholders..."
              className="sf-input"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
              Agreed Baseline Scope Summary *
            </label>
            <textarea
              rows={3}
              required
              minLength={10}
              value={form.baseline_scope_summary}
              onChange={(e) => setForm({ ...form, baseline_scope_summary: e.target.value })}
              placeholder="Describe exact deliverables covered by the fixed-scope contract (hours, platforms, modules)..."
              className="sf-input"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
              Explicit Contract Exclusions (Feeds AI Scope Radar)
            </label>
            <textarea
              rows={2}
              value={form.explicit_exclusions}
              onChange={(e) => setForm({ ...form, explicit_exclusions: e.target.value })}
              placeholder="e.g. Native mobile apps (iOS/Android); Loyalty points program; ERP integrations"
              className="sf-input"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
              Baseline Scope Checklist Items (One per line)
            </label>
            <textarea
              rows={4}
              value={form.scope_items_text}
              onChange={(e) => setForm({ ...form, scope_items_text: e.target.value })}
              placeholder={'Customer registration & login\nProduct catalog & filters\nPayHere checkout integration'}
              className="sf-input font-mono text-xs"
            />
          </div>
        </div>

        {/* Live Baseline Scope Preview */}
        <div className="lg:col-span-5 flex flex-col justify-between rounded-2xl glass-subcard p-4 sm:p-5">
          <div>
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-white/10">
              <span className="text-xs font-semibold uppercase tracking-wider text-indigo-300">
                Baseline Scope Preview
              </span>
              <StatusBadge status="ON_TRACK" />
            </div>
            <h4 className="text-base font-bold text-white mt-4">
              {form.name.trim() || 'Untitled Project'}
            </h4>
            <p className="text-xs text-slate-400 mt-1">
              {form.target_deadline ? `Target: ${form.target_deadline}` : 'No target deadline set'}
            </p>

            <div className="mt-4">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Agreed Scope
              </p>
              <p className="text-xs text-slate-200 mt-1 leading-relaxed">
                {form.baseline_scope_summary.trim() || 'Baseline summary will appear here as you type...'}
              </p>
            </div>

            <div className="mt-4">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-amber-300">
                Explicit Exclusions (Scope Guard)
              </p>
              <p className="text-xs text-amber-200/90 mt-1 leading-relaxed">
                {form.explicit_exclusions.trim() || 'None specified yet.'}
              </p>
            </div>

            <div className="mt-4">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Deliverable Checklist ({parsedItems.length})
              </p>
              <ul className="mt-2 space-y-1.5 max-h-36 overflow-y-auto">
                {parsedItems.length === 0 ? (
                  <li className="text-xs text-slate-500 italic">Add checklist items on the left...</li>
                ) : (
                  parsedItems.map((item, idx) => (
                    <li key={idx} className="flex items-center gap-2 text-xs text-slate-200">
                      <span className="w-1.5 h-1.5 rounded-full bg-indigo-400 shrink-0" />
                      <span>{item}</span>
                    </li>
                  ))
                )}
              </ul>
            </div>
          </div>

          <div className="mt-6 pt-4 border-t border-white/10 flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
            <button type="button" onClick={onClose} className="sf-btn-secondary w-full sm:w-auto">
              Cancel
            </button>
            <button type="submit" disabled={submitting} className="sf-btn-primary w-full sm:w-auto">
              <Plus className="w-4 h-4" />
              {submitting ? 'Creating...' : 'Create Project'}
            </button>
          </div>
        </div>
      </form>
    </Modal>
  )
}

export function NewTaskModal({ open, onClose, projectId, developers, onCreated, showToast }) {
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [form, setForm] = useState({
    title: '',
    description: '',
    role_tag: 'Backend',
    estimated_hours: '6',
    priority: 'Medium',
    assigned_dev_id: '',
    is_client_visible: true,
  })

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    setSubmitting(true)
    try {
      const task = await apiRequest(`/pm/projects/${projectId}/tasks`, {
        method: 'POST',
        body: {
          title: form.title.trim(),
          description: form.description.trim() || null,
          role_tag: form.role_tag,
          estimated_hours: Number(form.estimated_hours) || 4,
          priority: form.priority,
          assigned_dev_id: form.assigned_dev_id ? Number(form.assigned_dev_id) : null,
          is_client_visible: form.is_client_visible,
        },
      })
      showToast(`Task "${task.title}" added (${formatHours(task.estimated_hours)}).`)
      setForm({
        title: '',
        description: '',
        role_tag: 'Backend',
        estimated_hours: '6',
        priority: 'Medium',
        assigned_dev_id: '',
        is_client_visible: true,
      })
      onCreated(task)
      onClose()
    } catch (err) {
      setError(err.message || 'Could not create task')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Modal open={open} onClose={onClose} title="Create Sprint Task" subtitle="Effort is tracked strictly in hours (hrs)." maxWidth="max-w-lg">
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="rounded-xl bg-rose-500/15 border border-rose-500/40 px-3.5 py-2.5 text-sm text-rose-200">
            {error}
          </div>
        )}

        <div>
          <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
            Task Title *
          </label>
          <input
            type="text"
            required
            minLength={2}
            value={form.title}
            onChange={(e) => setForm({ ...form, title: e.target.value })}
            placeholder="Implement PayHere webhook verification"
            className="sf-input"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
            Acceptance Criteria / Description
          </label>
          <textarea
            rows={3}
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
            placeholder="Technical requirements and done criteria..."
            className="sf-input"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
              Role Tag
            </label>
            <select
              value={form.role_tag}
              onChange={(e) => setForm({ ...form, role_tag: e.target.value })}
              className="sf-input"
            >
              {ROLE_TAGS.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
              Effort (hrs)
            </label>
            <input
              type="number"
              step="0.5"
              min="0.5"
              max="200"
              required
              value={form.estimated_hours}
              onChange={(e) => setForm({ ...form, estimated_hours: e.target.value })}
              className="sf-input"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
              Priority
            </label>
            <select
              value={form.priority}
              onChange={(e) => setForm({ ...form, priority: e.target.value })}
              className="sf-input"
            >
              <option value="High">High</option>
              <option value="Medium">Medium</option>
              <option value="Low">Low</option>
            </select>
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
            Assign Developer
          </label>
          <select
            value={form.assigned_dev_id}
            onChange={(e) => setForm({ ...form, assigned_dev_id: e.target.value })}
            className="sf-input"
          >
            <option value="">-- Unassigned --</option>
            {developers.map((d) => (
              <option key={d.id} value={d.id}>
                {d.full_name} {d.specialty ? `(${d.specialty})` : ''}
              </option>
            ))}
          </select>
        </div>

        <label className="flex items-center gap-2.5 text-sm text-slate-300 cursor-pointer">
          <input
            type="checkbox"
            checked={form.is_client_visible}
            onChange={(e) => setForm({ ...form, is_client_visible: e.target.checked })}
            className="rounded border-[#262952] bg-[#10122A] text-indigo-500"
          />
          Visible on Client Portal deliverables tracker
        </label>

        <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-2">
          <button type="button" onClick={onClose} className="sf-btn-secondary w-full sm:w-auto">
            Cancel
          </button>
          <button type="submit" disabled={submitting} className="sf-btn-primary w-full sm:w-auto">
            <Plus className="w-4 h-4" />
            {submitting ? 'Adding...' : 'Add Task'}
          </button>
        </div>
      </form>
    </Modal>
  )
}

export function EmailReviewModal({ alert, client, onClose, onUpdated, showToast }) {
  const [draft, setDraft] = useState('')
  const [copied, setCopied] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    setDraft(alert?.drafted_client_email || '')
    setCopied(false)
    setError('')
  }, [alert])

  if (!alert) return null
  const isEditable = alert.approval_status === 'PENDING_PM_REVIEW'

  async function handleCopy() {
    await navigator.clipboard.writeText(draft)
    setCopied(true)
    showToast('Change-request email copied to clipboard.')
    setTimeout(() => setCopied(false), 2000)
  }

  async function handleSaveDraft() {
    setError('')
    setBusy(true)
    try {
      await apiRequest(`/pm/alerts/${alert.id}`, {
        method: 'PATCH',
        body: { drafted_client_email: draft },
      })
      showToast('Email draft saved.')
      onUpdated()
    } catch (err) {
      setError(err.message || 'Could not save draft')
    } finally {
      setBusy(false)
    }
  }

  async function handleSendToClient() {
    setError('')
    setBusy(true)
    try {
      await apiRequest(`/pm/alerts/${alert.id}/send-to-client`, {
        method: 'POST',
        body: { drafted_client_email: draft },
      })
      showToast('Quote approved and published to the Client Portal!')
      onUpdated()
      onClose()
    } catch (err) {
      setError(err.message || 'Could not send quote to client')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open={Boolean(alert)}
      onClose={onClose}
      title="Change Request Email Review (Human-in-the-Loop)"
      subtitle={`Addressed to ${client?.full_name || 'Client'} · +${formatHours(alert.extra_hours)} extra effort`}
      maxWidth="max-w-2xl"
    >
      <div className="space-y-4">
        <div className="rounded-xl bg-amber-500/10 border border-amber-500/35 p-3.5 text-xs text-amber-200 flex flex-wrap items-center justify-between gap-2">
          <div>
            <span className="font-semibold text-amber-300">Violated Baseline Clause:</span>{' '}
            {alert.violated_baseline_clause || 'Outside baseline scope'}
          </div>
          <StatusBadge status={alert.approval_status} />
        </div>

        {error && (
          <div className="rounded-xl bg-rose-500/15 border border-rose-500/40 px-3.5 py-2.5 text-sm text-rose-200">
            {error}
          </div>
        )}

        <div>
          <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
            AI-Drafted Client Email {isEditable ? '(Review & Edit Before Sending)' : '(Read-Only)'}
          </label>
          <textarea
            rows={9}
            readOnly={!isEditable}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            className="sf-input font-sans leading-relaxed"
          />
        </div>

        <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-2.5 sm:gap-3 pt-2">
          <button type="button" onClick={handleCopy} className="sf-btn-secondary w-full sm:w-auto">
            {copied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
            {copied ? 'Copied' : 'Copy Email'}
          </button>

          <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center gap-2 w-full sm:w-auto">
            {isEditable && (
              <>
                <button type="button" disabled={busy} onClick={handleSaveDraft} className="sf-btn-secondary w-full sm:w-auto">
                  Save Draft
                </button>
                <button type="button" disabled={busy || draft.trim().length < 20} onClick={handleSendToClient} className="sf-btn-primary w-full sm:w-auto">
                  <Send className="w-4 h-4" />
                  {busy ? 'Sending...' : 'Approve & Send Quote to Client Portal'}
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </Modal>
  )
}
