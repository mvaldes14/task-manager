import { useState, useCallback } from 'react'
import { useApp } from '../../context/AppContext'
import { ProjectIcon } from '../shared/ProjectIcon'
import { useTasks } from '../../hooks/useTasks'
import { formatDate, isOverdue, priorityColor, recurrenceLabel, fmtTime, rescheduleOptions } from '../../utils'
import { Sparkles, Flag } from 'lucide-react'
import { AiResultModal } from './AiResultModal'
import { SwipeableRow } from './SwipeableRow'
import { Chip, LinkPills, TaskKey } from '../ui'
import { TASK_DRAG_TYPE } from '../../constants/dnd'
import { STATUS_DISPLAY_LABELS } from './grouping'
import { useLongPress } from '../../hooks/useLongPress'

export function TaskCard({ task, selected = false, onToggleSelect = () => {}, selectionActive = false, selectionEnabled = false, showStatusChip = true }) {
  const { state, dispatch, confirm } = useApp()
  const { toggleTask, updateTask, deleteTask } = useTasks()
  const [aiOpen, setAiOpen] = useState(false)
  const [rescheduleOpen, setRescheduleOpen] = useState(false)

  // Long-press to select on touch; yields to horizontal swipes (see useLongPress).
  const longPress = useLongPress(() => onToggleSelect(task.id))

  const project = state.projects.find(p => p.id === task.project_id)
  const overdue = isOverdue(task)
  const done = task.status === 'done'
  const statusChipClasses = {
    todo: 'bg-td-muted/10 dark:bg-tn-muted/15 text-td-muted dark:text-tn-muted',
    doing: 'bg-td-blue/10 dark:bg-tn-blue/15 text-td-blue dark:text-tn-blue',
    blocked: 'bg-td-red/10 dark:bg-tn-red/15 text-td-red dark:text-tn-red',
    done: 'bg-td-green/10 dark:bg-tn-green/15 text-td-green dark:text-tn-green',
  }

  const subtasksDone = (task.subtasks || []).filter(s => s.completed).length
  const subtasksTotal = (task.subtasks || []).length

  const handleComplete = useCallback(() => {
    toggleTask(task.id, task.status)
  }, [task.id, task.status, toggleTask])

  const handleDelete = useCallback(() => {
    confirm('Delete this task?', () => deleteTask(task.id))
  }, [task.id, confirm, deleteTask])

  // Desktop only: touch devices use the swipe tray instead, and a draggable
  // ancestor would fight useSwipeRow's non-passive touchmove.
  const isTouch = typeof window !== 'undefined'
    && window.matchMedia('(hover: none) and (pointer: coarse)').matches

  return (
    <>
    <div
      draggable={!isTouch}
      onDragStart={!isTouch ? (e => {
        e.dataTransfer.setData(TASK_DRAG_TYPE, task.id)
        e.dataTransfer.effectAllowed = 'move'
      }) : undefined}
    >
    <SwipeableRow
      onComplete={handleComplete}
      onDelete={handleDelete}
      onReschedule={() => setRescheduleOpen(true)}
      className="border-b border-td-border/50 dark:border-tn-border/50 last:border-0"
    >
      {({ wasSwipe, closeSelf, trayOpen }) => (
      <div
        {...(selectionEnabled ? longPress : {})}
        className={`group flex items-start gap-3 px-4 py-3 cursor-pointer
          bg-td-bg dark:bg-tn-bg
          transition-colors duration-fast
          hover:bg-td-surface/50 dark:hover:bg-tn-surface/50
          active:bg-td-surface/70 dark:active:bg-tn-surface/70
          ${done ? 'opacity-50' : ''}`}
        onClick={() => {
          if (selectionActive) { onToggleSelect(task.id); return }
          if (wasSwipe()) return
          // Tap while tray is open → close tray, don't open task detail
          if (trayOpen) { closeSelf(); return }
          dispatch({ type: 'SELECT_TASK', payload: task.id })
        }}
      >
        {/* Selection checkbox — square + blue, distinct from the round green
            completion control. Slot is always in the DOM and fades in so hovering
            a row never shifts its content sideways. */}
        {selectionEnabled && (
          <button
            onClick={e => { e.stopPropagation(); onToggleSelect(task.id) }}
            aria-label={selected ? 'Deselect task' : 'Select task'}
            className={`shrink-0 mt-1 w-4 h-4 rounded border flex items-center justify-center
              transition-opacity duration-fast
              ${selected
                ? 'bg-td-blue dark:bg-tn-blue border-td-blue dark:border-tn-blue opacity-100'
                : 'border-td-muted/50 dark:border-tn-muted/50 opacity-0 group-hover:opacity-100 focus:opacity-100'}
              ${selectionActive ? 'opacity-100' : ''}`}
          >
            {selected && <span className="text-[8px] text-white font-bold">✓</span>}
          </button>
        )}

        {/* Checkbox — hit area expanded to ~44px via padding+negative-margin */}
        <button
          className="p-3 -mx-3 mt-0.5 shrink-0 relative z-10 motion-safe:active:scale-90 transition-transform duration-fast"
          onClick={e => { e.stopPropagation(); toggleTask(task.id, task.status) }}
          aria-label="Toggle task"
        >
          <div className={`w-5 h-5 rounded-full border-2 flex items-center justify-center transition-colors duration-fast
            ${done
              ? 'border-td-green dark:border-tn-green bg-td-green/20 dark:bg-tn-green/20'
              : 'border-td-muted/50 dark:border-tn-muted/50 hover:border-td-blue dark:hover:border-tn-blue'
            }`}
          >
            {done && (
              <svg width="10" height="8" viewBox="0 0 10 8" fill="none">
                <path d="M1 4L3.5 6.5L9 1" stroke="#9ece6a" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
              </svg>
            )}
          </div>
        </button>

        {/* Content */}
        <div className="flex-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2 mb-0.5">
            <TaskKey task={task} />
            {showStatusChip && <span className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold capitalize ${statusChipClasses[task.status] || statusChipClasses.todo}`}>{STATUS_DISPLAY_LABELS[task.status] || task.status}</span>}
          </div>
          <p className={`text-sm leading-snug min-w-0 ${done ? 'line-through text-td-muted dark:text-tn-muted' : 'text-td-fg dark:text-tn-fg'}`}>
            {task.title}
          </p>

          {/* Meta row */}
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 mt-1.5">
            {/* Priority — high gets a flag chip so it reads as more prominent; medium keeps a plain dot; low shows nothing */}
            {task.priority === 'high' && (
              <Chip
                icon={<Flag size={10} />}
                label="High"
                className="px-1.5 py-0.5 rounded-md gap-0.5 text-td-red dark:text-tn-red bg-td-red/10 dark:bg-tn-red/10"
              />
            )}
            {task.priority === 'medium' && (
              <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ background: priorityColor('medium') }} />
            )}

            {/* Due date — red only when overdue (signal), muted otherwise */}
            {task.due_date && (
              <span className={`text-xs font-medium ${overdue ? 'text-td-red dark:text-tn-red' : 'text-td-muted dark:text-tn-muted'}`}>
                {formatDate(task.due_date)}{task.due_time ? ' · ' + fmtTime(task.due_time) : ''}
              </span>
            )}

            {/* Project — color dot for identity, muted name so it doesn't shout */}
            {project && (
              <span className="flex items-center gap-1 text-xs text-td-muted dark:text-tn-muted">
                <span className="w-2 h-2 rounded-full shrink-0" style={{ background: project.color }} />
                <ProjectIcon icon={project.icon} size={10} />
                {project.name}
              </span>
            )}

            {/* Tags — neutral chips */}
            {(task.tags || []).map(tag => (
              <Chip key={tag} variant="neutral" label={`@${tag}`} className="px-1.5 py-0.5 rounded-md" />
            ))}

            {/* AI result chip */}
            {task.has_ai_result && (
              <Chip
                variant="neutral"
                icon={<Sparkles size={9} />}
                label="AI"
                onClick={e => { e.stopPropagation(); setAiOpen(true) }}
                className="px-1.5 py-0.5 rounded-md hover:bg-td-border/50 dark:hover:bg-tn-border/50 active:bg-td-border/70 dark:active:bg-tn-border/70"
              />
            )}

            {/* Recurrence — neutral chip */}
            {recurrenceLabel(task.recurrence) && (
              <Chip variant="neutral" label={recurrenceLabel(task.recurrence)} className="px-1.5 py-0.5 rounded-md" />
            )}

            {/* Links */}
            <LinkPills links={task.links} />

            {/* Assignee — neutral chip, only shown when assigned to someone else */}
            {task.assigned_to && task.assigned_to !== state.currentUser?.id && (() => {
              const u = state.users.find(u => u.id === task.assigned_to)
              if (!u) return null
              return (
                <Chip key="assignee" variant="neutral" label={`+${u.display_name || u.username}`} className="px-1.5 py-0.5 rounded-md" />
              )
            })()}

            {/* Subtask progress */}
            {subtasksTotal > 0 && (
              <span className="text-xs text-td-muted dark:text-tn-muted">
                ◦ {subtasksDone}/{subtasksTotal}
              </span>
            )}
          </div>

          {/* Reschedule pills — always visible below the row for overdue
              tasks, consistent with the Inbox/Today (PriorityTodayView)
              pattern. No hover-hide: opacity toggling left a reserved-but-
              invisible gap on non-hovered rows, so overdue tasks just show
              the pills outright instead. */}
          {overdue && !done && (
            <div
              className="flex flex-wrap gap-1.5 mt-2"
              onClick={e => e.stopPropagation()}
            >
              {rescheduleOptions().map(({ label, isoDate }) => (
                <button
                  key={label}
                  onClick={() => updateTask(task.id, { due_date: isoDate })}
                  className="inline-flex items-center min-h-[40px] text-[10px] font-medium px-2 rounded-full border
                    border-td-red/40 dark:border-tn-red/40 text-td-red dark:text-tn-red
                    hover:bg-td-red/10 dark:hover:bg-tn-red/10 active:bg-td-red/20 dark:active:bg-tn-red/20
                    motion-safe:active:scale-95 transition-all duration-fast"
                >
                  {label}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Chevron — hidden at rest, revealed on row hover */}
        <svg
          className="w-4 h-4 text-td-muted dark:text-tn-muted shrink-0 mt-0.5 opacity-0 group-hover:opacity-100 transition-opacity duration-fast"
          fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}
        >
          <path strokeLinecap="round" strokeLinejoin="round" d="M9 18l6-6-6-6" />
        </svg>

        {aiOpen && <AiResultModal taskId={task.id} onClose={() => setAiOpen(false)} />}
      </div>
      )}
    </SwipeableRow>
    </div>

    {/* ── Reschedule bottom sheet (fixed — not clipped by overflow-hidden) ── */}
    {rescheduleOpen && (
      <>
        <div
          className="fixed inset-0 z-[150] bg-black/50"
          onClick={() => setRescheduleOpen(false)}
        />
        <div className="fixed bottom-0 left-0 right-0 z-[151] bg-td-bg2 dark:bg-tn-bg2 rounded-t-2xl p-5 pb-10 animate-slide-up">
          <p className="text-td-fg dark:text-tn-fg text-center mb-4 text-sm font-medium">
            Reschedule to…
          </p>
          <div className="flex flex-col gap-2">
            {rescheduleOptions().map(({ label, isoDate }) => (
              <button
                key={label}
                onClick={() => {
                  updateTask(task.id, { due_date: isoDate })
                  setRescheduleOpen(false)
                }}
                className="w-full py-3 rounded-xl
                  bg-td-amber/10 dark:bg-tn-amber/10
                  text-td-amber dark:text-tn-amber
                  font-medium text-sm
                  active:bg-td-amber/20 dark:active:bg-tn-amber/20
                  transition-colors duration-fast"
              >
                {label}
              </button>
            ))}
          </div>
          <button
            onClick={() => setRescheduleOpen(false)}
            className="w-full py-3 mt-3 rounded-xl
              bg-td-surface dark:bg-tn-surface
              text-td-muted dark:text-tn-muted
              font-medium text-sm
              active:bg-td-border/50 dark:active:bg-tn-border/50
              transition-colors duration-fast"
          >
            Cancel
          </button>
        </div>
      </>
    )}
    </>
  )
}
