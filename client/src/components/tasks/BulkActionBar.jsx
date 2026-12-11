import { useCallback, useEffect, useMemo, useState } from 'react'
import { Check, X, FolderInput, ChevronDown, Trash2 } from 'lucide-react'
import { useApp } from '../../context/AppContext'
import { api } from '../../api'
import { Select } from '../ui'

/**
 * Floating bar shown while tasks are selected. Two actions only — move to a
 * project (with Undo) and mark complete. Backed by PATCH /api/tasks/bulk.
 *
 * Complete deliberately has no Undo: unticking is one tap, and bulk-complete
 * does not spawn recurrences the way the single-task path does, so a reversal
 * would be ambiguous.
 */
export function BulkActionBar({ selectedIds, onClear, onDeselectMany }) {
  const { state, dispatch, toast } = useApp()
  const { tasks, projects } = state
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false)
  const [deleting, setDeleting] = useState(false)

  const ids = useMemo(() => [...selectedIds], [selectedIds])
  const count = ids.length

  // Clear on Escape — the bar only mounts while a selection is active.
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClear() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClear])

  const applyRows = useCallback((rows) => {
    (rows || []).forEach(row => dispatch({ type: 'UPDATE_TASK', payload: row }))
  }, [dispatch])

  const handleMove = useCallback(async (projectId) => {
    if (!projectId) return
    // Capture prior project per task so Undo can put each one back.
    const prev = new Map()
    ids.forEach(id => {
      const t = tasks.find(x => x.id === id)
      if (t) prev.set(id, t.project_id ?? null)
    })
    try {
      const rows = await api.bulkUpdateTasks(ids, { project_id: projectId })
      applyRows(rows)
      onClear()
      toast(`Moved ${count} ${count === 1 ? 'task' : 'tasks'}`, {
        label: 'Undo',
        onAction: async () => {
          // Revert with one bulk call per distinct prior project. Tasks that had
          // no project can't be reverted (the endpoint rejects a null project_id).
          const byProject = new Map()
          prev.forEach((pid, id) => {
            if (pid == null) return
            if (!byProject.has(pid)) byProject.set(pid, [])
            byProject.get(pid).push(id)
          })
          try {
            for (const [pid, gids] of byProject) {
              applyRows(await api.bulkUpdateTasks(gids, { project_id: pid }))
            }
          } catch {
            toast('Could not undo move')
          }
        },
      })
    } catch {
      toast('Failed to move tasks')
    }
  }, [ids, tasks, count, applyRows, onClear, toast])

  const handleComplete = useCallback(async () => {
    try {
      const rows = await api.bulkUpdateTasks(ids, { status: 'done' })
      applyRows(rows)
      onClear()
      toast(`Completed ${count} ${count === 1 ? 'task' : 'tasks'}`)
    } catch {
      toast('Failed to complete tasks')
    }
  }, [ids, count, applyRows, onClear, toast])

  const handleDelete = useCallback(async () => {
    if (deleting) return
    setDeleting(true)
    const deleted = []
    try {
      for (const id of ids) {
        await api.deleteTask(id)
        deleted.push(id)
      }
      deleted.forEach(id => dispatch({ type: 'DELETE_TASK', payload: id }))
      setShowDeleteConfirm(false)
      onClear()
      toast(`Deleted ${count} ${count === 1 ? 'task' : 'tasks'}`)
    } catch {
      deleted.forEach(id => dispatch({ type: 'DELETE_TASK', payload: id }))
      if (deleted.length) onDeselectMany?.(deleted)
      toast('Failed to delete some tasks')
    } finally {
      setDeleting(false)
    }
  }, [deleting, ids, dispatch, onClear, onDeselectMany, toast, count])

  // Match TaskDetail's project picker: root/child hierarchy, inbox excluded.
  // Archived projects are excluded here — you don't move work into the archive.
  const projectOptions = (() => {
    const list = projects.filter(p => p.id !== 'inbox' && !p.archived_at)
    const idSet = new Set(list.map(p => p.id))
    const roots = list.filter(p => !p.parent_id || !idSet.has(p.parent_id))
    return roots.flatMap(r => [
      { value: r.id, label: r.name, depth: 0 },
      ...list.filter(c => c.parent_id === r.id).map(c => ({ value: c.id, label: c.name, depth: 1 })),
    ])
  })()

  return (
    <>
    <div className="fixed bottom-24 md:bottom-6 left-1/2 -translate-x-1/2 z-[95]
      flex items-center gap-2 px-3 py-2 rounded-xl shadow-e2
      bg-td-surface dark:bg-tn-surface border border-td-border dark:border-tn-border">
      <span className="text-sm font-medium text-td-fg dark:text-tn-fg tabular-nums whitespace-nowrap px-1">
        {count} selected
      </span>

      {/* Move to… — overlay Select matching TaskDetail's picker */}
      <div className="relative">
        <button
          className="flex items-center gap-1.5 text-sm px-3 py-1.5 rounded-lg
            text-td-fg dark:text-tn-fg bg-td-bg2 dark:bg-tn-bg2
            border border-td-border dark:border-tn-border
            hover:bg-td-border/40 dark:hover:bg-tn-border/40 transition-colors"
        >
          <FolderInput size={14} />
          Move to…
          <ChevronDown size={12} className="text-td-muted dark:text-tn-muted" />
        </button>
        <Select
          ariaLabel="Move selected tasks to a project"
          title="Move to…"
          value=""
          onChange={handleMove}
          options={projectOptions}
          variant="overlay"
        />
      </div>

      {/* Complete */}
      <button
        onClick={handleComplete}
        className="flex items-center gap-1.5 text-sm px-3 py-1.5 rounded-lg
          text-white bg-td-green dark:bg-tn-green
          hover:opacity-90 active:opacity-80 transition-opacity"
      >
        <Check size={14} />
        Complete
      </button>

      {/* Delete */}
      <button
        onClick={() => setShowDeleteConfirm(true)}
        aria-label={`Delete ${count} selected tasks`}
        title="Delete selected tasks"
        className="flex items-center gap-1.5 text-sm px-3 py-1.5 rounded-lg
          text-td-red dark:text-tn-red bg-td-red/10 dark:bg-tn-red/10
          hover:bg-td-red/20 dark:hover:bg-tn-red/20 transition-colors"
      >
        <Trash2 size={14} />
        Delete
      </button>

      {/* Clear */}
      <button
        onClick={onClear}
        aria-label="Clear selection"
        className="p-1.5 rounded-lg text-td-muted dark:text-tn-muted
          hover:text-td-fg dark:hover:text-tn-fg
          hover:bg-td-border/40 dark:hover:bg-tn-border/40 transition-colors"
      >
        <X size={16} />
      </button>
    </div>
    {showDeleteConfirm && (
      <div className="fixed inset-0 z-[150] flex items-end sm:items-center justify-center bg-black/50 p-4"
        role="presentation" onMouseDown={e => { if (e.target === e.currentTarget && !deleting) setShowDeleteConfirm(false) }}>
        <section role="dialog" aria-modal="true" aria-labelledby="bulk-delete-title"
          className="w-full max-w-md rounded-2xl bg-td-bg2 dark:bg-tn-bg2 p-5 shadow-e2">
          <h2 id="bulk-delete-title" className="text-lg font-semibold text-td-fg dark:text-tn-fg">Delete selected tasks?</h2>
          <p className="my-4 text-sm text-td-muted dark:text-tn-muted">Are you sure you want to delete these {count} tasks? This action cannot be undone.</p>
          <div className="flex gap-3">
            <button autoFocus disabled={deleting} onClick={() => setShowDeleteConfirm(false)} className="flex-1 py-3 rounded-xl bg-td-surface dark:bg-tn-surface text-td-muted dark:text-tn-muted font-medium text-sm">Cancel</button>
            <button disabled={deleting} onClick={handleDelete} className="flex-1 py-3 rounded-xl bg-td-red/20 dark:bg-tn-red/20 text-td-red dark:text-tn-red font-medium text-sm disabled:opacity-50">{deleting ? 'Deleting…' : `Delete ${count} Tasks`}</button>
          </div>
        </section>
      </div>
    )}
    </>
  )
}
