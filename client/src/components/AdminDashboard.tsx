import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  getAdminAuditLogsRequest,
  getAdminOverviewRequest,
  getAdminProjectsRequest,
  getAdminUsersRequest,
  type AdminAuditAction,
  type AdminAuditActionFilter,
  type AdminAuditLogsResponse,
  type AdminOverview,
  type AdminOverviewRange,
  type AdminProjectSort,
  type AdminProjectStatusFilter,
  type AdminUserStatusFilter,
} from '../api/admin'
import {
  type AdminProject,
  type AdminUser,
} from './adminDashboardData'
import './AdminDashboard.css'

type AdminPage = 'overview' | 'users' | 'projects' | 'audit-logs' | 'settings'
const ADMIN_LIST_PAGE_SIZE = 20
type AdminIconName =
  | 'grid' | 'users' | 'projects' | 'settings'
  | 'search' | 'download' | 'calendar' | 'alert' | 'arrow' | 'chevron'
  | 'close' | 'filter' | 'sort' | 'clock' | 'check' | 'trend' | 'activity'

const iconContent: Record<AdminIconName, ReactNode> = {
  grid: <><rect x="3.5" y="3.5" width="7" height="7" rx="1" /><rect x="13.5" y="3.5" width="7" height="7" rx="1" /><rect x="3.5" y="13.5" width="7" height="7" rx="1" /><rect x="13.5" y="13.5" width="7" height="7" rx="1" /></>,
  users: <><path d="M16 20v-1.5a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4V20" /><circle cx="9.5" cy="7" r="4" /><path d="M17 11a4 4 0 0 0 0-8M21 20v-1.5a4 4 0 0 0-3-3.87" /></>,
  projects: <><path d="M3 7.5h7l2 2h9v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" /><path d="M3 7V5a2 2 0 0 1 2-2h4l2 2h6" /></>,
  settings: <><circle cx="12" cy="12" r="3" /><path d="m19.4 15 .1.1 1.4 1.1-1.4 2.4-1.7-.7a8 8 0 0 1-1.7 1l-.3 1.8h-2.8l-.3-1.8a8 8 0 0 1-1.7-1l-1.7.7-1.4-2.4L7.3 15a7 7 0 0 1 0-2l-1.4-1.1 1.4-2.4 1.7.7a8 8 0 0 1 1.7-1L11 7.4h2.8l.3 1.8a8 8 0 0 1 1.7 1l1.7-.7 1.4 2.4-1.4 1.1a7 7 0 0 1-.1 2z" /></>,
  search: <><circle cx="10.8" cy="10.8" r="6.8" /><path d="m16 16 5 5" /></>,
  download: <><path d="M12 3v12" /><path d="m7 10 5 5 5-5" /><path d="M4 20h16" /></>,
  calendar: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M7 3v4M17 3v4M3 10h18" /></>,
  alert: <><path d="m12 3 9 16H3z" /><path d="M12 9v4M12 16h.01" /></>,
  arrow: <><path d="M5 12h14" /><path d="m13 6 6 6-6 6" /></>,
  chevron: <path d="m7 10 5 5 5-5" />,
  close: <><path d="m6 6 12 12M18 6 6 18" /></>,
  filter: <><path d="M4 6h16M7 12h10m-7 6h4" /><circle cx="8" cy="6" r="1.5" /><circle cx="15" cy="12" r="1.5" /></>,
  sort: <><path d="M8 5v14m0 0-3-3m3 3 3-3M16 19V5m0 0-3 3m3-3 3 3" /></>,
  clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
  check: <path d="m5 12 4 4L19 6" />,
  trend: <><path d="m4 16 6-6 4 4 6-8" /><path d="M14 6h6v6" /></>,
  activity: <><path d="M3 12h4l3-8 4 16 3-8h4" /></>,
}

const pageTitles: Record<AdminPage, { title: string; subtitle: string }> = {
  overview: { title: 'Tổng quan', subtitle: 'Tình hình hệ thống 30 ngày qua' },
  users: { title: 'Người dùng', subtitle: 'Quản lý tài khoản và hoạt động trên hệ thống' },
  projects: { title: 'Đồ án', subtitle: 'Theo dõi tất cả đồ án nhóm trên hệ thống' },
  'audit-logs': { title: 'Audit Log', subtitle: 'Lịch sử các hành động trên hệ thống' },
  settings: { title: 'Cài đặt', subtitle: 'Thiết lập thông tin quản trị hệ thống' },
}

const navigation: { id: AdminPage; label: string; icon: AdminIconName; comingSoon?: boolean }[] = [
  { id: 'overview', label: 'Tổng quan', icon: 'grid' },
  { id: 'users', label: 'Người dùng', icon: 'users' },
  { id: 'projects', label: 'Đồ án', icon: 'projects' },
  { id: 'audit-logs', label: 'Audit Log', icon: 'activity' },
  { id: 'settings', label: 'Cài đặt', icon: 'settings', comingSoon: true },
]

function AdminIcon({ name, size = 18 }: { name: AdminIconName; size?: number }) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {iconContent[name]}
    </svg>
  )
}

function formatCount(value: number | null | undefined) {
  return value === null || value === undefined ? '—' : new Intl.NumberFormat('vi-VN').format(value)
}

function formatActivityTime(value: string) {
  return new Intl.DateTimeFormat('vi-VN', {
    timeZone: 'UTC',
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(value))
}

function formatAuditLogTime(value: string) {
  return new Intl.DateTimeFormat('vi-VN', {
    timeZone: 'UTC',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(value))
}

function formatAdminDate(value: string | null) {
  if (!value) return '—'
  return new Intl.DateTimeFormat('vi-VN', {
    timeZone: 'UTC',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(new Date(value))
}

function getNameInitials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length > 1) return `${parts[0][0]}${parts[parts.length - 1][0]}`.toLocaleUpperCase()
  return name.slice(0, 2).toLocaleUpperCase()
}

function getAvatarColor(id: string): AdminUser['color'] {
  const colors: AdminUser['color'][] = ['blue', 'purple', 'orange', 'green']
  const hash = [...id].reduce((value, character) => value + character.charCodeAt(0), 0)
  return colors[hash % colors.length]
}

function getUserStatusLabel(status: string) {
  return status === 'active' ? 'Đang hoạt động' : 'Không hoạt động'
}

function getProjectStatusLabel(status: string) {
  if (status === 'active') return 'Đang làm'
  if (status === 'overdue') return 'Trễ hạn'
  return status.replace(/_/g, ' ')
}

function downloadCsv(filename: string, rows: (string | number)[][]) {
  const contents = rows
    .map((row) => row.map((value) => {
      const text = String(value)
      const safeText = /^[=+\-@]/.test(text.trimStart()) ? `'${text}` : text
      return `"${safeText.replace(/"/g, '""')}"`
    }).join(','))
    .join('\r\n')
  const file = new Blob(['\uFEFF', contents], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(file)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function UserAvatar({ user, compact = false }: { user: Pick<AdminUser, 'initials' | 'color'>; compact?: boolean }) {
  return <span className={`admin-avatar avatar-${user.color}${compact ? ' avatar-compact' : ''}`}>{user.initials}</span>
}

function AdminDialog({
  title,
  onClose,
  children,
}: {
  title: string
  onClose: () => void
  children: ReactNode
}) {
  return (
    <div className="admin-dialog-backdrop" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose()
    }}>
      <section className="admin-dialog" role="dialog" aria-modal="true" aria-label={title}>
        <header className="admin-dialog-header">
          <h2>{title}</h2>
          <button type="button" className="admin-icon-button" onClick={onClose} aria-label="Đóng">
            <AdminIcon name="close" />
          </button>
        </header>
        {children}
      </section>
    </div>
  )
}

function OverviewPage({
  page,
  range,
  onRangeChange,
  onExport,
  onRetry,
  overview,
  loading,
  error,
}: {
  page: (page: AdminPage) => void
  range: AdminOverviewRange
  onRangeChange: (range: AdminOverviewRange) => void
  onExport: () => void
  onRetry: () => void
  overview: AdminOverview | null
  loading: boolean
  error: string | null
}) {
  const metrics = [
    { label: 'Tổng người dùng', value: overview?.metrics.totalUsers ?? null, note: 'Tài khoản đã đăng ký', icon: 'users' as const, tone: 'blue' },
    { label: 'Đồ án đang thực hiện', value: overview?.metrics.activeProjects ?? null, note: 'Đồ án có trạng thái hoạt động', icon: 'projects' as const, tone: 'purple' },
    { label: 'Việc đã hoàn thành', value: overview?.metrics.completedTasks ?? null, note: 'Trong khoảng thời gian đã chọn', icon: 'check' as const, tone: 'green' },
  ]
  const rangeLabel = range === '7d' ? '7 ngày qua' : range === '30d' ? '30 ngày qua' : '90 ngày qua'
  const series = overview?.projectCreationSeries ?? []
  const chartMax = Math.max(4, Math.ceil(Math.max(0, ...series.map((item) => item.count)) / 4) * 4)
  const chartTicks = [4, 3, 2, 1, 0].map((step) => Math.round(chartMax * step / 4))
  const attentionItems = overview ? [
    ...(overview.alerts.overdueProjects > 0
      ? [{
          icon: 'clock' as const,
          tone: 'red',
          title: `${formatCount(overview.alerts.overdueProjects)} đồ án đã quá hạn`,
          detail: 'Đồ án vẫn đang ở trạng thái hoạt động',
          target: 'projects' as const,
        }]
      : []),
  ] : []

  return (
    <>
      <div className="admin-page-heading">
        <div>
          <h1>Tổng quan</h1>
          <p>Tình hình hệ thống {rangeLabel}</p>
        </div>
        <div className="admin-heading-actions">
          <label className="admin-select-control">
            <AdminIcon name="calendar" size={16} />
            <select value={range} onChange={(event) => onRangeChange(event.target.value as AdminOverviewRange)} aria-label="Khoảng thời gian">
              <option value="7d">7 ngày qua</option>
              <option value="30d">30 ngày qua</option>
              <option value="90d">90 ngày qua</option>
            </select>
            <AdminIcon name="chevron" size={15} />
          </label>
          <button type="button" className="admin-button admin-button-primary" onClick={onExport} disabled={!overview || loading}>
            <AdminIcon name="download" size={16} /> Xuất báo cáo
          </button>
        </div>
      </div>

      <p className="admin-demo-notice"><span /> Tổng quan lấy dữ liệu trực tiếp từ hệ thống.</p>
      {error && (
        <div className="admin-error-banner" role="alert">
          <span>{error}</span>
          <button type="button" onClick={onRetry}>Thử lại</button>
        </div>
      )}

      <section className="admin-metric-grid" aria-label="Chỉ số hệ thống">
        {metrics.map((metric) => (
          <article className="admin-metric-card" key={metric.label}>
            <div className="admin-metric-top">
              <span>{metric.label}</span>
              <span className={`admin-metric-icon tone-${metric.tone}`}><AdminIcon name={metric.icon} size={18} /></span>
            </div>
            <strong>{loading && metric.value === null ? '…' : formatCount(metric.value)}</strong>
            <p>{metric.note}</p>
          </article>
        ))}
      </section>

      <section className="admin-overview-grid">
        <article className="admin-card admin-chart-card">
          <div className="admin-card-heading">
            <div>
              <h2>{range === '7d' ? 'Đồ án tạo mới theo ngày' : 'Đồ án tạo mới theo tuần'}</h2>
              <p>{rangeLabel}</p>
            </div>
            <span className="admin-chart-legend"><i /> Đồ án mới</span>
          </div>
          <div className="admin-chart">
            <div className="admin-chart-y-axis" aria-hidden="true">
              {chartTicks.map((tick, index) => <span key={`${tick}-${index}`}>{tick}</span>)}
            </div>
            <div className="admin-chart-plot" role="img" aria-label={`Số đồ án mới trong ${rangeLabel}`}>
              <div className="admin-chart-gridlines"><i /><i /><i /><i /><i /></div>
              <div className="admin-chart-bars" style={{ gridTemplateColumns: `repeat(${series.length}, minmax(0, 1fr))` }}>
                {series.map((item) => (
                  <div className="admin-chart-bar-column" key={item.start}>
                    <span className="admin-chart-bar" style={{ height: `${item.count === 0 ? 0 : Math.max(item.count / chartMax * 100, 4)}%` }} title={`${item.count} đồ án`} />
                    <span className="admin-chart-x-label">
                      {new Intl.DateTimeFormat('vi-VN', {
                        timeZone: 'UTC',
                        ...(range === '7d' ? { weekday: 'short' as const } : { day: '2-digit' as const, month: '2-digit' as const }),
                      }).format(new Date(item.start))}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
          {!loading && series.length === 0 && <p className="admin-empty-note">Không có đồ án mới trong khoảng thời gian này.</p>}
        </article>

        <article className="admin-card admin-attention-card">
          <div className="admin-card-heading">
            <div><h2>Cần chú ý</h2><p>Các mục cần được theo dõi</p></div>
          </div>
          <div className="admin-attention-list">
            {loading && <p className="admin-empty-note">Đang tải cảnh báo…</p>}
            {!loading && error && <p className="admin-empty-note">Không tải được dữ liệu cảnh báo.</p>}
            {!loading && !error && attentionItems.length === 0 && <p className="admin-empty-note">Hiện không có cảnh báo cần xử lý.</p>}
            {!loading && !error && attentionItems.map((item) => (
              <button type="button" className="admin-attention-item" key={item.title} onClick={() => page(item.target)}>
                <span className={`admin-attention-icon tone-${item.tone}`}><AdminIcon name={item.icon} size={17} /></span>
                <span className="admin-attention-copy"><strong>{item.title}</strong><small>{item.detail}</small></span>
                <AdminIcon name="arrow" size={15} />
              </button>
            ))}
          </div>
          <button type="button" className="admin-text-link" onClick={() => page('projects')}>
            Xem danh sách đồ án <AdminIcon name="arrow" size={15} />
          </button>
        </article>
      </section>

      <article className="admin-card admin-activity-card">
        <div className="admin-card-heading">
          <div><h2>Hoạt động gần đây</h2><p>Các cập nhật mới nhất trên hệ thống</p></div>
          <button type="button" className="admin-subtle-button" onClick={() => page('projects')}>Xem đồ án <AdminIcon name="arrow" size={14} /></button>
        </div>
        <div className="admin-activity-table-wrap">
          <table className="admin-table admin-activity-table">
            <thead><tr><th>Thời gian</th><th>Người thực hiện</th><th>Hoạt động</th></tr></thead>
            <tbody>
              {overview?.recentActivity.map((activity, index) => (
                <tr key={activity.id}>
                  <td className="admin-activity-time">{formatActivityTime(activity.createdAt)}</td>
                  <td>
                    <span className={`admin-activity-avatar avatar-${['blue', 'purple', 'orange', 'green'][index % 4]}`}>{activity.actor.slice(0, 1)}</span>
                    <strong className="admin-activity-name">{activity.actor}</strong>
                  </td>
                  <td>
                    <span className="admin-activity-description">{activity.action} <strong>“{activity.subject}”</strong><small>{activity.project}</small></span>
                  </td>
                </tr>
              ))}
              {!loading && !error && overview?.recentActivity.length === 0 && (
                <tr><td className="admin-empty-cell" colSpan={3}>Không có hoạt động trong khoảng thời gian này.</td></tr>
              )}
              {loading && <tr><td className="admin-empty-cell" colSpan={3}>Đang tải hoạt động…</td></tr>}
              {!loading && error && <tr><td className="admin-empty-cell" colSpan={3}>Không tải được hoạt động.</td></tr>}
            </tbody>
          </table>
        </div>
      </article>
    </>
  )
}

function UsersPage() {
  const [query, setQuery] = useState('')
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState<AdminUserStatusFilter>('all')
  const [currentPage, setCurrentPage] = useState(1)
  const [users, setUsers] = useState<AdminUser[]>([])
  const [total, setTotal] = useState(0)
  const [totalPages, setTotalPages] = useState(1)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [retryCount, setRetryCount] = useState(0)
  const [selectedUser, setSelectedUser] = useState<AdminUser | null>(null)
  const pageSize = ADMIN_LIST_PAGE_SIZE

  useEffect(() => {
    const timer = window.setTimeout(() => setSearch(query.trim()), 250)
    return () => window.clearTimeout(timer)
  }, [query])

  useEffect(() => {
    let active = true
    void getAdminUsersRequest({ page: currentPage, search, status })
      .then((response) => {
        if (!active) return
        setUsers(response.users.map((user) => ({
          ...user,
          initials: getNameInitials(user.name),
          color: getAvatarColor(user.id),
        })))
        setTotal(response.pagination.total)
        setTotalPages(response.pagination.totalPages)
      })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : 'Không thể tải danh sách người dùng.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [currentPage, search, status, retryCount])

  function updateQuery(value: string) {
    setLoading(true)
    setError(null)
    setQuery(value)
    setCurrentPage(1)
  }

  function updateStatus(value: AdminUserStatusFilter) {
    setLoading(true)
    setError(null)
    setStatus(value)
    setCurrentPage(1)
  }

  function changePage(page: number) {
    setLoading(true)
    setError(null)
    setCurrentPage(page)
  }

  function retry() {
    setLoading(true)
    setError(null)
    setRetryCount((count) => count + 1)
  }

  function exportUsers() {
    downloadCsv(`nguoi-dung-trang-${currentPage}.csv`, [
      ['Mã người dùng', 'Họ tên', 'Email', 'Đồ án', 'Ngày tham gia', 'Trạng thái'],
      ...users.map((user) => [
        user.id,
        user.name,
        user.email ?? '',
        user.projectCount,
        formatAdminDate(user.joinedAt),
        getUserStatusLabel(user.status),
      ]),
    ])
  }

  return (
    <>
      <div className="admin-page-heading">
        <div><h1>Người dùng</h1><p>Quản lý tài khoản và hoạt động trên hệ thống</p></div>
        <button type="button" className="admin-button admin-button-primary" onClick={exportUsers} disabled={loading || users.length === 0}>
          <AdminIcon name="download" size={16} /> Xuất trang hiện tại
        </button>
      </div>
      <p className="admin-demo-notice"><span /> Tên và email hiển thị công khai; hệ thống hiện chưa lưu vai trò toàn cục.</p>
      {error && (
        <div className="admin-error-banner" role="alert">
          <span>{error}</span>
          <button type="button" onClick={retry}>Thử lại</button>
        </div>
      )}
      <section className="admin-card admin-list-card">
        <div className="admin-list-toolbar">
          <label className="admin-search-control">
            <AdminIcon name="search" size={17} />
            <input type="search" value={query} onChange={(event) => updateQuery(event.target.value)} placeholder="Tìm tên hoặc email" aria-label="Tìm người dùng" />
          </label>
          <label className="admin-filter-control">
            <span>Trạng thái</span>
            <select value={status} onChange={(event) => updateStatus(event.target.value as AdminUserStatusFilter)} aria-label="Lọc theo trạng thái">
              <option value="all">Tất cả</option>
              <option value="active">Đang hoạt động</option>
              <option value="inactive">Không hoạt động</option>
            </select>
            <AdminIcon name="chevron" size={14} />
          </label>
        </div>
        <div className="admin-table-scroll">
          <table className="admin-table admin-users-table">
            <thead><tr><th>Người dùng</th><th>Đồ án</th><th>Ngày tham gia</th><th>Trạng thái</th><th /></tr></thead>
            <tbody>
              {loading && <tr><td className="admin-empty-cell" colSpan={5}>Đang tải người dùng…</td></tr>}
              {!loading && error && <tr><td className="admin-empty-cell" colSpan={5}>Không tải được danh sách.</td></tr>}
              {!loading && !error && users.map((user) => (
                <tr key={user.id}>
                  <td>
                    <div className="admin-person-cell"><UserAvatar user={user} /><span><strong>{user.name}</strong><small>{user.email ?? '—'}</small></span></div>
                  </td>
                  <td>{user.projectCount}</td>
                  <td>{formatAdminDate(user.joinedAt)}</td>
                  <td><StatusBadge status={getUserStatusLabel(user.status)} /></td>
                  <td><button type="button" className="admin-row-action" onClick={() => setSelectedUser(user)}>Chi tiết</button></td>
                </tr>
              ))}
              {!loading && !error && users.length === 0 && <tr><td className="admin-empty-cell" colSpan={5}>Không tìm thấy người dùng phù hợp.</td></tr>}
            </tbody>
          </table>
        </div>
        <Pagination
          start={total ? (currentPage - 1) * pageSize + 1 : 0}
          end={Math.min(currentPage * pageSize, total)}
          total={total}
          currentPage={currentPage}
          pageCount={totalPages}
          onPageChange={changePage}
          itemLabel="người dùng"
        />
      </section>
      {selectedUser && (
        <AdminDialog title="Thông tin người dùng" onClose={() => setSelectedUser(null)}>
          <div className="admin-user-detail">
            <UserAvatar user={selectedUser} />
            <div><h3>{selectedUser.name}</h3><p>{selectedUser.email}</p></div>
          </div>
          <dl className="admin-detail-grid">
            <div><dt>Mã người dùng</dt><dd>{selectedUser.id}</dd></div>
            <div><dt>Đồ án tham gia</dt><dd>{selectedUser.projectCount}</dd></div>
            <div><dt>Ngày tham gia</dt><dd>{formatAdminDate(selectedUser.joinedAt)}</dd></div>
            <div><dt>Trạng thái</dt><dd><StatusBadge status={getUserStatusLabel(selectedUser.status)} /></dd></div>
          </dl>
        </AdminDialog>
      )}
    </>
  )
}

function ProjectsPage() {
  const [filter, setFilter] = useState<AdminProjectStatusFilter>('all')
  const [query, setQuery] = useState('')
  const [search, setSearch] = useState('')
  const [sortBy, setSortBy] = useState<AdminProjectSort>('deadline')
  const [currentPage, setCurrentPage] = useState(1)
  const [projects, setProjects] = useState<AdminProject[]>([])
  const [total, setTotal] = useState(0)
  const [totalPages, setTotalPages] = useState(1)
  const [counts, setCounts] = useState({ all: 0, active: 0, overdue: 0 })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [retryCount, setRetryCount] = useState(0)
  const [selectedProject, setSelectedProject] = useState<AdminProject | null>(null)
  const pageSize = ADMIN_LIST_PAGE_SIZE

  useEffect(() => {
    const timer = window.setTimeout(() => setSearch(query.trim()), 250)
    return () => window.clearTimeout(timer)
  }, [query])

  useEffect(() => {
    let active = true
    void getAdminProjectsRequest({ page: currentPage, search, status: filter, sort: sortBy })
      .then((response) => {
        if (!active) return
        setProjects(response.projects)
        setTotal(response.pagination.total)
        setTotalPages(response.pagination.totalPages)
        setCounts(response.counts)
      })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : 'Không thể tải danh sách đồ án.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [currentPage, filter, search, sortBy, retryCount])

  function updateQuery(value: string) {
    setLoading(true)
    setError(null)
    setQuery(value)
    setCurrentPage(1)
  }

  function updateFilter(value: AdminProjectStatusFilter) {
    setLoading(true)
    setError(null)
    setFilter(value)
    setCurrentPage(1)
  }

  function updateSort(value: AdminProjectSort) {
    setLoading(true)
    setError(null)
    setSortBy(value)
    setCurrentPage(1)
  }

  function changePage(page: number) {
    setLoading(true)
    setError(null)
    setCurrentPage(page)
  }

  function retry() {
    setLoading(true)
    setError(null)
    setRetryCount((count) => count + 1)
  }

  function exportProjects() {
    downloadCsv(`do-an-trang-${currentPage}.csv`, [
      ['Mã đồ án', 'Tên đồ án', 'Môn học', 'Trưởng nhóm', 'Thành viên', 'Tiến độ', 'Hạn nộp', 'Trạng thái'],
      ...projects.map((project) => [
        project.id,
        project.name,
        project.course,
        project.leader,
        project.memberCount,
        `${project.progress}%`,
        formatAdminDate(project.deadline),
        getProjectStatusLabel(project.status),
      ]),
    ])
  }

  return (
    <>
      <div className="admin-page-heading">
        <div><h1>Đồ án</h1><p>Theo dõi tất cả đồ án nhóm trên hệ thống</p></div>
        <button type="button" className="admin-button admin-button-primary" onClick={exportProjects} disabled={loading || projects.length === 0}>
          <AdminIcon name="download" size={16} /> Xuất trang hiện tại
        </button>
      </div>
      <p className="admin-demo-notice"><span /> Tiến độ tính theo task đã hoàn thành; trạng thái trễ hạn dựa trên hạn đồ án.</p>
      {error && (
        <div className="admin-error-banner" role="alert">
          <span>{error}</span>
          <button type="button" onClick={retry}>Thử lại</button>
        </div>
      )}
      <section className="admin-card admin-list-card">
        <div className="admin-project-tabs" role="group" aria-label="Lọc đồ án theo trạng thái">
          {([
            { id: 'all', label: 'Tất cả', count: counts.all },
            { id: 'active', label: 'Đang làm', count: counts.active },
            { id: 'overdue', label: 'Trễ hạn', count: counts.overdue },
          ] as const).map((tab) => (
            <button
              type="button"
              key={tab.id}
              className={filter === tab.id ? 'admin-project-tab active' : 'admin-project-tab'}
              aria-pressed={filter === tab.id}
              onClick={() => updateFilter(tab.id)}
            >
              {tab.label} <span>{tab.count}</span>
            </button>
          ))}
        </div>
        <div className="admin-list-toolbar project-toolbar">
          <label className="admin-search-control">
            <AdminIcon name="search" size={17} />
            <input
              type="search"
              value={query}
              onChange={(event) => updateQuery(event.target.value)}
              placeholder="Tìm theo tên đồ án, môn học hoặc trưởng nhóm"
              aria-label="Tìm đồ án"
            />
          </label>
          <label className="admin-filter-control admin-sort-control">
            <AdminIcon name="sort" size={16} />
            <span>Sắp xếp:</span>
            <select value={sortBy} onChange={(event) => updateSort(event.target.value as AdminProjectSort)} aria-label="Sắp xếp danh sách đồ án">
              <option value="deadline">Hạn nộp gần nhất</option>
              <option value="progress">Tiến độ cao nhất</option>
            </select>
            <AdminIcon name="chevron" size={14} />
          </label>
        </div>
        <div className="admin-table-scroll">
          <table className="admin-table admin-projects-table">
            <thead><tr><th>Đồ án</th><th>Trưởng nhóm</th><th>Thành viên</th><th>Tiến độ</th><th>Hạn nộp</th><th>Trạng thái</th><th /></tr></thead>
            <tbody>
              {loading && <tr><td className="admin-empty-cell" colSpan={7}>Đang tải đồ án…</td></tr>}
              {!loading && error && <tr><td className="admin-empty-cell" colSpan={7}>Không tải được danh sách.</td></tr>}
              {!loading && !error && projects.map((project) => (
                <tr key={project.id}>
                  <td><span className="admin-project-name">{project.name}</span><small className="admin-project-course">{project.course}</small></td>
                  <td>{project.leader}</td>
                  <td>{project.memberCount}</td>
                  <td><div className="admin-progress-cell"><span className="admin-progress-track"><i style={{ width: `${project.progress}%` }} /></span><strong>{project.progress}%</strong></div></td>
                  <td>{formatAdminDate(project.deadline)}</td>
                  <td><StatusBadge status={getProjectStatusLabel(project.status)} /></td>
                  <td><button type="button" className="admin-row-action" onClick={() => setSelectedProject(project)}>Xem</button></td>
                </tr>
              ))}
              {!loading && !error && projects.length === 0 && <tr><td className="admin-empty-cell" colSpan={7}>Không tìm thấy đồ án phù hợp.</td></tr>}
            </tbody>
          </table>
        </div>
        <Pagination
          start={total ? (currentPage - 1) * pageSize + 1 : 0}
          end={Math.min(currentPage * pageSize, total)}
          total={total}
          currentPage={currentPage}
          pageCount={totalPages}
          onPageChange={changePage}
          itemLabel="đồ án"
        />
      </section>
      {selectedProject && (
        <AdminDialog title="Thông tin đồ án" onClose={() => setSelectedProject(null)}>
          <div className="admin-project-detail-heading">
            <span className="admin-project-detail-icon"><AdminIcon name="projects" size={22} /></span>
            <div><h3>{selectedProject.name}</h3><p>{selectedProject.course}</p></div>
          </div>
          <dl className="admin-detail-grid">
            <div><dt>Mã đồ án</dt><dd>{selectedProject.id}</dd></div>
            <div><dt>Trưởng nhóm</dt><dd>{selectedProject.leader}</dd></div>
            <div><dt>Thành viên</dt><dd>{selectedProject.memberCount}</dd></div>
            <div><dt>Tiến độ</dt><dd>{selectedProject.progress}%</dd></div>
            <div><dt>Hạn nộp</dt><dd>{formatAdminDate(selectedProject.deadline)}</dd></div>
            <div><dt>Trạng thái</dt><dd><StatusBadge status={getProjectStatusLabel(selectedProject.status)} /></dd></div>
          </dl>
        </AdminDialog>
      )}
    </>
  )
}

const auditActionLabels: Record<AdminAuditAction, string> = {
  'user.registered': 'Đăng ký người dùng',
  'project.created': 'Tạo đồ án',
  'project.deadline_changed': 'Đổi hạn đồ án',
  'task.created': 'Tạo task',
  'task.status_changed': 'Cập nhật trạng thái task',
  'task.difficulty_changed': 'Đổi độ khó task',
  'task.comment.created': 'Bình luận task',
  'invitation.created': 'Tạo lời mời',
  'invitation.accepted': 'Chấp nhận lời mời',
  'invitation.resent': 'Gửi lại lời mời',
  'invitation.revoked': 'Thu hồi lời mời',
  'evaluation.opened': 'Mở đánh giá',
  'evaluation.closed': 'Đóng đánh giá',
  'evaluation.rating_submitted': 'Nộp phiếu đánh giá',
  'evaluation.grade_set': 'Nhập điểm nhóm',
  'evaluation.finalized': 'Chốt điểm',
  'evaluation.unlocked': 'Mở khóa điểm',
}

const auditActionOptions: { value: AdminAuditActionFilter; label: string }[] = [
  { value: 'all', label: 'Tất cả hành động' },
  ...Object.entries(auditActionLabels).map(([value, label]) => ({
    value: value as AdminAuditAction,
    label,
  })),
]

function AuditLogsPage() {
  const [query, setQuery] = useState('')
  const [search, setSearch] = useState('')
  const [action, setAction] = useState<AdminAuditActionFilter>('all')
  const [currentPage, setCurrentPage] = useState(1)
  const [logs, setLogs] = useState<AdminAuditLogsResponse['logs']>([])
  const [total, setTotal] = useState(0)
  const [totalPages, setTotalPages] = useState(1)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [retryCount, setRetryCount] = useState(0)
  const pageSize = ADMIN_LIST_PAGE_SIZE

  useEffect(() => {
    const timer = window.setTimeout(() => setSearch(query.trim()), 250)
    return () => window.clearTimeout(timer)
  }, [query])

  useEffect(() => {
    let active = true
    void getAdminAuditLogsRequest({ page: currentPage, search, action })
      .then((response) => {
        if (!active) return
        setLogs(response.logs)
        setTotal(response.pagination.total)
        setTotalPages(response.pagination.totalPages)
      })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : 'Không thể tải lịch sử hoạt động.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [currentPage, search, action, retryCount])

  function updateQuery(value: string) {
    setLoading(true)
    setError(null)
    setQuery(value)
    setCurrentPage(1)
  }

  function updateAction(value: AdminAuditActionFilter) {
    setLoading(true)
    setError(null)
    setAction(value)
    setCurrentPage(1)
  }

  function changePage(page: number) {
    setLoading(true)
    setError(null)
    setCurrentPage(page)
  }

  function retry() {
    setLoading(true)
    setError(null)
    setRetryCount((count) => count + 1)
  }

  return (
    <>
      <div className="admin-page-heading">
        <div><h1>Audit Log</h1><p>Lịch sử các hành động đã ghi nhận trên hệ thống</p></div>
      </div>
      <p className="admin-demo-notice"><span /> Nhật ký công khai; nội dung bình luận và email lời mời không được lưu.</p>
      {error && (
        <div className="admin-error-banner" role="alert">
          <span>{error}</span>
          <button type="button" onClick={retry}>Thử lại</button>
        </div>
      )}
      <section className="admin-card admin-list-card">
        <div className="admin-list-toolbar">
          <label className="admin-search-control">
            <AdminIcon name="search" size={17} />
            <input
              type="search"
              value={query}
              onChange={(event) => updateQuery(event.target.value)}
              placeholder="Tìm người thực hiện, hành động hoặc đồ án"
              aria-label="Tìm audit log"
            />
          </label>
          <label className="admin-filter-control">
            <span>Hành động</span>
            <select value={action} onChange={(event) => updateAction(event.target.value as AdminAuditActionFilter)} aria-label="Lọc theo hành động">
              {auditActionOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select>
            <AdminIcon name="chevron" size={14} />
          </label>
        </div>
        <div className="admin-table-scroll">
          <table className="admin-table admin-audit-table">
            <thead><tr><th>Thời gian</th><th>Người thực hiện</th><th>Hành động</th><th>Đối tượng</th><th>Đồ án</th></tr></thead>
            <tbody>
              {loading && <tr><td className="admin-empty-cell" colSpan={5}>Đang tải audit log…</td></tr>}
              {!loading && error && <tr><td className="admin-empty-cell" colSpan={5}>Không tải được lịch sử hoạt động.</td></tr>}
              {!loading && !error && logs.map((log) => (
                <tr key={log.id}>
                  <td>{formatAuditLogTime(log.createdAt)}</td>
                  <td>{log.actorName}</td>
                  <td>{auditActionLabels[log.action]}</td>
                  <td>
                    <span>{log.entityName ?? log.entityType}</span>
                    {log.details && (
                      <small className="admin-audit-details">
                        {log.details.fromStatus ?? '—'} → {log.details.toStatus ?? '—'}
                      </small>
                    )}
                  </td>
                  <td>{log.projectName ?? '—'}</td>
                </tr>
              ))}
              {!loading && !error && logs.length === 0 && <tr><td className="admin-empty-cell" colSpan={5}>Không tìm thấy audit log phù hợp.</td></tr>}
            </tbody>
          </table>
        </div>
        <Pagination
          start={total ? (currentPage - 1) * pageSize + 1 : 0}
          end={Math.min(currentPage * pageSize, total)}
          total={total}
          currentPage={currentPage}
          pageCount={totalPages}
          onPageChange={changePage}
          itemLabel="bản ghi"
        />
      </section>
    </>
  )
}

function StatusBadge({ status }: { status: string }) {
  const tone = status === 'Đang hoạt động'
    ? 'success'
    : status === 'Đang làm'
      ? 'info'
      : status === 'Trễ hạn' || status === 'Không hoạt động'
        ? 'danger'
        : 'muted'
  return <span className={`admin-status-badge status-${tone}`}><i />{status}</span>
}

function Pagination({
  start,
  end,
  total,
  currentPage,
  pageCount,
  onPageChange,
  itemLabel,
}: {
  start: number
  end: number
  total: number
  currentPage: number
  pageCount: number
  onPageChange: (page: number) => void
  itemLabel: string
}) {
  return (
    <footer className="admin-pagination">
      <span>Hiển thị {start}–{end} trong {total} {itemLabel}</span>
      <div>
        <button type="button" aria-label="Trang trước" disabled={currentPage <= 1} onClick={() => onPageChange(currentPage - 1)}>Trước</button>
        <span>Trang {currentPage}/{pageCount}</span>
        <button type="button" aria-label="Trang sau" disabled={currentPage >= pageCount} onClick={() => onPageChange(currentPage + 1)}>Sau</button>
      </div>
    </footer>
  )
}

function PlaceholderPage({ page, onBack }: { page: AdminPage; onBack: () => void }) {
  return (
    <section className="admin-placeholder-card">
      <span className="admin-placeholder-icon"><AdminIcon name={navigation.find((item) => item.id === page)?.icon ?? 'settings'} size={24} /></span>
      <h2>{pageTitles[page].title}</h2>
      <p>Mục này có trong bản thiết kế tham khảo nhưng chưa được triển khai.</p>
      <button type="button" className="admin-button admin-button-primary" onClick={onBack}>Về trang tổng quan</button>
    </section>
  )
}

export function AdminDashboard() {
  const navigate = useNavigate()
  const [page, setPage] = useState<AdminPage>('overview')
  const [range, setRange] = useState<AdminOverviewRange>('30d')
  const [overview, setOverview] = useState<AdminOverview | null>(null)
  const [overviewLoading, setOverviewLoading] = useState(true)
  const [overviewError, setOverviewError] = useState<string | null>(null)
  const [retryCount, setRetryCount] = useState(0)

  useEffect(() => {
    let active = true
    void getAdminOverviewRequest(range)
      .then((result) => {
        if (active) setOverview(result)
      })
      .catch((cause: unknown) => {
        if (active) {
          setOverviewError(cause instanceof Error ? cause.message : 'Không thể tải dữ liệu tổng quan.')
        }
      })
      .finally(() => {
        if (active) setOverviewLoading(false)
      })

    return () => {
      active = false
    }
  }, [range, retryCount])

  function changeOverviewRange(nextRange: AdminOverviewRange) {
    if (nextRange === range) return
    setOverviewLoading(true)
    setOverviewError(null)
    setOverview(null)
    setRange(nextRange)
  }

  function retryOverview() {
    setOverviewLoading(true)
    setOverviewError(null)
    setOverview(null)
    setRetryCount((count) => count + 1)
  }

  function exportReport() {
    if (!overview) return
    downloadCsv('bao-cao-tong-quan.csv', [
      ['Chỉ số', 'Giá trị'],
      ['Tổng người dùng', overview.metrics.totalUsers],
      ['Đồ án đang hoạt động', overview.metrics.activeProjects],
      ['Việc hoàn thành trong kỳ', overview.metrics.completedTasks],
      ['Đồ án quá hạn', overview.alerts.overdueProjects],
      ['Bắt đầu kỳ', overview.period.start],
      ['Kết thúc kỳ', overview.period.end],
      ['Khoảng thời gian', range],
      [],
      ['Bắt đầu khoảng', 'Kết thúc khoảng', 'Đồ án mới'],
      ...overview.projectCreationSeries.map((bucket) => [bucket.start, bucket.end, bucket.count]),
    ])
  }

  return (
    <div className="admin-layout">
      <aside className="admin-sidebar">
        <button type="button" className="admin-brand" onClick={() => setPage('overview')}>
          <span className="admin-brand-mark"><AdminIcon name="check" size={19} /></span>
          <span><strong>Đồ án Nhóm</strong><small>QUẢN TRỊ</small></span>
        </button>
        <nav className="admin-navigation" aria-label="Điều hướng quản trị">
          {navigation.map((item) => (
            <button
              type="button"
              key={item.id}
              className={page === item.id ? 'admin-nav-item active' : 'admin-nav-item'}
              aria-current={page === item.id ? 'page' : undefined}
              onClick={() => setPage(item.id)}
            >
              <AdminIcon name={item.icon} size={18} />
              <span>{item.label}</span>
              {item.comingSoon && <small>Sắp tới</small>}
            </button>
          ))}
        </nav>
        <div className="admin-sidebar-bottom">
          <span className="admin-admin-avatar">K</span>
          <span className="admin-admin-identity"><strong>Khách truy cập</strong><small>Dashboard công khai</small></span>
          <button type="button" className="admin-exit-button" onClick={() => navigate('/')} aria-label="Thoát dashboard demo">
            <AdminIcon name="arrow" size={16} />
          </button>
        </div>
      </aside>

      <div className="admin-main-column">
        <header className="admin-topbar">
          <button type="button" className="admin-mobile-brand" onClick={() => setPage('overview')}>
            <span className="admin-brand-mark"><AdminIcon name="check" size={17} /></span> Đồ án Nhóm
          </button>
          <span className="admin-demo-pill"><i /> {page === 'overview' ? 'TỔNG QUAN · DỮ LIỆU THỰC TẾ' : page === 'users' || page === 'projects' || page === 'audit-logs' ? 'DANH SÁCH · DỮ LIỆU THỰC TẾ' : 'DASHBOARD · ĐANG PHÁT TRIỂN'}</span>
          <span className="admin-topbar-user">
            <span className="admin-admin-avatar">K</span><span>Khách truy cập</span>
          </span>
        </header>
        <main className="admin-main">
          {page === 'overview' && (
            <OverviewPage
              page={setPage}
              range={range}
              onRangeChange={changeOverviewRange}
              onExport={exportReport}
              onRetry={retryOverview}
              overview={overview}
              loading={overviewLoading}
              error={overviewError}
            />
          )}
          {page === 'users' && <UsersPage />}
          {page === 'projects' && <ProjectsPage />}
          {page === 'audit-logs' && <AuditLogsPage />}
          {page !== 'overview' && page !== 'users' && page !== 'projects' && page !== 'audit-logs' && (
            <PlaceholderPage page={page} onBack={() => setPage('overview')} />
          )}
          <footer className="admin-page-footer">
            <span>© 2026 Đồ án Nhóm</span>
            <span>{page === 'overview' || page === 'users' || page === 'projects' || page === 'audit-logs' ? 'Dữ liệu hiển thị được lấy từ cơ sở dữ liệu.' : 'Mục này chưa có dữ liệu tích hợp.'}</span>
          </footer>
        </main>
      </div>
    </div>
  )
}
