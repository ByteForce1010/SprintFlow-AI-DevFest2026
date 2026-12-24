import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  Building2,
  Check,
  CheckCircle2,
  Code2,
  Copy,
  FolderKanban,
  LayoutDashboard,
  Lock,
  LogOut,
  Menu,
  Play,
  Send,
  X,
} from 'lucide-react'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { apiRequest } from '../api/client'
import { useAuth } from '../context/AuthContext'
import {
  DashboardSkeleton,
  EmptyStateCard,
  formatDate,
  formatDateTime,
  formatHours,
  GLASS_TOOLTIP_STYLE,
  Modal,
  PageBackdrop,
  SprintFlowLogo,
  StatusBadge,
  Toast,
} from '../components/UiPrimitives'

const COLUMNS = [
  { key: 'TODO', label: 'To Do', dot: 'bg-slate-400' },
  { key: 'IN_PROGRESS', label: 'In Progress', dot: 'bg-sky-400' },
  { key: 'DONE', label: 'Done', dot: 'bg-emerald-400' },
]

const DEV_TABS = new Set(['overview', 'board', 'scope', 'standup'])

export default function DeveloperDashboard() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const rawTab = searchParams.get('tab') || 'overview'
  const tab = DEV_TABS.has(rawTab) ? rawTab : 'overview'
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
  const [tasks, setTasks] = useState([])
  const [scopeData, setScopeData] = useState(null)
  const [digest, setDigest] = useState(null)
  const [loading, setLoading] = useState(true)
  const [toast, setToast] = useState(null)
  const [copiedCode, setCopiedCode] = useState(false)

  // Board filters
  const [onlyMine, setOnlyMine] = useState(true)
  const [roleFilter, setRoleFilter] = useState('ALL')
  const [priorityFilter, setPriorityFilter] = useState('ALL')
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

  // Task detail modal
  const [detailTask, setDetailTask] = useState(null)
  const [devNotesDraft, setDevNotesDraft] = useState('')
  const [pctDraft, setPctDraft] = useState(0)
  const [savingTask, setSavingTask] = useState(false)

  // Standup submission
  const [standupForm, setStandupForm] = useState({ note: '', blockers: '' })
  const [postingStandup, setPostingStandup] = useState(false)

  const showToast = useCallback((message, type = 'success') => {
    setToast({ message, type })
  }, [])

  function copyOrgCode() {
    const code = overview?.organization?.org_code || user?.organization?.org_code
    if (!code) return
    navigator.clipboard?.writeText(code)
    setCopiedCode(true)
    showToast(`Workspace code ${code} copied!`)
    setTimeout(() => setCopiedCode(false), 1800)
  }

  const loadWorkspace = useCallback(
    async (projectIdOverride) => {
      try {
        const pid = projectIdOverride ?? selectedProjectId
        const qs = pid ? `?project_id=${pid}` : ''
        const ov = await apiRequest(`/dev/overview${qs}`)
        setOverview(ov)
        const activeId = ov?.project?.id || null
        if (activeId && activeId !== selectedProjectId) {
          setSelectedProjectId(activeId)
        }
        if (activeId) {
          const [taskRows, scope, dig] = await Promise.all([
            apiRequest(`/dev/projects/${activeId}/tasks`),
            apiRequest(`/projects/${activeId}/scope`),
            apiRequest(`/projects/${activeId}/standup-digest`),
          ])
          setTasks(taskRows)
          setScopeData(scope)
          setDigest(dig)
        } else {
          setTasks([])
          setScopeData(null)
          setDigest(null)
        }
      } catch (err) {
        showToast(err.message || 'Could not load developer workspace', 'error')
      } finally {
        setLoading(false)
      }
    },
    [selectedProjectId, showToast]
  )

  useEffect(() => {
    loadWorkspace()
  }, [selectedProjectId])

  async function patchDevTask(taskId, body, successMsg) {
    setSavingTask(true)
    try {
      const updated = await apiRequest(`/dev/tasks/${taskId}`, {
        method: 'PATCH',
        body,
      })
      if (successMsg) showToast(successMsg)
      if (detailTask && detailTask.id === taskId) {
        setDetailTask(updated)
        setPctDraft(updated.completion_pct)
        setDevNotesDraft(updated.dev_notes || '')
      }
      await loadWorkspace()
    } catch (err) {
      showToast(err.message, 'error')
    } finally {
      setSavingTask(false)
    }
  }

  function openTaskDetail(t) {
    setDetailTask(t)
    setDevNotesDraft(t.dev_notes || '')
    setPctDraft(t.completion_pct || 0)
  }

  async function handleStandupSubmit(e) {
    e.preventDefault()
    if (!overview?.project?.id) return
    setPostingStandup(true)
    try {
      await apiRequest(`/dev/projects/${overview.project.id}/standup-notes`, {
        method: 'POST',
        body: {
          note: standupForm.note.trim(),
          blockers: standupForm.blockers.trim() || null,
        },
      })
      showToast('Standup update logged for your team and PM.')
      setStandupForm({ note: '', blockers: '' })
      await loadWorkspace()
    } catch (err) {
      showToast(err.message, 'error')
    } finally {
      setPostingStandup(false)
    }
  }

  const visibleTasks = useMemo(() => {
    return tasks.filter((t) => {
      if (onlyMine && t.assigned_dev_id !== user?.id) return false
      if (roleFilter !== 'ALL' && t.role_tag !== roleFilter) return false
      if (priorityFilter !== 'ALL' && t.priority !== priorityFilter) return false
      return true
    })
  }, [tasks, onlyMine, roleFilter, priorityFilter, user?.id])

  const activeProject = overview?.project
  const org = overview?.organization || user?.organization

  const navItems = [
    { id: 'overview', label: 'My Overview', icon: LayoutDashboard },
    { id: 'board', label: 'Sprint Board', icon: FolderKanban, badge: overview?.kpis?.assigned_count || 0, disabled: !activeProject },
    { id: 'scope', label: 'Scope & Specs', icon: BookOpen, disabled: !activeProject },
    { id: 'standup', label: 'Standup Digest', icon: Activity, disabled: !activeProject },
  ]

  return (
    <div className="relative min-h-[100dvh] flex flex-col lg:flex-row">
      <PageBackdrop image="/images/bg-dev.png" />

      {/* Sticky Mobile Top Bar + One-Tap Swipeable Tab Strip (< lg) */}
      <div className="lg:hidden sticky top-0 z-30 glass-header border-b">
        <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation menu"
              className="rounded-xl p-2 bg-white/[0.06] border border-white/10 text-slate-200 hover:bg-white/10 transition shrink-0"
            >
              <Menu className="w-5 h-5" />
            </button>
            <SprintFlowLogo size="sm" />
          </div>
          <button
            type="button"
            onClick={() => logout()}
            aria-label="Sign Out"
            className="rounded-xl p-2 bg-white/[0.06] border border-white/10 text-slate-300 hover:bg-white/10 hover:text-white transition shrink-0"
          >
            <LogOut className="w-4 h-4" />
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
                    ? 'bg-gradient-to-r from-sky-500 to-indigo-500 text-white shadow-md shadow-sky-500/25'
                    : 'bg-white/[0.05] text-slate-300 border border-white/10 hover:text-white disabled:opacity-40'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{item.label}</span>
                {item.badge > 0 && (
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none ${
                      active ? 'bg-white/20 text-white' : 'bg-sky-500/25 text-sky-200'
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

          <div className="rounded-2xl glass-card p-4 space-y-3">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-xl bg-sky-500/20 border border-sky-400/30 flex items-center justify-center shrink-0">
                <Building2 className="w-4 h-4 text-sky-300" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  Workspace
                </p>
                <p
                  className="text-sm font-semibold text-white leading-snug break-words mt-0.5"
                  title={org?.name || 'Engineering Team'}
                >
                  {org?.name || 'Engineering Team'}
                </p>
              </div>
            </div>
            {org?.org_code && (
              <button
                type="button"
                onClick={copyOrgCode}
                title="Copy workspace code"
                className="group w-full flex items-center justify-between rounded-xl glass-subcard hover:border-sky-400/50 px-3 py-2 text-xs transition"
              >
                <span className="text-slate-400">
                  Code:{' '}
                  <strong className="font-mono font-semibold tracking-wide text-sky-300">
                    {org.org_code}
                  </strong>
                </span>
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-400 group-hover:text-sky-300 transition">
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

          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
              Active Project
            </label>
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
                <option value="">No active projects</option>
              )}
            </select>
          </div>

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
                  className={`relative w-full flex items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-medium transition ${
                    active
                      ? 'bg-white/10 text-white border border-sky-400/40 shadow-[inset_0_1px_0_rgba(255,255,255,0.16)]'
                      : 'text-slate-300/80 hover:bg-white/[0.06] hover:text-white disabled:opacity-40 disabled:cursor-not-allowed'
                  }`}
                >
                  {active && (
                    <span className="absolute left-0 top-2 bottom-2 w-1 rounded-r-full bg-gradient-to-b from-sky-400 to-cyan-300" />
                  )}
                  <span className="flex items-center gap-2.5">
                    <Icon className={`w-4 h-4 ${active ? 'text-sky-300' : ''}`} />
                    {item.label}
                  </span>
                  {item.badge > 0 && (
                    <span className="rounded-full bg-sky-500/20 px-2 py-0.5 text-[11px] font-bold text-sky-300">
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
        <header className="flex flex-wrap items-center justify-between gap-3 sm:gap-4 mb-5 sm:mb-6">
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
                Welcome back, {user?.full_name}
              </h1>
              <p className="text-xs sm:text-sm text-slate-400 mt-0.5 truncate">
                {activeProject
                  ? `${activeProject.name} · Target Deadline: ${formatDate(activeProject.target_deadline)}`
                  : 'Developer Execution Workspace'}
              </p>
            </div>
          </div>
        </header>

        {loading ? (
          <DashboardSkeleton cards={4} />
        ) : !activeProject ? (
          <EmptyStateCard
            icon={Code2}
            title="Waiting for Project Assignment"
            description={`Your organization (${org?.name || ''}) has no projects yet. Share your email (${user?.email}) or workspace code (${org?.org_code}) with your Project Manager to get started.`}
          />
        ) : (
          <>
            {/* TAB 1: MY OVERVIEW */}
            {tab === 'overview' && overview?.kpis && (
              <div className="space-y-5 sm:space-y-6 sf-fade-in">
                <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-5">
                  <div className="glass-card p-3.5 sm:p-5 bg-gradient-to-br from-sky-500/20 via-transparent to-transparent border-sky-400/30">
                    <p className="text-[10px] sm:text-xs font-semibold uppercase tracking-wider text-sky-300">My Assigned Tasks</p>
                    <p className="text-xl sm:text-3xl font-extrabold text-white mt-1.5 sm:mt-2 tabular-nums">{overview.kpis.assigned_count}</p>
                    <p className="text-[11px] sm:text-xs text-slate-300/80 mt-1 tabular-nums">
                      {overview.kpis.unassigned_count} unassigned task(s) available to claim
                    </p>
                  </div>

                  <div className="glass-card p-3.5 sm:p-5 bg-gradient-to-br from-indigo-500/20 via-transparent to-transparent border-indigo-400/30">
                    <p className="text-[10px] sm:text-xs font-semibold uppercase tracking-wider text-indigo-300">
                      My In-Progress (hrs)
                    </p>
                    <p className="text-xl sm:text-3xl font-extrabold text-white mt-1.5 sm:mt-2 tabular-nums">
                      {formatHours(overview.kpis.in_progress_hours)}
                    </p>
                    <p className="text-[11px] sm:text-xs text-slate-300/80 mt-1">Remaining active coding effort</p>
                  </div>

                  <div className="glass-card p-3.5 sm:p-5 bg-gradient-to-br from-emerald-500/20 via-transparent to-transparent border-emerald-400/30">
                    <p className="text-[10px] sm:text-xs font-semibold uppercase tracking-wider text-emerald-300">
                      Completed This Sprint
                    </p>
                    <p className="text-xl sm:text-3xl font-extrabold text-white mt-1.5 sm:mt-2 tabular-nums">
                      {formatHours(overview.kpis.completed_hours)}
                    </p>
                    <p className="text-[11px] sm:text-xs text-slate-300/80 mt-1">Shipped baseline effort</p>
                  </div>

                  <div className="glass-card p-3.5 sm:p-5 bg-gradient-to-br from-rose-500/20 via-transparent to-transparent border-rose-400/30">
                    <p className="text-[10px] sm:text-xs font-semibold uppercase tracking-wider text-rose-300">
                      High-Priority / Urgent
                    </p>
                    <p className="text-xl sm:text-3xl font-extrabold text-white mt-1.5 sm:mt-2 tabular-nums">{overview.kpis.urgent_count}</p>
                    <p className="text-[11px] sm:text-xs text-slate-300/80 mt-1">Open High priority items</p>
                  </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6">
                  <div className="lg:col-span-6 sf-card p-4 sm:p-5 min-w-0">
                    <h3 className="text-sm font-bold text-white mb-4">My Sprint Effort Breakdown (hrs)</h3>
                    <div className="h-56 sm:h-64 min-w-0">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={overview.chart || []} margin={{ top: 4, right: 6, left: -16, bottom: 0 }}>
                          <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.08)" />
                          <XAxis dataKey="name" stroke="#94A3B8" fontSize={11} />
                          <YAxis stroke="#94A3B8" fontSize={11} />
                          <Tooltip contentStyle={GLASS_TOOLTIP_STYLE} />
                          <Bar dataKey="hours" name="Effort (hrs)" fill="#38BDF8" radius={[8, 8, 0, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </div>

                  <div className="lg:col-span-6 sf-card p-4 sm:p-5 space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-bold text-white">Priority Queue (Next 3 Tasks)</h3>
                      <button type="button" onClick={() => setTab('board')} className="text-xs text-sky-400 hover:underline">
                        Open Full Board &rarr;
                      </button>
                    </div>

                    {overview.priority_queue?.length === 0 ? (
                      <p className="text-sm text-slate-400 py-8 text-center">
                        No open tasks assigned to you right now. Check All Team Tasks to claim work.
                      </p>
                    ) : (
                      overview.priority_queue.map((t) => (
                        <div
                          key={t.id}
                          className="rounded-xl glass-subcard p-4 flex flex-wrap items-center justify-between gap-3"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2">
                              <span className="text-[11px] font-semibold text-sky-300">{t.role_tag}</span>
                              <span className="text-[11px] font-semibold text-rose-300">{t.priority}</span>
                              <span className="text-[11px] text-slate-400">{formatHours(t.estimated_hours)}</span>
                            </div>
                            <p className="text-sm font-semibold text-white mt-1 truncate">{t.title}</p>
                          </div>
                          {t.status === 'TODO' ? (
                            <button
                              type="button"
                              onClick={() => patchDevTask(t.id, { status: 'IN_PROGRESS' }, `Started "${t.title}"`)}
                              className="inline-flex items-center gap-1.5 rounded-xl bg-sky-500/20 border border-sky-400/40 px-3 py-1.5 text-xs font-semibold text-sky-200 hover:bg-sky-500/30"
                            >
                              <Play className="w-3.5 h-3.5" /> Start Task
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => openTaskDetail(t)}
                              className="sf-btn-secondary py-1.5 px-3 text-xs"
                            >
                              Update ({t.completion_pct}%)
                            </button>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* TAB 2: SPRINT BOARD */}
            {tab === 'board' && (
              <div className="space-y-4 sm:space-y-5">
                <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-2.5 sm:gap-3">
                  <div className="flex w-full sm:w-auto sm:inline-flex p-1 rounded-xl glass-subcard">
                    <button
                      type="button"
                      onClick={() => setOnlyMine(true)}
                      className={`flex-1 sm:flex-none px-3.5 py-1.5 rounded-lg text-xs font-semibold transition ${
                        onlyMine ? 'bg-sky-500/25 text-sky-200 border border-sky-400/40' : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      Assigned to Me
                    </button>
                    <button
                      type="button"
                      onClick={() => setOnlyMine(false)}
                      className={`flex-1 sm:flex-none px-3.5 py-1.5 rounded-lg text-xs font-semibold transition ${
                        !onlyMine ? 'bg-sky-500/25 text-sky-200 border border-sky-400/40' : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      All Team Tasks
                    </button>
                  </div>

                  <div className="grid grid-cols-2 sm:flex items-center gap-2 w-full sm:w-auto">
                    <select value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)} className="sf-input w-full sm:w-auto py-2 text-xs">
                      <option value="ALL">All Roles</option>
                      {['Frontend', 'Backend', 'Database', 'QA', 'DevOps', 'Mobile', 'Full-Stack'].map((r) => (
                        <option key={r} value={r}>{r}</option>
                      ))}
                    </select>
                    <select value={priorityFilter} onChange={(e) => setPriorityFilter(e.target.value)} className="sf-input w-full sm:w-auto py-2 text-xs">
                      <option value="ALL">All Priorities</option>
                      <option value="High">High</option>
                      <option value="Medium">Medium</option>
                      <option value="Low">Low</option>
                    </select>
                  </div>
                </div>

                {/* Mobile Kanban Column Switcher (< lg) */}
                <div className="lg:hidden flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                  {[
                    { key: 'ALL', label: `All (${visibleTasks.length})` },
                    ...COLUMNS.map((c) => ({
                      key: c.key,
                      label: `${c.label} (${visibleTasks.filter((t) => t.status === c.key).length})`,
                    })),
                  ].map((pill) => (
                    <button
                      key={pill.key}
                      type="button"
                      onClick={() => setKanbanColFilter(pill.key)}
                      className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                        kanbanColFilter === pill.key
                          ? 'bg-sky-500/30 border border-sky-400/60 text-white'
                          : 'glass-subcard text-slate-300 hover:text-white'
                      }`}
                    >
                      {pill.label}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 sm:gap-5">
                  {COLUMNS.map((col) => {
                    const colTasks = visibleTasks.filter((t) => t.status === col.key)
                    const hideOnMobile = kanbanColFilter !== 'ALL' && kanbanColFilter !== col.key
                    return (
                      <div key={col.key} className={`glass-card p-3.5 sm:p-4 space-y-3 ${hideOnMobile ? 'hidden lg:block' : ''}`}>
                        <div className="flex items-center justify-between pb-2 border-b border-white/10">
                          <div className="flex items-center gap-2">
                            <span className={`w-2.5 h-2.5 rounded-full ${col.dot}`} />
                            <h3 className="text-sm font-bold text-white">{col.label}</h3>
                          </div>
                          <span className="rounded-full glass-subcard px-2.5 py-0.5 text-xs font-semibold text-slate-200 tabular-nums">
                            {colTasks.length}
                          </span>
                        </div>

                        {colTasks.length === 0 ? (
                          <p className="text-xs text-slate-400 text-center py-6">No tasks</p>
                        ) : (
                          colTasks.map((t) => {
                            const isMine = t.assigned_dev_id === user?.id
                            return (
                              <div
                                key={t.id}
                                className={`rounded-2xl p-4 space-y-3 transition ${
                                  t.locked
                                    ? 'glass-scope-alert'
                                    : 'glass-subcard hover:border-sky-400/45'
                                }`}
                              >
                                <div className="flex items-start justify-between gap-2">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span className="rounded-md bg-sky-500/15 border border-sky-500/30 px-2 py-0.5 text-[11px] font-semibold text-sky-300">
                                      {t.role_tag}
                                    </span>
                                    <span className="rounded-md bg-slate-500/15 px-2 py-0.5 text-[11px] font-semibold text-slate-300">
                                      {t.priority}
                                    </span>
                                    {t.locked && (
                                      <span className="inline-flex items-center gap-1 rounded-md bg-amber-500/20 border border-amber-500/50 px-2 py-0.5 text-[10px] font-bold text-amber-300">
                                        <Lock className="w-3 h-3" /> Pending Scope Approval
                                      </span>
                                    )}
                                  </div>
                                  <span className="text-xs font-bold text-slate-200">{formatHours(t.estimated_hours)}</span>
                                </div>

                                <div onClick={() => openTaskDetail(t)} className="cursor-pointer">
                                  <p className="text-sm font-semibold text-white hover:text-sky-300 transition">{t.title}</p>
                                  {t.description && (
                                    <p className="text-xs text-slate-400 mt-1 line-clamp-2">{t.description}</p>
                                  )}
                                </div>

                                <div className="space-y-1">
                                  <div className="flex justify-between text-[11px] text-slate-400">
                                    <span>{t.assignee_name || 'Unassigned'}</span>
                                    <span>{t.completion_pct}%</span>
                                  </div>
                                  <div className="h-1.5 rounded-full bg-[#10122A] overflow-hidden">
                                    <div
                                      className="h-full bg-gradient-to-r from-sky-400 to-emerald-400"
                                      style={{ width: `${t.completion_pct}%` }}
                                    />
                                  </div>
                                </div>

                                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#262952]/70">
                                  <button
                                    type="button"
                                    onClick={() => openTaskDetail(t)}
                                    className="text-xs text-slate-300 hover:text-white underline"
                                  >
                                    Specs &amp; Notes
                                  </button>

                                  {t.locked ? (
                                    <span className="text-[11px] text-amber-300">Locked until client approves</span>
                                  ) : t.assigned_dev_id === null ? (
                                    <button
                                      type="button"
                                      onClick={() => patchDevTask(t.id, { claim: true }, `Claimed "${t.title}"`)}
                                      className="rounded-lg bg-sky-500/20 border border-sky-400/40 px-2.5 py-1 text-xs font-semibold text-sky-200 hover:bg-sky-500/30"
                                    >
                                      Claim Task
                                    </button>
                                  ) : isMine ? (
                                    <div className="flex items-center gap-1.5">
                                      {t.status === 'TODO' && (
                                        <button
                                          type="button"
                                          onClick={() => patchDevTask(t.id, { status: 'IN_PROGRESS' }, 'Moved to In Progress')}
                                          className="rounded-lg bg-sky-500/20 border border-sky-400/40 px-2.5 py-1 text-xs font-semibold text-sky-200"
                                        >
                                          Start
                                        </button>
                                      )}
                                      {t.status !== 'DONE' && (
                                        <button
                                          type="button"
                                          onClick={() => patchDevTask(t.id, { status: 'DONE', completion_pct: 100 }, 'Marked Done!')}
                                          className="rounded-lg bg-emerald-500/20 border border-emerald-400/40 px-2.5 py-1 text-xs font-semibold text-emerald-200"
                                        >
                                          Mark Done
                                        </button>
                                      )}
                                      {t.status === 'DONE' && (
                                        <button
                                          type="button"
                                          onClick={() => patchDevTask(t.id, { status: 'IN_PROGRESS', completion_pct: 75 }, 'Reopened task')}
                                          className="rounded-lg bg-slate-500/20 border border-slate-500/40 px-2.5 py-1 text-xs font-semibold text-slate-300"
                                        >
                                          Reopen
                                        </button>
                                      )}
                                    </div>
                                  ) : (
                                    <span className="text-[11px] text-slate-500">Assigned to {t.assignee_name}</span>
                                  )}
                                </div>
                              </div>
                            )
                          })
                        )}
                      </div>
                    )
                  })}
                </div>
              </div>
            )}

            {/* TAB 3: SCOPE & SPECS (READ-ONLY) */}
            {tab === 'scope' && scopeData && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6">
                <div className="lg:col-span-7 sf-card p-4 sm:p-6 space-y-4 sm:space-y-5">
                  <div>
                    <h2 className="text-lg font-bold text-white">Agreed Contract Baseline Scope</h2>
                    <p className="text-xs text-slate-400 mt-1">
                      Read-only contract reference. Flag any client request outside this baseline to your PM.
                    </p>
                  </div>
                  <p className="text-sm text-slate-200 leading-relaxed rounded-xl glass-subcard p-4">
                    {scopeData.project.baseline_scope_summary}
                  </p>
                  <div className="rounded-xl glass-scope-alert p-4">
                    <p className="text-xs font-bold uppercase tracking-wider text-amber-300 mb-1.5">
                      Explicit Contract Exclusions (Out of Scope)
                    </p>
                    <p className="text-sm text-amber-100">
                      {scopeData.project.explicit_exclusions || 'No explicit exclusions listed.'}
                    </p>
                  </div>
                </div>

                <div className="lg:col-span-5 sf-card p-4 sm:p-6">
                  <h3 className="text-base font-bold text-white mb-4">Baseline Checklist Items</h3>
                  <ul className="space-y-2.5">
                    {scopeData.scope_items.map((item) => (
                      <li
                        key={item.id}
                        className="flex items-center gap-3 rounded-xl glass-subcard px-3.5 py-2.5 text-sm"
                      >
                        <CheckCircle2
                          className={`w-4 h-4 shrink-0 ${item.is_completed ? 'text-emerald-400' : 'text-slate-500'}`}
                        />
                        <span className={item.is_completed ? 'text-slate-400 line-through' : 'text-slate-200'}>
                          {item.feature_name}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            )}

            {/* TAB 4: STANDUP DIGEST & UPDATE */}
            {tab === 'standup' && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6">
                <div className="lg:col-span-5 sf-card p-4 sm:p-6">
                  <h2 className="text-lg font-bold text-white mb-1">Submit Daily Standup Update</h2>
                  <p className="text-xs text-slate-400 mb-4">
                    Logs directly into the project activity feed and next AI standup digest.
                  </p>
                  <form onSubmit={handleStandupSubmit} className="space-y-4">
                    <div>
                      <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                        Progress &amp; Plan Today *
                      </label>
                      <textarea
                        rows={4}
                        required
                        minLength={3}
                        value={standupForm.note}
                        onChange={(e) => setStandupForm({ ...standupForm, note: e.target.value })}
                        placeholder="Completed catalog pagination API; starting PayHere webhook integration today."
                        className="sf-input"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                        Blockers (Optional)
                      </label>
                      <input
                        type="text"
                        value={standupForm.blockers}
                        onChange={(e) => setStandupForm({ ...standupForm, blockers: e.target.value })}
                        placeholder="e.g. Waiting for PayHere sandbox credentials"
                        className="sf-input"
                      />
                    </div>
                    <button type="submit" disabled={postingStandup} className="sf-btn-primary w-full">
                      <Send className="w-4 h-4" />
                      {postingStandup ? 'Submitting...' : 'Post Standup Update'}
                    </button>
                  </form>
                </div>

                <div className="lg:col-span-7 sf-card p-4 sm:p-6 space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="text-lg font-bold text-white">Team Daily Standup Digest</h2>
                    {digest && <StatusBadge status="ON_TRACK" />}
                  </div>
                  {digest ? (
                    <div className="space-y-4">
                      <p className="text-sm text-slate-200 rounded-xl glass-subcard p-3.5">
                        {digest.summary}
                      </p>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
                        <div className="rounded-xl glass-subcard p-4">
                          <h4 className="text-xs font-bold uppercase text-emerald-300 mb-2">Highlights</h4>
                          <ul className="space-y-1.5 text-slate-300 text-xs">
                            {digest.highlights.map((h, i) => <li key={i}>• {h}</li>)}
                          </ul>
                        </div>
                        <div className="rounded-xl glass-scope-alert p-4">
                          <h4 className="text-xs font-bold uppercase text-amber-300 mb-2">Blockers / Watchlist</h4>
                          <ul className="space-y-1.5 text-slate-300 text-xs">
                            {digest.blockers.map((b, i) => <li key={i}>• {b}</li>)}
                          </ul>
                        </div>
                      </div>
                      {digest.team_updates?.length > 0 && (
                        <div className="space-y-2 pt-2">
                          <h4 className="text-xs font-bold uppercase text-slate-400">Recent Standup Notes</h4>
                          {digest.team_updates.map((u) => (
                            <div key={u.id} className="rounded-xl glass-subcard p-3 text-xs">
                              <div className="flex justify-between text-slate-400 mb-1">
                                <span className="font-semibold text-sky-300">{u.full_name}</span>
                                <span>{formatDateTime(u.created_at)}</span>
                              </div>
                              <p className="text-slate-200 whitespace-pre-line">{u.raw_notes}</p>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  ) : (
                    <p className="text-sm text-slate-400">Loading digest...</p>
                  )}
                </div>
              </div>
            )}
          </>
        )}
      </main>

      {/* Task Detail Modal */}
      <Modal
        open={Boolean(detailTask)}
        onClose={() => setDetailTask(null)}
        title={detailTask?.title || 'Task Details'}
        subtitle={detailTask ? `${detailTask.role_tag} · ${formatHours(detailTask.estimated_hours)} · ${detailTask.priority} Priority` : ''}
      >
        {detailTask && (
          <div className="space-y-4">
            {detailTask.locked && (
              <div className="flex items-start gap-2.5 rounded-xl bg-amber-500/15 border border-amber-500/50 p-4 text-sm text-amber-200">
                <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold text-amber-300">Pending Scope Approval</p>
                  <p className="text-xs mt-0.5">
                    This task violates baseline clause &ldquo;{detailTask.violated_clause}&rdquo; and is locked until
                    approved by the client so engineering hours are protected.
                  </p>
                </div>
              </div>
            )}

            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1">
                Technical Acceptance Criteria
              </p>
              <p className="text-sm text-slate-200 rounded-xl glass-subcard p-3.5">
                {detailTask.description || 'No acceptance criteria provided.'}
              </p>
            </div>

            {!detailTask.locked && detailTask.assigned_dev_id === user?.id && (
              <>
                <div>
                  <div className="flex justify-between text-xs font-semibold text-slate-300 mb-1.5">
                    <span>Completion Percentage</span>
                    <span className="text-sky-300">{pctDraft}%</span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="100"
                    step="5"
                    value={pctDraft}
                    onChange={(e) => setPctDraft(Number(e.target.value))}
                    className="w-full accent-sky-400"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                    Technical Implementation Notes
                  </label>
                  <textarea
                    rows={3}
                    value={devNotesDraft}
                    onChange={(e) => setDevNotesDraft(e.target.value)}
                    placeholder="PR links, API notes, edge cases..."
                    className="sf-input"
                  />
                </div>

                <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-2">
                  <button type="button" onClick={() => setDetailTask(null)} className="sf-btn-secondary w-full sm:w-auto">
                    Close
                  </button>
                  <button
                    type="button"
                    disabled={savingTask}
                    onClick={() =>
                      patchDevTask(
                        detailTask.id,
                        { completion_pct: pctDraft, dev_notes: devNotesDraft },
                        'Task progress & notes saved.'
                      )
                    }
                    className="sf-btn-primary w-full sm:w-auto"
                  >
                    {savingTask ? 'Saving...' : 'Save Progress & Notes'}
                  </button>
                </div>
              </>
            )}
          </div>
        )}
      </Modal>

      <Toast toast={toast} onDismiss={() => setToast(null)} />
    </div>
  )
}
