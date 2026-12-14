import { useState, useEffect, useRef, useCallback } from 'react'
import { useApp } from '../../context/AppContext'
import { useTasks } from '../../hooks/useTasks'
import { useSheetDismiss } from '../../hooks/useSheetDismiss'
import { api } from '../../api'
import { formatDate, fmtTime, isOverdue, isSubtaskDone, recurrenceLabel, getLinkLabel, getLinkStyle, priorityColor } from '../../utils'
import { X, Trash2, Plus, Check, ChevronRight, ChevronDown, ExternalLink, Sparkles, Pencil } from 'lucide-react'
import { DateTimePicker } from '../shared/DateTimePicker'
import { AiResultModal } from './AiResultModal'
import { DescriptionModal } from './DescriptionModal'
import { LinkIcon, Select, TaskKey } from '../ui'
import { STATUS_DISPLAY_LABELS, STATUS_ORDER } from './grouping'

const STATUSES = STATUS_ORDER
const PRIORITIES = ['low', 'medium', 'high']

const STATUS_DOT = {
  todo:    'bg-td-muted/40 dark:bg-tn-muted/40',
  doing:   'bg-td-blue dark:bg-tn-blue',
  done:    'bg-td-green dark:bg-tn-green',
  blocked: 'bg-td-red dark:bg-tn-red',
}

// Unified micro-label for all section headers
const MICRO_LABEL = 'text-[10px] font-semibold tracking-wider uppercase text-td-muted dark:text-tn-muted'
// Fixed-width label span for property rows — ensures all values align at the same x-position
const PROP_LABEL = `${MICRO_LABEL} w-20 shrink-0`

const RECUR_PRESETS = [
  { label: 'None',               value: null },
  { label: 'Daily',              value: 'RRULE:FREQ=DAILY' },
  { label: 'Weekdays (Mon–Fri)', value: 'RRULE:FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR' },
  { label: 'Weekly',             value: 'RRULE:FREQ=WEEKLY' },
  { label: 'Monthly (pick day)', value: '__monthly_dom__' },
  { label: 'Yearly',             value: 'RRULE:FREQ=YEARLY' },
]

const WEEK_DAYS = [
  { code: 'MO', label: 'M' },
  { code: 'TU', label: 'T' },
  { code: 'WE', label: 'W' },
  { code: 'TH', label: 'T' },
  { code: 'FR', label: 'F' },
  { code: 'SA', label: 'S' },
  { code: 'SU', label: 'S' },
]

function descriptionExcerpt(markdown) {
  return markdown
    .replace(/```[\s\S]*?```/g, ' code ')
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/^\s{0,3}(?:#{1,6}\s+|>\s?|[-*+]\s+|\d+\.\s+)/gm, '')
    .replace(/<[^>]*>/g, '')
    .replace(/[*_~`]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

function _rruleProps(str) {
  if (!str || !str.includes('FREQ=')) return {}
  const src = str.startsWith('RRULE:') ? str.slice(6) : str
  return Object.fromEntries(src.split(';').map(p => p.split('=')))
}

// ── PropertyRow ───────────────────────────────────────────────────────────────
// Single horizontal row in the property sheet: label-left (fixed width),
// value-right (flexible). Wrapping div is `relative` so overlay controls
// can use `absolute inset-0` to make the whole row tappable.
function PropertyRow({ label, children }) {
  return (
    <div className="relative flex items-center min-h-[44px] px-3.5 gap-3">
      <span className={PROP_LABEL}>{label}</span>
      <div className="flex-1 flex items-center justify-end gap-1.5 min-w-0 text-sm text-td-fg dark:text-tn-fg">
        {children}
      </div>
    </div>
  )
}

// ── RecurrenceEditor ──────────────────────────────────────────────────────────
// Renders as a property-row style trigger + inline accordion panel.
// No outer label wrapper — the trigger row IS the label.
function RecurrenceEditor({ recurrence, recurrenceEnd, onChange }) {
  const [open, setOpen] = useState(false)
  const [domInput, setDomInput] = useState('')
  const [showMonthlyPicker, setShowMonthlyPicker] = useState(false)

  const label        = recurrenceLabel(recurrence)
  const props        = _rruleProps(recurrence)
  const isWeekly     = props.FREQ === 'WEEKLY'
  const isMonthlyDom = props.FREQ === 'MONTHLY' && props.BYMONTHDAY && !props.BYDAY
  const currentDom   = isMonthlyDom ? parseInt(props.BYMONTHDAY, 10) : null
  const activeDays   = new Set((props.BYDAY || '').split(',').filter(Boolean))

  const selectPreset = (value) => {
    if (!value) {
      onChange({ recurrence: null, recurrence_end: null })
      setShowMonthlyPicker(false)
      setOpen(false)
    } else if (value === '__monthly_dom__') {
      setShowMonthlyPicker(true)
    } else if (value === 'RRULE:FREQ=WEEKLY') {
      if (!isWeekly) onChange({ recurrence: value })
      setShowMonthlyPicker(false)
    } else {
      onChange({ recurrence: value })
      setShowMonthlyPicker(false)
      setOpen(false)
    }
  }

  const toggleDay = (code) => {
    const next = new Set(activeDays)
    if (next.has(code)) next.delete(code)
    else next.add(code)
    if (next.size === 0) return
    const ordered = WEEK_DAYS.map(d => d.code).filter(c => next.has(c))
    onChange({ recurrence: `RRULE:FREQ=WEEKLY;BYDAY=${ordered.join(',')}` })
  }

  const applyDom = () => {
    const dom = Math.max(1, Math.min(31, parseInt(domInput) || currentDom || 1))
    onChange({ recurrence: `RRULE:FREQ=MONTHLY;BYMONTHDAY=${dom}` })
    setOpen(false)
  }

  const isPresetActive = (opt) => {
    if (!opt.value) return !recurrence
    if (opt.value === '__monthly_dom__') return false
    if (opt.value === 'RRULE:FREQ=WEEKLY') return isWeekly
    return recurrence === opt.value
  }

  return (
    <div>
      {/* Trigger — property-row style */}
      <button
        onClick={() => { setOpen(o => { if (o) setShowMonthlyPicker(false); return !o }) }}
        className="flex items-center min-h-[44px] w-full text-left px-3.5 gap-3"
      >
        <span className={PROP_LABEL}>Repeat</span>
        <div className="flex-1 flex items-center justify-end gap-1.5 text-sm text-td-fg dark:text-tn-fg">
          <span className={recurrence ? '' : 'text-td-muted/40 dark:text-tn-muted/40'}>
            {label || 'None'}
          </span>
          <ChevronRight
            size={12}
            className={`text-td-muted/30 dark:text-tn-muted/30 shrink-0 transition-transform duration-fast ${open ? 'rotate-90' : ''}`}
          />
        </div>
      </button>

      {/* Inline accordion — preset list */}
      {open && (
        <div className="border-t border-td-border/30 dark:border-tn-border/30">
          <div className="px-3 py-1.5 space-y-0.5">
            {RECUR_PRESETS.map(opt => (
              <button
                key={opt.label}
                onClick={() => selectPreset(opt.value)}
                className={`w-full text-left text-xs px-2.5 py-2 rounded-lg transition-colors duration-fast
                  ${isPresetActive(opt)
                    ? 'text-td-teal dark:text-tn-teal font-semibold bg-td-teal/5 dark:bg-tn-teal/5'
                    : 'text-td-fg dark:text-tn-fg hover:bg-td-border/30 dark:hover:bg-tn-border/30'}`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {isWeekly && (
            <div className="border-t border-td-border/30 dark:border-tn-border/30 px-3.5 py-2.5 space-y-1.5">
              <label className={`block ${MICRO_LABEL}`}>Repeat on</label>
              <div className="flex gap-1">
                {WEEK_DAYS.map(({ code, label: lbl }) => (
                  <button
                    key={code}
                    onClick={() => toggleDay(code)}
                    className={`flex-1 py-1 rounded text-[11px] font-medium transition-colors duration-fast
                      ${activeDays.has(code)
                        ? 'bg-td-teal dark:bg-tn-teal text-white'
                        : 'bg-td-border/20 dark:bg-tn-border/20 text-td-muted dark:text-tn-muted hover:bg-td-border/40 dark:hover:bg-tn-border/40'}`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            </div>
          )}

          {(showMonthlyPicker || isMonthlyDom) && (
            <div className="border-t border-td-border/30 dark:border-tn-border/30 px-3.5 py-2.5 space-y-1.5">
              <label className={`block ${MICRO_LABEL}`}>Monthly on day</label>
              <div className="flex gap-2">
                <input
                  type="number" min="1" max="31"
                  value={domInput || (currentDom && currentDom > 0 ? currentDom : '')}
                  onChange={e => setDomInput(e.target.value)}
                  placeholder={currentDom && currentDom > 0 ? String(currentDom) : '1–31'}
                  className="flex-1 bg-td-surface dark:bg-tn-surface text-td-fg dark:text-tn-fg text-xs rounded-lg px-2 py-1.5 outline-none border border-td-border/50 dark:border-tn-border/50"
                />
                <button
                  onClick={applyDom}
                  className="px-3 py-1.5 bg-td-teal/10 dark:bg-tn-teal/10 text-td-teal dark:text-tn-teal text-xs rounded-lg hover:bg-td-teal/20 dark:hover:bg-tn-teal/20 font-medium"
                >
                  Set
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Stop repeating on — shown when any recurrence is active */}
      {recurrence && (
        <div className="border-t border-td-border/30 dark:border-tn-border/30 px-3.5 py-2.5 space-y-1.5">
          <label className={`block ${MICRO_LABEL}`}>Stop repeating on</label>
          <DateTimePicker
            date={recurrenceEnd || ''}
            placeholder="No end date"
            onClear={() => onChange({ recurrence_end: null })}
            onChange={({ date: d }) => { if (d !== undefined) onChange({ recurrence_end: d || null }) }}
          />
        </div>
      )}
    </div>
  )
}


function SubtaskRow({ sub, taskId }) {
  const { dispatch, toast } = useApp()
  const { updateTask } = useTasks()

  const toggle = async () => {
    if (sub.linked_task_id) {
      await updateTask(sub.linked_task_id, { status: isSubtaskDone(sub) ? 'todo' : 'done' })
      return
    }
    try {
      await api.updateSubtask(taskId, sub.id, { completed: !sub.completed })
      const task = await api.getTask(taskId)
      if (task) dispatch({ type: 'UPDATE_TASK', payload: task })
    } catch { toast('Failed to update subtask') }
  }

  const del = async () => {
    try {
      await api.deleteSubtask(taskId, sub.id)
      const task = await api.getTask(taskId)
      if (task) dispatch({ type: 'UPDATE_TASK', payload: task })
    } catch { toast('Failed to delete subtask') }
  }

  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(sub.title)
  const editRef = useRef(null)

  useEffect(() => {
    if (editing) {
      editRef.current?.focus()
      editRef.current?.select()
    }
  }, [editing])

  const startEdit = () => { setDraft(sub.title); setEditing(true) }
  const cancelEdit = () => { setDraft(sub.title); setEditing(false) }

  const saveEdit = async () => {
    const next = draft.trim()
    if (!next || next === sub.title) { cancelEdit(); return }
    try {
      await api.updateSubtask(taskId, sub.id, { title: next })
      const task = await api.getTask(taskId)
      if (task) dispatch({ type: 'UPDATE_TASK', payload: task })
      setEditing(false)
    } catch {
      toast('Failed to rename subtask')
      cancelEdit()
    }
  }

  const isDone = isSubtaskDone(sub)

  return (
    <div className="flex items-center gap-1 group">
      {/* 44px hit target on touch; compact bubble on desktop */}
      <button onClick={toggle} aria-label={isDone ? 'Mark subtask incomplete' : 'Mark subtask complete'}
        className="shrink-0 flex items-center justify-center w-11 h-11 md:w-5 md:h-5">
        <span className={`w-5 h-5 md:w-4 md:h-4 rounded-full border-2 flex items-center justify-center transition-all
          ${isDone ? 'bg-td-green/20 dark:bg-tn-green/20 border-td-green dark:border-tn-green' : 'border-td-muted/40 dark:border-tn-muted/40 hover:border-td-blue dark:border-tn-blue'}`}>
          {isDone && <Check size={10} color="#9ece6a" strokeWidth={3} />}
        </span>
      </button>

      {sub.linked_task_id ? (
        <button
          onClick={() => dispatch({ type: 'SELECT_TASK', payload: sub.linked_task_id })}
          className="flex-1 flex items-center gap-1.5 text-left hover:text-td-blue dark:hover:text-tn-blue transition-colors min-w-0"
        >
          <span className={`w-2 h-2 rounded-full shrink-0 ${STATUS_DOT[sub.linked_task_status || 'todo']}`} />
          <span className={`text-sm truncate ${isDone ? 'line-through text-td-muted dark:text-tn-muted' : 'text-td-fg dark:text-tn-fg'}`}>
            {sub.linked_task_title || sub.title}
          </span>
          <ExternalLink size={10} className="shrink-0 opacity-40" />
        </button>
      ) : editing ? (
        <input
          ref={editRef}
          type="text"
          value={draft}
          onChange={e => setDraft(e.target.value)}
          onKeyDown={e => {
            if (e.key === 'Enter') saveEdit()
            if (e.key === 'Escape') cancelEdit()
          }}
          onBlur={saveEdit}
          aria-label="Edit subtask title"
          className="flex-1 bg-td-surface dark:bg-tn-surface text-td-fg dark:text-tn-fg text-sm rounded-md px-2 min-h-9 outline-none border border-td-border/50 dark:border-tn-border/50"
        />
      ) : (
        <span className={`flex-1 text-sm ${sub.completed ? 'line-through text-td-muted dark:text-tn-muted' : 'text-td-fg dark:text-tn-fg'}`}>
          {sub.title}
        </span>
      )}

      {/* Edit — plain subtasks only; same touch-visible / hover-reveal pattern as delete. */}
      {!sub.linked_task_id && !editing && (
        <button onClick={startEdit} aria-label="Edit subtask"
          className="shrink-0 flex items-center justify-center w-11 h-11 md:w-6 md:h-6
            opacity-100 md:opacity-0 md:group-hover:opacity-100 transition-opacity
            text-td-muted/50 dark:text-tn-muted/50 hover:text-td-blue dark:hover:text-tn-blue">
          <Pencil size={15} className="md:w-3 md:h-3" />
        </button>
      )}

      {/* Always visible on touch (no hover); hover-reveal on desktop. 44px hit target on mobile. */}
      <button onClick={del} aria-label="Delete subtask"
        className="shrink-0 flex items-center justify-center w-11 h-11 md:w-6 md:h-6
          opacity-100 md:opacity-0 md:group-hover:opacity-100 transition-opacity
          text-td-muted/50 dark:text-tn-muted/50 hover:text-td-red dark:hover:text-tn-red">
        <X size={16} className="md:w-3 md:h-3" />
      </button>
    </div>
  )
}

function LinksSection({ task, onUpdate }) {
  const { state } = useApp()
  const isDark = state.theme === 'dark'
  const [adding, setAdding] = useState(false)
  const [urlInput, setUrlInput] = useState('')

  const links = task.links || []

  const addLink = async () => {
    if (!urlInput.trim()) return
    const url = urlInput.trim()
    const newLink = { url, label: getLinkLabel(url) }
    const updated = await api.updateTask(task.id, { links: [...links, newLink] })
    if (updated) onUpdate(updated)
    setAdding(false)
    setUrlInput('')
  }

  const removeLink = async (i) => {
    const next = links.filter((_, idx) => idx !== i)
    const updated = await api.updateTask(task.id, { links: next })
    if (updated) onUpdate(updated)
  }

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between">
        <label className={MICRO_LABEL}>Links</label>
        {!adding && (
          <button onClick={() => setAdding(true)}
            className="text-[10px] text-td-muted/50 dark:text-tn-muted/50 hover:text-td-amber dark:hover:text-tn-amber transition-colors">
            + Add link
          </button>
        )}
      </div>

      {links.map((link, i) => {
        const s = getLinkStyle(link.url, isDark)
        return (
          <div key={i} className="flex items-center gap-2">
            <a href={link.url} target="_blank" rel="noopener noreferrer"
              className="flex-1 flex items-center gap-2 text-xs px-3 py-2 rounded-lg hover:opacity-80 transition-opacity"
              style={{ color: s.color, background: s.bg }}>
              <LinkIcon url={link.url} size={12} />
              <span>{getLinkLabel(link.url)}</span>
              <ChevronRight size={12} className="ml-auto shrink-0 opacity-50" />
            </a>
            <button onClick={() => removeLink(i)}
              className="p-1.5 text-td-muted/40 dark:text-tn-muted/40 hover:text-td-red dark:hover:text-tn-red transition-colors">
              <X size={13} />
            </button>
          </div>
        )
      })}

      {adding && (
        <div className="space-y-2">
          <input autoFocus
            type="text" value={urlInput} onChange={e => setUrlInput(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter') addLink(); if (e.key === 'Escape') setAdding(false) }}
            placeholder="https:// or obsidian://"
            className="w-full bg-td-surface dark:bg-tn-surface text-td-fg dark:text-tn-fg text-xs
              rounded-lg px-2.5 py-2 outline-none border border-td-border/50 dark:border-tn-border/50
              placeholder-td-muted/30 dark:placeholder-tn-muted/30 font-mono"
          />
          <div className="flex gap-2">
            <button onClick={() => setAdding(false)}
              className="flex-1 py-1.5 text-xs text-td-muted dark:text-tn-muted bg-td-surface dark:bg-tn-surface rounded-lg border border-td-border/50 dark:border-tn-border/50">
              Cancel
            </button>
            <button onClick={addLink} disabled={!urlInput.trim()}
              className="flex-1 py-1.5 text-xs font-medium rounded-lg disabled:opacity-40
                bg-td-amber dark:bg-tn-amber text-white">
              Add
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

function TagCombobox({ tags, onChange }) {
  const [input, setInput] = useState('')
  const [allTags, setAllTags] = useState([])
  const [open, setOpen] = useState(false)
  const inputRef = useRef(null)

  useEffect(() => {
    api.getTags().then(t => { if (t) setAllTags(t) }).catch(() => {})
  }, [])

  const suggestions = allTags.filter(t =>
    !tags.includes(t) && t.toLowerCase().includes(input.toLowerCase())
  )

  const addTag = (raw) => {
    const t = (raw || input).trim().replace(/^@/, '')
    if (t && !tags.includes(t)) onChange([...tags, t])
    setInput('')
  }

  const removeTag = (t) => onChange(tags.filter(x => x !== t))

  return (
    <div className="space-y-1.5">
      {tags.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {tags.map(t => (
            <span key={t} className="flex items-center gap-1 text-[11px] bg-td-purple/10 dark:bg-tn-purple/10 text-td-purple dark:text-tn-purple px-2 py-0.5 rounded-lg">
              @{t}
              <button onClick={() => removeTag(t)} className="hover:text-td-red dark:text-tn-red"><X size={10} /></button>
            </span>
          ))}
        </div>
      )}
      {!open ? <button type="button" onClick={() => { setOpen(true); requestAnimationFrame(() => inputRef.current?.focus()) }} className="inline-flex items-center gap-1 text-[10px] text-td-muted/60 dark:text-tn-muted/60 hover:text-td-blue dark:hover:text-tn-blue"><Plus size={12} /> Add tag</button> : <div className="relative">
        <div className="flex gap-2">
          <input
            ref={inputRef}
            type="text" value={input}
            onChange={e => { setInput(e.target.value); setOpen(true) }}
            onKeyDown={e => {
              if (e.key === 'Enter') { e.preventDefault(); addTag() }
              if (e.key === 'Escape') { setOpen(false); setInput('') }
            }}
            onFocus={() => setOpen(true)}
            onBlur={() => setTimeout(() => { if (!inputRef.current?.matches(':focus')) setOpen(true) }, 150)}
            placeholder="Add tag…"
            className="flex-1 bg-td-surface dark:bg-tn-surface text-td-fg dark:text-tn-fg text-xs rounded-lg px-2.5 py-2 outline-none border border-td-border/50 dark:border-tn-border/50 placeholder-td-muted/40 dark:placeholder-tn-muted/40"
          />
          <button onClick={() => addTag()} className="px-3 py-2 bg-td-surface dark:bg-tn-surface text-td-muted dark:text-tn-muted hover:text-td-blue dark:text-tn-blue rounded-lg text-xs border border-td-border/50 dark:border-tn-border/50">
            <Plus size={12} />
          </button>
        </div>
        {open && suggestions.length > 0 && (
          <div className="absolute left-0 right-10 top-full mt-1 z-20 rounded-xl border border-td-border dark:border-tn-border bg-white dark:bg-tn-bg2 shadow-e2 overflow-hidden max-h-40 overflow-y-auto">
            {suggestions.map(t => (
              <button key={t} onMouseDown={() => addTag(t)}
                className="w-full text-left text-xs px-3 py-2 hover:bg-td-surface dark:hover:bg-tn-surface text-td-purple dark:text-tn-purple transition-colors">
                @{t}
              </button>
            ))}
          </div>
        )}
      </div>}
    </div>
  )
}

export function TaskDetail() {
  const { state, dispatch, confirm, toast } = useApp()
  const { updateTask, deleteTask } = useTasks()
  const task = state.tasks.find(t => t.id === state.selectedTaskId)
  const taskOpen = !!state.selectedTaskId

  const [title, setTitle]               = useState('')
  const [description, setDescription]   = useState('')
  const [descExpanded, setDescExpanded] = useState(false)
  const [descEditing, setDescEditing] = useState(false)
  const [status, setStatus]             = useState('todo')
  const [dueDate, setDueDate]           = useState('')
  const [dueTime, setDueTime]           = useState('')
  const [projectId, setProjectId]       = useState('')
  const [tags, setTags]                 = useState([])
  const [priority, setPriority]         = useState('medium')
  const [assignedTo, setAssignedTo]     = useState('')
  const [recurrence, setRecurrence]     = useState(null)
  const [recurrenceEnd, setRecurrenceEnd] = useState('')
  const [subtaskInput, setSubtaskInput] = useState('')
  const [subtaskResults, setSubtaskResults] = useState([])
  const [subtaskAdding, setSubtaskAdding] = useState(false)
  const [aiOpen, setAiOpen] = useState(false)
  const [keyboardHeight, setKeyboardHeight] = useState(0)
  const [saveIndicator, setSaveIndicator] = useState('idle') // 'idle' | 'saving' | 'saved'
  const subtaskDebounce = useRef(null)
  const subtaskInputRef = useRef(null)
  const inFlight = useRef(0)
  const saveTimer = useRef(null)

  const autoSave = useCallback(async (id, data) => {
    inFlight.current++
    setSaveIndicator('saving')
    clearTimeout(saveTimer.current)
    try {
      await updateTask(id, data)
    } finally {
      inFlight.current--
      if (inFlight.current === 0) {
        setSaveIndicator('saved')
        saveTimer.current = setTimeout(() => setSaveIndicator('idle'), 2000)
      }
    }
  }, [updateTask])

  useEffect(() => {
    if (!task) return
    setTitle(task.title || '')
    setDescription(task.description || '')
    setDescExpanded(false)
    setStatus(task.status || 'todo')
    setDueDate(task.due_date || '')
    setDueTime(task.due_time || '')
    setProjectId(task.project_id || '')
    setTags(task.tags || [])
    setPriority(task.priority || 'medium')
    setAssignedTo(task.assigned_to || '')
    setRecurrence(task.recurrence || null)
    setRecurrenceEnd(task.recurrence_end || '')
  }, [task?.id])

  // Track mobile keyboard height via visualViewport so the fixed sheet is pinned
  // to the visual viewport instead of extending under the iOS on-screen keyboard.
  useEffect(() => {
    if (!taskOpen) {
      setKeyboardHeight(0)
      return
    }
    const vv = window.visualViewport
    if (!vv) return
    const update = () => {
      const kh = Math.max(0, window.innerHeight - vv.height - vv.offsetTop)
      setKeyboardHeight(kh)
    }
    vv.addEventListener('resize', update)
    vv.addEventListener('scroll', update)
    update()
    return () => {
      vv.removeEventListener('resize', update)
      vv.removeEventListener('scroll', update)
    }
  }, [taskOpen])

  const close = () => dispatch({ type: 'SELECT_TASK', payload: null })

  const { dragRef, sheetRef, offset: sheetOffset, phase: sheetPhase } = useSheetDismiss({
    onDismiss: close,
  })

  if (!task) return null

  const handleDelete = () => {
    confirm('Delete this task?', () => {
      deleteTask(task.id)
      dispatch({ type: 'SELECT_TASK', payload: null })
    })
  }

  // ── Subtasks ────────────────────────────────────────────────
  const handleSubtaskInput = (e) => {
    const val = e.target.value
    setSubtaskInput(val)
    clearTimeout(subtaskDebounce.current)
    if (val.length >= 3) {
      subtaskDebounce.current = setTimeout(async () => {
        const results = await api.searchTasks(val, task.id).catch(() => [])
        setSubtaskResults(results || [])
      }, 150)
    } else {
      setSubtaskResults([])
    }
  }

  const addSubtask = async () => {
    if (!subtaskInput.trim()) return
    try {
      const updated = await api.createSubtask(task.id, { title: subtaskInput.trim(), nlp: true })
      if (updated) dispatch({ type: 'UPDATE_TASK', payload: updated })
      setSubtaskInput('')
      setSubtaskResults([])
      // Keep focus so several subtasks can be added in a row without re-tapping the field
      subtaskInputRef.current?.focus()
    } catch { toast('Failed to add subtask') }
  }

  const linkSubtask = async (linkedTaskId) => {
    try {
      const updated = await api.createSubtask(task.id, { linked_task_id: linkedTaskId })
      if (updated) dispatch({ type: 'UPDATE_TASK', payload: updated })
      setSubtaskInput('')
      setSubtaskResults([])
    } catch { toast('Failed to link task') }
  }

  // Derived display values for property rows
  const projectName   = (() => {
    const p = state.projects.find(x => x.id === projectId)
    if (!p) return 'No project'
    const parent = p.parent_id ? state.projects.find(x => x.id === p.parent_id) : null
    return parent ? `${parent.name} / ${p.name}` : p.name
  })()
  const assigneeUser  = state.users.find(u => u.id === assignedTo)
  const assigneeName  = assigneeUser?.display_name || assigneeUser?.username || 'Unassigned'
  const dueDateOverdue = isOverdue({ due_date: dueDate, status })
  const statusOptions = STATUSES.map(s => ({
    value: s,
    label: STATUS_DISPLAY_LABELS[s] || s,
    dotClass: STATUS_DOT[s],
  }))
  const projectOptions = (() => {
    const list = state.projects.filter(p => p.id !== 'inbox')
    const ids = new Set(list.map(p => p.id))
    const roots = list.filter(p => !p.parent_id || !ids.has(p.parent_id))
    return [
      { value: '', label: 'No project' },
      ...roots.flatMap(r => [
        { value: r.id, label: r.name, depth: 0 },
        ...list.filter(c => c.parent_id === r.id).map(c => ({ value: c.id, label: c.name, depth: 1 })),
      ]),
    ]
  })()
  const assigneeOptions = [
    { value: '', label: 'Unassigned' },
    ...state.users.map(u => ({ value: u.id, label: u.display_name || u.username })),
  ]

  return (
    <>
      {/* Mobile backdrop */}
      <div
        className="md:hidden fixed inset-0 z-[96] bg-black/40 animate-fade-in"
        style={sheetOffset ? { opacity: Math.max(0, 1 - sheetOffset / 400) } : undefined}
        onClick={close}
      />

      <aside
        ref={sheetRef}
        style={{
          bottom: keyboardHeight,
          transform: sheetOffset ? `translateY(${sheetOffset}px)` : undefined,
          transition: sheetPhase === 'snapping'
            ? 'transform 260ms cubic-bezier(0.32, 0.72, 0, 1)'
            : 'none',
        }}
        className="
        fixed inset-x-0 bottom-0 top-20 z-[97] animate-slide-up rounded-t-2xl
        md:relative md:inset-auto md:animate-none md:rounded-none md:w-80 lg:w-96 xl:w-[28rem] 2xl:w-[32rem] md:z-auto md:border-l md:border-td-border dark:border-tn-border md:transform-none
        bg-td-bg2 dark:bg-tn-bg2 flex flex-col overflow-hidden
      ">
        {/* Drag-to-dismiss zone — grabber and header act as one pull target on mobile */}
        <div ref={dragRef} className="shrink-0 touch-pan-y">
          {/* Grabber — mobile only */}
          <div className="md:hidden flex justify-center py-2.5 cursor-grab active:cursor-grabbing">
            <div className="w-10 h-1 rounded-full bg-td-border dark:bg-tn-border" />
          </div>

          {/* Header */}
          <div className="flex items-center justify-between px-4 py-3.5 border-b border-td-border/50 dark:border-tn-border/50">
            <button onClick={close} className="text-td-muted dark:text-tn-muted hover:text-td-fg dark:text-tn-fg transition-colors">
              <X size={18} />
            </button>
            <span className="text-[11px] transition-opacity duration-300"
              style={{ opacity: saveIndicator === 'idle' ? 0 : 1 }}>
              {saveIndicator === 'saving'
                ? <span className="text-td-muted dark:text-tn-muted">Saving…</span>
                : <span className="text-td-green dark:text-tn-green">Saved ✓</span>}
            </span>
            <button onClick={handleDelete} className="text-td-muted/50 dark:text-tn-muted/50 hover:text-td-red dark:hover:text-tn-red transition-colors p-1">
              <Trash2 size={16} />
            </button>
          </div>
        </div>

        {/* Scrollable content */}
        <div className="flex-1 overflow-y-auto overscroll-contain px-4 py-4 space-y-4"
          style={{ paddingBottom: 'calc(32px + env(safe-area-inset-bottom, 0px))' }}>

          {/* Title */}
          <div className="space-y-1">
            <div className="flex items-center justify-between gap-2">
              <label className={MICRO_LABEL}>Task Name</label>
              <TaskKey task={task} copyable />
            </div>
            <textarea
              value={title}
              onChange={e => setTitle(e.target.value)}
              onBlur={() => { if (title !== task.title) autoSave(task.id, { title }) }}
              rows={2}
              className="w-full bg-td-surface dark:bg-tn-surface text-td-fg dark:text-tn-fg text-base font-medium resize-none outline-none leading-snug rounded-lg px-3 py-2.5 border border-td-border/50 dark:border-tn-border/50 placeholder-td-muted/40 dark:placeholder-tn-muted/40"
              placeholder="Task title"
            />
          </div>

          {/* Description opens in a separate reading/editing modal. */}
          <div className="space-y-1">
            <button
              type="button"
              aria-label={description.trim() ? 'Expand task description' : 'Add task description'}
              aria-expanded={descExpanded}
              onClick={() => { setDescExpanded(true); setDescEditing(false) }}
              className="group flex w-full items-center gap-2 rounded-lg border border-td-border/50 dark:border-tn-border/50 bg-td-surface/60 dark:bg-tn-surface/60 px-3 py-2.5 text-left text-sm text-td-muted dark:text-tn-muted transition-colors hover:border-td-blue/40 dark:hover:border-tn-blue/40 hover:bg-td-surface dark:hover:bg-tn-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-td-blue dark:focus-visible:ring-tn-blue"
            >
              {description.trim() ? <><span className="shrink-0 text-[10px] font-semibold tracking-wider uppercase text-td-muted dark:text-tn-muted">Description</span><span className="min-w-0 flex-1 truncate">{descriptionExcerpt(description)}</span></> : <><Plus size={14} className="shrink-0" /><span className="flex-1">Add description</span></>}
              <ChevronDown size={15} className="shrink-0 opacity-60 transition-transform group-hover:translate-y-0.5" />
            </button>
          </div>

          {/* Subtasks — promoted directly under the title */}
          <div className="space-y-1.5">
            <label className={MICRO_LABEL}>
              Subtasks {task.subtasks?.length > 0 && `(${task.subtasks.filter(isSubtaskDone).length}/${task.subtasks.length})`}
            </label>
            <div className="divide-y divide-td-border/30 dark:divide-tn-border/30">
              {(task.subtasks || []).map(s => (
                <SubtaskRow key={s.id} sub={s} taskId={task.id} />
              ))}
            </div>
            <div className="relative">
              {subtaskResults.length > 0 && (
                <div className="absolute bottom-full left-0 right-0 mb-1 z-20 rounded-xl border border-td-border dark:border-tn-border bg-white dark:bg-tn-bg2 shadow-e2 overflow-hidden max-h-40 overflow-y-auto">
                  {subtaskResults.map(t => (
                    <button key={t.id} onMouseDown={() => linkSubtask(t.id)}
                      className="w-full text-left text-sm px-3 min-h-11 hover:bg-td-surface dark:hover:bg-tn-surface flex items-center gap-2 transition-colors">
                      <span className={`w-2 h-2 rounded-full shrink-0 ${STATUS_DOT[t.status] || STATUS_DOT.todo}`} />
                      <span className="text-td-fg dark:text-tn-fg truncate">{t.title}</span>
                    </button>
                  ))}
                </div>
              )}
              {!subtaskAdding ? <button type="button" onClick={() => { setSubtaskAdding(true); requestAnimationFrame(() => subtaskInputRef.current?.focus()) }} className="inline-flex items-center gap-1 text-[10px] text-td-muted/60 dark:text-tn-muted/60 hover:text-td-blue dark:hover:text-tn-blue"><Plus size={12} /> Add subtask</button> : <div className="flex gap-2">
                <input
                  ref={subtaskInputRef}
                  type="text" value={subtaskInput}
                  onChange={handleSubtaskInput}
                  onKeyDown={e => {
                    if (e.key === 'Enter') addSubtask()
                    if (e.key === 'Escape') setSubtaskResults([])
                  }}
                  onBlur={() => setTimeout(() => setSubtaskResults([]), 150)}
                  placeholder="Add subtask or search tasks…"
                  className="flex-1 bg-td-surface dark:bg-tn-surface text-td-fg dark:text-tn-fg text-sm rounded-lg px-3 min-h-11 outline-none border border-td-border/50 dark:border-tn-border/50 placeholder-td-muted/40 dark:placeholder-tn-muted/40"
                />
                {/* preventDefault keeps focus in the input so the mobile keyboard stays up for the next subtask */}
                <button onMouseDown={e => e.preventDefault()} onClick={addSubtask} aria-label="Add subtask"
                  className="shrink-0 flex items-center justify-center px-4 min-h-11 bg-td-surface dark:bg-tn-surface text-td-muted dark:text-tn-muted hover:text-td-blue dark:hover:text-tn-blue rounded-lg border border-td-border/50 dark:border-tn-border/50">
                  <Plus size={16} />
                </button>
              </div>}
            </div>
          </div>

          {/* AI result chip */}
          {task.has_ai_result && (
            <button
              onClick={() => setAiOpen(true)}
              className="flex items-center gap-1.5 w-full px-3 py-2 rounded-xl text-sm font-medium
                text-td-purple dark:text-tn-purple bg-td-purple/10 dark:bg-tn-purple/10
                hover:bg-td-purple/20 dark:hover:bg-tn-purple/20 transition-colors"
            >
              <Sparkles size={13} />
              View AI Result
            </button>
          )}

          {/* ── Property sheet card ────────────────────────────────────── */}
          {/* No overflow-hidden so absolute popover (DateTimePicker) isn't clipped */}
          <div className="rounded-xl border border-td-border/50 dark:border-tn-border/50 divide-y divide-td-border/30 dark:divide-tn-border/30 bg-td-surface dark:bg-tn-surface">

            {/* Project — overlay Select */}
            <PropertyRow label="Project">
              <span className="truncate text-td-fg dark:text-tn-fg">{projectName}</span>
              <ChevronRight size={12} className="text-td-muted/30 dark:text-tn-muted/30 shrink-0" />
              <Select value={projectId} onChange={v => { const next = v || 'inbox'; setProjectId(next); autoSave(task.id, { project_id: next }) }} options={projectOptions} variant="overlay" ariaLabel="Project" title="Project" />
            </PropertyRow>

            {/* Status — overlay Select makes the whole row tappable */}
            <PropertyRow label="Status">
              <span className={`w-2 h-2 rounded-full shrink-0 ${STATUS_DOT[status]}`} />
              <span>{STATUS_DISPLAY_LABELS[status] || status}</span>
              <ChevronRight size={12} className="text-td-muted/30 dark:text-tn-muted/30 shrink-0" />
              <Select value={status} onChange={v => { setStatus(v); autoSave(task.id, { status: v }) }} options={statusOptions} variant="overlay" ariaLabel="Status" title="Status" />
            </PropertyRow>

            {/* Due Date — renderTrigger gives DateTimePicker a property-row trigger */}
            <DateTimePicker
              date={dueDate}
              time={dueTime}
              onChange={({ date: d, time: t }) => {
                if (d !== undefined) { setDueDate(d); autoSave(task.id, { due_date: d || null }) }
                if (t !== undefined) { setDueTime(t); autoSave(task.id, { due_time: t || null }) }
              }}
              renderTrigger={({ open, setOpen }) => (
                <div className="flex items-center min-h-[44px] px-3.5 gap-3">
                  <span className={PROP_LABEL}>Due</span>
                  <button
                    type="button"
                    onClick={() => setOpen(o => !o)}
                    className="flex-1 flex items-center justify-end gap-1.5 text-sm min-w-0 text-left"
                  >
                    {dueDate ? (
                      <span className={dueDateOverdue ? 'text-td-red dark:text-tn-red' : 'text-td-fg dark:text-tn-fg'}>
                        {formatDate(dueDate)}{dueTime ? ` · ${fmtTime(dueTime)}` : ''}
                      </span>
                    ) : (
                      <span className="text-td-muted/40 dark:text-tn-muted/40">Set date</span>
                    )}
                    <ChevronRight
                      size={12}
                      className={`text-td-muted/30 dark:text-tn-muted/30 shrink-0 transition-transform duration-fast ${open ? 'rotate-90' : ''}`}
                    />
                  </button>
                  {dueDate && (
                    <button
                      type="button"
                      onClick={() => { setDueDate(''); setDueTime(''); autoSave(task.id, { due_date: null, due_time: null }) }}
                      className="shrink-0 p-1 text-td-muted/40 dark:text-tn-muted/40 hover:text-td-red dark:hover:text-tn-red transition-colors"
                    >
                      <X size={12} />
                    </button>
                  )}
                </div>
              )}
            />

            {/* Recurrence — inline accordion */}
            {dueDate && <RecurrenceEditor
              recurrence={recurrence}
              recurrenceEnd={recurrenceEnd}
              onChange={({ recurrence: r, recurrence_end: re }) => {
                const overrides = {}
                if (r !== undefined) { setRecurrence(r); overrides.recurrence = r || null }
                if (re !== undefined) { setRecurrenceEnd(re || ''); overrides.recurrence_end = re || null }
                if (Object.keys(overrides).length) autoSave(task.id, overrides)
              }}
            />}

            {/* Assignee — overlay Select */}
            <PropertyRow label="Assignee">
              <span className={`truncate ${assignedTo ? 'text-td-fg dark:text-tn-fg' : 'text-td-muted/40 dark:text-tn-muted/40'}`}>
                {assigneeName}
              </span>
              <ChevronRight size={12} className="text-td-muted/30 dark:text-tn-muted/30 shrink-0" />
              <Select
                value={assignedTo}
                onChange={v => {
                  const next = v || null
                  setAssignedTo(next || '')
                  autoSave(task.id, { assigned_to: next })
                }}
                options={assigneeOptions}
                variant="overlay"
                ariaLabel="Assignee"
                title="Assignee"
              />
            </PropertyRow>

          </div>
          {/* ── End property sheet card ───────────────────────────────── */}

          {/* Priority — segmented buttons, kept full-width */}
          <div className="space-y-1.5">
            <label className={MICRO_LABEL}>Priority</label>
            <div className="flex gap-1">
              {PRIORITIES.map(p => {
                const active = priority === p
                const color = priorityColor(p)
                return (
                  <button
                    key={p}
                    onClick={() => { setPriority(p); autoSave(task.id, { priority: p }) }}
                    className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-xs font-medium transition-colors border
                      ${active
                        ? 'border-transparent text-white'
                        : 'border-td-border/50 dark:border-tn-border/50 text-td-muted dark:text-tn-muted hover:text-td-fg dark:hover:text-tn-fg bg-td-surface dark:bg-tn-surface'}`}
                    style={active ? { background: color } : {}}
                  >
                    <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ background: active ? 'white' : color }} />
                    {p.charAt(0).toUpperCase() + p.slice(1)}
                  </button>
                )
              })}
            </div>
          </div>

          {/* Tags */}
          <div className="space-y-1.5">
            <label className={MICRO_LABEL}>Tags</label>
            <TagCombobox
              tags={tags}
              onChange={next => { setTags(next); autoSave(task.id, { tags: next }) }}
            />
          </div>

          {/* Links */}
          <LinksSection task={task} onUpdate={updated => dispatch({ type: 'UPDATE_TASK', payload: updated })} />

          {/* Meta */}
          <div className="text-[10px] text-td-muted/40 dark:text-tn-muted/40 pt-2">
            Created {new Date(task.created_at).toLocaleDateString()}
          </div>
        </div>
      </aside>

      {descExpanded && <DescriptionModal
        description={description}
        editing={descEditing}
        onChange={setDescription}
        onEditingChange={setDescEditing}
        onClose={() => { setDescExpanded(false); setDescEditing(false) }}
        onSave={() => { if (description !== (task.description || '')) autoSave(task.id, { description }) }}
      />}
      {aiOpen && <AiResultModal taskId={task.id} onClose={() => setAiOpen(false)} />}
    </>
  )
}
