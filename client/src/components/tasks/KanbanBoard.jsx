import { useState, useRef, useCallback, useEffect } from 'react'
import { useApp } from '../../context/AppContext'
import { useTasks } from '../../hooks/useTasks'
import { TaskCard } from './TaskCard'
import { Skeleton } from '../ui'
import { Plus, Eye, EyeOff } from 'lucide-react'
import { STATUS_DISPLAY_LABELS } from './grouping'

function KanbanColumnSkeleton({ color }) {
  return (
    <div className="flex-1 min-w-[260px] max-w-[320px] flex flex-col">
      <div className="flex items-center gap-2 mb-3 px-1">
        <span className="w-2 h-2 rounded-full shrink-0" style={{ background: color }} />
        <Skeleton className="h-3 w-20" />
      </div>
      <div className="flex-1 rounded-xl bg-td-bg3/50 dark:bg-tn-bg3/50 p-2 space-y-2">
        {[0, 1, 2].map(i => (
          <div key={i} className="px-4 py-3 space-y-2">
            <Skeleton className="h-4 w-4/5" />
            <Skeleton className="h-3 w-2/5" />
          </div>
        ))}
      </div>
    </div>
  )
}

export function KanbanSkeleton() {
  return (
    <div className="flex gap-3 px-4 pb-6 overflow-x-auto flex-1 min-h-0">
      {COLUMNS.map(({ status, color }) => <KanbanColumnSkeleton key={status} color={color} />)}
    </div>
  )
}

const COLUMNS = [
  { status: 'todo',    color: '#565f89' },
  { status: 'doing',   color: '#89b4fa' },
  { status: 'blocked', color: '#f7768e' },
  { status: 'done',    color: '#9ece6a' },
]

export function KanbanBoard({ tasks }) {
  const { state, dispatch } = useApp()
  const { updateTask } = useTasks()
  const isDark = state.theme === 'dark'
  const [overColumn, setOverColumn] = useState(null)
  const [showDone, setShowDone] = useState(false)

  // Touch drag state
  const touchDragTask = useRef(null)
  const ghostEl = useRef(null)
  const colRefs = useRef({})
  const touchListeners = useRef({ onMove: null, onEnd: null })

  // Clean up any dangling touch listeners on unmount
  useEffect(() => () => {
    const { onMove, onEnd } = touchListeners.current
    if (onMove) window.removeEventListener('touchmove', onMove)
    if (onEnd)  window.removeEventListener('touchend',  onEnd)
    if (ghostEl.current) { ghostEl.current.remove(); ghostEl.current = null }
  }, [])

  // ── Desktop (HTML5) ───────────────────────────────────────────
  const handleDragStart = (e, task) => {
    e.dataTransfer.effectAllowed = 'move'
    e.dataTransfer.setData('taskId', task.id)
  }
  const handleDragEnd = () => { setOverColumn(null) }
  const handleDragOver = (e, status) => { e.preventDefault(); setOverColumn(status) }
  const handleDrop = async (e, status) => {
    e.preventDefault()
    const task = tasks.find(t => t.id === e.dataTransfer.getData('taskId'))
    if (!task || task.status === status) { setOverColumn(null); return }
    dispatch({ type: 'UPDATE_TASK', payload: { ...task, status } })
    await updateTask(task.id, { status })
    setOverColumn(null)
  }

  // ── Mobile (Touch) ────────────────────────────────────────────
  const createGhost = useCallback((el, x, y) => {
    const rect = el.getBoundingClientRect()
    const ghost = el.cloneNode(true)
    ghost.style.cssText = `
      position: fixed;
      left: ${rect.left}px;
      top: ${rect.top}px;
      width: ${rect.width}px;
      pointer-events: none;
      opacity: 0.85;
      z-index: 9999;
      transform: scale(1.03);
      box-shadow: 0 8px 32px rgba(0,0,0,0.35);
      border-radius: 12px;
      transition: transform 0.1s;
    `
    document.body.appendChild(ghost)
    ghostEl.current = ghost
    ghostEl.current._offsetX = x - rect.left
    ghostEl.current._offsetY = y - rect.top
  }, [])

  const moveGhost = useCallback((x, y) => {
    if (!ghostEl.current) return
    ghostEl.current.style.left = `${x - ghostEl.current._offsetX}px`
    ghostEl.current.style.top  = `${y - ghostEl.current._offsetY}px`
  }, [])

  const removeGhost = useCallback(() => {
    if (ghostEl.current) { ghostEl.current.remove(); ghostEl.current = null }
  }, [])

  const getColumnAtPoint = useCallback((x, y) => {
    for (const [status, el] of Object.entries(colRefs.current)) {
      if (!el) continue
      const r = el.getBoundingClientRect()
      if (x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) return status
    }
    return null
  }, [])

  const handleTouchStart = useCallback((e, task) => {
    if (e.touches.length !== 1) return
    const touch = e.touches[0]
    touchDragTask.current = task
    createGhost(e.currentTarget, touch.clientX, touch.clientY)

    // Must attach touchmove as non-passive to allow preventDefault (stop scroll)
    const onMove = (ev) => {
      if (!touchDragTask.current) return
      ev.preventDefault()
      const t = ev.touches[0]
      moveGhost(t.clientX, t.clientY)
      setOverColumn(getColumnAtPoint(t.clientX, t.clientY))
    }
    const onEnd = async (ev) => {
      window.removeEventListener('touchmove', onMove)
      window.removeEventListener('touchend', onEnd)
      const task = touchDragTask.current
      if (!task) return
      const t = ev.changedTouches[0]
      const targetStatus = getColumnAtPoint(t.clientX, t.clientY)
      removeGhost()
      setOverColumn(null)
      touchDragTask.current = null
      if (targetStatus && targetStatus !== task.status) {
        dispatch({ type: 'UPDATE_TASK', payload: { ...task, status: targetStatus } })
        await updateTask(task.id, { status: targetStatus })
      }
    }
    window.addEventListener('touchmove', onMove, { passive: false })
    window.addEventListener('touchend', onEnd)
  }, [createGhost, moveGhost, getColumnAtPoint, removeGhost, dispatch, updateTask])

  const filteredTasks = showDone ? tasks : tasks.filter(t => t.status !== 'done')
  const doneCount = tasks.filter(t => t.status === 'done').length

  return (
    <div className="flex flex-col gap-0 h-full">
      {/* Board toolbar */}
      <div className="flex items-center justify-end px-4 pt-3 pb-1 shrink-0">
        <button
          onClick={() => setShowDone(v => !v)}
          className={`flex items-center gap-1.5 text-[11px] px-2.5 py-1 rounded-lg border transition-colors
            ${showDone
              ? 'bg-td-surface dark:bg-tn-surface border-td-border dark:border-tn-border text-td-fg dark:text-tn-fg'
              : 'border-transparent text-td-muted/60 dark:text-tn-muted/60 hover:text-td-muted dark:hover:text-tn-muted hover:bg-td-surface dark:hover:bg-tn-surface'}`}
        >
          {showDone ? <Eye size={12} /> : <EyeOff size={12} />}
          Completed{doneCount > 0 ? ` (${doneCount})` : ''}
        </button>
      </div>

    <div className="flex gap-3 px-4 pb-6 overflow-x-auto flex-1 min-h-0">
      {COLUMNS.map(({ status, color }) => {
        const label = STATUS_DISPLAY_LABELS[status] || status
        const items = filteredTasks.filter(t => t.status === status)
        const isOver = overColumn === status
        const themedColor = status === 'doing' ? (isDark ? '#89b4fa' : '#2e7de9') : color
        return (
          <div key={status} className="flex-1 min-w-[260px] max-w-[320px] flex flex-col">
            {/* Column header */}
            <div className="flex items-center gap-2 mb-3 px-1">
              <span className="w-2 h-2 rounded-full shrink-0" style={{ background: themedColor }} />
              <span className="text-[11px] font-semibold tracking-wider text-td-muted dark:text-tn-muted">
                {label}
              </span>
              <span className="text-[10px] text-td-muted/60 dark:text-tn-muted/60 bg-td-surface dark:bg-tn-surface px-1.5 rounded-full ml-auto">
                {items.length}
              </span>
            </div>

            {/* Drop zone */}
            <div
              ref={el => colRefs.current[status] = el}
              onDragOver={e => handleDragOver(e, status)}
              onDragLeave={() => setOverColumn(null)}
              onDrop={e => handleDrop(e, status)}
              className={`flex-1 rounded-xl overflow-y-auto transition-all duration-150
                ${isOver
                  ? 'bg-td-surface dark:bg-tn-surface ring-2 ring-td-blue/50 dark:ring-tn-blue/50'
                  : 'bg-td-bg3/50 dark:bg-tn-bg3/50'}`}
            >
              {items.length === 0 && (
                <div className={`py-8 text-center text-xs transition-colors
                  ${isOver ? 'text-td-blue/60 dark:text-tn-blue/60' : 'text-td-muted/40 dark:text-tn-muted/40'}`}>
                  {isOver ? 'Drop here' : 'Empty'}
                </div>
              )}

              {items.map(task => (
                <div
                  key={task.id}
                  draggable
                  onDragStart={e => handleDragStart(e, task)}
                  onDragEnd={handleDragEnd}
                  onTouchStart={e => handleTouchStart(e, task)}
                  className="cursor-grab active:cursor-grabbing touch-none mb-2 rounded-lg border-2 border-td-border dark:border-tn-border overflow-hidden"
                >
                  <TaskCard task={task} showStatusChip={false} />
                </div>
              ))}

              <button
                onClick={() => dispatch({ type: 'SET_FAB', payload: { open: true, status } })}
                className="w-full flex items-center gap-2 px-4 py-3 text-td-muted/50 dark:text-tn-muted/50 hover:text-td-muted dark:hover:text-tn-muted text-xs transition-colors"
              >
                <Plus size={14} /> Add task
              </button>
            </div>
          </div>
        )
      })}
    </div>
    </div>
  )
}
