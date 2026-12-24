import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  Building2,
  Check,
  CheckSquare,
  Copy,
  FileText,
  FolderKanban,
  Inbox,
  LayoutDashboard,
  LogOut,
  Menu,
  Plus,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { apiRequest } from '../api/client'
import { useAuth } from '../context/AuthContext'
import {
  DashboardSkeleton,
  EmptyStateCard,
  formatDate,
  formatDateTime,
  formatHours,
  GLASS_TOOLTIP_STYLE,
  GuardrailsBadge,
  PageBackdrop,
  SprintFlowLogo,
  StatusBadge,
  Toast,
} from '../components/UiPrimitives'
import { CreateProjectModal, EmailReviewModal, NewTaskModal } from '../components/pm/PmModals'
import {
  PmAiAnalysisTab,
  PmAuditTab,
  PmInboxTab,
  PmScopeAlertsTab,
  PmStandupTab,
} from '../components/pm/PmSecondaryTabs'

const COLUMNS = [
  { key: 'TODO', label: 'To Do', dot: 'bg-slate-400' },
  { key: 'IN_PROGRESS', label: 'In Progress', dot: 'bg-sky-400' },
  { key: 'DONE', label: 'Done', dot: 'bg-emerald-400' },
]

const PM_TABS = new Set(['overview', 'projects', 'kanban', 'analysis', 'inbox', 'alerts', 'standup', 'audit'])

export default function PmDashboard() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const rawTab = searchParams.get('tab') || 'overview'
  const tab = PM_TABS.has(rawTab) ? rawTab : 'overview'
  const tabDepthRef = useRef(0)

  const setTab = useCallback(
    (nextTab) => {
      if (nextTab === tab) return
      tabDepthRef.current += 1
      setSearchParams(nextTab === 'overview' ? {} : { tab: nextTab })
    },
    [tab, setSearchParams]
  )

  function handleBack() {
    if (tab !== 'overview') {
      if (tabDepthRef.current > 0) {
        tabDepthRef.current -= 1
        navigate(-1)
      } else {
        setSearchParams({})
      }
      return
    }
    logout()
    navigate('/auth')
  }

  const [selectedProjectId, setSelectedProjectId] = useState(null)
  const [overview, setOverview] = useState(null)
  const [projectsList, setProjectsList] = useState([])
  const [tasks, setTasks] = useState([])
  const [developers, setDevelopers] = useState([])
  const [clients, setClients] = useState([])
  const [loading, setLoading] = useState(true)
  const [toast, setToast] = useState(null)
  const [copiedCode, setCopiedCode] = useState(false)
  const [busyTaskId, setBusyTaskId] = useState(null)

  // Modals
  const [createProjectOpen, setCreateProjectOpen] = useState(false)
  const [newTaskOpen, setNewTaskOpen] = useState(false)
  const [emailModal, setEmailModal] = useState({ alert: null, client: null, refresh: null })

  // Kanban filters
  const [searchQuery, setSearchQuery] = useState('')
  const [roleFilter, setRoleFilter] = useState('ALL')
  const [kanbanColFilter, setKanbanColFilter] = useState('ALL')
  const [mobileNavOpen, setMobileNavOpen] = useState(false)

  useEffect(() => {
    if (!mobileNavOpen) return undefined
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKey = (e) => {
      if (e.key === 'Escape') setMobileNavOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = prevOverflow
      window.removeEventListener('keydown', onKey)
    }
  }, [mobileNavOpen])

  const showToast = useCallback((message, type = 'success') => {
    setToast({ message, type })
  }, [])

  const loadWorkspace = useCallback(
    async (projectIdOverride) => {
      try {
        const pid = projectIdOverride ?? selectedProjectId
        const qs = pid ? `?project_id=${pid}` : ''
        const [ov, projs, devs, clis] = await Promise.all([
          apiRequest(`/pm/overview${qs}`),
          apiRequest('/pm/projects'),
          apiRequest('/pm/developers'),
          apiRequest('/pm/clients'),
        ])
        setOverview(ov)
        setProjectsList(projs)
        setDevelopers(devs)
        setClients(clis)
        const activeId = ov?.project?.id || null
        if (activeId && activeId !== selectedProjectId) {
          setSelectedProjectId(activeId)
        }
        if (activeId) {
          const taskRows = await apiRequest(`/pm/projects/${activeId}/tasks`)
          setTasks(taskRows)
        } else {
          setTasks([])
        }
      } catch (err) {
        showToast(err.message || 'Failed to load PM workspace', 'error')
      } finally {
        setLoading(false)
      }
    },
    [selectedProjectId, showToast]
  )

  useEffect(() => {
    loadWorkspace()
  }, [selectedProjectId])

  async function copyOrgCode() {
    const code = overview?.organization?.org_code || user?.organization?.org_code
    if (!code) return
    await navigator.clipboard.writeText(code)
    setCopiedCode(true)
    showToast(`Workspace code ${code} copied — share with developers & clients.`)
    setTimeout(() => setCopiedCode(false), 2000)
  }

  async function handleTaskPatch(taskId, patch) {
    setBusyTaskId(taskId)
    try {
      await apiRequest(`/tasks/${taskId}`, { method: 'PATCH', body: patch })
      await loadWorkspace()
    } catch (err) {
      showToast(err.message, 'error')
    } finally {
      setBusyTaskId(null)
    }
  }

  async function handleTaskDelete(taskId) {
    setBusyTaskId(taskId)
    try {
      await apiRequest(`/tasks/${taskId}`, { method: 'DELETE' })
      showToast('Task removed.')
      await loadWorkspace()
    } catch (err) {
      showToast(err.message, 'error')
    } finally {
      setBusyTaskId(null)
    }
  }

  async function handleToggleScopeItem(itemId, isCompleted) {
    try {
      await apiRequest(`/pm/scope-items/${itemId}`, {
        method: 'PATCH',
        body: { is_completed: !isCompleted },
      })
      await loadWorkspace()
    } catch (err) {
      showToast(err.message, 'error')
    }
  }

  async function handleProjectClientChange(projectId, clientId) {
    try {
      await apiRequest(`/pm/projects/${projectId}`, {
        method: 'PATCH',
        body: { client_id: clientId ? Number(clientId) : null },
      })
      showToast('Project client assignment updated.')
      await loadWorkspace()
    } catch (err) {
      showToast(err.message, 'error')
    }
  }

  const filteredTasks = useMemo(() => {
    return tasks.filter((t) => {
      const matchesRole = roleFilter === 'ALL' || t.role_tag === roleFilter
      const q = searchQuery.trim().toLowerCase()
      const matchesSearch =
        !q ||
        t.title.toLowerCase().includes(q) ||
        (t.description || '').toLowerCase().includes(q) ||
        (t.assignee_name || '').toLowerCase().includes(q)
      return matchesRole && matchesSearch
    })
  }, [tasks, roleFilter, searchQuery])

  const org = overview?.organization || user?.organization
  const activeProject = overview?.project
  const badges = overview?.badges || { inbox: 0, alerts: 0, meetings: 0 }
  const totalUnread = (badges.inbox || 0) + (badges.meetings || 0) + (badges.alerts || 0)

  const navItems = [
    { id: 'overview', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'projects', label: 'Projects', icon: FileText, badge: projectsList.length || null },
    { id: 'kanban', label: 'Kanban Board', icon: FolderKanban, disabled: !activeProject },
    { id: 'analysis', label: 'AI Analysis', icon: Sparkles, disabled: !activeProject },
    { id: 'inbox', label: 'Client Inbox', icon: Inbox, badge: badges.inbox + badges.meetings, disabled: !activeProject },
    { id: 'alerts', label: 'Scope Alerts', icon: AlertTriangle, badge: badges.alerts, badgeAmber: true, disabled: !activeProject },
    { id: 'standup', label: 'Standup Digest', icon: Activity, disabled: !activeProject },
    { id: 'audit', label: 'Guardrails & Audit', icon: ShieldCheck },
  ]

  return (
    <div className="relative min-h-[100dvh] flex flex-col lg:flex-row">
      <PageBackdrop image="/images/bg-pm.png" />

      {/* Sticky Mobile Top Bar + One-Tap Swipeable Tab Strip (< lg) */}
      <div className="lg:hidden sticky top-0 z-30 glass-header border-b">
        <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation menu"
              className="relative rounded-xl p-2 bg-white/[0.06] border border-white/10 text-slate-200 hover:bg-white/10 transition shrink-0"
            >
              <Menu className="w-5 h-5" />
              {totalUnread > 0 && (
                <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-amber-400 ring-2 ring-[#0D1028]" />
              )}
            </button>
            <SprintFlowLogo size="sm" />
          </div>
          <button
            type="button"
            onClick={() => setCreateProjectOpen(true)}
            className="sf-btn-primary py-1.5 px-3 text-xs min-h-[36px] shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New</span>
          </button>
        </div>

        <div className="flex items-center gap-1.5 px-3 py-2 border-t border-white/10 overflow-x-auto no-scrollbar">
          {navItems.map((item) => {
            const Icon = item.icon
            const active = tab === item.id
            return (
              <button
                key={item.id}
                type="button"
                disabled={item.disabled}
                onClick={() => setTab(item.id)}
                className={`shrink-0 inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition ${
                  active
                    ? 'bg-gradient-to-r from-[#6366F1] to-[#8B5CF6] text-white shadow-md shadow-indigo-500/25'
                    : 'bg-white/[0.05] text-slate-300 border border-white/10 hover:text-white disabled:opacity-40'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{item.label}</span>
                {item.badge > 0 && (
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none ${
                      active
                        ? 'bg-white/20 text-white'
                        : item.badgeAmber
                          ? 'bg-amber-500/25 text-amber-200'
                          : 'bg-indigo-500/25 text-indigo-200'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            )
          })}
        </div>
      </div>

      {/* Mobile Drawer Backdrop */}
      {mobileNavOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/65 backdrop-blur-sm lg:hidden"
          onClick={() => setMobileNavOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Slide-Over Glass Drawer on Mobile / Persistent Glass Sidebar on Desktop */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-72 max-w-[85vw] overflow-y-auto glass-sidebar border-r p-5 flex flex-col justify-between transition-transform duration-300 ease-out lg:static lg:z-10 lg:translate-x-0 lg:w-72 shrink-0 ${
          mobileNavOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="space-y-6">
          <div className="flex items-center justify-between gap-2">
            <div className="lg:hidden">
              <SprintFlowLogo size="sm" />
            </div>
            <div className="hidden lg:block">
              <SprintFlowLogo />
            </div>
            <button
              type="button"
              onClick={() => setMobileNavOpen(false)}
              aria-label="Close navigation menu"
              className="lg:hidden rounded-xl p-1.5 text-slate-300 hover:bg-white/10 hover:text-white transition"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Organization Header + Copyable Invite Code */}
          <div className="rounded-2xl glass-card p-4 space-y-3">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-xl bg-indigo-500/20 border border-indigo-400/30 flex items-center justify-center shrink-0">
                <Building2 className="w-4 h-4 text-indigo-300" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  Workspace
                </p>
                <p
                  className="text-sm font-semibold text-white leading-snug break-words mt-0.5"
                  title={org?.name || 'Organization'}
                >
                  {org?.name || 'Organization'}
                </p>
              </div>
            </div>
            {org?.org_code && (
              <button
                type="button"
                onClick={copyOrgCode}
                title="Copy workspace invite code"
                className="group w-full flex items-center justify-between rounded-xl glass-subcard hover:border-indigo-400/50 px-3 py-2 text-xs transition"
              >
                <span className="text-slate-400">
                  Code:{' '}
                  <strong className="font-mono font-semibold tracking-wide text-indigo-300">
                    {org.org_code}
                  </strong>
                </span>
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-400 group-hover:text-indigo-300 transition">
                  {copiedCode ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                      <span className="text-emerald-400">Copied</span>
                    </>
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                </span>
              </button>
            )}
          </div>

          {/* Project Selector */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Active Project
              </span>
              <button
                type="button"
                onClick={() => {
                  setCreateProjectOpen(true)
                  setMobileNavOpen(false)
                }}
                className="text-xs font-semibold text-indigo-400 hover:text-indigo-300 inline-flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" /> New
              </button>
            </div>
            <select
              value={activeProject?.id || ''}
              onChange={(e) => {
                setSelectedProjectId(Number(e.target.value))
                setMobileNavOpen(false)
              }}
              disabled={!overview?.projects?.length}
              className="sf-input py-2 text-xs font-medium"
            >
              {overview?.projects?.length ? (
                overview.projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))
              ) : (
                <option value="">No projects yet</option>
              )}
            </select>
          </div>

          {/* Navigation */}
          <nav className="space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon
              const active = tab === item.id
              return (
                <button
                  key={item.id}
                  type="button"
                  disabled={item.disabled}
                  onClick={() => {
                    setTab(item.id)
                    setMobileNavOpen(false)
                  }}
                  className={`relative w-full flex items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-medium transition ${active
                    ? 'bg-white/10 text-white border border-indigo-400/40 shadow-[inset_0_1px_0_rgba(255,255,255,0.16)]'
                    : 'text-slate-300/80 hover:bg-white/[0.06] hover:text-white disabled:opacity-40 disabled:cursor-not-allowed'
                    }`}
                >
                  {active && (
                    <span className="absolute left-0 top-2 bottom-2 w-1 rounded-r-full bg-gradient-to-b from-indigo-400 to-violet-400" />
                  )}
                  <span className="flex items-center gap-2.5">
                    <Icon className={`w-4 h-4 ${active ? 'text-indigo-300' : ''}`} />
                    {item.label}
                  </span>
                  {item.badge > 0 && (
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${item.badgeAmber
                        ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                        : 'bg-indigo-500/25 text-indigo-200'
                        }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              )
            })}
          </nav>
        </div>

        <div className="pt-6 mt-6 border-t border-white/10 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-white truncate">{user?.full_name}</p>
            <p className="text-xs text-slate-400 truncate">{user?.email}</p>
          </div>
          <button
            type="button"
            onClick={() => logout()}
            title="Sign Out"
            className="rounded-xl p-2 text-slate-400 hover:bg-white/10 hover:text-white transition"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="relative z-10 flex-1 min-w-0 p-3.5 sm:p-5 lg:p-8 overflow-y-auto">
        {/* Top Greeting Header */}
        <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 mb-5 sm:mb-6">
          <div className="flex items-start sm:items-center gap-2.5 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={handleBack}
              title={tab !== 'overview' ? 'Back to previous view' : 'Back to Sign In'}
              className="sf-btn-secondary py-1.5 sm:py-2 px-2.5 sm:px-3 text-xs shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back
            </button>
            <div className="min-w-0">
              <h1 className="text-xl sm:text-2xl font-bold text-white leading-tight truncate">
                Hello, {user?.full_name}
              </h1>
              <p className="text-xs sm:text-sm text-slate-400 mt-0.5 truncate">
                {activeProject
                  ? `${activeProject.name} · Target Deadline: ${formatDate(activeProject.target_deadline)}`
                  : 'Welcome to your Project Manager Command Center'}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
            <GuardrailsBadge />
            <button type="button" onClick={copyOrgCode} className="sf-btn-secondary py-1.5 sm:py-2 px-3 text-xs">
              <Copy className="w-3.5 h-3.5" />
              Invite Code: {org?.org_code}
            </button>
            <button type="button" onClick={() => setCreateProjectOpen(true)} className="hidden lg:inline-flex sf-btn-primary py-2 text-xs">
              <Plus className="w-3.5 h-3.5" />
              New Project
            </button>
          </div>
        </header>

        {loading ? (
          <DashboardSkeleton cards={4} />
        ) : !activeProject && tab !== 'audit' ? (
          <EmptyStateCard
            icon={FolderKanban}
            title="Create Your First Project"
            description="Define your project's Agreed Baseline Scope and explicit exclusions to activate SprintFlow AI task extraction and Scope Creep Radar."
            action={
              <div className="flex flex-wrap gap-3 justify-center">
                <button type="button" onClick={() => setCreateProjectOpen(true)} className="sf-btn-primary">
                  <Plus className="w-4 h-4" />
                  Create Your First Project
                </button>
                <button type="button" onClick={copyOrgCode} className="sf-btn-secondary">
                  <Copy className="w-4 h-4" />
                  Copy Workspace Code ({org?.org_code})
                </button>
              </div>
            }
          />
        ) : (
          <>
            {/* TAB 1: OVERVIEW */}
            {tab === 'overview' && overview?.kpis && (
              <div className="space-y-5 sm:space-y-6 sf-fade-in">
                {/* 4 Gradient Glass KPI Tiles */}
                <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-5">
                  <div className="glass-card p-3.5 sm:p-5 bg-gradient-to-br from-indigo-500/20 via-transparent to-transparent border-indigo-400/30">
                    <p className="text-[10px] sm:text-xs font-semibold uppercase tracking-wider text-indigo-300">Sprint Progress</p>
                    <p className="text-xl sm:text-3xl font-extrabold text-white mt-1.5 sm:mt-2 tabular-nums">{overview.kpis.sprint_progress_pct}%</p>
                    <p className="text-[11px] sm:text-xs text-slate-300/80 mt-1 tabular-nums">
                      {overview.kpis.done_count} of {overview.kpis.task_count} baseline tasks completed
                    </p>
                  </div>

                  <div className="glass-card p-3.5 sm:p-5 bg-gradient-to-br from-sky-500/20 via-transparent to-transparent border-sky-400/30">
                    <p className="text-[10px] sm:text-xs font-semibold uppercase tracking-wider text-sky-300">
                      Total Effort Remaining
                    </p>
                    <p className="text-xl sm:text-3xl font-extrabold text-white mt-1.5 sm:mt-2 tabular-nums">
                      {formatHours(overview.kpis.remaining_hours)}
                    </p>
                    <p className="text-[11px] sm:text-xs text-slate-300/80 mt-1 tabular-nums">
                      Out of {formatHours(overview.kpis.total_hours)} active scope
                    </p>
                  </div>

                  <div
                    onClick={() => setTab('alerts')}
                    className="cursor-pointer glass-scope-alert rounded-2xl p-3.5 sm:p-5 hover:-translate-y-0.5 transition-all"
                  >
                    <p className="text-[10px] sm:text-xs font-semibold uppercase tracking-wider text-amber-300">
                      Scope Creep Protected
                    </p>
                    <p className="text-xl sm:text-3xl font-extrabold text-white mt-1.5 sm:mt-2 tabular-nums">
                      {formatHours(overview.kpis.scope_creep_hours)}
                    </p>
                    <p className="text-[11px] sm:text-xs text-amber-200/85 mt-1 tabular-nums">
                      {overview.kpis.scope_alert_count} scope alerts flagged
                    </p>
                  </div>

                  <div className="glass-card p-3.5 sm:p-5 bg-gradient-to-br from-emerald-500/20 via-transparent to-transparent border-emerald-400/30">
                    <p className="text-[10px] sm:text-xs font-semibold uppercase tracking-wider text-emerald-300">
                      PM Admin Time Saved
                    </p>
                    <p className="text-xl sm:text-3xl font-extrabold text-white mt-1.5 sm:mt-2 tabular-nums">
                      {formatHours(overview.kpis.admin_hours_saved)}
                    </p>
                    <p className="text-[11px] sm:text-xs text-slate-300/80 mt-1 tabular-nums">
                      Schedule health: {overview.kpis.schedule_health_pct}%
                    </p>
                  </div>
                </div>

                {/* Scope Radar Banner when pending alerts exist */}
                {badges.alerts > 0 && (
                  <div className="glass-scope-alert rounded-2xl p-4 flex flex-wrap items-center justify-between gap-4">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-amber-500/20 border border-amber-500/40 flex items-center justify-center shrink-0">
                        <AlertTriangle className="w-5 h-5 text-amber-300" />
                      </div>
                      <div>
                        <p className="text-sm font-bold text-white">
                          Scope Radar Alert: {badges.alerts} unreviewed change request(s) blocking unbilled hours
                        </p>
                        <p className="text-xs text-amber-200/85">
                          Review the AI-drafted client email before approving or sending to the Client Portal.
                        </p>
                      </div>
                    </div>
                    <button type="button" onClick={() => setTab('alerts')} className="sf-btn-primary text-xs py-2">
                      Review Scope Alerts
                    </button>
                  </div>
                )}

                {/* Charts */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6">
                  <div className="sf-card p-4 sm:p-5 min-w-0">
                    <h3 className="text-sm font-bold text-white mb-4">Sprint Effort by Role (hrs)</h3>
                    <div className="h-56 sm:h-64 min-w-0">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={overview.charts?.by_role || []} margin={{ top: 4, right: 6, left: -16, bottom: 0 }}>
                          <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.08)" />
                          <XAxis dataKey="name" stroke="#94A3B8" fontSize={11} />
                          <YAxis stroke="#94A3B8" fontSize={11} />
                          <Tooltip contentStyle={GLASS_TOOLTIP_STYLE} />
                          <Legend wrapperStyle={{ fontSize: '11px' }} />
                          <Bar dataKey="todo" name="To Do (hrs)" stackId="a" fill="#64748B" radius={[0, 0, 0, 0]} />
                          <Bar dataKey="in_progress" name="In Progress (hrs)" stackId="a" fill="#38BDF8" />
                          <Bar dataKey="done" name="Done (hrs)" stackId="a" fill="#10B981" radius={[6, 6, 0, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </div>

                  <div className="sf-card p-4 sm:p-5 min-w-0">
                    <h3 className="text-sm font-bold text-white mb-4">Team Workload Distribution (hrs)</h3>
                    <div className="h-56 sm:h-64 min-w-0">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={overview.charts?.workload || []} margin={{ top: 4, right: 6, left: -16, bottom: 0 }}>
                          <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.08)" />
                          <XAxis dataKey="name" stroke="#94A3B8" fontSize={11} />
                          <YAxis stroke="#94A3B8" fontSize={11} />
                          <Tooltip contentStyle={GLASS_TOOLTIP_STYLE} />
                          <Legend wrapperStyle={{ fontSize: '11px' }} />
                          <Bar dataKey="todo" name="To Do (hrs)" stackId="b" fill="#818CF8" />
                          <Bar dataKey="in_progress" name="In Progress (hrs)" stackId="b" fill="#F59E0B" />
                          <Bar dataKey="done" name="Done (hrs)" stackId="b" fill="#10B981" radius={[6, 6, 0, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </div>
                </div>

                {/* Recent Activity Feed */}
                <div className="sf-card p-4 sm:p-5">
                  <h3 className="text-sm font-bold text-white mb-4">Recent Activity Feed</h3>
                  {overview.activity?.length === 0 ? (
                    <p className="text-sm text-slate-400">No project activity logged yet.</p>
                  ) : (
                    <div className="space-y-2.5">
                      {overview.activity.map((ev, idx) => (
                        <div
                          key={idx}
                          className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 sm:gap-4 rounded-xl glass-subcard px-3.5 sm:px-4 py-2.5 text-xs sm:text-sm"
                        >
                          <span className="text-slate-200">{ev.text}</span>
                          <span className="text-[11px] sm:text-xs text-slate-400 sm:text-slate-500 shrink-0">{formatDateTime(ev.created_at)}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* TAB 2: PROJECTS & BASELINE SCOPE */}
            {tab === 'projects' && (
              <div className="space-y-4 sm:space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h2 className="text-base sm:text-lg font-bold text-white">Organization Projects ({projectsList.length})</h2>
                  <button type="button" onClick={() => setCreateProjectOpen(true)} className="sf-btn-primary text-xs py-2">
                    <Plus className="w-4 h-4" />
                    New Project
                  </button>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:gap-5">
                  {projectsList.map((p) => (
                    <div key={p.id} className="sf-card p-4 sm:p-6 space-y-4">
                      <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-start justify-between gap-4">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-base sm:text-lg font-bold text-white">{p.name}</h3>
                            <StatusBadge status={p.contract_status} />
                            {p.pending_alerts > 0 && (
                              <span className="rounded-full bg-amber-500/20 border border-amber-500/40 px-2.5 py-0.5 text-[11px] font-semibold text-amber-300">
                                {p.pending_alerts} pending alert(s)
                              </span>
                            )}
                          </div>
                          <p className="text-sm text-slate-400 mt-1">{p.description}</p>
                          <p className="text-xs text-slate-400 mt-2 leading-relaxed">
                            Client:{' '}
                            <strong className="text-slate-200">
                              {p.client_name ? `${p.client_name} (${p.client_company || 'Client'})` : 'Unassigned'}
                            </strong>{' '}
                            · Deadline: <strong className="text-slate-200">{formatDate(p.target_deadline)}</strong> ·
                            Progress: <strong className="text-indigo-300">{p.progress.progress_pct}%</strong> (
                            {formatHours(p.progress.remaining_hours)} left)
                          </p>
                        </div>
                        <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2 w-full sm:w-auto">
                          <select
                            aria-label={`Assign client for ${p.name}`}
                            value={p.client_id || ''}
                            onChange={(e) => handleProjectClientChange(p.id, e.target.value)}
                            className="sf-input w-full sm:w-auto max-w-full min-w-0 py-2 text-xs font-medium"
                          >
                            <option value="">Unassigned client</option>
                            {clients.map((c) => (
                              <option key={c.id} value={c.id}>
                                {c.full_name} ({c.company_name || c.email})
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedProjectId(p.id)
                              setTab('kanban')
                            }}
                            className="sf-btn-secondary text-xs py-2 w-full sm:w-auto"
                          >
                            Open Kanban Board
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-3 border-t border-white/10">
                        <div className="rounded-xl glass-subcard p-4 space-y-2">
                          <p className="text-xs font-semibold uppercase tracking-wider text-indigo-300">
                            Agreed Baseline Scope
                          </p>
                          <p className="text-xs text-slate-300 leading-relaxed">{p.baseline_scope_summary}</p>
                          {p.explicit_exclusions && (
                            <p className="text-xs text-amber-300 pt-1">
                              <strong>Exclusions:</strong> {p.explicit_exclusions}
                            </p>
                          )}
                        </div>

                        <div className="rounded-xl glass-subcard p-4">
                          <p className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">
                            Baseline Checklist ({p.scope_items?.filter((i) => i.is_completed).length || 0}/
                            {p.scope_items?.length || 0})
                          </p>
                          <div className="space-y-1.5 max-h-36 overflow-y-auto">
                            {p.scope_items?.map((item) => (
                              <label
                                key={item.id}
                                className="flex items-center gap-2 text-xs text-slate-200 cursor-pointer hover:text-white"
                              >
                                <input
                                  type="checkbox"
                                  checked={Boolean(item.is_completed)}
                                  onChange={() => handleToggleScopeItem(item.id, item.is_completed)}
                                  className="rounded border-[#262952] bg-[#171936] text-emerald-500"
                                />
                                <span className={item.is_completed ? 'line-through text-slate-500' : ''}>
                                  {item.feature_name}
                                </span>
                              </label>
                            ))}
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* TAB 3: TEAM SPRINT KANBAN */}
            {tab === 'kanban' && (
              <div className="space-y-4 sm:space-y-5">
                <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-2.5 sm:gap-3">
                  <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 sm:gap-3 flex-1 w-full sm:w-auto">
                    <div className="relative w-full sm:w-72">
                      <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
                      <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Search tasks or assignees..."
                        className="sf-input pl-10 py-2"
                      />
                    </div>
                    <select
                      value={roleFilter}
                      onChange={(e) => setRoleFilter(e.target.value)}
                      className="sf-input w-full sm:w-auto py-2"
                    >
                      <option value="ALL">All Roles</option>
                      {['Frontend', 'Backend', 'Database', 'QA', 'DevOps', 'Mobile', 'Full-Stack'].map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </select>
                  </div>
                  <button type="button" onClick={() => setNewTaskOpen(true)} className="sf-btn-primary text-xs py-2.5 w-full sm:w-auto">
                    <Plus className="w-4 h-4" />
                    New Task
                  </button>
                </div>

                {/* Mobile Kanban Column Switcher (< lg) */}
                <div className="lg:hidden flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                  {[
                    { key: 'ALL', label: `All (${filteredTasks.length})` },
                    ...COLUMNS.map((c) => ({
                      key: c.key,
                      label: `${c.label} (${filteredTasks.filter((t) => t.status === c.key).length})`,
                    })),
                  ].map((pill) => (
                    <button
                      key={pill.key}
                      type="button"
                      onClick={() => setKanbanColFilter(pill.key)}
                      className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                        kanbanColFilter === pill.key
                          ? 'bg-indigo-500/30 border border-indigo-400/60 text-white'
                          : 'glass-subcard text-slate-300 hover:text-white'
                      }`}
                    >
                      {pill.label}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 sm:gap-5">
                  {COLUMNS.map((col) => {
                    const colTasks = filteredTasks.filter((t) => t.status === col.key)
                    const hideOnMobile = kanbanColFilter !== 'ALL' && kanbanColFilter !== col.key
                    return (
                      <div key={col.key} className={`glass-card p-3.5 sm:p-4 flex flex-col gap-3 ${hideOnMobile ? 'hidden lg:flex' : ''}`}>
                        <div className="flex items-center justify-between pb-2 border-b border-white/10">
                          <div className="flex items-center gap-2">
                            <span className={`w-2.5 h-2.5 rounded-full ${col.dot}`} />
                            <h3 className="text-sm font-bold text-white">{col.label}</h3>
                          </div>
                          <span className="rounded-full glass-subcard px-2.5 py-0.5 text-xs font-semibold text-slate-200 tabular-nums">
                            {colTasks.length}
                          </span>
                        </div>

                        <div className="space-y-3">
                          {colTasks.length === 0 ? (
                            <p className="text-xs text-slate-400 text-center py-6">No tasks in {col.label}</p>
                          ) : (
                            colTasks.map((t) => (
                              <div
                                key={t.id}
                                className={`rounded-2xl p-4 space-y-3 transition ${t.is_scope_creep
                                  ? 'glass-scope-alert'
                                  : 'glass-subcard hover:border-indigo-400/40'
                                  }`}
                              >
                                <div className="flex items-start justify-between gap-2">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span className="rounded-md bg-indigo-500/15 border border-indigo-500/30 px-2 py-0.5 text-[11px] font-semibold text-indigo-300">
                                      {t.role_tag}
                                    </span>
                                    <span
                                      className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${t.priority === 'High'
                                        ? 'bg-rose-500/15 text-rose-300'
                                        : t.priority === 'Medium'
                                          ? 'bg-amber-500/15 text-amber-300'
                                          : 'bg-slate-500/15 text-slate-300'
                                        }`}
                                    >
                                      {t.priority}
                                    </span>
                                    {t.is_scope_creep && (
                                      <span className="rounded-md bg-gradient-to-r from-amber-500/30 to-rose-500/30 border border-amber-400/60 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-amber-200 animate-pulse">
                                        SCOPE CREEP
                                      </span>
                                    )}
                                  </div>
                                  <span className="text-xs font-bold text-slate-200 shrink-0">
                                    {formatHours(t.estimated_hours)}
                                  </span>
                                </div>

                                <div>
                                  <p className="text-sm font-semibold text-white">{t.title}</p>
                                  {t.description && (
                                    <p className="text-xs text-slate-400 mt-1 line-clamp-2">{t.description}</p>
                                  )}
                                </div>

                                {t.is_scope_creep && t.violated_clause && (
                                  <div className="rounded-xl bg-amber-500/10 border border-amber-500/35 px-3 py-1.5 text-[11px] text-amber-200">
                                    <strong className="text-amber-300">Clause:</strong> {t.violated_clause}
                                  </div>
                                )}

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                                  <select
                                    value={t.assigned_dev_id || ''}
                                    disabled={busyTaskId === t.id}
                                    onChange={(e) =>
                                      handleTaskPatch(t.id, {
                                        assigned_dev_id: e.target.value ? Number(e.target.value) : null,
                                      })
                                    }
                                    className="sf-input py-1.5 px-2 text-xs disabled:opacity-50"
                                  >
                                    <option value="">Unassigned</option>
                                    {developers.map((d) => (
                                      <option key={d.id} value={d.id}>
                                        {d.full_name}
                                      </option>
                                    ))}
                                  </select>

                                  <select
                                    value={t.status}
                                    disabled={t.locked || busyTaskId === t.id}
                                    onChange={(e) => handleTaskPatch(t.id, { status: e.target.value })}
                                    className="sf-input py-1.5 px-2 text-xs disabled:opacity-50"
                                  >
                                    <option value="TODO">To Do</option>
                                    <option value="IN_PROGRESS">In Progress</option>
                                    <option value="DONE">Done</option>
                                  </select>
                                </div>

                                <div className="flex items-center justify-between pt-2 border-t border-[#262952]/70 text-xs">
                                  <label className="flex items-center gap-1.5 text-slate-400 cursor-pointer">
                                    <input
                                      type="checkbox"
                                      checked={Boolean(t.is_client_visible)}
                                      disabled={t.locked || busyTaskId === t.id}
                                      onChange={(e) =>
                                        handleTaskPatch(t.id, { is_client_visible: e.target.checked })
                                      }
                                      className="rounded border-[#262952] bg-[#10122A] text-emerald-500"
                                    />
                                    Client Visible
                                  </label>
                                  <button
                                    type="button"
                                    disabled={busyTaskId === t.id}
                                    onClick={() => handleTaskDelete(t.id)}
                                    className="text-slate-500 hover:text-rose-400 transition disabled:opacity-40"
                                    title="Delete task"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>
                            ))
                          )}
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>
            )}

            {/* TAB 4: AI ANALYSIS */}
            {tab === 'analysis' && activeProject && (
              <PmAiAnalysisTab
                project={activeProject}
                onAnalysisComplete={loadWorkspace}
                onOpenAlerts={() => setTab('alerts')}
                showToast={showToast}
              />
            )}

            {/* TAB 5: CLIENT INBOX */}
            {tab === 'inbox' && activeProject && (
              <PmInboxTab project={activeProject} onChanged={loadWorkspace} showToast={showToast} />
            )}

            {/* TAB 6: SCOPE ALERTS */}
            {tab === 'alerts' && activeProject && (
              <PmScopeAlertsTab
                project={activeProject}
                onChanged={loadWorkspace}
                onOpenEmailModal={(alert, client, refresh) => setEmailModal({ alert, client, refresh })}
                showToast={showToast}
              />
            )}

            {/* TAB 7: STANDUP DIGEST */}
            {tab === 'standup' && activeProject && (
              <PmStandupTab project={activeProject} showToast={showToast} />
            )}

            {/* TAB 8: GUARDRAILS & AUDIT */}
            {tab === 'audit' && <PmAuditTab showToast={showToast} />}
          </>
        )}
      </main>

      <CreateProjectModal
        open={createProjectOpen}
        onClose={() => setCreateProjectOpen(false)}
        clients={clients}
        onCreated={(p) => {
          setSelectedProjectId(p.id)
          loadWorkspace(p.id)
        }}
        showToast={showToast}
      />

      {activeProject && (
        <NewTaskModal
          open={newTaskOpen}
          onClose={() => setNewTaskOpen(false)}
          projectId={activeProject.id}
          developers={developers}
          onCreated={() => loadWorkspace()}
          showToast={showToast}
        />
      )}

      <EmailReviewModal
        alert={emailModal.alert}
        client={emailModal.client}
        onClose={() => setEmailModal({ alert: null, client: null, refresh: null })}
        onUpdated={() => {
          emailModal.refresh?.()
          loadWorkspace()
        }}
        showToast={showToast}
      />

      <Toast toast={toast} onDismiss={() => setToast(null)} />
    </div>
  )
}
