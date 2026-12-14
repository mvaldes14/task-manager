import { createContext, useContext, useReducer, useCallback, useEffect, useRef } from 'react'
import { isOverdue, isToday, syncLinkedTaskStatuses } from '../utils'
import { getStoredThemeMode, resolveThemeMode } from '../theme'

const AppContext = createContext(null)

// Table mode is desktop-only. A persisted 'table' selection loaded on a narrow
// viewport falls back to list so a phone never lands in a horizontally-scrolling
// grid it has no toggle to escape from.
function initialViewMode() {
  const saved = localStorage.getItem('td-view-mode')
  if (!saved) return 'list'
  if (saved === 'table' && typeof window !== 'undefined' && window.innerWidth < 768) return 'list'
  return saved
}

const initialThemeMode = getStoredThemeMode()

const initialState = {
  // Data
  tasks: [],
  projects: [],
  currentUser: null,  // {id, username, display_name, is_admin, has_avatar}
  users: [],          // [{id, username, display_name, is_admin, has_avatar}]
  // Navigation
  view: localStorage.getItem('td-view') || 'inbox',  // inbox | today | upcoming | overdue | all | calendar | dashboard | project:<id>
  viewMode: initialViewMode(),   // list | board | table
  // Detail panel
  selectedTaskId: null,
  // UI
  sidebarOpen: false,
  sidebarCollapsed: localStorage.getItem('td-sidebar-collapsed') === 'true',
  showShortcuts: false,
  searchOpen: false,
  fabOpen: false,
  fabTargetStatus: 'todo',
  fabDraft: null,
  toast: null,
  confirm: null,            // { message, onOk }
  // Calendar
  calYear: new Date().getFullYear(),
  calMonth: new Date().getMonth(),
  calDay: new Date().getDate(),
  calView: localStorage.getItem('td-cal-view') || 'month',
  upcomingRange: localStorage.getItem('td-upcoming-range') || '7',  // '7' | '14'
  // Loading
  tasksLoaded: false,
  // Settings
  themeMode: initialThemeMode,
  theme: resolveThemeMode(initialThemeMode),
  otelEndpoint: '',
  aiWebhookUrl: '',
  taskKeyPrefix: 'DO',
}

function reducer(state, action) {
  switch (action.type) {
    case 'SET_TASKS':        return { ...state, tasks: syncLinkedTaskStatuses(action.payload) }
    case 'SET_PROJECTS':     return { ...state, projects: action.payload }
    case 'SET_CURRENT_USER': return { ...state, currentUser: action.payload }
    case 'SET_USERS':        return { ...state, users: action.payload }
    case 'ADD_TASK':        return { ...state, tasks: syncLinkedTaskStatuses([action.payload, ...state.tasks]) }
    case 'UPDATE_TASK':     return { ...state, tasks: syncLinkedTaskStatuses(state.tasks.map(t => t.id === action.payload.id ? { ...t, ...action.payload } : t)) }
    case 'DELETE_TASK':     return { ...state, tasks: state.tasks.filter(t => t.id !== action.payload), selectedTaskId: state.selectedTaskId === action.payload ? null : state.selectedTaskId }
    case 'ADD_PROJECT':     return { ...state, projects: [...state.projects, action.payload] }
    case 'UPDATE_PROJECT':  return { ...state, projects: state.projects.map(p => p.id === action.payload.id ? { ...p, ...action.payload } : p) }
    case 'DELETE_PROJECT':  return { ...state, projects: state.projects.filter(p => p.id !== action.payload) }
    case 'SET_VIEW': {
      localStorage.setItem('td-view', action.payload)
      return { ...state, view: action.payload, sidebarOpen: false, selectedTaskId: null }
    }
    case 'SET_VIEW_MODE': {
      localStorage.setItem('td-view-mode', action.payload)
      return { ...state, viewMode: action.payload }
    }
    case 'SELECT_TASK':     return { ...state, selectedTaskId: action.payload }
    case 'SET_SIDEBAR':     return { ...state, sidebarOpen: action.payload }
    case 'TOGGLE_SHORTCUTS': return { ...state, showShortcuts: !state.showShortcuts }
    case 'TOGGLE_SEARCH': return { ...state, searchOpen: !state.searchOpen }
    case 'SET_SEARCH_OPEN': return { ...state, searchOpen: action.payload }
    case 'TOGGLE_SIDEBAR_COLLAPSED': {
      const next = !state.sidebarCollapsed
      localStorage.setItem('td-sidebar-collapsed', String(next))
      return { ...state, sidebarCollapsed: next }
    }
    case 'SET_FAB':         return { ...state, fabOpen: action.payload.open, fabTargetStatus: action.payload.status || state.fabTargetStatus, fabDraft: action.payload.open ? (action.payload.draft ?? null) : null }
    case 'SET_TOAST':       return { ...state, toast: action.payload }
    case 'SET_CONFIRM':     return { ...state, confirm: action.payload }
    case 'SET_THEME_MODE': {
      const themeMode = action.payload
      const theme = resolveThemeMode(themeMode)
      localStorage.setItem('td-theme-mode', themeMode)
      localStorage.setItem('td-theme', theme)
      return { ...state, themeMode, theme }
    }
    case 'SET_RESOLVED_THEME': {
      localStorage.setItem('td-theme', action.payload)
      return { ...state, theme: action.payload }
    }
    case 'SET_CAL':         return { ...state, calYear: action.payload.year, calMonth: action.payload.month, ...(action.payload.day !== undefined ? { calDay: action.payload.day } : {}) }
    case 'SET_CAL_VIEW': {
      localStorage.setItem('td-cal-view', action.payload)
      return { ...state, calView: action.payload }
    }
    case 'SET_UPCOMING_RANGE': {
      localStorage.setItem('td-upcoming-range', action.payload)
      return { ...state, upcomingRange: action.payload }
    }
    case 'SET_SETTINGS':    return { ...state, gcalEnabled: action.payload.gcal_enabled || false, otelEndpoint: action.payload.otel_frontend_endpoint || '', aiWebhookUrl: action.payload.ai_webhook_url || '', taskKeyPrefix: action.payload.task_key_prefix || 'DO' }
    case 'SET_TASKS_LOADED': return { ...state, tasksLoaded: true }
    default:                return state
  }
}

export function AppProvider({ children }) {
  const [state, dispatch] = useReducer(reducer, initialState)
  const toastTimer = useRef(null)

  // PWA app icon badge — overdue + today incomplete
  useEffect(() => {
    const count = state.tasks
      .filter(t => isOverdue(t) || isToday(t))
      .filter(t => t.status !== 'done').length

    // Request notification permission if needed — required to show badges on macOS
    if ('setAppBadge' in navigator && 'Notification' in window && Notification.permission === 'default') {
      Notification.requestPermission()
    }

    if ('setAppBadge' in navigator) {
      if (count > 0) navigator.setAppBadge(count).catch(() => {})
      else navigator.clearAppBadge().catch(() => {})
    }
  }, [state.tasks])

  // toast('Saved') or toast('Task deleted', { label: 'Undo', onAction: fn }).
  // Actionable toasts linger longer and are dismissed as soon as the action fires.
  const toast = useCallback((msg, action = null) => {
    if (toastTimer.current) clearTimeout(toastTimer.current)
    dispatch({ type: 'SET_TOAST', payload: action ? { message: msg, ...action } : msg })
    toastTimer.current = setTimeout(() => {
      dispatch({ type: 'SET_TOAST', payload: null })
      toastTimer.current = null
    }, action ? 7000 : 3000)
  }, [])

  const confirm = useCallback((message, onOk) => {
    dispatch({ type: 'SET_CONFIRM', payload: { message, onOk } })
  }, [])

  return (
    <AppContext.Provider value={{ state, dispatch, toast, confirm }}>
      {children}
    </AppContext.Provider>
  )
}

export function useApp() {
  return useContext(AppContext)
}
