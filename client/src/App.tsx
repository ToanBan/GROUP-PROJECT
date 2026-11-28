import { useEffect, useRef, useState } from 'react'
import type { CSSProperties, FormEvent, PointerEvent as ReactPointerEvent, ReactNode } from 'react'
import { GoogleLogin } from '@react-oauth/google'
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCorners,
  pointerWithin,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragEndEvent,
} from '@dnd-kit/core'
import { useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from './auth/useAuth'
import {
  acceptProjectInvitationRequest,
  createProjectRequest,
  createProjectInvitationsRequest,
  createTaskRequest,
  createTaskCommentRequest,
  getMyProjects,
  getProjectInvitationsRequest,
  getTaskCommentsRequest,
  resendProjectInvitationRequest,
  revokeProjectInvitationRequest,
  updateProjectDeadlineRequest,
  updateTaskDifficultyRequest,
  updateTaskStatusRequest,
  type ProjectApi,
  type ProjectInvitationApi,
  type ProjectMemberApi,
  type TaskApi,
  type TaskApiDifficulty,
  type TaskApiStatus,
  type TaskCommentApi,
} from './api/projects'
import { connectTaskComments } from './realtime/taskComments'
import { PresentationExportModal } from './components/PresentationExportModal'
import { RatingScreen, ResultsScreen } from './components/EvaluationScreens'
import './App.css'

type Screen = 'home' | 'form' | 'login' | 'invitation' | 'projects' | 'tasks' | 'members' | 'rating' | 'results'
type ProjectScreen = Exclude<Screen, 'home' | 'form' | 'login' | 'invitation' | 'projects'>
type AppRoute = {
  screen: Screen
  projectId: string | null
  canonicalPath: string
}
type TaskStatus = 'todo' | 'doing' | 'review' | 'done'
type TaskPriority = 'low' | 'medium' | 'high'
type TaskDifficulty = TaskApiDifficulty
type TaskView = 'board' | 'list' | 'calendar'
type TaskFilter = 'all' | 'mine' | 'high'
type Member = {
  id: string
  userId: string | null
  name: string
  initials: string
  color: string
  role?: string
}
type Project = {
  id: string
  name: string
  course: string
  deadline: string | null
  status: string
  evaluationStatus: ProjectApi['evaluation_status']
  members: Member[]
  tasks: Task[]
}
type Task = {
  id: string
  title: string
  description: string | null
  assignee: string
  due: string
  dueAt: string | null
  assigneeId: string | null
  priority: TaskPriority
  difficulty: TaskDifficulty
  status: TaskStatus
  overdue?: boolean
}
type TaskComment = {
  id: string
  author: string
  content: string
  createdAt: string
}
type TaskLocalDetails = {
  description: string
  comments: TaskComment[]
}

const statusNames: Record<TaskStatus, string> = {
  todo: 'Chưa làm',
  doing: 'Đang làm',
  review: 'Chờ duyệt',
  done: 'Đã xong',
}
const priorityNames: Record<TaskPriority, string> = {
  low: 'Thấp',
  medium: 'Trung bình',
  high: 'Cao',
}
// Difficulty weights the task in the contribution score (Dễ 1 · Trung bình 2 · Khó 3 · Rất khó 5).
const difficultyNames: Record<TaskDifficulty, string> = {
  easy: 'Dễ',
  medium: 'Trung bình',
  hard: 'Khó',
  very_hard: 'Rất khó',
}
const difficultyOptions = Object.entries(difficultyNames) as [TaskDifficulty, string][]
const taskViews: { id: TaskView; label: string; icon: string }[] = [
  { id: 'board', label: 'Bảng', icon: 'board' },
  { id: 'list', label: 'Danh sách', icon: 'list' },
  { id: 'calendar', label: 'Lịch', icon: 'calendar' },
]

function isTaskStatus(status: unknown): status is TaskStatus {
  return status === 'todo' || status === 'doing' || status === 'review' || status === 'done'
}

function isTaskDifficulty(difficulty: string): difficulty is TaskDifficulty {
  return difficulty in difficultyNames
}

/**
 * Next status for the one-click action. Members send finished work to "Chờ duyệt";
 * only the leader approves it as done (it then counts toward contribution scores) or reopens it.
 */
function getNextTaskStatus(status: TaskStatus, canApprove: boolean): TaskStatus | null {
  if (status === 'todo') return 'doing'
  if (status === 'doing') return canApprove ? 'done' : 'review'
  if (status === 'review') return canApprove ? 'done' : null
  return canApprove ? 'todo' : null
}

function getTaskActionLabel(status: TaskStatus, canApprove: boolean, short = false) {
  if (status === 'todo') return short ? 'Bắt đầu' : 'Bắt đầu việc'
  if (status === 'doing') return canApprove ? (short ? 'Hoàn thành' : 'Đánh dấu hoàn thành') : 'Gửi duyệt'
  if (status === 'review') return canApprove ? (short ? 'Duyệt' : 'Duyệt hoàn thành') : 'Chờ trưởng nhóm duyệt'
  return canApprove ? (short ? 'Mở lại' : 'Chuyển lại chưa làm') : 'Đã duyệt'
}

function isTaskPriority(priority: string): priority is TaskPriority {
  return priority === 'low' || priority === 'medium' || priority === 'high'
}

function getDateKey(date: Date) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function isPastDate(value: string) {
  return value !== '' && value < getDateKey(new Date())
}

function mapTaskComment(comment: TaskCommentApi): TaskComment {
  return {
    id: comment.id,
    author: comment.author.display_name,
    content: comment.content,
    createdAt: comment.created_at,
  }
}

function mergeTaskComments(current: TaskComment[], incoming: TaskComment[]) {
  const commentsById = new Map(current.map((comment) => [comment.id, comment]))
  incoming.forEach((comment) => commentsById.set(comment.id, comment))
  return [...commentsById.values()].sort((first, second) =>
    first.createdAt.localeCompare(second.createdAt) || first.id.localeCompare(second.id),
  )
}

function daysBetweenDateKeys(from: string, to: string) {
  const getUtcDay = (key: string) => {
    const [year, month, day] = key.split('-').map(Number)
    return Date.UTC(year, month - 1, day)
  }
  return Math.round((getUtcDay(to) - getUtcDay(from)) / 86_400_000)
}

function getCalendarDays(month: Date) {
  const firstDay = new Date(month.getFullYear(), month.getMonth(), 1)
  const mondayOffset = (firstDay.getDay() + 6) % 7
  const start = new Date(firstDay.getFullYear(), firstDay.getMonth(), 1 - mondayOffset)
  return Array.from({ length: 42 }, (_, index) =>
    new Date(start.getFullYear(), start.getMonth(), start.getDate() + index),
  )
}

function toApiTaskStatus(status: TaskStatus): TaskApiStatus {
  return status === 'doing' ? 'in_progress' : status
}

const kanbanCollisionDetection: CollisionDetection = (args) => {
  const pointerCollisions = pointerWithin(args)
  return pointerCollisions.length > 0 ? pointerCollisions : closestCorners(args)
}

function parseAppRoute(pathname: string): AppRoute {
  const path = pathname.replace(/\/+$/, '') || '/'
  if (path === '/') return { screen: 'home', projectId: null, canonicalPath: '/' }
  if (path === '/form') return { screen: 'form', projectId: null, canonicalPath: '/form' }
  if (path === '/login') return { screen: 'login', projectId: null, canonicalPath: '/login' }
  if (path === '/invite') return { screen: 'invitation', projectId: null, canonicalPath: '/invite' }
  if (path === '/projects') return { screen: 'projects', projectId: null, canonicalPath: '/projects' }

  const match = path.match(/^\/projects\/([^/]+)(?:\/(tasks|members|rating|results))?$/)
  if (match) {
    const projectId = match[1]
    const tab = match[2] as ProjectScreen | undefined
    const screen = tab ?? 'tasks'
    return {
      screen,
      projectId,
      canonicalPath: `/projects/${projectId}/${screen}`,
    }
  }

  return { screen: 'home', projectId: null, canonicalPath: '/' }
}

function getPathForScreen(screen: Screen, projectId: string | null) {
  if (screen === 'home') return '/'
  if (screen === 'form') return '/form'
  if (screen === 'login') return '/login'
  if (screen === 'invitation') return '/invite'
  if (screen === 'projects') return '/projects'
  return projectId ? `/projects/${projectId}/${screen}` : '/projects'
}

function getRouteStateValue(state: unknown, key: 'projectRouteError' | 'returnTo') {
  if (typeof state !== 'object' || state === null || !(key in state)) return null
  const value = (state as Record<string, unknown>)[key]
  return typeof value === 'string' ? value : null
}

function formatDate(date: string | null) {
  if (!date) return 'Chưa đặt hạn'
  const [year, month, day] = date.slice(0, 10).split('-')
  return `${day}/${month}/${year}`
}

function mapMember(member: ProjectMemberApi, index: number): Member {
  const colors = ['blue', 'purple', 'orange', 'green']
  return {
    id: member.id,
    userId: member.user_id,
    name: member.display_name,
    initials: member.display_name.trim().charAt(0).toLocaleUpperCase() || '?',
    color: colors[index % colors.length],
    role: member.role === 'leader' ? 'Trưởng nhóm' : undefined,
  }
}

function mapProject(project: ProjectApi): Project {
  return {
    id: project.id,
    name: project.name,
    course: project.course,
    deadline: project.end_date,
    status: project.status,
    evaluationStatus: project.evaluation_status,
    members: project.members.map(mapMember),
    tasks: project.tasks.map(mapTask),
  }
}

function mapTask(task: TaskApi): Task {
  const status: TaskStatus = task.status === 'in_progress' ? 'doing' : task.status
  return {
    id: task.id,
    title: task.title,
    description: task.description,
    assignee: task.assignee?.display_name ?? '',
    assigneeId: task.assignee_member_id,
    priority: task.priority,
    difficulty: task.difficulty,
    dueAt: task.due_at,
    due: task.due_at ? `${task.due_at.slice(8, 10)}/${task.due_at.slice(5, 7)}` : 'Chưa đặt hạn',
    status,
    overdue: Boolean(
      task.due_at
      && task.due_at.slice(0, 10) < getDateKey(new Date())
      && status !== 'done',
    ),
  }
}

function getGoogleButtonWidth(viewportWidth: number) {
  if (viewportWidth > 780) return 368
  const loginCardWidth = Math.min(540, viewportWidth - 36)
  return Math.max(200, Math.min(400, loginCardWidth - 44))
}

function Icon({ name, size = 20 }: { name: string; size?: number }) {
  const common = {
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.8,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    'aria-hidden': true as const,
  }

  switch (name) {
    case 'check':
      return <svg {...common}><path d="m5 12 4 4L19 6" /></svg>
    case 'plus':
      return <svg {...common}><path d="M12 5v14M5 12h14" /></svg>
    case 'arrow':
      return <svg {...common}><path d="M5 12h14m-7-7 7 7-7 7" /></svg>
    case 'calendar':
      return <svg {...common}><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M16 3v4M8 3v4M3 10h18" /></svg>
    case 'users':
      return <svg {...common}><path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2m6-10a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm6-7.9a4 4 0 0 1 0 7.8m2 4.1a4 4 0 0 1 2 3.5V21" /></svg>
    case 'clipboard':
      return <svg {...common}><rect x="5" y="4" width="14" height="17" rx="2" /><path d="M9 4.5h6a1.5 1.5 0 0 0-3-1 1.5 1.5 0 0 0-3 1ZM8 11h8m-8 4h8" /></svg>
    case 'chart':
      return <svg {...common}><path d="M4 19V5m0 14h17M8 15l4-4 3 2 5-6" /></svg>
    case 'clock':
      return <svg {...common}><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>
    case 'close':
      return <svg {...common}><path d="m6 6 12 12M18 6 6 18" /></svg>
    case 'grip':
      return <svg {...common}><circle cx="9" cy="6" r="1" /><circle cx="15" cy="6" r="1" /><circle cx="9" cy="12" r="1" /><circle cx="15" cy="12" r="1" /><circle cx="9" cy="18" r="1" /><circle cx="15" cy="18" r="1" /></svg>
    case 'board':
      return <svg {...common}><rect x="3" y="4" width="8" height="7" rx="1.5" /><rect x="13" y="4" width="8" height="5" rx="1.5" /><rect x="3" y="13" width="8" height="7" rx="1.5" /><rect x="13" y="11" width="8" height="9" rx="1.5" /></svg>
    case 'list':
      return <svg {...common}><path d="M9 6h11M9 12h11M9 18h11" /><circle cx="4.5" cy="6" r=".7" /><circle cx="4.5" cy="12" r=".7" /><circle cx="4.5" cy="18" r=".7" /></svg>
    case 'search':
      return <svg {...common}><circle cx="10.8" cy="10.8" r="6.8" /><path d="m16 16 4.5 4.5" /></svg>
    case 'chevron-left':
      return <svg {...common}><path d="m15 18-6-6 6-6" /></svg>
    case 'chevron-right':
      return <svg {...common}><path d="m9 18 6-6-6-6" /></svg>
    case 'spark':
      return <svg {...common}><path d="m12 3 1.7 5.3L19 10l-5.3 1.7L12 17l-1.7-5.3L5 10l5.3-1.7L12 3Zm7 12 .8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8L19 15Z" /></svg>
    default:
      return <svg {...common}><circle cx="12" cy="12" r="9" /></svg>
  }
}

function CountUp({ value, duration = 1400 }: { value: number; duration?: number }) {
  const [display, setDisplay] = useState(0)
  useEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const total = reduced ? 0 : duration
    const start = performance.now()
    let frame = 0
    const tick = (now: number) => {
      const progress = total === 0 ? 1 : Math.min(1, (now - start) / total)
      setDisplay(Math.round(value * (1 - Math.pow(1 - progress, 3))))
      if (progress < 1) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [value, duration])
  return <>{display}</>
}

function handleHeroPointer(event: ReactPointerEvent<HTMLElement>) {
  if (event.pointerType !== 'mouse') return
  const rect = event.currentTarget.getBoundingClientRect()
  event.currentTarget.style.setProperty('--hx', ((event.clientX - rect.left) / rect.width - 0.5).toFixed(3))
  event.currentTarget.style.setProperty('--hy', ((event.clientY - rect.top) / rect.height - 0.5).toFixed(3))
}

function resetHeroPointer(event: ReactPointerEvent<HTMLElement>) {
  event.currentTarget.style.setProperty('--hx', '0')
  event.currentTarget.style.setProperty('--hy', '0')
}

function handleSpotlight(event: ReactPointerEvent<HTMLElement>) {
  const rect = event.currentTarget.getBoundingClientRect()
  event.currentTarget.style.setProperty('--mx', `${event.clientX - rect.left}px`)
  event.currentTarget.style.setProperty('--my', `${event.clientY - rect.top}px`)
}

function Avatar({ member, small = false }: { member: Member; small?: boolean }) {
  return (
    <span className={`avatar avatar-${member.color}${small ? ' avatar-small' : ''}`} aria-label={member.name}>
      {member.initials}
    </span>
  )
}

function DroppableTaskColumn({ status, children }: { status: TaskStatus; children: ReactNode }) {
  const { isOver, setNodeRef } = useDroppable({
    id: `column-${status}`,
    data: { status },
  })

  return (
    <div
      ref={setNodeRef}
      className={`kanban-column column-${status}${isOver ? ' kanban-column-over' : ''}`}
    >
      {children}
    </div>
  )
}

function DraggableTaskCard({
  task,
  status,
  assignee,
  onAdvance,
  onOpen,
  disabled,
  canApprove,
}: {
  task: Task
  status: TaskStatus
  assignee: Member
  onAdvance: (taskId: string) => void
  onOpen: (taskId: string) => void
  disabled: boolean
  canApprove: boolean
}) {
  // Approved work is locked for members: only the leader can move a done task.
  const locked = status === 'done' && !canApprove
  const nextStatus = getNextTaskStatus(status, canApprove)
  const { attributes, isDragging, listeners, setNodeRef, transform } = useDraggable({
    id: task.id,
    data: { status },
    disabled: disabled || locked,
  })
  const style = transform
    ? { transform: `translate3d(${transform.x}px, ${transform.y}px, 0)` }
    : undefined

  return (
    <article
      ref={setNodeRef}
      style={style}
      className={`task-card${isDragging ? ' task-card-dragging' : ''}`}
      onClick={() => onOpen(task.id)}
      {...listeners}
    >
      <div className="task-card-heading">
        <span className="task-card-badges">
          <span className={`task-priority priority-${task.priority}`}>{priorityNames[task.priority]}</span>
          <span className={`task-difficulty difficulty-${task.difficulty}`}>Độ khó: {difficultyNames[task.difficulty]}</span>
        </span>
        <button
          type="button"
          className="task-drag-handle"
          aria-label={`Kéo công việc ${task.title}`}
          disabled={disabled || locked}
          onClick={(event) => event.stopPropagation()}
          {...attributes}
        >
          <Icon name="grip" size={16} />
        </button>
      </div>
      <h4>
        {status === 'done' && <span className="done-check"><Icon name="check" size={13} /></span>}
        <button type="button" className="task-card-title-button" onClick={(event) => {
          event.stopPropagation()
          onOpen(task.id)
        }}>{task.title}</button>
      </h4>
      <div className="task-card-footer">
        <div className="task-assignee">{task.assignee && <Avatar member={assignee} small />}<span>{task.assignee || 'Chưa phân công'}</span></div>
        <span className={`task-due${task.overdue && status !== 'done' ? ' overdue' : ''}`}>
          {task.overdue && status !== 'done'
            ? 'Trễ hạn'
            : task.dueAt ? `Hạn ${task.due}` : 'Chưa có hạn'}
        </span>
      </div>
      <button
        className={`task-state-action${nextStatus ? '' : ' task-state-waiting'}`}
        disabled={disabled || !nextStatus}
        onClick={(event) => {
          event.stopPropagation()
          onAdvance(task.id)
        }}
        aria-label={`Chuyển trạng thái: ${task.title}`}
      >
        {getTaskActionLabel(status, canApprove)}
      </button>
    </article>
  )
}

function App() {
  const location = useLocation()
  const navigate = useNavigate()
  const route = parseAppRoute(location.pathname)
  const screen = route.screen
  const activeProjectId = route.projectId
  const [loginPending, setLoginPending] = useState(false)
  const [googleButtonWidth, setGoogleButtonWidth] = useState(() =>
    typeof window === 'undefined' ? 368 : getGoogleButtonWidth(document.documentElement.clientWidth),
  )
  const [logoutPending, setLogoutPending] = useState(false)
  const [logoutError, setLogoutError] = useState<string | null>(null)
  const memberHomeRef = useRef<HTMLElement | null>(null)
  const [projects, setProjects] = useState<Project[]>([])
  const [projectLoadState, setProjectLoadState] = useState<{
    userId: string
    status: 'loaded' | 'error'
  } | null>(null)
  const [projectSubmitting, setProjectSubmitting] = useState(false)
  const [projectError, setProjectError] = useState<string | null>(null)
  const [taskSubmitting, setTaskSubmitting] = useState(false)
  const [taskError, setTaskError] = useState<string | null>(null)
  const [taskStatusError, setTaskStatusError] = useState<string | null>(null)
  const [invitationEmailDraft, setInvitationEmailDraft] = useState('')
  const [invitations, setInvitations] = useState<ProjectInvitationApi[]>([])
  const [invitationLoadState, setInvitationLoadState] = useState<{ projectId: string } | null>(null)
  const [invitationSubmitting, setInvitationSubmitting] = useState(false)
  const [invitationActionId, setInvitationActionId] = useState<string | null>(null)
  const [invitationError, setInvitationError] = useState<string | null>(null)
  const [invitationAccepting, setInvitationAccepting] = useState(false)
  const [invitationAcceptError, setInvitationAcceptError] = useState<string | null>(null)
  const [pendingTaskId, setPendingTaskId] = useState<string | null>(null)
  const [projectName, setProjectName] = useState('')
  const [course, setCourse] = useState('')
  const [deadline, setDeadline] = useState('')
  const [taskTitle, setTaskTitle] = useState('')
  const [taskDescription, setTaskDescription] = useState('')
  const [taskPriority, setTaskPriority] = useState<TaskPriority>('medium')
  const [taskDifficulty, setTaskDifficulty] = useState<TaskDifficulty>('medium')
  const [deadlineEditor, setDeadlineEditor] = useState<{ draft: string; saving: boolean; error: string | null } | null>(null)
  const [difficultyPendingId, setDifficultyPendingId] = useState<string | null>(null)
  const [taskAssignee, setTaskAssignee] = useState('')
  const [taskDue, setTaskDue] = useState('')
  const [showTaskForm, setShowTaskForm] = useState(false)
  const [showPresentationExport, setShowPresentationExport] = useState(false)
  const [taskDetailsById, setTaskDetailsById] = useState<Record<string, TaskLocalDetails>>({})
  const [activeTaskId, setActiveTaskId] = useState<string | null>(null)
  const [taskCommentDraft, setTaskCommentDraft] = useState('')
  const [taskCommentLoading, setTaskCommentLoading] = useState(false)
  const [taskCommentSubmitting, setTaskCommentSubmitting] = useState(false)
  const [taskCommentError, setTaskCommentError] = useState<string | null>(null)
  const [taskCommentConnection, setTaskCommentConnection] = useState<
    'connecting' | 'connected' | 'disconnected'
  >('disconnected')
  const [taskView, setTaskView] = useState<TaskView>('board')
  const [taskFilter, setTaskFilter] = useState<TaskFilter>('all')
  const [taskSearch, setTaskSearch] = useState('')
  const [calendarMonth, setCalendarMonth] = useState(() => {
    const now = new Date()
    return new Date(now.getFullYear(), now.getMonth(), 1)
  })
  const [todayKey] = useState(() => getDateKey(new Date()))
  const {
    accessToken,
    user,
    loading: authLoading,
    error: authError,
    loginWithGoogle,
    refreshSession,
    logout,
    setError,
  } = useAuth()
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor),
  )

  const activeProject = activeProjectId
    ? projects.find((project) => project.id === activeProjectId)
    : undefined
  const currentMembers = activeProject?.members ?? []
  const currentTasks = activeProject?.tasks ?? []
  const activeTaskDescription = currentTasks.find((task) => task.id === activeTaskId)?.description ?? ''
  const currentProjectName = activeProject?.name ?? ''
  const currentCourse = activeProject?.course ?? ''
  const currentDeadline = activeProject?.deadline ?? null
  const authenticatedUserId = user?.id
  const currentUserIsProjectLeader = currentMembers.some(
    (member) => member.userId === authenticatedUserId && member.role === 'Trưởng nhóm',
  )
  const projectRouteError = getRouteStateValue(location.state, 'projectRouteError')
  const projectsLoading = Boolean(user && (!projectLoadState
    || projectLoadState.userId !== user.id
    || projectLoadState.status !== 'loaded' && projectLoadState.status !== 'error'))
  const projectDetailLoading = Boolean(activeProjectId && (authLoading || projectsLoading))
  const invitationToken = new URLSearchParams(location.search).get('token')
  const invitationLoading = Boolean(
    activeProjectId
    && screen === 'members'
    && user
    && currentUserIsProjectLeader
    && invitationLoadState?.projectId !== activeProjectId,
  )

  function navigateTo(nextScreen: Screen, projectId = activeProjectId) {
    if (projectId !== activeProjectId) {
      setInvitationError(null)
    }
    navigate(getPathForScreen(nextScreen, projectId))
  }

  useEffect(() => {
    const updateGoogleButtonWidth = () => setGoogleButtonWidth(getGoogleButtonWidth(document.documentElement.clientWidth))
    window.addEventListener('resize', updateGoogleButtonWidth)
    return () => window.removeEventListener('resize', updateGoogleButtonWidth)
  }, [])

  useEffect(() => {
    let active = true
    if (!authenticatedUserId) return () => { active = false }

    void getMyProjects()
      .then((result) => {
        if (active) {
          setProjects(result.map(mapProject))
          setProjectError(null)
          setProjectLoadState({ userId: authenticatedUserId, status: 'loaded' })
        }
      })
      .catch((cause: unknown) => {
        if (active) {
          setProjectError(cause instanceof Error ? cause.message : 'Không thể tải đồ án.')
          setProjectLoadState({ userId: authenticatedUserId, status: 'error' })
        }
      })

    return () => { active = false }
  }, [authenticatedUserId])

  useEffect(() => {
    if (!activeProjectId || screen !== 'members' || !user || !currentUserIsProjectLeader) {
      return
    }

    let active = true
    void getProjectInvitationsRequest(activeProjectId)
      .then((result) => {
        if (active) {
          setInvitations(result)
          setInvitationError(null)
          setInvitationLoadState({ projectId: activeProjectId })
        }
      })
      .catch((cause: unknown) => {
        if (active) {
          setInvitationError(cause instanceof Error ? cause.message : 'Không thể tải lời mời.')
          setInvitationLoadState({ projectId: activeProjectId })
        }
      })

    return () => { active = false }
  }, [activeProjectId, currentUserIsProjectLeader, screen, user])

  useEffect(() => {
    if (!activeTaskId) return
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setActiveTaskId(null)
        setTaskCommentDraft('')
        setTaskCommentLoading(false)
        setTaskCommentError(null)
        setTaskCommentConnection('disconnected')
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [activeTaskId])

  useEffect(() => {
    if (!activeProjectId || !activeTaskId || !accessToken) return

    let active = true
    let refreshAttempted = false
    const projectId = activeProjectId
    const taskId = activeTaskId

    const loadComments = () => {
      void getTaskCommentsRequest(projectId, taskId)
        .then((comments) => {
          if (!active) return
          const mappedComments = comments.map(mapTaskComment)
          setTaskDetailsById((current) => {
            const existing = current[taskId]
            return {
              ...current,
              [taskId]: {
                description: existing?.description ?? activeTaskDescription,
                comments: mergeTaskComments(existing?.comments ?? [], mappedComments),
              },
            }
          })
        })
        .catch((cause: unknown) => {
          if (active) {
            setTaskCommentError(cause instanceof Error
              ? cause.message
              : 'Không thể tải bình luận.')
          }
        })
        .finally(() => {
          if (active) setTaskCommentLoading(false)
        })
    }

    loadComments()
    const socket = connectTaskComments(accessToken)
    socket.on('connect', () => {
      setTaskCommentConnection('connecting')
      socket.emit('task:join', { projectId, taskId })
    })
    socket.on('task:joined', (joinedTask) => {
      if (joinedTask.projectId !== projectId || joinedTask.taskId !== taskId) return
      setTaskCommentConnection('connected')
      loadComments()
    })
    socket.on('task:join:error', () => {
      setTaskCommentConnection('disconnected')
      setTaskCommentError('Bạn không có quyền truy cập bình luận của công việc này.')
    })
    socket.on('task:comment:created', (comment) => {
      if (comment.project_id !== projectId || comment.task_id !== taskId) return
      const mappedComment = mapTaskComment(comment)
      setTaskDetailsById((current) => {
        const existing = current[taskId]
        return {
          ...current,
          [taskId]: {
            description: existing?.description ?? activeTaskDescription,
            comments: mergeTaskComments(existing?.comments ?? [], [mappedComment]),
          },
        }
      })
    })
    socket.on('disconnect', () => setTaskCommentConnection('disconnected'))
    socket.on('connect_error', (cause) => {
      setTaskCommentConnection('disconnected')
      if (cause.message !== 'invalid_access_token' || refreshAttempted) return
      refreshAttempted = true
      void refreshSession()
        .then((refreshed) => {
          if (!active) return
          if (!refreshed) setTaskCommentError('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.')
        })
        .catch((refreshError: unknown) => {
          if (active) {
            setTaskCommentError(refreshError instanceof Error
              ? refreshError.message
              : 'Không thể làm mới phiên đăng nhập.')
          }
        })
    })

    return () => {
      active = false
      socket.disconnect()
    }
  }, [accessToken, activeProjectId, activeTaskDescription, activeTaskId, refreshSession])

  useEffect(() => {
    if (location.pathname !== route.canonicalPath) {
      navigate(route.canonicalPath, { replace: true })
      return
    }

    if (authLoading) return
    if ((activeProjectId || screen === 'projects') && !user) {
      navigate('/login', { replace: true, state: { returnTo: location.pathname } })
      return
    }
    if (!activeProjectId) return
    if (!user) return
    if (projectsLoading || projectLoadState?.status === 'error') return
    if (!activeProject) {
      navigate('/projects', {
        replace: true,
        state: { projectRouteError: 'Không tìm thấy đồ án hoặc bạn không có quyền truy cập.' },
      })
    }
  }, [
    activeProject,
    activeProjectId,
    authLoading,
    location.pathname,
    navigate,
    projectLoadState,
    projectsLoading,
    route.canonicalPath,
    screen,
    user,
  ])

  const doneCount = currentTasks.filter((task) => task.status === 'done').length
  const overdueTasks = currentTasks.filter((task) => task.overdue && task.status !== 'done')
  const dueSoonTasks = currentTasks.filter((task) => {
    if (!task.dueAt || task.status === 'done') return false
    const daysUntilDue = daysBetweenDateKeys(todayKey, task.dueAt.slice(0, 10))
    return daysUntilDue >= 0 && daysUntilDue <= 7
  })
  const progress = currentTasks.length ? Math.round((doneCount / currentTasks.length) * 100) : 0
  const memberById = Object.fromEntries(currentMembers.map((member) => [member.id, member]))
  const currentUserMemberId = currentMembers.find((member) => member.userId === user?.id)?.id
  const normalizedTaskSearch = taskSearch.trim().toLocaleLowerCase()
  const filteredTasks = currentTasks.filter((task) => {
    if (taskFilter === 'mine' && (!currentUserMemberId || task.assigneeId !== currentUserMemberId)) return false
    if (taskFilter === 'high' && task.priority !== 'high') return false
    if (!normalizedTaskSearch) return true
    return task.title.toLocaleLowerCase().includes(normalizedTaskSearch)
      || task.assignee.toLocaleLowerCase().includes(normalizedTaskSearch)
  })
  const calendarDays = getCalendarDays(calendarMonth)
  const calendarMonthLabel = calendarMonth.toLocaleDateString('vi-VN', { month: 'long', year: 'numeric' })
  const deadlineDays = currentDeadline
    ? daysBetweenDateKeys(todayKey, currentDeadline.slice(0, 10))
    : null

  useEffect(() => {
    if (screen !== 'home') return

    const root = memberHomeRef.current
    if (!root) return

    const revealSections = root.querySelectorAll<HTMLElement>('.hm-reveal')
    if (!('IntersectionObserver' in window) || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      revealSections.forEach((section) => section.classList.add('is-visible'))
      return
    }

    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return
        entry.target.classList.add('is-visible')
        observer.unobserve(entry.target)
      })
    }, { threshold: 0.12, rootMargin: '0px 0px -28px 0px' })

    revealSections.forEach((section) => observer.observe(section))
    return () => observer.disconnect()
  }, [screen, user])

  async function saveProjectDeadline(endDate: string | null) {
    if (!activeProjectId || !deadlineEditor) return
    if (endDate && isPastDate(endDate)) {
      setDeadlineEditor({ ...deadlineEditor, error: 'Hạn nộp không được là ngày trong quá khứ.' })
      return
    }
    setDeadlineEditor({ ...deadlineEditor, saving: true, error: null })
    try {
      const updated = mapProject(await updateProjectDeadlineRequest(activeProjectId, endDate))
      setProjects((currentProjects) => currentProjects.map((project) => project.id === updated.id ? updated : project))
      setDeadlineEditor(null)
    } catch (cause) {
      setDeadlineEditor((current) => current && {
        ...current,
        saving: false,
        error: cause instanceof Error ? cause.message : 'Không thể cập nhật hạn đồ án.',
      })
    }
  }

  function updateTasks(nextTasks: Task[]) {
    if (activeProjectId) {
      setProjects((currentProjects) => currentProjects.map((project) => project.id === activeProjectId
        ? { ...project, tasks: nextTasks }
        : project))
    }
  }

  async function createProject(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (isPastDate(deadline)) return

    if (!user || !accessToken) {
      setProjectError('Vui lòng đăng nhập để lưu đồ án vào tài khoản của bạn.')
      navigate('/login', { state: { returnTo: '/form' } })
      return
    }

    setProjectSubmitting(true)
    setProjectError(null)
    try {
      const createdProject = mapProject(await createProjectRequest({
        name: projectName.trim(),
        course: course.trim(),
        end_date: deadline || null,
      }))
      setProjects((currentProjects) => [createdProject, ...currentProjects])
      setProjectName('')
      setCourse('')
      setDeadline('')
      navigateTo('projects')
    } catch (cause) {
      setProjectError(cause instanceof Error ? cause.message : 'Không thể tạo đồ án.')
    } finally {
      setProjectSubmitting(false)
    }
  }

  async function createProjectInvitations(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!activeProjectId || !accessToken) {
      setInvitationError('Vui lòng đăng nhập và mở một đồ án để mời thành viên.')
      return
    }

    const emails = [...new Set(
      invitationEmailDraft
        .split(/[\n,;]+/)
        .map((email) => email.trim().toLocaleLowerCase())
        .filter(Boolean),
    )]
    if (emails.length === 0) {
      setInvitationError('Nhập ít nhất một địa chỉ email.')
      return
    }

    setInvitationSubmitting(true)
    setInvitationError(null)
    try {
      const created = await createProjectInvitationsRequest(activeProjectId, emails)
      setInvitations((current) => [...created, ...current])
      setInvitationEmailDraft('')
    } catch (cause) {
      setInvitationError(cause instanceof Error ? cause.message : 'Không thể gửi lời mời.')
    } finally {
      setInvitationSubmitting(false)
    }
  }

  async function updateProjectInvitation(invitationId: string, action: 'resend' | 'revoke') {
    if (!activeProjectId) return
    setInvitationActionId(invitationId)
    setInvitationError(null)
    try {
      const updated = action === 'resend'
        ? await resendProjectInvitationRequest(activeProjectId, invitationId)
        : await revokeProjectInvitationRequest(activeProjectId, invitationId)
      setInvitations((current) => current.map((invitation) =>
        invitation.id === updated.id ? updated : invitation,
      ))
    } catch (cause) {
      setInvitationError(cause instanceof Error ? cause.message : 'Không thể cập nhật lời mời.')
    } finally {
      setInvitationActionId(null)
    }
  }

  async function acceptInvitation() {
    if (!invitationToken || !accessToken) {
      setInvitationAcceptError('Liên kết lời mời không hợp lệ hoặc đã hết hạn.')
      return
    }
    if (!user) {
      setInvitationAcceptError('Vui lòng đăng nhập để xác nhận lời mời.')
      return
    }

    setInvitationAccepting(true)
    setInvitationAcceptError(null)
    try {
      const projectId = await acceptProjectInvitationRequest(invitationToken)
      const projectList = await getMyProjects()
      setProjects(projectList.map(mapProject))
      setProjectLoadState({ userId: user.id, status: 'loaded' })
      navigate(`/projects/${projectId}/tasks`, { replace: true })
    } catch (cause) {
      setInvitationAcceptError(cause instanceof Error ? cause.message : 'Không thể xác nhận lời mời.')
    } finally {
      setInvitationAccepting(false)
    }
  }

  function openProject(project: Project) {
    setTaskStatusError(null)
    navigateTo('tasks', project.id)
  }

  function openTaskForm() {
    setTaskError(null)
    setTaskTitle('')
    setTaskDescription('')
    setTaskPriority('medium')
    setTaskDifficulty('medium')
    setTaskAssignee(currentMembers[0]?.id ?? '')
    setTaskDue('')
    setShowTaskForm(true)
  }

  function openTaskDetails(taskId: string) {
    setActiveTaskId(taskId)
    setTaskCommentDraft('')
    setTaskCommentLoading(true)
    setTaskCommentError(null)
    setTaskCommentConnection('connecting')
  }

  function closeTaskDetails() {
    setActiveTaskId(null)
    setTaskCommentDraft('')
    setTaskCommentLoading(false)
    setTaskCommentError(null)
    setTaskCommentConnection('disconnected')
  }

  function updateTaskDescription(taskId: string, description: string) {
    setTaskDetailsById((current) => ({
      ...current,
      [taskId]: {
        description,
        comments: current[taskId]?.comments ?? [],
      },
    }))
  }

  async function addTaskComment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const content = taskCommentDraft.trim()
    if (!activeProjectId || !activeTaskId || !accessToken || !content || taskCommentSubmitting) return

    const projectId = activeProjectId
    const taskId = activeTaskId
    setTaskCommentSubmitting(true)
    setTaskCommentError(null)
    try {
      const comment = await createTaskCommentRequest(projectId, taskId, content)
      const mappedComment = mapTaskComment(comment)
      setTaskDetailsById((current) => {
        const existing = current[taskId]
        return {
          ...current,
          [taskId]: {
            description: existing?.description ?? activeTaskDescription,
            comments: mergeTaskComments(existing?.comments ?? [], [mappedComment]),
          },
        }
      })
      if (activeTaskId === taskId) setTaskCommentDraft('')
    } catch (cause) {
      setTaskCommentError(cause instanceof Error ? cause.message : 'Không thể gửi bình luận.')
    } finally {
      setTaskCommentSubmitting(false)
    }
  }

  function startNewProject() {
    setProjectName('')
    setCourse('')
    setDeadline('')
    setProjectError(null)
    navigateTo('form')
  }

  async function addTask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (isPastDate(taskDue)) return

    const title = taskTitle.trim()
    if (!title) return
    if (!activeProjectId || !accessToken) {
      setTaskError('Vui lòng đăng nhập và mở một đồ án để tạo công việc.')
      return
    }

    setTaskSubmitting(true)
    setTaskError(null)
    try {
      const task = await createTaskRequest(activeProjectId, {
        title,
        description: taskDescription.trim() || null,
        priority: taskPriority,
        difficulty: taskDifficulty,
        assignee_member_id: taskAssignee || null,
        due_at: taskDue || null,
      })
      updateTasks([mapTask(task), ...currentTasks])
      setTaskTitle('')
      setTaskDescription('')
      setTaskPriority('medium')
      setTaskDifficulty('medium')
      setTaskDue('')
      setShowTaskForm(false)
    } catch (cause) {
      setTaskError(cause instanceof Error ? cause.message : 'Không thể tạo công việc.')
    } finally {
      setTaskSubmitting(false)
    }
  }

  async function changeTaskStatus(id: string, status: TaskStatus) {
    const task = currentTasks.find((item) => item.id === id)
    if (!activeProjectId || !accessToken || !task || task.status === status || pendingTaskId) return
    if (!currentUserIsProjectLeader && (status === 'done' || task.status === 'done')) {
      setTaskStatusError(status === 'done'
        ? 'Chỉ trưởng nhóm được duyệt hoàn thành. Hãy chuyển công việc sang "Chờ duyệt".'
        : 'Công việc đã được duyệt, chỉ trưởng nhóm có thể mở lại.')
      return
    }

    setPendingTaskId(id)
    setTaskStatusError(null)
    try {
      const updatedTask = mapTask(await updateTaskStatusRequest(
        activeProjectId,
        id,
        toApiTaskStatus(status),
      ))
      updateTasks(currentTasks.map((item) => item.id === id ? updatedTask : item))
    } catch (cause) {
      setTaskStatusError(cause instanceof Error ? cause.message : 'Không thể cập nhật trạng thái công việc.')
    } finally {
      setPendingTaskId(null)
    }
  }

  function advanceTask(id: string) {
    const task = currentTasks.find((item) => item.id === id)
    const nextStatus = task ? getNextTaskStatus(task.status, currentUserIsProjectLeader) : null
    if (task && nextStatus) void changeTaskStatus(id, nextStatus)
  }

  async function changeTaskDifficulty(id: string, difficulty: TaskDifficulty) {
    const task = currentTasks.find((item) => item.id === id)
    if (!activeProjectId || !task || task.difficulty === difficulty || difficultyPendingId) return

    setDifficultyPendingId(id)
    setTaskStatusError(null)
    try {
      const updatedTask = mapTask(await updateTaskDifficultyRequest(activeProjectId, id, difficulty))
      updateTasks(currentTasks.map((item) => item.id === id ? updatedTask : item))
    } catch (cause) {
      setTaskStatusError(cause instanceof Error ? cause.message : 'Không thể cập nhật độ khó.')
    } finally {
      setDifficultyPendingId(null)
    }
  }

  function handleTaskDragEnd(event: DragEndEvent) {
    if (!event.over) return
    const status = event.over.data.current?.status
    if (isTaskStatus(status)) void changeTaskStatus(String(event.active.id), status)
  }

  async function handleLogout() {
    if (logoutPending) return

    setLogoutPending(true)
    setLogoutError(null)
    try {
      await logout()
      setProjects([])
      setProjectLoadState(null)
      setProjectName('')
      setCourse('')
      setDeadline('')
      navigateTo('home', null)
    } catch (cause) {
      setLogoutError(cause instanceof Error ? cause.message : 'Không thể đăng xuất. Vui lòng thử lại.')
    } finally {
      setLogoutPending(false)
    }
  }

  function renderAccountActions() {
    if (!user) return null

    return (
      <div className="header-account">
        <div className="header-user">
          {user.avatar
            ? <img className="header-user-avatar" src={user.avatar} alt="" referrerPolicy="no-referrer" />
            : <span className="header-user-avatar">{user.fullName.trim().charAt(0).toUpperCase() || '?'}</span>}
          <span className="header-user-name">{user.fullName}</span>
          <button
            className="header-logout"
            type="button"
            onClick={() => void handleLogout()}
            disabled={logoutPending}
            aria-busy={logoutPending}
          >
            {logoutPending ? 'Đang đăng xuất...' : 'Đăng xuất'}
          </button>
        </div>
        {logoutError && <p className="header-logout-error" role="alert">{logoutError}</p>}
      </div>
    )
  }

  function renderHeader() {
    return (
      <header className="app-header">
        <button
          className="brand"
          onClick={() => navigateTo('home')}
          aria-label="Về trang chủ"
        >
          <span className="brand-mark"><Icon name="check" size={22} /></span>
          <span>Đồ án Nhóm</span>
        </button>
        {(screen === 'home' || screen === 'form') && (
          <div className="header-actions">
            {user?.role === 'admin' && (
              <button className="header-project-link" onClick={() => navigate('/admin')}>Admin</button>
            )}
            {(user || projects.length > 0) && (
              <button className="header-project-link" onClick={() => navigateTo('projects')}>Đồ án của tôi</button>
            )}
            {user
              ? renderAccountActions()
              : <button className="header-login" onClick={() => { setError(null); navigateTo('login') }}>Đăng nhập <Icon name="arrow" size={16} /></button>}
          </div>
        )}
        {screen === 'projects' && (
          <div className="header-actions">
            <button className="button button-primary header-new-project" onClick={startNewProject}><Icon name="plus" size={16} /> Tạo đồ án mới</button>
            {renderAccountActions()}
          </div>
        )}
        {screen !== 'home' && screen !== 'form' && screen !== 'login' && screen !== 'projects' && (
          <>
            <div className="header-project">
              <span className="project-label">ĐỒ ÁN HIỆN TẠI</span>
              <strong>{currentProjectName}</strong>
              <span>{currentCourse} <i>·</i> {currentMembers.length} thành viên</span>
            </div>
            <nav className="main-nav" aria-label="Điều hướng chính">
              <button className="nav-item" onClick={() => navigateTo('projects')}>
                <Icon name="clipboard" size={18} /> Đồ án
              </button>
              <button className={screen === 'tasks' ? 'nav-item active' : 'nav-item'} onClick={() => navigateTo('tasks')}>
                <Icon name="clipboard" size={18} /> Công việc
              </button>
              <button className={screen === 'members' ? 'nav-item active' : 'nav-item'} onClick={() => navigateTo('members')}>
                <Icon name="users" size={18} /> Thành viên
              </button>
              <button className={screen === 'rating' ? 'nav-item active' : 'nav-item'} onClick={() => navigateTo('rating')}>
                <Icon name="spark" size={18} /> Đánh giá nhóm
              </button>
              <button className={screen === 'results' ? 'nav-item active' : 'nav-item'} onClick={() => navigateTo('results')}>
                <Icon name="chart" size={18} /> Kết quả
              </button>
            </nav>
            {renderAccountActions()}
          </>
        )}
      </header>
    )
  }

  function renderProjectCreation() {
    const deadlineIsPast = isPastDate(deadline)
    const daysLeft = deadline && !deadlineIsPast
      ? Math.round((new Date(`${deadline}T00:00:00`).getTime() - new Date(`${getDateKey(new Date())}T00:00:00`).getTime()) / 86400000)
      : null
    const countdownLabel = daysLeft === null ? null : daysLeft === 0 ? 'Hạn nộp hôm nay' : `Còn ${daysLeft} ngày`
    // The deadline is optional (it can be added later), so only name and course count as required.
    const filledCount = [projectName.trim(), course.trim()].filter(Boolean).length
    const features = [
      { icon: 'check', tone: 'indigo', text: 'Giao việc, đặt hạn, đánh dấu xong chỉ vài thao tác' },
      { icon: 'calendar', tone: 'emerald', text: 'Nhắc hạn nộp, không ai quên việc của mình' },
      { icon: 'users', tone: 'fuchsia', text: 'Chấm điểm đóng góp ẩn danh, trưởng nhóm quyết định cuối cùng' },
    ]

    return (
      <main className="cp">
        <div className="cp-bg" aria-hidden="true">
          <span className="hm-blob hm-blob-1" />
          <span className="hm-blob hm-blob-2" />
          <span className="hm-blob hm-blob-3" />
          <span className="hm-grid" />
        </div>

        <section className="cp-intro">
          <button className="cp-back" type="button" onClick={() => navigateTo('home')}>
            <Icon name="arrow" size={15} /> Quay lại trang chủ
          </button>
          <span className="cp-pill"><Icon name="spark" size={15} /> Cùng nhau làm đồ án tốt hơn</span>
          <h1>Chia việc rõ ràng,<br />cuối kỳ chia điểm<br /><span className="hm-gradient-text">công bằng.</span></h1>
          <p className="cp-lead">
            Tạo nhóm đồ án, giao việc cho từng bạn và theo dõi tiến độ. Cuối kỳ cả nhóm chấm ẩn danh để có gợi ý điểm cho từng người.
          </p>

          <article className="cp-preview" aria-label="Xem trước đồ án">
            <div className="cp-preview-top">
              <span className="cp-preview-label"><Icon name="board" size={14} /> Xem trước</span>
              <span className="cp-live"><i /> Cập nhật trực tiếp</span>
            </div>
            <span className={`cp-preview-course${course.trim() ? '' : ' is-placeholder'}`}>{course.trim() || 'Môn học'}</span>
            <h3 key={projectName.trim() || 'empty'} className={projectName.trim() ? '' : 'is-placeholder'}>{projectName.trim() || 'Tên đồ án của bạn'}</h3>
            <div className="cp-preview-meta">
              <span><Icon name="calendar" size={15} /> {deadline && !deadlineIsPast ? formatDate(deadline) : 'Chưa chọn hạn nộp'}</span>
              {countdownLabel && <span className="cp-countdown" key={countdownLabel}><Icon name="clock" size={14} /> {countdownLabel}</span>}
            </div>
            <div className="cp-preview-board" aria-hidden="true">
              {['Cần làm', 'Đang làm', 'Hoàn thành'].map((column, index) => (
                <div key={column} style={{ '--i': index } as CSSProperties}>
                  <small><b className={`cp-dot cp-dot-${index}`} />{column}</small>
                  <i /><i />
                </div>
              ))}
            </div>
          </article>

          <ul className="cp-features">
            {features.map((feature, index) => (
              <li key={feature.text} style={{ '--i': index } as CSSProperties}>
                <span className={`cp-feature-icon tone-${feature.tone}`}><Icon name={feature.icon} size={16} /></span>
                {feature.text}
              </li>
            ))}
          </ul>
        </section>

        <section className="cp-card">
          <div className="cp-card-glow" aria-hidden="true" />
          <div className="cp-card-heading">
            <span className="cp-card-icon"><Icon name="clipboard" size={22} /></span>
            <div>
              <h2>Tạo nhóm đồ án mới</h2>
              <p>Bắt đầu làm việc cùng nhóm của bạn</p>
            </div>
          </div>

          <div className="cp-meter" aria-label={`Đã điền ${filledCount}/2 thông tin bắt buộc`}>
            <div><span>Thông tin bắt buộc</span><b>{filledCount}/2</b></div>
            <span className="cp-meter-track"><i style={{ width: `${(filledCount / 2) * 100}%` }} /></span>
          </div>

          <form className="cp-form" onSubmit={(event) => void createProject(event)}>
            <div className="cp-field">
              <label htmlFor="project-name">Tên đồ án</label>
              <div className="cp-input">
                <Icon name="clipboard" size={18} />
                <input id="project-name" value={projectName} onChange={(event) => setProjectName(event.target.value)} placeholder="Ví dụ: Ứng dụng quản lý..." required />
                {projectName.trim() && <span className="cp-input-ok"><Icon name="check" size={13} /></span>}
              </div>
            </div>
            <div className="cp-field-row">
              <div className="cp-field">
                <label htmlFor="course-name">Môn học</label>
                <div className="cp-input">
                  <Icon name="list" size={18} />
                  <input id="course-name" value={course} onChange={(event) => setCourse(event.target.value)} placeholder="Tên môn học" required />
                  {course.trim() && <span className="cp-input-ok"><Icon name="check" size={13} /></span>}
                </div>
              </div>
              <div className="cp-field">
                <label htmlFor="project-deadline">Hạn nộp cuối <span className="cp-optional">(không bắt buộc)</span></label>
                <div className={`cp-input${deadlineIsPast ? ' is-invalid' : ''}`}>
                  <Icon name="calendar" size={18} />
                  <input
                    id="project-deadline"
                    type="date"
                    value={deadline}
                    onChange={(event) => setDeadline(event.target.value)}
                    aria-invalid={deadlineIsPast}
                    aria-describedby={deadlineIsPast ? 'project-deadline-error' : 'project-deadline-hint'}
                  />
                </div>
                {!deadlineIsPast && <p className="cp-hint" id="project-deadline-hint">Chưa biết ngày? Bỏ trống, trưởng nhóm có thể đặt sau.</p>}
                {deadlineIsPast && (
                  <p className="cp-error" id="project-deadline-error" role="alert">
                    Hạn nộp cuối không được là ngày trong quá khứ.
                  </p>
                )}
              </div>
            </div>
            {projectError && <p className="cp-error cp-error-box" role="alert">{projectError}</p>}
            <button type="submit" className="cp-submit" disabled={projectSubmitting} aria-busy={projectSubmitting}>
              <span>{projectSubmitting ? 'Đang lưu...' : 'Tạo đồ án'}</span>
              {projectSubmitting ? <span className="cp-spinner" aria-hidden="true" /> : <span className="cp-submit-arrow"><Icon name="arrow" size={18} /></span>}
              <span className="hm-btn-shine" aria-hidden="true" />
            </button>
            <p className="cp-footnote"><Icon name="check" size={15} /> Sau khi tạo, đồ án sẽ xuất hiện trong danh sách để bạn mở chi tiết.</p>
          </form>
        </section>
      </main>
    )
  }

  function renderHomePage() {
    const previewProject = projects[0]
    const previewMembers = previewProject?.members ?? []
    const previewTasks = previewProject?.tasks ?? []
    const previewDoneCount = previewTasks.filter((task) => task.status === 'done').length
    const previewProgress = previewTasks.length ? Math.round((previewDoneCount / previewTasks.length) * 100) : 0
    const previewTaskItems = (['done', 'doing', 'todo'] as const)
      .map((status) => previewTasks.find((task) => task.status === status))
      .filter((task): task is Task => task !== undefined)
    const allTasks = projects.flatMap((project) => project.tasks)
    const doneTaskCount = allTasks.filter((task) => task.status === 'done').length
    const teammateCount = new Set(projects.flatMap((project) => project.members.map((member) => member.userId ?? member.id))).size
    const firstName = (user?.fullName || 'bạn').trim().split(/\s+/).pop()
    const heroStats = [
      { value: projects.length, label: 'Đồ án của bạn' },
      { value: doneTaskCount, label: 'Việc đã xong' },
      { value: teammateCount, label: 'Đồng đội' },
    ]
    const marqueeItems = ['Giao việc rõ ràng', 'Kanban kéo thả', 'Nhắc hạn nộp', 'Bình luận realtime', 'Chấm điểm ẩn danh', 'Xuất slide báo cáo', 'Theo dõi tiến độ', 'Mời bạn bằng email']
    const painPoints = [
      { icon: 'users', tone: 'violet', title: 'Người làm nhiều, người làm ít', description: 'Khi công việc không rõ ràng, cuối kỳ rất khó nhìn lại đóng góp của từng thành viên.' },
      { icon: 'clipboard', tone: 'indigo', title: 'Công việc nằm rải rác', description: 'Tin nhắn, tài liệu và hạn nộp ở nhiều nơi khiến cả nhóm dễ bỏ sót việc.' },
      { icon: 'chart', tone: 'fuchsia', title: 'Chia điểm thiếu căn cứ', description: 'Có dữ liệu công việc và đánh giá ẩn danh, việc trao đổi điểm số sẽ rõ ràng hơn.' },
    ]
    const steps = [
      ['01', 'Tạo đồ án', 'Nhập tên đồ án, môn học, hạn nộp và thành viên.', 'clipboard'],
      ['02', 'Chia việc', 'Giao từng đầu việc cho người phụ trách với hạn cụ thể.', 'users'],
      ['03', 'Cùng theo dõi', 'Cập nhật trạng thái và xem tiến độ chung của nhóm.', 'chart'],
      ['04', 'Đánh giá đóng góp', 'Chia điểm ẩn danh và xem gợi ý trước khi chốt điểm.', 'spark'],
    ]
    const sampleScores = [
      { initials: 'A', color: 'blue', share: 32 },
      { initials: 'B', color: 'purple', share: 27 },
      { initials: 'C', color: 'green', share: 23 },
      { initials: 'D', color: 'orange', share: 18 },
    ]
    const ringLength = 2 * Math.PI * 34

    return (
      <>
        <main className="hm" id="top" ref={memberHomeRef}>
          <section className="hm-hero" onPointerMove={handleHeroPointer} onPointerLeave={resetHeroPointer}>
            <div className="hm-aurora" aria-hidden="true">
              <span className="hm-blob hm-blob-1" />
              <span className="hm-blob hm-blob-2" />
              <span className="hm-blob hm-blob-3" />
              <span className="hm-grid" />
              {Array.from({ length: 14 }, (_, index) => <i key={index} className="hm-particle" style={{ '--i': index } as CSSProperties} />)}
            </div>

            <div className="hm-hero-copy">
              <span className="hm-welcome">
                <span className="hm-welcome-dot" />
                {user
                  ? <>Chào mừng trở lại, <strong>{firstName}</strong></>
                  : <>Chào mừng đến với <strong>Đồ án Nhóm</strong></>}
                {' '}<span className="hm-wave" aria-hidden="true">👋</span>
              </span>
              <h1>
                <span className="hm-line">Đồ án nhóm</span>
                <span className="hm-line hm-rotator" aria-label="gọn gàng, rõ ràng, đúng hạn">
                  <span className="hm-rotator-track" aria-hidden="true">
                    <span>gọn gàng,</span><span>rõ ràng,</span><span>đúng hạn,</span><span>gọn gàng,</span>
                  </span>
                </span>
                <span className="hm-line hm-gradient-text">chia điểm công bằng.</span>
              </h1>
              <p className="hm-lead">
                Một nơi để cả nhóm biết ai làm gì, việc nào sắp đến hạn và cùng theo dõi tiến độ đến ngày nộp bài.
              </p>
              <div className="hm-actions">
                <button className="hm-btn hm-btn-primary" onClick={startNewProject}>
                  <Icon name="plus" size={18} /> Tạo đồ án mới
                  <span className="hm-btn-shine" aria-hidden="true" />
                </button>
                {user
                  ? <button className="hm-btn hm-btn-ghost" onClick={() => navigateTo('projects')}>Đồ án của tôi <Icon name="arrow" size={17} /></button>
                  : <button className="hm-btn hm-btn-ghost" onClick={() => { setError(null); navigateTo('login') }}>Đăng nhập <Icon name="arrow" size={17} /></button>}
              </div>
              {user && <dl className="hm-stats">
                {heroStats.map((stat) => (
                  <div key={stat.label}>
                    <dt>{stat.label}</dt>
                    <dd><CountUp value={stat.value} /></dd>
                  </div>
                ))}
              </dl>}
            </div>

            <div className="hm-visual">
              <div className="hm-orbit" aria-hidden="true"><i /><i /><i /></div>
              <article className="hm-preview" aria-label="Bản xem trước tiến độ đồ án">
                <div className="hm-preview-head">
                  <div>
                    <span>{previewProject?.course ?? 'Đồ án của bạn'}</span>
                    <h2>{previewProject?.name ?? 'Chưa có đồ án'}</h2>
                  </div>
                  <div className="hm-ring" style={{ '--ring-length': ringLength, '--ring-offset': ringLength * (1 - previewProgress / 100) } as CSSProperties}>
                    <svg viewBox="0 0 80 80" aria-hidden="true">
                      <defs>
                        <linearGradient id="hm-ring-gradient" x1="0" y1="0" x2="1" y2="1">
                          <stop offset="0%" stopColor="#818cf8" />
                          <stop offset="100%" stopColor="#c084fc" />
                        </linearGradient>
                      </defs>
                      <circle cx="40" cy="40" r="34" className="hm-ring-track" />
                      <circle cx="40" cy="40" r="34" className="hm-ring-value" />
                    </svg>
                    <strong><CountUp value={previewProgress} />%</strong>
                  </div>
                </div>
                <div className="hm-preview-tasks">
                  {previewTaskItems.map((task, index) => {
                    const assignee = previewMembers.find((member) => member.name === task.assignee)
                    return (
                      <div className="hm-preview-task" key={task.id} style={{ '--i': index } as CSSProperties}>
                        <span className={`hm-task-status is-${task.status}`}><Icon name={task.status === 'done' ? 'check' : task.status === 'doing' ? 'clock' : 'circle'} size={14} /></span>
                        <span className="hm-task-title">{task.title}</span>
                        {assignee && <Avatar member={assignee} small />}
                      </div>
                    )
                  })}
                  {previewTaskItems.length === 0 && (
                    <div className="hm-preview-empty">
                      <Icon name="spark" size={18} />
                      <span>Chưa có công việc nào — tạo đồ án để bắt đầu.</span>
                    </div>
                  )}
                </div>
                <div className="hm-preview-foot">
                  <div className="hm-avatars">{previewMembers.slice(0, 4).map((member) => <Avatar key={member.id} member={member} small />)}</div>
                  <span>{previewProject ? `${previewMembers.length} thành viên` : 'Tạo đồ án để bắt đầu'}</span>
                </div>
              </article>

              <div className="hm-chip hm-chip-1" aria-hidden="true">
                <span className="hm-chip-icon is-green"><Icon name="check" size={15} /></span>
                <div><b>Đã hoàn thành</b><small>{doneTaskCount} công việc</small></div>
              </div>
              <div className="hm-chip hm-chip-2" aria-hidden="true">
                <span className="hm-chip-icon is-amber"><Icon name="calendar" size={15} /></span>
                <div><b>Hạn nộp</b><small>{previewProject ? formatDate(previewProject.deadline) : 'Chưa đặt'}</small></div>
              </div>
              <div className="hm-chip hm-chip-3" aria-hidden="true">
                <span className="hm-chip-icon is-violet"><Icon name="spark" size={15} /></span>
                <div><b>Chấm điểm ẩn danh</b><small>Công bằng cho cả nhóm</small></div>
              </div>
            </div>

            <a className="hm-scroll-cue" href="#why" aria-label="Cuộn xuống"><span /></a>
          </section>

          <div className="hm-marquee" aria-hidden="true">
            <div className="hm-marquee-track">
              {[...marqueeItems, ...marqueeItems].map((item, index) => (
                <span key={index}><Icon name="spark" size={14} /> {item}</span>
              ))}
            </div>
          </div>

          <section className="hm-section hm-reveal" id="why">
            <div className="hm-heading">
              <span className="hm-eyebrow">Làm đồ án cùng nhau</span>
              <h2>Phối hợp tốt hơn, <span className="hm-gradient-text">bớt áp lực cuối kỳ.</span></h2>
            </div>
            <div className="hm-pain-grid">
              {painPoints.map((item, index) => (
                <article className={`hm-glow-card tone-${item.tone}`} key={item.title} style={{ '--i': index } as CSSProperties} onPointerMove={handleSpotlight}>
                  <span className="hm-card-icon"><Icon name={item.icon} size={20} /></span>
                  <h3>{item.title}</h3>
                  <p>{item.description}</p>
                </article>
              ))}
            </div>
          </section>

          <section className="hm-section hm-reveal">
            <div className="hm-heading">
              <span className="hm-eyebrow">Những gì bạn có</span>
              <h2>Đủ dùng cho một đồ án, <span className="hm-gradient-text">không rườm rà.</span></h2>
            </div>
            <div className="hm-bento">
              <article className="hm-bento-card hm-bento-wide" style={{ '--i': 0 } as CSSProperties} onPointerMove={handleSpotlight}>
                <div className="hm-bento-copy">
                  <span className="hm-card-icon"><Icon name="board" size={20} /></span>
                  <h3>Giao việc rõ ràng</h3>
                  <p>Tạo đầu việc, chọn người phụ trách, đặt hạn và kéo thả qua từng cột trạng thái.</p>
                </div>
                <div className="hm-mini-kanban" aria-hidden="true">
                  {['Cần làm', 'Đang làm', 'Hoàn thành'].map((column) => (
                    <div key={column}><small>{column}</small><i /><i /></div>
                  ))}
                  <span className="hm-mini-moving"><b /><b /></span>
                </div>
              </article>

              <article className="hm-bento-card" style={{ '--i': 1 } as CSSProperties} onPointerMove={handleSpotlight}>
                <div className="hm-bento-copy">
                  <span className="hm-card-icon"><Icon name="chart" size={20} /></span>
                  <h3>Theo dõi tiến độ</h3>
                  <p>Cả nhóm xem được việc chưa làm, đang làm và đã xong.</p>
                </div>
                <div className="hm-mini-chart" aria-hidden="true">
                  {[38, 56, 44, 72, 64, 90].map((height, index) => <i key={index} style={{ '--h': `${height}%`, '--i': index } as CSSProperties} />)}
                </div>
              </article>

              <article className="hm-bento-card" style={{ '--i': 2 } as CSSProperties} onPointerMove={handleSpotlight}>
                <div className="hm-bento-copy">
                  <span className="hm-card-icon"><Icon name="calendar" size={20} /></span>
                  <h3>Không quên hạn nộp</h3>
                  <p>Các mốc quan trọng hiện rõ trên lịch của nhóm.</p>
                </div>
                <div className="hm-mini-calendar" aria-hidden="true">
                  {Array.from({ length: 21 }, (_, index) => <i key={index} className={index === 11 ? 'is-due' : index === 4 || index === 16 ? 'is-busy' : undefined} />)}
                </div>
              </article>

              <article className="hm-bento-card hm-bento-wide" style={{ '--i': 3 } as CSSProperties} onPointerMove={handleSpotlight}>
                <div className="hm-bento-copy">
                  <span className="hm-card-icon"><Icon name="spark" size={20} /></span>
                  <h3>Đánh giá đóng góp</h3>
                  <p>Tổng hợp đánh giá ẩn danh thành gợi ý điểm để trưởng nhóm tham khảo.</p>
                </div>
                <div className="hm-mini-rating" aria-hidden="true">
                  {[86, 72, 64].map((width, index) => (
                    <div key={index} style={{ '--w': `${width}%`, '--i': index } as CSSProperties}>
                      <span className={`hm-dot-avatar c${index}`} />
                      <span className="hm-mini-bar"><i /></span>
                    </div>
                  ))}
                </div>
              </article>
            </div>
          </section>

          <section className="hm-section hm-reveal" id="how">
            <div className="hm-heading">
              <span className="hm-eyebrow">Cách hoạt động</span>
              <h2>Bốn bước từ lúc nhận đề <span className="hm-gradient-text">đến lúc nộp bài.</span></h2>
            </div>
            <div className="hm-timeline">
              <span className="hm-timeline-line" aria-hidden="true"><i /></span>
              <ol>
                {steps.map(([number, title, description, icon], index) => (
                  <li key={number} style={{ '--i': index } as CSSProperties}>
                    <span className="hm-step-node"><Icon name={icon} size={20} /></span>
                    <span className="hm-step-number">{number}</span>
                    <h3>{title}</h3>
                    <p>{description}</p>
                  </li>
                ))}
              </ol>
            </div>
          </section>

          <section className="hm-section hm-rating hm-reveal">
            <div className="hm-rating-copy">
              <span className="hm-eyebrow">Chấm điểm đóng góp</span>
              <h2>Ai cũng được nói thật <span className="hm-gradient-text">mà không phải ngại.</span></h2>
              <p>
                Mỗi thành viên đánh giá ẩn danh dựa trên mức độ đóng góp. Kết quả là gợi ý để trưởng nhóm tham khảo, không thay thế quyết định cuối cùng.
              </p>
              <ul>
                <li><span><Icon name="check" size={15} /></span> Đánh giá ẩn danh</li>
                <li><span><Icon name="check" size={15} /></span> Có dữ liệu công việc để đối chiếu</li>
                <li><span><Icon name="check" size={15} /></span> Trưởng nhóm quyết định điểm cuối cùng</li>
              </ul>
            </div>
            <article className="hm-score-card">
              <div className="hm-score-head">
                <strong>Gợi ý điểm đóng góp</strong>
                <span>Minh hoạ</span>
              </div>
              <div className="hm-score-list">
                {sampleScores.map((row, index) => (
                  <div className="hm-score-row" key={row.initials} style={{ '--w': `${row.share * 3}%`, '--i': index } as CSSProperties}>
                    <span className={`avatar avatar-small avatar-${row.color}`}>{row.initials}</span>
                    <span className="hm-score-bar"><i /></span>
                    <b>{row.share}%</b>
                  </div>
                ))}
              </div>
              <p>Dữ liệu thật của nhóm bạn sẽ hiển thị ở đây sau khi cả nhóm hoàn tất đánh giá.</p>
            </article>
          </section>

          <section className="hm-cta hm-reveal">
            <div className="hm-cta-glow" aria-hidden="true"><span /><span /></div>
            <div className="hm-cta-copy">
              <h2>Sẵn sàng bắt đầu đồ án tiếp theo?</h2>
              <p>Tạo không gian làm việc cho nhóm chỉ với vài bước.</p>
            </div>
            <button className="hm-btn hm-btn-light" onClick={startNewProject}>
              Tạo đồ án mới <Icon name="arrow" size={18} />
              <span className="hm-btn-shine" aria-hidden="true" />
            </button>
          </section>
        </main>
        <footer className="hm-footer">
          <span className="hm-footer-brand"><span className="brand-mark"><Icon name="check" size={16} /></span> Đồ án Nhóm</span>
          <span>© 2026 · Đồng hành cùng nhóm bạn đến ngày bảo vệ</span>
          <a href="#top">Về đầu trang ↑</a>
        </footer>
      </>
    )
  }

  function renderProjects() {
    const displayedProjectError = projectRouteError ?? projectError
    return (
      <main className="workspace projects-page">
        <div className="projects-heading">
          <div>
            <div className="breadcrumb">KHÔNG GIAN CỦA BẠN</div>
            <h1>Đồ án của tôi</h1>
            <p>Tạo nhóm, sắp xếp công việc và theo dõi tiến độ từng đồ án.</p>
          </div>
          <span className="project-total">{projectsLoading ? 'Đang tải...' : `${projects.length} đồ án`}</span>
        </div>
        {displayedProjectError && <p className="auth-error" role="alert">{displayedProjectError}</p>}
        {!projectsLoading && projects.length === 0 ? <section className="projects-empty">
          <span className="projects-empty-icon"><Icon name="clipboard" size={27} /></span>
          <h2>Bắt đầu với đồ án đầu tiên</h2>
          <p>Thêm thông tin đồ án, sau đó mời thành viên bằng email trong phần quản lý nhóm.</p>
          <button className="button button-primary" onClick={startNewProject}><Icon name="plus" size={17} /> Tạo đồ án mới</button>
        </section> : projectsLoading ? <section className="projects-empty"><p>Đang tải đồ án của bạn...</p></section> : <section className="projects-grid">
          {projects.map((project) => {
            const completed = project.tasks.filter((task) => task.status === 'done').length
            const percentage = project.tasks.length ? Math.round(completed / project.tasks.length * 100) : 0
            return <article className="project-card" key={project.id}>
              <div className="project-card-top">
                <span className="project-card-icon"><Icon name="clipboard" size={21} /></span>
                <span className={`project-status${percentage === 100 ? ' project-status-done' : ''}`}>{percentage === 100 ? 'Hoàn thành' : 'Đang thực hiện'}</span>
              </div>
              <span className="project-course">{project.course}</span>
              <h2>{project.name}</h2>
              <div className="project-card-meta"><span><Icon name="calendar" size={14} /> {project.deadline ? `Hạn ${formatDate(project.deadline)}` : 'Chưa có hạn nộp'}</span><span><Icon name="users" size={14} /> {project.members.length} thành viên</span></div>
              <div className="project-progress-label"><span>Tiến độ</span><strong>{percentage}%</strong></div>
              <div className="progress-track"><span style={{ width: `${percentage}%` }} /></div>
              <div className="project-card-footer">
                <div className="project-card-avatars">{project.members.slice(0, 4).map((member) => <Avatar key={member.id} member={member} small />)}</div>
                <span>{completed}/{project.tasks.length} việc xong</span>
                <button className="button button-outline button-small" onClick={() => openProject(project)}>Chi tiết <Icon name="arrow" size={15} /></button>
              </div>
            </article>
          })}
        </section>}
      </main>
    )
  }

  function renderLogin() {
    const perks = [
      { icon: 'board', text: 'Giao việc và theo dõi tiến độ bằng Kanban' },
      { icon: 'calendar', text: 'Nhắc hạn nộp cho từng thành viên' },
      { icon: 'spark', text: 'Chấm điểm đóng góp ẩn danh, công bằng' },
    ]
    const boardRows = [
      { status: 'done', width: '78%' },
      { status: 'doing', width: '62%' },
      { status: 'todo', width: '70%' },
    ]

    return (
      <main className="au">
        <section className="au-showcase">
          <div className="au-showcase-bg" aria-hidden="true">
            <span className="au-glow au-glow-1" />
            <span className="au-glow au-glow-2" />
            <span className="au-glow au-glow-3" />
            <span className="au-grid" />
            {Array.from({ length: 12 }, (_, index) => <i key={index} className="au-star" style={{ '--i': index, left: `${(index * 37) % 90 + 5}%`, top: `${(index * 53) % 88 + 4}%` } as CSSProperties} />)}
          </div>

          <button className="au-back" type="button" onClick={() => navigateTo('home')}>
            <Icon name="arrow" size={16} /> Về trang chủ
          </button>

          <div className="au-showcase-copy">
            <span className="au-pill"><Icon name="spark" size={15} /> Cùng nhau đi đến đích</span>
            <h1>Mọi đồ án tốt<br />đều bắt đầu từ<br /><span>một nhóm tốt.</span></h1>
            <p>Đăng nhập để tiếp tục theo dõi công việc, kết nối với thành viên và đưa dự án của bạn về đích đúng hạn.</p>
          </div>

          <div className="au-stage" aria-hidden="true">
            <div className="au-board">
              <div className="au-board-head">
                <span className="au-board-icon"><Icon name="check" size={15} /></span>
                <div><b>Đồ án của nhóm</b><small>Không gian làm việc nhóm</small></div>
                <span className="au-board-more">•••</span>
              </div>
              <div className="au-board-rows">
                {boardRows.map((row, index) => (
                  <div key={row.status} className={`au-row is-${row.status}`} style={{ '--i': index, '--w': row.width } as CSSProperties}>
                    <span className="au-row-status"><Icon name={row.status === 'done' ? 'check' : row.status === 'doing' ? 'clock' : 'circle'} size={12} /></span>
                    <span className="au-row-line"><i /></span>
                    <span className={`au-row-avatar c${index}`} />
                  </div>
                ))}
              </div>
              <div className="au-board-progress"><span>Tiến độ</span><span className="au-progress"><i /></span></div>
            </div>
            <div className="au-toast">
              <span className="au-toast-icon"><Icon name="check" size={15} /></span>
              <div><b>Công việc đã hoàn thành</b><small>Cả nhóm đều thấy tiến độ</small></div>
            </div>
            <div className="au-team">
              <span className="c0" /><span className="c1" /><span className="c2" /><span className="c3"><Icon name="plus" size={13} /></span>
            </div>
          </div>

          <ul className="au-perks">
            {perks.map((perk, index) => (
              <li key={perk.text} style={{ '--i': index } as CSSProperties}>
                <span><Icon name={perk.icon} size={16} /></span>{perk.text}
              </li>
            ))}
          </ul>
        </section>

        <section className="au-panel">
          <div className="au-card">
            <div className="au-card-border" aria-hidden="true" />
            <div className="au-mark"><span className="brand-mark"><Icon name="check" size={24} /></span></div>
            <span className="au-eyebrow">Chào mừng bạn trở lại</span>
            <h2>Đăng nhập vào nhóm</h2>
            <p className="au-sub">Tiếp tục hành trình đồ án của bạn.</p>

            <div className={`au-google${loginPending ? ' is-pending' : ''}`}>
              {loginPending
                ? <span className="au-pending"><span className="cp-spinner" aria-hidden="true" /> Đang đăng nhập...</span>
                : <GoogleLogin
                    onSuccess={({ credential }) => {
                      if (!credential) {
                        setError('Google không trả về ID token hợp lệ.')
                        return
                      }
                      setError(null)
                      setLoginPending(true)
                      void loginWithGoogle(credential)
                        .then(() => {
                          setProjectError(null)
                          const returnTo = getRouteStateValue(location.state, 'returnTo')
                            ?? (location.pathname === '/login' ? null : `${location.pathname}${location.search}`)
                          navigate(returnTo?.startsWith('/') && !returnTo.startsWith('//') ? returnTo : '/')
                        })
                        .catch((cause: unknown) => setError(cause instanceof Error ? cause.message : 'Đăng nhập thất bại.'))
                        .finally(() => setLoginPending(false))
                    }}
                    onError={() => setError('Không thể đăng nhập bằng Google. Vui lòng thử lại.')}
                    text="signin_with"
                    theme="filled_black"
                    size="large"
                    shape="pill"
                    width={String(googleButtonWidth)}
                  />}
            </div>
            {authError && <p className="cp-error cp-error-box" role="alert">{authError}</p>}

            <div className="au-divider"><span>An toàn & riêng tư</span></div>

            <ul className="au-trust">
              <li><span><Icon name="check" size={14} /></span><div><b>Đăng nhập bằng Google</b><small>Không cần tạo mật khẩu mới</small></div></li>
              <li><span><Icon name="users" size={14} /></span><div><b>Chỉ thành viên nhóm</b><small>mới xem được không gian đồ án của bạn</small></div></li>
            </ul>

            <p className="au-terms">Bằng việc tiếp tục, bạn đồng ý với <button type="button">Điều khoản sử dụng</button> và <button type="button" onClick={() => window.open('/privacy.html', '_blank', 'noopener')}>Chính sách quyền riêng tư</button>.</p>
          </div>
        </section>
      </main>
    )
  }

  function renderProjectHeading(title: string, subtitle: string) {
    return <div className="page-heading"><div><div className="breadcrumb">KHÔNG GIAN NHÓM <span>/</span> {title.toLocaleUpperCase()}</div><h1>{title}</h1><p>{subtitle}</p></div></div>
  }

  function renderTasks() {
    const columns: TaskStatus[] = ['todo', 'doing', 'review', 'done']
    const columnIcons: Record<TaskStatus, string> = { todo: 'circle', doing: 'clock', review: 'search', done: 'check' }
    const selectedTask = currentTasks.find((task) => task.id === activeTaskId) ?? null
    const selectedTaskDetails = selectedTask
      ? taskDetailsById[selectedTask.id] ?? { description: selectedTask.description ?? '', comments: [] }
      : null
    const filterOptions: { id: TaskFilter; label: string }[] = [
      { id: 'all', label: 'Tất cả' },
      { id: 'mine', label: 'Việc của tôi' },
      { id: 'high', label: 'Ưu tiên cao' },
    ]
    const tasksWithoutDueDate = filteredTasks.filter((task) => !task.dueAt)
    const monthTaskMap = new Map<string, Task[]>()
    filteredTasks.forEach((task) => {
      if (!task.dueAt) return
      const dateKey = task.dueAt.slice(0, 10)
      monthTaskMap.set(dateKey, [...(monthTaskMap.get(dateKey) ?? []), task])
    })
    const selectedTaskAssignee = selectedTask?.assigneeId
      ? memberById[selectedTask.assigneeId]
      : undefined

    return (
      <main className="workspace tasks-workspace">
        <div className="tasks-page-heading">
          <div className="tasks-title-block">
            <div className="breadcrumb">KHÔNG GIAN NHÓM <span>/</span> CÔNG VIỆC</div>
            <h1>Công việc</h1>
            <p>{currentProjectName} <span>·</span> Theo dõi tiến độ và phân công của nhóm</p>
          </div>
          <div className="tasks-page-actions">
            <div className="task-view-switch" role="group" aria-label="Chế độ xem công việc">
              {taskViews.map((view) => (
                <button
                  type="button"
                  key={view.id}
                  className={taskView === view.id ? 'task-view-button active' : 'task-view-button'}
                  aria-pressed={taskView === view.id}
                  onClick={() => setTaskView(view.id)}
                >
                  <Icon name={view.icon} size={16} /> {view.label}
                </button>
              ))}
            </div>
            <button type="button" className="button button-primary task-create-button" onClick={openTaskForm}>
              <Icon name="plus" size={18} /> Giao việc mới
            </button>
            <button
              type="button"
              className="button button-outline task-export-button"
              onClick={() => setShowPresentationExport(true)}
            >
              Xuất PowerPoint
            </button>
          </div>
        </div>

        {currentUserIsProjectLeader
          && currentMembers.length > 1
          && deadlineDays !== null
          && deadlineDays <= 7
          && (!activeProject?.evaluationStatus || activeProject.evaluationStatus === 'pending') && (
          <div className="evaluation-reminder" role="status">
            <span>
              <Icon name="spark" size={16} />
              {deadlineDays < 0
                ? `Đồ án đã quá hạn ${Math.abs(deadlineDays)} ngày.`
                : deadlineDays === 0 ? 'Hôm nay là hạn nộp đồ án.' : `Còn ${deadlineDays} ngày là đến hạn nộp đồ án.`}
              {' '}Mở đánh giá thành viên để cả nhóm chấm chéo?
            </span>
            <button type="button" className="button button-primary button-small" onClick={() => navigateTo('rating')}>Mở đánh giá</button>
          </div>
        )}

        <section className="task-summary-grid" aria-label="Tổng quan công việc">
          <article className="task-summary-card task-progress-summary">
            <div className="task-summary-label">Tiến độ chung <span className="summary-icon summary-blue"><Icon name="chart" size={17} /></span></div>
            <div className="task-progress-content">
              <div className="task-progress-ring" role="img" aria-label={`Hoàn thành ${progress}%`}>
                <svg viewBox="0 0 56 56" aria-hidden="true">
                  <circle className="progress-ring-track" cx="28" cy="28" r="23" />
                  <circle
                    className="progress-ring-value"
                    cx="28"
                    cy="28"
                    r="23"
                    style={{ strokeDasharray: `${2 * Math.PI * 23}`, strokeDashoffset: `${2 * Math.PI * 23 * (1 - progress / 100)}` }}
                  />
                </svg>
                <strong>{progress}%</strong>
              </div>
              <div className="task-progress-copy"><strong>{doneCount}<small> / {currentTasks.length}</small></strong><span>công việc hoàn thành</span></div>
            </div>
          </article>
          <article className="task-summary-card deadline-summary-card">
            <div className="task-summary-label">Hạn đồ án <span className="summary-icon summary-amber"><Icon name="calendar" size={17} /></span></div>
            {deadlineEditor ? (
              <form className="deadline-editor" onSubmit={(event) => {
                event.preventDefault()
                void saveProjectDeadline(deadlineEditor.draft || null)
              }}>
                <input
                  type="date"
                  aria-label="Hạn nộp đồ án"
                  value={deadlineEditor.draft}
                  min={todayKey}
                  onChange={(event) => setDeadlineEditor({ ...deadlineEditor, draft: event.target.value, error: null })}
                />
                <div className="deadline-editor-actions">
                  <button type="submit" className="button button-primary button-small" disabled={deadlineEditor.saving}>Lưu</button>
                  {currentDeadline && (
                    <button type="button" className="button button-outline button-small" disabled={deadlineEditor.saving}
                      onClick={() => void saveProjectDeadline(null)}>
                      Chưa xác định
                    </button>
                  )}
                  <button type="button" className="text-button" disabled={deadlineEditor.saving} onClick={() => setDeadlineEditor(null)}>Hủy</button>
                </div>
                {deadlineEditor.error && <p className="auth-error" role="alert">{deadlineEditor.error}</p>}
              </form>
            ) : (
              <>
                <strong className="task-summary-value">{currentDeadline ? formatDate(currentDeadline) : 'Chưa xác định'}</strong>
                <span className="task-summary-note">
                  {deadlineDays === null
                    ? 'Chưa có hạn nộp'
                    : deadlineDays < 0
                      ? `Đã quá hạn ${Math.abs(deadlineDays)} ngày`
                      : deadlineDays === 0 ? 'Đến hạn hôm nay' : `Còn ${deadlineDays} ngày`}
                  {currentUserIsProjectLeader && (
                    <button type="button" className="text-button deadline-edit-button"
                      onClick={() => setDeadlineEditor({ draft: currentDeadline?.slice(0, 10) ?? '', saving: false, error: null })}>
                      {currentDeadline ? 'Sửa' : 'Đặt hạn'}
                    </button>
                  )}
                </span>
              </>
            )}
          </article>
          <article className="task-summary-card">
            <div className="task-summary-label">Sắp đến hạn <span className="summary-icon summary-purple"><Icon name="clock" size={17} /></span></div>
            <strong className="task-summary-value">{dueSoonTasks.length.toString().padStart(2, '0')} <small>công việc</small></strong>
            <span className="task-summary-note">Trong 7 ngày tới</span>
          </article>
          <article className="task-summary-card">
            <div className="task-summary-label">Quá hạn <span className="summary-icon summary-red"><Icon name="clock" size={17} /></span></div>
            <strong className="task-summary-value task-overdue-value">{overdueTasks.length.toString().padStart(2, '0')} <small>công việc</small></strong>
            <span className="task-summary-note">{overdueTasks[0]?.title ?? 'Không có công việc quá hạn'}</span>
          </article>
        </section>

        <section className="task-board-panel">
          <div className="tasks-toolbar">
            <div className="tasks-toolbar-title">
              <h2>{taskView === 'board' ? 'Bảng công việc' : taskView === 'list' ? 'Danh sách công việc' : 'Lịch công việc'}</h2>
              <span>{filteredTasks.length} công việc</span>
            </div>
            <div className="tasks-toolbar-controls">
              <label className="task-search">
                <Icon name="search" size={17} />
                <input
                  type="search"
                  value={taskSearch}
                  onChange={(event) => setTaskSearch(event.target.value)}
                  placeholder="Tìm công việc..."
                  aria-label="Tìm công việc"
                />
              </label>
              <div className="task-filter-group" role="group" aria-label="Lọc công việc">
                {filterOptions.map((option) => (
                  <button
                    type="button"
                    key={option.id}
                    className={taskFilter === option.id ? 'task-filter-button active' : 'task-filter-button'}
                    aria-pressed={taskFilter === option.id}
                    onClick={() => setTaskFilter(option.id)}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
              <div className="task-member-stack" aria-label={`${currentMembers.length} thành viên`}>
                {currentMembers.slice(0, 4).map((member) => <Avatar key={member.id} member={member} small />)}
                {currentMembers.length > 4 && <span className="task-member-overflow">+{currentMembers.length - 4}</span>}
              </div>
            </div>
          </div>

        {taskStatusError && <p className="auth-error" role="alert">{taskStatusError}</p>}
          {taskView === 'board' && (
            <DndContext
              sensors={sensors}
              collisionDetection={kanbanCollisionDetection}
              onDragEnd={handleTaskDragEnd}
            >
              <section className="kanban-board task-kanban-board task-kanban-board-4">
                {columns.map((status) => {
                  const columnTasks = filteredTasks.filter((task) => task.status === status)
                  return (
                    <DroppableTaskColumn status={status} key={status}>
                      <div className="column-heading">
                        <div className={`column-dot dot-${status}`}><Icon name={columnIcons[status]} size={14} /></div>
                        <h3>{statusNames[status]}</h3>
                        <span className="task-count">{columnTasks.length}</span>
                        {status === 'todo' && <button type="button" className="icon-button column-add" aria-label="Giao việc mới" onClick={openTaskForm}><Icon name="plus" size={17} /></button>}
                      </div>
                      <div className="task-list">
                        {columnTasks.map((task) => {
                          const assignedMember = task.assigneeId ? memberById[task.assigneeId] : undefined
                          const assignee = assignedMember ?? {
                            id: task.assigneeId ?? `unassigned-${task.id}`,
                            userId: '',
                            name: task.assignee,
                            initials: task.assignee.slice(0, 1).toUpperCase() || '?',
                            color: 'blue',
                          }
                          return (
                            <DraggableTaskCard
                              key={task.id}
                              task={task}
                              status={status}
                              assignee={assignee}
                              onAdvance={advanceTask}
                              onOpen={openTaskDetails}
                              disabled={pendingTaskId !== null}
                              canApprove={currentUserIsProjectLeader}
                            />
                          )
                        })}
                        {columnTasks.length === 0 && <p className="empty-column">Không có công việc phù hợp</p>}
                      </div>
                    </DroppableTaskColumn>
                  )
                })}
              </section>
            </DndContext>
          )}

          {taskView === 'list' && (
            <div className="task-table-wrap">
              <table className="task-table">
                <thead><tr><th>Công việc</th><th>Trạng thái</th><th>Ưu tiên</th><th>Độ khó</th><th>Thành viên</th><th>Hạn hoàn thành</th><th /></tr></thead>
                <tbody>
                  {filteredTasks.map((task) => (
                    <tr key={task.id}>
                      <td className="task-table-title">
                        <button type="button" className="task-table-open" onClick={() => openTaskDetails(task.id)}>{task.title}</button>
                      </td>
                      <td><span className={`task-status-pill status-${task.status}`}>{statusNames[task.status]}</span></td>
                      <td><span className={`task-priority priority-${task.priority}`}>{priorityNames[task.priority]}</span></td>
                      <td><span className={`task-difficulty difficulty-${task.difficulty}`}>{difficultyNames[task.difficulty]}</span></td>
                      <td>{task.assignee || 'Chưa phân công'}</td>
                      <td className={task.overdue ? 'task-table-overdue' : ''}>{task.overdue ? 'Trễ hạn' : task.dueAt ? formatDate(task.dueAt) : 'Chưa có hạn'}</td>
                      <td><button type="button" className="task-list-action" disabled={pendingTaskId === task.id || !getNextTaskStatus(task.status, currentUserIsProjectLeader)} onClick={() => advanceTask(task.id)}>{getTaskActionLabel(task.status, currentUserIsProjectLeader, true)}</button></td>
                    </tr>
                  ))}
                  {filteredTasks.length === 0 && <tr><td className="task-table-empty" colSpan={7}>Không tìm thấy công việc phù hợp.</td></tr>}
                </tbody>
              </table>
            </div>
          )}

          {taskView === 'calendar' && (
            <section className="task-calendar">
              <div className="task-calendar-heading">
                <strong>{calendarMonthLabel}</strong>
                <div>
                  <button type="button" className="icon-button" aria-label="Tháng trước" onClick={() => setCalendarMonth((month) => new Date(month.getFullYear(), month.getMonth() - 1, 1))}><Icon name="chevron-left" size={17} /></button>
                  <button type="button" className="icon-button" aria-label="Tháng sau" onClick={() => setCalendarMonth((month) => new Date(month.getFullYear(), month.getMonth() + 1, 1))}><Icon name="chevron-right" size={17} /></button>
                </div>
              </div>
              <div className="task-calendar-weekdays">{['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'].map((day) => <span key={day}>{day}</span>)}</div>
              <div className="task-calendar-grid">
                {calendarDays.map((day) => {
                  const dateKey = getDateKey(day)
                  const dayTasks = monthTaskMap.get(dateKey) ?? []
                  const isCurrentMonth = day.getMonth() === calendarMonth.getMonth()
                  return (
                    <div className={`task-calendar-day${isCurrentMonth ? '' : ' outside-month'}${dateKey === todayKey ? ' today' : ''}`} key={dateKey}>
                      <span className="task-calendar-date">{day.getDate()}</span>
                      <div className="task-calendar-items">
                        {dayTasks.slice(0, 3).map((task) => (
                          <button
                            type="button"
                            className={`calendar-task status-${task.status}`}
                            key={task.id}
                            title={task.title}
                            onClick={() => openTaskDetails(task.id)}
                          >
                            {task.title}
                          </button>
                        ))}
                        {dayTasks.length > 3 && <span className="calendar-more">+{dayTasks.length - 3} công việc</span>}
                      </div>
                    </div>
                  )
                })}
              </div>
              {tasksWithoutDueDate.length > 0 && (
                <div className="calendar-unscheduled">
                  <strong>Chưa có hạn hoàn thành</strong>
                  <span>{tasksWithoutDueDate.map((task) => task.title).join(' · ')}</span>
                </div>
              )}
            </section>
          )}

          <div className="board-bottom"><span><span className="live-dot" /> Dữ liệu được đồng bộ từ máy chủ</span><button type="button" className="text-button" onClick={() => navigateTo('members')}>Xem thành viên <Icon name="arrow" size={15} /></button></div>
        </section>
        {showTaskForm && (
          <div className="modal-backdrop" onMouseDown={(event) => {
            if (event.target === event.currentTarget && !taskSubmitting) setShowTaskForm(false)
          }}>
            <section className="task-modal" role="dialog" aria-modal="true" aria-labelledby="task-modal-title">
              <button
                className="icon-button modal-close"
                aria-label="Đóng"
                disabled={taskSubmitting}
                onClick={() => setShowTaskForm(false)}
              >
                <Icon name="close" />
              </button>
              <span className="card-icon"><Icon name="clipboard" size={21} /></span>
              <h2 id="task-modal-title">Giao việc mới</h2>
              <p>Thêm một công việc vào bảng của nhóm.</p>
              <form onSubmit={(event) => void addTask(event)}>
                <label className="field-label" htmlFor="task-title">Tên công việc</label>
                <input
                  id="task-title"
                  value={taskTitle}
                  onChange={(event) => setTaskTitle(event.target.value)}
                  placeholder="Ví dụ: Hoàn thiện báo cáo..."
                  required
                  autoFocus
                />
                <label className="field-label task-description-label" htmlFor="task-description">
                  Mô tả công việc <span>(không bắt buộc)</span>
                </label>
                <textarea
                  id="task-description"
                  className="task-create-description"
                  value={taskDescription}
                  onChange={(event) => setTaskDescription(event.target.value)}
                  placeholder="Mô tả yêu cầu, bối cảnh hoặc tiêu chí hoàn thành..."
                  maxLength={5000}
                  rows={4}
                />
                <div className="form-grid task-create-grid">
                  <div>
                    <label className="field-label" htmlFor="task-assignee">Giao cho</label>
                    <select
                      id="task-assignee"
                      value={taskAssignee}
                      onChange={(event) => setTaskAssignee(event.target.value)}
                    >
                      <option value="">Chưa phân công</option>
                      {currentMembers.map((member) => (
                        <option key={member.id} value={member.id}>{member.name}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="field-label" htmlFor="task-priority">Mức độ ưu tiên</label>
                    <select
                      id="task-priority"
                      value={taskPriority}
                      onChange={(event) => {
                        const priority = event.target.value
                        if (isTaskPriority(priority)) setTaskPriority(priority)
                      }}
                    >
                      <option value="low">Thấp</option>
                      <option value="medium">Trung bình</option>
                      <option value="high">Cao</option>
                    </select>
                  </div>
                  <div>
                    <label className="field-label" htmlFor="task-difficulty">Độ khó</label>
                    <select
                      id="task-difficulty"
                      value={taskDifficulty}
                      onChange={(event) => {
                        const difficulty = event.target.value
                        if (isTaskDifficulty(difficulty)) setTaskDifficulty(difficulty)
                      }}
                    >
                      {difficultyOptions.map(([value, label]) => (
                        <option key={value} value={value}>{label}</option>
                      ))}
                    </select>
                  </div>
                  <div className="task-due-field">
                    <label className="field-label" htmlFor="task-due">Hạn hoàn thành <span>(không bắt buộc)</span></label>
                    <input
                      id="task-due"
                      type="date"
                      value={taskDue}
                      onChange={(event) => setTaskDue(event.target.value)}
                      aria-invalid={isPastDate(taskDue)}
                      aria-describedby={isPastDate(taskDue) ? 'task-due-error' : undefined}
                    />
                    {isPastDate(taskDue) && (
                      <p className="auth-error date-field-error" id="task-due-error" role="alert">
                        Hạn hoàn thành không được là ngày trong quá khứ.
                      </p>
                    )}
                  </div>
                </div>
                {taskError && <p className="auth-error" role="alert">{taskError}</p>}
                <div className="modal-actions">
                  <button
                    type="button"
                    className="button button-outline"
                    disabled={taskSubmitting}
                    onClick={() => setShowTaskForm(false)}
                  >
                    Hủy
                  </button>
                  <button
                    type="submit"
                    className="button button-primary"
                    disabled={taskSubmitting}
                    aria-busy={taskSubmitting}
                  >
                    {taskSubmitting ? 'Đang tạo...' : 'Tạo công việc'}
                    {!taskSubmitting && <Icon name="arrow" size={17} />}
                  </button>
                </div>
              </form>
            </section>
          </div>
        )}
        {selectedTask && selectedTaskDetails && (
          <div className="modal-backdrop task-detail-backdrop" onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeTaskDetails()
          }}>
            <section className="task-detail-modal" role="dialog" aria-modal="true" aria-labelledby="task-detail-title">
              <header className="task-detail-header">
                <div className="task-detail-breadcrumb">
                  <Icon name="clipboard" size={15} />
                  <span>{currentProjectName}</span>
                  <span className="detail-separator">/</span>
                  <span>Chi tiết công việc</span>
                </div>
                <button type="button" className="icon-button" aria-label="Đóng chi tiết công việc" onClick={closeTaskDetails}>
                  <Icon name="close" size={19} />
                </button>
              </header>
              <div className="task-detail-content">
                <div className="task-detail-heading">
                  <div className="task-detail-badges">
                    <span className={`task-status-pill status-${selectedTask.status}`}>{statusNames[selectedTask.status]}</span>
                    <span className={`task-priority priority-${selectedTask.priority}`}>Ưu tiên {priorityNames[selectedTask.priority].toLocaleLowerCase()}</span>
                  </div>
                  <h2 id="task-detail-title">{selectedTask.title}</h2>
                </div>

                <div className="task-detail-layout">
                  <div className="task-detail-main">
                    <section className="task-description-section">
                      <h3>Mô tả và yêu cầu</h3>
                      <textarea
                        aria-label="Mô tả và yêu cầu công việc"
                        value={selectedTaskDetails.description}
                        onChange={(event) => updateTaskDescription(selectedTask.id, event.target.value)}
                        placeholder="Thêm bối cảnh, yêu cầu hoặc tiêu chí hoàn thành cho công việc này..."
                        rows={5}
                      />
                      <p className="task-detail-local-note">Nội dung chỉ lưu tạm trong phiên hiện tại.</p>
                    </section>

                    <section className="task-comments-section">
                      <div className="task-comments-heading">
                        <h3>Bình luận</h3>
                        <span>{selectedTaskDetails.comments.length}</span>
                      </div>
                      {taskCommentLoading && selectedTaskDetails.comments.length === 0
                        ? <p className="task-comments-empty">Đang tải bình luận...</p>
                        : selectedTaskDetails.comments.length === 0
                          ? <p className="task-comments-empty">Chưa có bình luận. Bắt đầu trao đổi về công việc này.</p>
                        : <div className="task-comment-list">{selectedTaskDetails.comments.map((comment) => (
                          <article className="task-comment" key={comment.id}>
                            <span className="task-comment-avatar">{comment.author.trim().charAt(0).toLocaleUpperCase() || '?'}</span>
                            <div className="task-comment-content">
                              <div className="task-comment-meta">
                                <strong>{comment.author}</strong>
                                <time dateTime={comment.createdAt}>{new Date(comment.createdAt).toLocaleString('vi-VN', {
                                  day: '2-digit',
                                  month: '2-digit',
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })}</time>
                              </div>
                              <p>{comment.content}</p>
                            </div>
                          </article>
                        ))}</div>}
                      {taskCommentError && <p className="task-comment-error" role="alert">{taskCommentError}</p>}
                      <form className="task-comment-form" onSubmit={addTaskComment}>
                        <span className="task-comment-avatar current-comment-avatar">
                          {user?.fullName.trim().charAt(0).toLocaleUpperCase() || '?'}
                        </span>
                        <div className="task-comment-compose">
                          <textarea
                            aria-label="Viết bình luận"
                            value={taskCommentDraft}
                            onChange={(event) => setTaskCommentDraft(event.target.value)}
                            placeholder="Viết bình luận hoặc cập nhật..."
                            rows={3}
                            maxLength={5000}
                            disabled={taskCommentSubmitting}
                          />
                          <div className="task-comment-compose-footer">
                            <span>
                              {taskCommentConnection === 'connected'
                                ? 'Realtime đang kết nối • Bình luận được lưu.'
                                : 'Đang kết nối realtime • Bình luận vẫn được lưu.'}
                            </span>
                            <button
                              type="submit"
                              className="button button-primary"
                              disabled={!taskCommentDraft.trim() || taskCommentSubmitting}
                            >
                              {taskCommentSubmitting ? 'Đang gửi...' : 'Gửi bình luận'} <Icon name="arrow" size={15} />
                            </button>
                          </div>
                        </div>
                      </form>
                    </section>
                  </div>

                  <aside className="task-detail-sidebar" aria-label="Thông tin công việc">
                    <div className="task-detail-field">
                      <span>Trạng thái</span>
                      <strong><span className={`task-status-dot status-${selectedTask.status}`} />{statusNames[selectedTask.status]}</strong>
                    </div>
                    <div className="task-detail-field">
                      <span>Độ ưu tiên</span>
                      <strong><span className={`task-priority priority-${selectedTask.priority}`}>{priorityNames[selectedTask.priority]}</span></strong>
                    </div>
                    <div className="task-detail-field">
                      <span>Độ khó</span>
                      {currentUserIsProjectLeader && selectedTask.status !== 'done' ? (
                        <strong>
                          <select
                            className="task-detail-select"
                            aria-label="Độ khó công việc"
                            value={selectedTask.difficulty}
                            disabled={difficultyPendingId === selectedTask.id}
                            onChange={(event) => {
                              const difficulty = event.target.value
                              if (isTaskDifficulty(difficulty)) void changeTaskDifficulty(selectedTask.id, difficulty)
                            }}
                          >
                            {difficultyOptions.map(([value, label]) => (
                              <option key={value} value={value}>{label}</option>
                            ))}
                          </select>
                        </strong>
                      ) : (
                        <strong>
                          <span className={`task-difficulty difficulty-${selectedTask.difficulty}`}>{difficultyNames[selectedTask.difficulty]}</span>
                          {selectedTask.status === 'done' && <small className="task-detail-hint">Đã khóa vì công việc đã hoàn thành</small>}
                        </strong>
                      )}
                    </div>
                    <div className="task-detail-field">
                      <span>Người được giao</span>
                      <strong className="task-detail-person">
                        {selectedTaskAssignee && <Avatar member={selectedTaskAssignee} small />}
                        {selectedTask.assignee || 'Chưa phân công'}
                      </strong>
                    </div>
                    <div className="task-detail-field">
                      <span>Hạn hoàn thành</span>
                      <strong className={selectedTask.overdue ? 'task-table-overdue' : ''}>
                        {selectedTask.overdue ? 'Trễ hạn' : selectedTask.dueAt ? formatDate(selectedTask.dueAt) : 'Chưa có hạn'}
                      </strong>
                    </div>
                    <p className="task-detail-local-note">Mô tả và bình luận chưa được gửi lên máy chủ.</p>
                  </aside>
                </div>
              </div>
            </section>
          </div>
        )}
        {showPresentationExport && activeProject && (
          <PresentationExportModal
            projectId={activeProject.id}
            projectName={activeProject.name}
            completedTaskCount={currentTasks.filter((task) => task.status === 'done').length}
            onClose={() => setShowPresentationExport(false)}
          />
        )}
      </main>
    )
  }

  function renderMembers() {
    return (
      <main className="workspace">
        {renderProjectHeading('Thành viên', `Những người đang cùng thực hiện ${currentProjectName}.`)}
        <section className="members-panel">
          <div className="section-title"><div><h2>Nhóm của bạn</h2><p>{currentMembers.length} thành viên đang tham gia đồ án</p></div></div>
          {currentUserIsProjectLeader && (
            <div className="invitation-management">
              <form className="member-add-form" onSubmit={(event) => void createProjectInvitations(event)}>
                <label className="field-label" htmlFor="project-member-emails">Mời thành viên bằng email</label>
                <textarea
                  id="project-member-emails"
                  value={invitationEmailDraft}
                  onChange={(event) => {
                    setInvitationEmailDraft(event.target.value)
                    setInvitationError(null)
                  }}
                  placeholder={'Nhập email, mỗi email một dòng hoặc cách nhau bằng dấu phẩy'}
                  rows={3}
                  required
                  disabled={invitationSubmitting}
                />
                <p className="invitation-help">Người nhận cần đăng nhập Google bằng đúng email đã được mời và xác nhận tham gia.</p>
                <button className="button button-primary button-small" type="submit" disabled={invitationSubmitting}>
                  <Icon name="plus" size={15} /> {invitationSubmitting ? 'Đang gửi...' : 'Gửi lời mời'}
                </button>
              </form>
              {invitationError && <p className="auth-error" role="alert">{invitationError}</p>}
              <div className="invitation-list" aria-live="polite">
                <h3>Lời mời đã gửi</h3>
                {invitationLoading
                  ? <p className="empty-column">Đang tải lời mời...</p>
                  : invitations.length === 0
                    ? <p className="empty-column">Chưa có lời mời nào.</p>
                    : invitations.map((invitation) => (
                      <article className="invitation-row" key={invitation.id}>
                        <div>
                          <strong>{invitation.email}</strong>
                          <span>
                            {invitation.status === 'accepted'
                              ? 'Đã tham gia'
                              : invitation.status === 'revoked'
                                ? 'Đã thu hồi'
                                : invitation.status === 'expired'
                                  ? 'Đã hết hạn'
                                  : invitation.email_status === 'failed'
                                    ? 'Gửi email thất bại'
                                    : invitation.email_status === 'sent'
                                      ? 'Đã gửi email'
                                      : 'Đang chờ gửi email'}
                            {' · Hết hạn '}
                            {new Date(invitation.expires_at).toLocaleDateString('vi-VN')}
                          </span>
                        </div>
                        {invitation.status === 'pending' && (
                          <div className="invitation-actions">
                            <button
                              className="button button-outline button-small"
                              type="button"
                              disabled={invitationActionId === invitation.id}
                              onClick={() => void updateProjectInvitation(invitation.id, 'resend')}
                            >
                              Gửi lại
                            </button>
                            <button
                              className="button button-outline button-small"
                              type="button"
                              disabled={invitationActionId === invitation.id}
                              onClick={() => void updateProjectInvitation(invitation.id, 'revoke')}
                            >
                              Thu hồi
                            </button>
                          </div>
                        )}
                      </article>
                    ))}
              </div>
            </div>
          )}
          {currentMembers.length === 0
            ? <p className="empty-column">Chưa có thành viên trong đồ án.</p>
            : <div className="member-list">{currentMembers.map((member) => {
              const assignedTasks = currentTasks.filter((task) => task.assignee === member.name)
              const completedTasks = assignedTasks.filter((task) => task.status === 'done').length
              return <article className="member-row" key={member.id}>
                <Avatar member={member} />
                <div className="member-info"><strong>{member.name}</strong><span>{member.role ?? 'Thành viên'}</span></div>
                <div className="member-work"><strong>{completedTasks} / {assignedTasks.length}</strong><span>công việc hoàn thành</span></div>
                <span className={`member-badge${member.role ? ' lead-badge' : ''}`}>{member.role ?? 'Đang hoạt động'}</span>
              </article>
            })}</div>}
        </section>
      </main>
    )
  }

  function renderInvitation() {
    return (
      <main className="workspace narrow-workspace">
        <section className="projects-empty invitation-accept-card">
          <span className="projects-empty-icon"><Icon name="users" size={27} /></span>
          <h1>Xác nhận lời mời tham gia</h1>
          {!invitationToken
            ? <p className="auth-error" role="alert">Liên kết lời mời không hợp lệ hoặc đã hết hạn.</p>
            : <>
              <p>Hãy chắc chắn bạn đang đăng nhập bằng đúng tài khoản Google đã nhận lời mời. Bạn cần xác nhận trước khi được thêm vào đồ án.</p>
              <button
                className="button button-primary"
                type="button"
                onClick={() => void acceptInvitation()}
                disabled={invitationAccepting || authLoading || !user}
              >
                {invitationAccepting ? 'Đang xác nhận...' : 'Chấp nhận lời mời'}
              </button>
              {invitationAcceptError && <p className="auth-error" role="alert">{invitationAcceptError}</p>}
            </>}
        </section>
      </main>
    )
  }

  function renderRating() {
    if (!activeProjectId) return null
    return (
      <RatingScreen
        key={activeProjectId}
        projectId={activeProjectId}
        heading={renderProjectHeading('Đánh giá thành viên', 'Chấm sao ẩn danh cho từng thành viên còn lại — chiếm 20% tỷ lệ đóng góp.')}
        onViewResults={() => navigateTo('results')}
      />
    )
  }

  function renderResults() {
    if (!activeProjectId) return null
    return (
      <ResultsScreen
        key={activeProjectId}
        projectId={activeProjectId}
        heading={renderProjectHeading('Kết quả đánh giá', '80% từ công việc đã hoàn thành, 20% từ đánh giá chéo — điểm gợi ý để trưởng nhóm tham khảo.')}
        onGoToRating={() => navigateTo('rating')}
      />
    )
  }

  return (
    <div className={`app-shell${screen === 'login' || screen === 'invitation' && !user ? ' login-shell' : ''}${screen === 'tasks' ? ' task-page-shell' : ''}`}>
      {screen !== 'login' && screen !== 'invitation' && renderHeader()}
      {screen === 'home' && renderHomePage()}
      {screen === 'form' && renderProjectCreation()}
      {screen === 'login' && renderLogin()}
      {screen === 'invitation' && authLoading && <main className="workspace"><section className="projects-empty"><p>Đang kiểm tra phiên đăng nhập...</p></section></main>}
      {screen === 'invitation' && !authLoading && !user && renderLogin()}
      {screen === 'invitation' && !authLoading && user && renderInvitation()}
      {screen === 'projects' && renderProjects()}
      {projectDetailLoading && (
        <main className="workspace"><section className="projects-empty"><p>Đang tải đồ án...</p></section></main>
      )}
      {activeProjectId && !projectDetailLoading && !activeProject && projectLoadState?.status === 'error' && (
        <main className="workspace">
          <section className="projects-empty">
            <p className="auth-error" role="alert">{projectError ?? 'Không thể tải đồ án.'}</p>
            <button className="button button-outline" onClick={() => navigateTo('projects')}>Về danh sách đồ án</button>
          </section>
        </main>
      )}
      {screen === 'tasks' && activeProject && renderTasks()}
      {screen === 'members' && activeProject && renderMembers()}
      {screen === 'rating' && activeProject && renderRating()}
      {screen === 'results' && activeProject && renderResults()}
      {screen !== 'home' && screen !== 'form' && screen !== 'login' && screen !== 'invitation' && <footer className="app-footer"><span>© 2026 Đồ án Nhóm</span><span>Đồng hành cùng nhóm bạn đến ngày bảo vệ <span className="footer-heart">♥</span></span><button onClick={() => navigateTo(screen === 'projects' ? 'home' : 'projects')}>{screen === 'projects' ? 'Trang chủ' : 'Danh sách đồ án'}</button></footer>}
    </div>
  )
}

export default App
