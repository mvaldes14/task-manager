import { useMemo, useState, useCallback, useRef, useEffect } from 'react'
import { useApp } from '../../context/AppContext'
import { useTasks } from '../../hooks/useTasks'
import { usePullToRefresh } from '../../hooks/usePullToRefresh'
import { useCollapsedGroups } from '../../hooks/useCollapsedGroups'
import { isOverdue, isToday, formatDate } from '../../utils'
import { TaskList } from '../tasks/TaskList'
import { getGroupKeys } from '../tasks/grouping'
import { KanbanBoard } from '../tasks/KanbanBoard'
import { CalendarView } from '../calendar/CalendarView'
import { DashboardView } from '../dashboard/DashboardView'
import { LayoutList, Columns, Table2, Search, X, Inbox, Sun, Layers, CalendarDays, CalendarClock, AlertCircle, SlidersHorizontal, Eye, EyeOff, ListFilter, ChevronsUp, ChevronsDown } from 'lucide-react'
import { ProjectIcon } from '../shared/ProjectIcon'
import { Select } from '../ui'
import { PriorityTodayView } from '../tasks/PriorityTodayView'
import { UpcomingView } from '../tasks/UpcomingView'

const isOverdueDate = (d) => !!d && d < new Date().toISOString().slice(0, 10)

function ViewHeader({ title, icon: Icon, filter }) {
  const { state, dispatch } = useApp()

  const project = state.view.startsWith('project:')
    ? state.projects.find(p => p.id === state.view.replace('project:', ''))
    : null

  // Rolls up subproject tasks, matching the scope the project view already uses
  // for its task list, so the fraction here always agrees with the list below.
  const progress = useMemo(() => {
    if (!project) return null
    const scope = new Set([
      project.id,
      ...state.projects.filter(p => p.parent_id === project.id).map(p => p.id),
    ])
    const scoped = state.tasks.filter(t => scope.has(t.project_id))
    if (scoped.length === 0) return null
    const done = scoped.filter(t => t.status === 'done').length
    return { done, total: scoped.length, pct: Math.round((done / scoped.length) * 100) }
  }, [project, state.tasks, state.projects])

  const metadata = project && (progress || project.due_date || project.description) && (
    <>
      {progress && (
        <div className="flex items-center gap-2.5 shrink-0">
          <div className="w-24 md:w-20 h-1.5 rounded-full bg-td-surface dark:bg-tn-surface overflow-hidden shrink-0">
            <div className="h-full rounded-full transition-all"
              style={{ width: `${progress.pct}%`, background: project.color }} />
          </div>
          <span className="text-xs font-medium text-td-fg/80 dark:text-tn-fg/80 tabular-nums">
            {progress.done}/{progress.total}
          </span>
        </div>
      )}
      {project.due_date && (
        <span className={`text-xs font-medium flex items-center gap-1 shrink-0
          ${isOverdueDate(project.due_date)
            ? 'text-td-red dark:text-tn-red'
            : 'text-td-muted dark:text-tn-muted'}`}>
          <CalendarClock size={13} />
          {formatDate(project.due_date)}
        </span>
      )}
      {project.description && (
        <p className="flex-1 md:w-0 min-w-0 truncate text-xs text-td-muted/90 dark:text-tn-muted/90">
          {project.description}
        </p>
      )}
    </>
  )

  return (
    <div className="border-b border-td-border/50 dark:border-tn-border/50 shrink-0">
      <div className="flex items-center justify-between px-4 py-3.5 gap-2">
      <div className="flex-1 md:flex-initial flex items-center gap-2.5 min-w-0">
        {project ? (
          <span className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0"
            style={{ background: project.color + '25' }}>
            <ProjectIcon icon={project.icon} size={18} />
          </span>
        ) : Icon && (
          <span className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0 bg-td-surface dark:bg-tn-surface text-td-muted dark:text-tn-muted">
            <Icon size={18} />
          </span>
        )}
        <div className="flex-1 md:flex-initial min-w-0 md:max-w-[200px] lg:max-w-[280px]">
          <h1 className="text-td-fg dark:text-tn-fg font-semibold text-lg truncate">
            {project ? project.name : title}
          </h1>
        </div>
      </div>

      {metadata && (
        // Reserve the fixed segments before allocating space to the title and description.
        <div className="hidden md:flex items-center gap-4 flex-1 basis-auto shrink-0 min-w-0">
          {metadata}
        </div>
      )}

      <div className="flex items-center gap-1 shrink-0">
        <button
          onClick={() => dispatch({ type: 'SET_SEARCH_OPEN', payload: true })}
          className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg
            text-td-muted dark:text-tn-muted hover:text-td-fg dark:hover:text-tn-fg
            hover:bg-td-surface dark:hover:bg-tn-surface active:bg-td-surface dark:active:bg-tn-surface
            transition-colors"
          title="Search tasks (/)"
        >
          <Search size={16} />
        </button>

        {filter && (
          <button
            onClick={filter.onOpen}
            className={`md:hidden relative min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg
              transition-colors
              ${filter.active
                ? 'text-td-blue dark:text-tn-blue bg-td-blue/10 dark:bg-tn-blue/10'
                : 'text-td-muted dark:text-tn-muted hover:text-td-fg dark:hover:text-tn-fg hover:bg-td-surface dark:hover:bg-tn-surface active:bg-td-surface dark:active:bg-tn-surface'}`}
            title="Filters"
            aria-label="Filters"
          >
            <SlidersHorizontal size={16} />
            {filter.active && (
              <span className="absolute top-2.5 right-2.5 w-1.5 h-1.5 rounded-full bg-td-blue dark:bg-tn-blue" />
            )}
          </button>
        )}

        {state.view === 'calendar' && (
          <div className="flex items-center gap-0.5 bg-td-surface dark:bg-tn-surface rounded-lg p-0.5">
            {['month', 'week', 'day'].map(v => (
              <button
                key={v}
                onClick={() => dispatch({ type: 'SET_CAL_VIEW', payload: v })}
                className={`min-h-[40px] px-2 flex items-center rounded-md text-[11px] font-medium transition-colors capitalize
                  ${state.calView === v
                    ? 'bg-td-bg2 dark:bg-tn-bg2 text-td-fg dark:text-tn-fg shadow-sm'
                    : 'text-td-muted dark:text-tn-muted hover:text-td-fg dark:hover:text-tn-fg active:text-td-fg dark:active:text-tn-fg'}`}
              >
                {v.charAt(0).toUpperCase() + v.slice(1)}
              </button>
            ))}
          </div>
        )}
        {state.view === 'upcoming' && (
          <div className="flex items-center gap-0.5 bg-td-surface dark:bg-tn-surface rounded-lg p-0.5">
            {['7', '14'].map(v => (
              <button
                key={v}
                onClick={() => dispatch({ type: 'SET_UPCOMING_RANGE', payload: v })}
                className={`min-h-[40px] px-2 flex items-center rounded-md text-[11px] font-medium transition-colors
                  ${state.upcomingRange === v
                    ? 'bg-td-bg2 dark:bg-tn-bg2 text-td-fg dark:text-tn-fg shadow-sm'
                    : 'text-td-muted dark:text-tn-muted hover:text-td-fg dark:hover:text-tn-fg active:text-td-fg dark:active:text-tn-fg'}`}
              >
                {v}d
              </button>
            ))}
          </div>
        )}
        {state.view !== 'calendar' && (
          <div className={`${['all', 'inbox'].includes(state.view) ? 'hidden md:flex' : 'flex'} items-center gap-0.5 bg-td-surface dark:bg-tn-surface rounded-lg p-0.5`}>
            <button
              onClick={() => dispatch({ type: 'SET_VIEW_MODE', payload: 'list' })}
              className={`min-h-[40px] min-w-[40px] flex items-center justify-center rounded-md transition-colors
                ${state.viewMode === 'list'
                  ? 'bg-td-bg2 dark:bg-tn-bg2 text-td-fg dark:text-tn-fg shadow-sm'
                  : 'text-td-muted dark:text-tn-muted hover:text-td-fg dark:hover:text-tn-fg active:text-td-fg dark:active:text-tn-fg'}`}
            >
              <LayoutList size={15} />
            </button>
            <button
              onClick={() => dispatch({ type: 'SET_VIEW_MODE', payload: 'board' })}
              className={`min-h-[40px] min-w-[40px] flex items-center justify-center rounded-md transition-colors
                ${state.viewMode === 'board'
                  ? 'bg-td-bg2 dark:bg-tn-bg2 text-td-fg dark:text-tn-fg shadow-sm'
                  : 'text-td-muted dark:text-tn-muted hover:text-td-fg dark:hover:text-tn-fg active:text-td-fg dark:active:text-tn-fg'}`}
            >
              <Columns size={15} />
            </button>
            {/* Table is desktop-only — a table at phone widths means horizontal
                scroll, which conflicts with SwipeableRow gestures elsewhere. */}
            <button
              onClick={() => dispatch({ type: 'SET_VIEW_MODE', payload: 'table' })}
              title="Table view (b)"
              className={`hidden md:flex min-h-[40px] min-w-[40px] items-center justify-center rounded-md transition-colors
                ${state.viewMode === 'table'
                  ? 'bg-td-bg2 dark:bg-tn-bg2 text-td-fg dark:text-tn-fg shadow-sm'
                  : 'text-td-muted dark:text-tn-muted hover:text-td-fg dark:hover:text-tn-fg active:text-td-fg dark:active:text-tn-fg'}`}
            >
              <Table2 size={15} />
            </button>
          </div>
        )}
      </div>
      </div>
      {metadata && (
        <div className="md:hidden px-4 py-2 flex items-center gap-4"
          style={{ background: project.color + '0d' }}>
          {metadata}
        </div>
      )}
    </div>
  )
}

function OverdueView({ tasks }) {
  const groups = useMemo(() => {
    const byDate = {}
    tasks.forEach(t => {
      const d = t.due_date || 'unknown'
      if (!byDate[d]) byDate[d] = []
      byDate[d].push(t)
    })
    return Object.entries(byDate).sort(([a], [b]) => a.localeCompare(b))
  }, [tasks])

  if (!tasks.length) {
    return (
      <div className="flex flex-col items-center justify-center py-20 text-td-muted dark:text-tn-muted">
        <span className="text-4xl mb-3">✓</span>
        <p className="text-sm">No overdue tasks</p>
      </div>
    )
  }

  return (
    <div>
      {groups.map(([date, items]) => (
        <section key={date}>
          <div className="flex items-center gap-2 px-4 py-2 sticky top-0 bg-td-bg dark:bg-tn-bg z-10">
            <span className="text-[10px] font-semibold tracking-widest text-td-red dark:text-tn-red uppercase">
              {date === 'unknown' ? 'No date' : new Date(date + 'T00:00:00').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}
            </span>
            <span className="text-[10px] text-td-muted/60 dark:text-tn-muted/60 bg-td-surface dark:bg-tn-surface px-1.5 rounded-full">{items.length}</span>
          </div>
          <div>{items.map(t => <TaskCard key={t.id} task={t} />)}</div>
        </section>
      ))}
    </div>
  )
}

const SORT_OPTIONS = [
  { value: 'status', label: 'Status' },
  { value: 'due_date', label: 'Due Date' },
  { value: 'project', label: 'Project' },
  { value: 'title', label: 'Title' },
  { value: 'created', label: 'Created' },
]

const GROUP_OPTIONS = [
  { value: 'status', label: 'Status' },
  { value: 'tags', label: 'Tags' },
  { value: 'project', label: 'Project' },
  { value: 'none', label: 'None' },
]

function ListToolbar({ showDone, onToggleDone, sortBy, onSortBy, groupBy, onGroupBy, canCollapse, allCollapsed, onToggleCollapseAll, mode = 'full' }) {
  const [organizeOpen, setOrganizeOpen] = useState(false)
  const organizeRef = useRef(null)
  const organizeActive = groupBy !== 'status' || sortBy !== 'status'

  useEffect(() => {
    if (!organizeOpen) return
    const onPointerDown = (event) => {
      if (!organizeRef.current?.contains(event.target)) setOrganizeOpen(false)
    }
    const onKeyDown = (event) => {
      if (event.key === 'Escape') setOrganizeOpen(false)
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [organizeOpen])

  return (
    <div className="flex items-center justify-end gap-3 px-4 py-2 border-b border-td-border/30 dark:border-tn-border/30 bg-td-bg dark:bg-tn-bg flex-wrap">
      {/* Hide/show done */}
      <button
        onClick={onToggleDone}
        className={`flex items-center gap-1.5 text-[11px] px-2.5 min-h-[40px] rounded-lg transition-colors
          ${showDone
            ? 'bg-td-surface dark:bg-tn-surface text-td-fg dark:text-tn-fg'
            : 'text-td-muted dark:text-tn-muted hover:text-td-fg dark:hover:text-tn-fg active:text-td-fg dark:active:text-tn-fg'}`}
      >
        {showDone ? <Eye size={14} /> : <EyeOff size={14} />}
        Completed only
      </button>

      {mode === 'full' && (
        <div ref={organizeRef} className="relative">
          <button
            type="button"
            onClick={() => setOrganizeOpen(open => !open)}
            aria-expanded={organizeOpen}
            aria-haspopup="menu"
            className={`flex items-center gap-1.5 text-[11px] px-2.5 min-h-[40px] rounded-lg border transition-colors
              ${organizeOpen || organizeActive
                ? 'bg-td-surface dark:bg-tn-surface border-td-border dark:border-tn-border text-td-fg dark:text-tn-fg'
                : 'border-transparent text-td-muted dark:text-tn-muted hover:text-td-fg dark:hover:text-tn-fg hover:bg-td-surface dark:hover:bg-tn-surface'}`}
          >
            <ListFilter size={14} />
            Group & sort
            {organizeActive && <span className="w-1.5 h-1.5 rounded-full bg-td-blue dark:bg-tn-blue" />}
          </button>

          {organizeOpen && (
            <div role="menu" className="absolute right-0 top-full z-30 mt-1 w-52 rounded-xl border border-td-border dark:border-tn-border bg-td-bg2 dark:bg-tn-bg2 p-2 shadow-e3">
              <div className="px-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-td-muted dark:text-tn-muted">Group by</div>
              <div className="space-y-0.5">
                {GROUP_OPTIONS.map(option => (
                  <button
                    key={option.value}
                    type="button"
                    role="menuitemradio"
                    aria-checked={groupBy === option.value}
                    onClick={() => onGroupBy(option.value)}
                    className={`w-full rounded-lg px-2 py-1.5 text-left text-[11px] transition-colors
                      ${groupBy === option.value
                        ? 'bg-td-blue/10 dark:bg-tn-blue/10 text-td-blue dark:text-tn-blue'
                        : 'text-td-fg dark:text-tn-fg hover:bg-td-surface dark:hover:bg-tn-surface'}`}
                  >
                    {option.label}
                  </button>
                ))}
              </div>

              <div className="my-2 border-t border-td-border/50 dark:border-tn-border/50" />
              <div className="px-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-td-muted dark:text-tn-muted">Sort by</div>
              <div className="space-y-0.5">
                {SORT_OPTIONS.map(option => (
                  <button
                    key={option.value}
                    type="button"
                    role="menuitemradio"
                    aria-checked={sortBy === option.value}
                    onClick={() => onSortBy(option.value)}
                    className={`w-full rounded-lg px-2 py-1.5 text-left text-[11px] transition-colors
                      ${sortBy === option.value
                        ? 'bg-td-blue/10 dark:bg-tn-blue/10 text-td-blue dark:text-tn-blue'
                        : 'text-td-fg dark:text-tn-fg hover:bg-td-surface dark:hover:bg-tn-surface'}`}
                  >
                    {option.label}
                  </button>
                ))}
              </div>

              {canCollapse && (
                <>
                  <div className="my-2 border-t border-td-border/50 dark:border-tn-border/50" />
                  <button
                    type="button"
                    onClick={onToggleCollapseAll}
                    className="w-full flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-left text-[11px] text-td-muted dark:text-tn-muted hover:bg-td-surface dark:hover:bg-tn-surface hover:text-td-fg dark:hover:text-tn-fg transition-colors"
                  >
                    {allCollapsed ? <ChevronsDown size={14} /> : <ChevronsUp size={14} />}
                    {allCollapsed ? 'Expand all groups' : 'Collapse all groups'}
                  </button>
                </>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  )
}

function FilterSheet({ showDone, onToggleDone, sortBy, onSortBy, groupBy, onGroupBy, canCollapse, allCollapsed, onToggleCollapseAll, onClose, mode = 'full' }) {
  const swipeStart = useRef(null)

  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <>
      {/* Backdrop */}
      <div className="fixed inset-0 z-[96] bg-black/40 animate-fade-in" onClick={onClose} />

      {/* Sheet */}
      <div
        className="fixed inset-x-0 bottom-0 z-[97] animate-slide-up rounded-t-2xl shadow-e3 flex flex-col overflow-hidden
          bg-td-bg2 dark:bg-tn-bg2 border-t border-td-border dark:border-tn-border"
        style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
      >
        {/* Grabber */}
        <div
          onTouchStart={e => { swipeStart.current = e.touches[0].clientY }}
          onTouchEnd={e => {
            const delta = e.changedTouches[0].clientY - (swipeStart.current ?? 0)
            swipeStart.current = null
            if (delta > 80) onClose()
          }}
          className="flex justify-center pt-3 pb-2 shrink-0 cursor-grab active:cursor-grabbing"
        >
          <div className="w-10 h-1 rounded-full bg-td-border dark:bg-tn-border" />
        </div>

        {/* Header */}
        <div className="flex items-center justify-between px-4 pb-3 shrink-0">
          <span className="text-sm font-semibold text-td-fg dark:text-tn-fg">{mode === 'full' ? 'Filters & Sort' : 'Filters'}</span>
          <button
            onClick={onClose}
            className="p-2 -mr-2 text-td-muted dark:text-tn-muted hover:text-td-fg dark:hover:text-tn-fg transition-colors"
          >
            <X size={16} />
          </button>
        </div>

        {/* Controls */}
        <div className="px-4 pb-6 space-y-5">
          {/* Show done */}
          <button
            onClick={onToggleDone}
            className={`w-full flex items-center justify-between px-3 py-3 rounded-xl transition-colors border
              ${showDone
                ? 'bg-td-surface dark:bg-tn-surface border-td-border dark:border-tn-border text-td-fg dark:text-tn-fg'
                : 'border-td-border/40 dark:border-tn-border/40 bg-transparent text-td-muted dark:text-tn-muted'}`}
          >
            <span className="text-sm">Completed only</span>
            <span className={`w-4 h-4 rounded border-2 flex items-center justify-center shrink-0 transition-colors
              ${showDone ? 'bg-td-green dark:bg-tn-green border-td-green dark:border-tn-green' : 'border-td-muted/50 dark:border-tn-muted/50'}`}>
              {showDone && <span className="text-[8px] text-white font-bold">✓</span>}
            </span>
          </button>

          {mode === 'full' && (
            <>
              {/* Group by */}
              <div className="space-y-2">
                <label className="text-xs font-bold text-td-muted dark:text-tn-muted block">Group by</label>
                <div className="flex gap-2">
                  {GROUP_OPTIONS.map(o => (
                    <button
                      key={o.value}
                      onClick={() => onGroupBy(o.value)}
                      className={`flex-1 py-2 px-3 text-xs font-medium rounded-lg transition-colors border
                        ${groupBy === o.value
                          ? 'bg-td-blue/10 dark:bg-tn-blue/10 text-td-blue dark:text-tn-blue border-td-blue/30 dark:border-tn-blue/30'
                          : 'bg-td-surface dark:bg-tn-surface text-td-muted dark:text-tn-muted border-td-border/50 dark:border-tn-border/50'}`}
                    >
                      {o.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Sort by */}
              <div className="space-y-2">
                <label className="text-xs font-bold text-td-muted dark:text-tn-muted block">Sort by</label>
                <div className="flex flex-wrap gap-2">
                  {SORT_OPTIONS.map(o => (
                    <button
                      key={o.value}
                      onClick={() => onSortBy(o.value)}
                      className={`py-2 px-3 text-xs font-medium rounded-lg transition-colors border
                        ${sortBy === o.value
                          ? 'bg-td-blue/10 dark:bg-tn-blue/10 text-td-blue dark:text-tn-blue border-td-blue/30 dark:border-tn-blue/30'
                          : 'bg-td-surface dark:bg-tn-surface text-td-muted dark:text-tn-muted border-td-border/50 dark:border-tn-border/50'}`}
                    >
                      {o.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Collapse / expand all groups */}
              {canCollapse && (
                <button
                  onClick={onToggleCollapseAll}
                  className="w-full flex items-center justify-between px-3 py-3 rounded-xl transition-colors border
                    border-td-border/40 dark:border-tn-border/40 bg-transparent text-td-fg dark:text-tn-fg"
                >
                  <span className="text-sm">{allCollapsed ? 'Expand all groups' : 'Collapse all groups'}</span>
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </>
  )
}

function sortTasks(tasks, sortBy, projects) {
  const sorted = [...tasks]
  switch (sortBy) {
    case 'due_date':
      return sorted.sort((a, b) => {
        if (!a.due_date && !b.due_date) return 0
        if (!a.due_date) return 1
        if (!b.due_date) return -1
        return a.due_date.localeCompare(b.due_date)
      })
    case 'project': {
      const name = id => projects.find(p => p.id === id)?.name || 'zzz'
      return sorted.sort((a, b) => name(a.project_id).localeCompare(name(b.project_id)))
    }
    case 'title':
      return sorted.sort((a, b) => a.title.localeCompare(b.title))
    case 'created':
      return sorted.sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
    default: // status — preserve natural grouping
      return sorted
  }
}

import { TaskCard } from '../tasks/TaskCard'
import { TaskListSkeleton } from '../tasks/TaskList'
import { KanbanSkeleton } from '../tasks/KanbanBoard'
import { TaskTable, TaskTableSkeleton } from '../tasks/TaskTable'
import { BulkActionBar } from '../tasks/BulkActionBar'

export function MainContent() {
  const { state } = useApp()
  const { loadAll } = useTasks()
  const { view, tasks, projects, viewMode } = state
  const [showDone, setShowDone] = useState(() => {
    // 'td-show-done' was written under the old "show all completed" meaning (now inverted).
    // Use a new key so stale values don't flip the filter; clean up the old key on load.
    localStorage.removeItem('td-show-done')
    const saved = localStorage.getItem('td-filter-completed-only')
    return saved === null ? false : saved === 'true'
  })
  const [sortBy, setSortBy] = useState(() => localStorage.getItem('td-sort-by') || 'status')
  const [groupBy, setGroupBy] = useState(() => localStorage.getItem('td-group-by') || 'status')
  const [filterSheetOpen, setFilterSheetOpen] = useState(false)
  const { isCollapsed, toggle, collapseAll, expandAll } = useCollapsedGroups()

  // ── Multi-select ──────────────────────────────────────────────────────────
  const [selectedIds, setSelectedIds] = useState(() => new Set())
  const [tableSelectionMode, setTableSelectionMode] = useState(false)
  const selectionActive = selectedIds.size > 0
  // Only list and table support selection. (A future "Deleted only" view will
  // disable it too — that view has its own per-row restore/purge.)
  const selectionEnabled = viewMode === 'list' || viewMode === 'table'

  const toggleSelect = useCallback((id) => {
    setSelectedIds(prev => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }, [])
  const selectMany = useCallback((ids) => {
    setSelectedIds(prev => { const next = new Set(prev); ids.forEach(i => next.add(i)); return next })
  }, [])
  const deselectMany = useCallback((ids) => {
    setSelectedIds(prev => { const next = new Set(prev); ids.forEach(i => next.delete(i)); return next })
  }, [])
  const startTableSelection = useCallback(() => {
    if (selectionEnabled) setTableSelectionMode(true)
  }, [selectionEnabled])
  const clearSelection = useCallback(() => {
    setSelectedIds(new Set())
    setTableSelectionMode(false)
  }, [])

  // A selection that survives a view or view-mode switch would act on tasks the
  // user can no longer see. Reset it during render when either changes — React's
  // documented pattern for deriving state from a changing key, without an effect.
  const [selectionKey, setSelectionKey] = useState(`${view}|${viewMode}`)
  if (selectionKey !== `${view}|${viewMode}`) {
    setSelectionKey(`${view}|${viewMode}`)
    if (selectedIds.size > 0) setSelectedIds(new Set())
    if (tableSelectionMode) setTableSelectionMode(false)
  }

  const selection = useMemo(() => ({
    selectedIds,
    selectionActive,
    selectionEnabled,
    selectionMode: viewMode === 'table' && tableSelectionMode,
    onStartSelection: startTableSelection,
    onClearSelection: clearSelection,
    onToggleSelect: toggleSelect,
    onSelectMany: selectMany,
    onDeselectMany: deselectMany,
  }), [selectedIds, selectionActive, selectionEnabled, viewMode, tableSelectionMode, startTableSelection, clearSelection, toggleSelect, selectMany, deselectMany])

  const handleRefresh = useCallback(async () => { await loadAll() }, [loadAll])
  const { indicatorEl, onTouchStart, onTouchMove, onTouchEnd } = usePullToRefresh(handleRefresh)

  const toggleShowDone = () => setShowDone(v => {
    localStorage.setItem('td-filter-completed-only', String(!v))
    return !v
  })
  const handleSortBy = (v) => {
    localStorage.setItem('td-sort-by', v)
    setSortBy(v)
  }
  const handleGroupBy = (v) => {
    localStorage.setItem('td-group-by', v)
    setGroupBy(v)
  }

  const { title, icon, baseTasks, emptyMessage } = useMemo(() => {
    if (view === 'inbox') return {
      title: 'Inbox', icon: Inbox,
      baseTasks: tasks.filter(t => t.project_id === 'inbox'),
      emptyMessage: 'Inbox is empty',
    }
    if (view === 'today') return {
      title: 'Today', icon: Sun,
      baseTasks: tasks.filter(t => isToday(t) || isOverdue(t)),
      emptyMessage: 'Nothing due today',
    }
    if (view === 'upcoming') {
      const today = new Date(); today.setHours(0, 0, 0, 0)
      const n = state.upcomingRange === '14' ? 14 : 7
      const end = new Date(today); end.setDate(today.getDate() + (n - 1))  // inclusive
      return {
        title: 'Upcoming', icon: CalendarClock,
        baseTasks: tasks.filter(t => {
          if (!t.due_date) return false
          const due = new Date(t.due_date + 'T00:00:00')
          return due >= today && due <= end
        }),
        emptyMessage: 'Nothing coming up',
      }
    }
    if (view === 'all') return {
      title: 'All Tasks', icon: Layers,
      baseTasks: tasks,
      emptyMessage: 'No tasks yet',
    }
    if (view === 'overdue') return {
      title: 'Overdue', icon: AlertCircle,
      baseTasks: tasks.filter(t => isOverdue(t)),
      emptyMessage: 'No overdue tasks',
    }
    if (view === 'calendar') return {
      title: 'Calendar', icon: CalendarDays,
      baseTasks: [],
      emptyMessage: '',
    }
    if (view.startsWith('project:')) {
      const pid = view.replace('project:', '')
      const project = projects.find(p => p.id === pid)
      // Roll up: a parent project's view includes its subprojects' tasks. Group by
      // Project to separate them again.
      const scope = new Set([pid, ...projects.filter(p => p.parent_id === pid).map(p => p.id)])
      return {
        title: project ? project.name : 'Project', icon: null,
        baseTasks: tasks.filter(t => scope.has(t.project_id)),
        emptyMessage: 'No tasks in this project',
      }
    }
    return { title: 'Tasks', icon: null, baseTasks: tasks, emptyMessage: 'No tasks' }
  }, [view, tasks, projects, state.upcomingRange])

  const filterMode = useMemo(() => {
    if (viewMode !== 'list') return null
    if (view === 'inbox' || view === 'all' || view.startsWith('project:')) return 'full'
    if (view === 'today' || view === 'upcoming') return 'done'
    return null
  }, [view, viewMode])

  // Apply show/hide done + sort
  const visibleTasks = useMemo(() => {
    // Board, table, and overdue own/ignore done filtering — always include done tasks there.
    const skipDoneFilter = viewMode === 'board' || viewMode === 'table' || view === 'overdue'
    let pool
    if (skipDoneFilter)      pool = baseTasks                                   // board/table filter themselves; overdue ignores completed-only
    else if (showDone)       pool = baseTasks.filter(t => t.status === 'done')  // only completed
    else                     pool = baseTasks.filter(t => t.status !== 'done')  // default: hide completed
    return sortBy !== 'status' ? sortTasks(pool, sortBy, projects) : pool
  }, [baseTasks, showDone, sortBy, projects, viewMode, view])


  const showToolbar = !!filterMode
  const hasActiveFilters = filterMode === 'full'
    ? showDone || sortBy !== 'status' || groupBy !== 'status'
    : showDone
  const effectiveGroupBy = groupBy === 'none' ? 'flat' : groupBy
  const groupKeys = useMemo(() => getGroupKeys(effectiveGroupBy, visibleTasks, projects), [effectiveGroupBy, visibleTasks, projects])
  const allCollapsed = groupKeys.length > 0 && groupKeys.every(isCollapsed)
  const toggleCollapseAll = useCallback(
    () => allCollapsed ? expandAll() : collapseAll(groupKeys),
    [allCollapsed, expandAll, collapseAll, groupKeys],
  )
  const isCalendar = view === 'calendar'
  const isDashboard = view === 'dashboard'
  const isTable = viewMode === 'table' && !isCalendar && !isDashboard
  // Panes that manage their own internal scrolling — the outer container must not
  // scroll or it fights the sticky table header / kanban columns.
  const isFixedPane = isCalendar || isDashboard || viewMode === 'board' || isTable

  return (
    <div className="flex-1 flex flex-col min-h-0 min-w-0">
      {!isDashboard && (
        <ViewHeader
          title={title}
          icon={icon}
          filter={filterMode ? {
            active: hasActiveFilters,
            onOpen: () => setFilterSheetOpen(true),
          } : null}
        />
      )}

      {showToolbar && (
        <>
          {/* Desktop: inline toolbar */}
          <div className="hidden md:block">
            <ListToolbar
              showDone={showDone}
              onToggleDone={toggleShowDone}
              sortBy={sortBy}
              onSortBy={handleSortBy}
              groupBy={groupBy}
              onGroupBy={handleGroupBy}
              canCollapse={groupKeys.length > 0}
              allCollapsed={allCollapsed}
              onToggleCollapseAll={toggleCollapseAll}
              mode={filterMode}
            />
          </div>
        </>
      )}

      {filterSheetOpen && filterMode && (
        <FilterSheet
          showDone={showDone}
          onToggleDone={toggleShowDone}
          sortBy={sortBy}
          onSortBy={handleSortBy}
          groupBy={groupBy}
          onGroupBy={handleGroupBy}
          canCollapse={groupKeys.length > 0}
          allCollapsed={allCollapsed}
          onToggleCollapseAll={toggleCollapseAll}
          onClose={() => setFilterSheetOpen(false)}
          mode={filterMode}
        />
      )}

      <div
        className={`flex-1 min-h-0 ${isFixedPane ? 'overflow-hidden flex flex-col' : 'overflow-y-auto overscroll-contain'}`}
        style={!isFixedPane ? { paddingBottom: 'calc(76px + env(safe-area-inset-bottom, 0px))' } : undefined}
        onTouchStart={!isFixedPane ? onTouchStart : undefined}
        onTouchMove={!isFixedPane ? onTouchMove : undefined}
        onTouchEnd={!isFixedPane ? onTouchEnd : undefined}
      >
        {/* Pull to refresh indicator */}
        {!(isCalendar || isDashboard) && (
          <div ref={indicatorEl} className="flex items-center justify-center overflow-hidden transition-all duration-200" style={{ height: 0, opacity: 0 }}>
            <div className="flex flex-col items-center gap-1">
              <svg data-arrow width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="text-td-muted dark:text-tn-muted transition-transform duration-150">
                <path d="M12 5v14M5 12l7 7 7-7" />
              </svg>
              <svg data-spinner width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="text-td-blue dark:text-tn-blue animate-spin" style={{ display: 'none' }}>
                <path d="M21 12a9 9 0 1 1-6.219-8.56" />
              </svg>
            </div>
          </div>
        )}
        {isDashboard ? (
          <DashboardView />
        ) : isCalendar ? (
          <CalendarView tasks={tasks} />
        ) : !state.tasksLoaded ? (
          viewMode === 'board' ? <KanbanSkeleton />
            : viewMode === 'table' ? <TaskTableSkeleton />
            : <TaskListSkeleton />
        ) : isTable ? (
          <TaskTable tasks={visibleTasks} emptyMessage={emptyMessage} selection={selection} />
        ) : view === 'overdue' && viewMode !== 'board' ? (
          <OverdueView tasks={visibleTasks} />
        ) : view === 'today' && viewMode !== 'board' ? (
          <PriorityTodayView tasks={visibleTasks} completedOnly={showDone} />
        ) : view === 'upcoming' && viewMode !== 'board' ? (
          <UpcomingView tasks={visibleTasks} range={state.upcomingRange} completedOnly={showDone} />
        ) : viewMode === 'board' ? (
          <KanbanBoard tasks={visibleTasks} />
        ) : (
          <TaskList
            tasks={visibleTasks}
            groupBy={effectiveGroupBy}
            projects={projects}
            emptyMessage={emptyMessage}
            isCollapsed={isCollapsed}
            toggle={toggle}
            selection={selection}
          />
        )}
      </div>

      {selectionActive && selectionEnabled && (
        <BulkActionBar selectedIds={selectedIds} onClear={clearSelection} onDeselectMany={deselectMany} />
      )}
    </div>
  )
}
