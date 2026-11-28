import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import type { FormEvent, ReactNode } from 'react'
import {
  closeEvaluationRequest,
  finalizeScoresRequest,
  getEvaluationRequest,
  openEvaluationRequest,
  setGroupGradeRequest,
  submitRatingsRequest,
  unlockScoresRequest,
  type EvaluationResultsApi,
  type EvaluationViewApi,
} from '../api/projects'
import '../evaluation.css'

/** Stars at or below this need a written reason (mirrors the server rule). */
const LOW_STARS = 2
const STAR_LABELS = ['', 'Rất ít đóng góp', 'Ít đóng góp', 'Bình thường', 'Tích cực', 'Rất tích cực']
const DURATION_PRESETS = [1, 2, 3, 5, 7]
const MAX_OPEN_DAYS = 30

type Run = (action: () => Promise<EvaluationViewApi>) => Promise<boolean>

// ---------------------------------------------------------------- shared helpers

function useEvaluation(projectId: string) {
  const [view, setView] = useState<EvaluationViewApi | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)

  // Screens are keyed by project id, so state starts fresh for each project.
  useEffect(() => {
    let active = true
    getEvaluationRequest(projectId)
      .then((result) => { if (active) setView(result) })
      .catch((cause: unknown) => {
        if (active) setLoadError(cause instanceof Error ? cause.message : 'Không thể tải dữ liệu đánh giá.')
      })
    return () => { active = false }
  }, [projectId])

  const run: Run = async (action) => {
    setPending(true)
    setActionError(null)
    try {
      setView(await action())
      return true
    } catch (cause) {
      setActionError(cause instanceof Error ? cause.message : 'Thao tác không thành công.')
      return false
    } finally {
      setPending(false)
    }
  }

  return { view, loadError, actionError, pending, run }
}

function formatDateTime(iso: string) {
  return new Date(iso).toLocaleString('vi-VN', {
    hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric',
  })
}

/** 23:59 on the last day of an N-day window starting today (same rule as the server). */
function closingPreview(days: number) {
  const date = new Date()
  date.setDate(date.getDate() + days - 1)
  date.setHours(23, 59, 0, 0)
  return date
}

/** Whole days from today until the given closing time (1 = closes tonight). */
function daysUntil(iso: string) {
  const start = new Date()
  start.setHours(0, 0, 0, 0)
  const end = new Date(iso)
  end.setHours(0, 0, 0, 0)
  return Math.max(1, Math.round((end.getTime() - start.getTime()) / 86_400_000) + 1)
}

const formatScore = (value: number | null | undefined) => (value === null || value === undefined ? '—' : value.toFixed(1))
const formatPercent = (value: number | null) => (value === null ? '—' : `${value.toFixed(1)}%`)
const roundScore = (value: number) => Math.round(Math.min(10, Math.max(0, value)) * 10) / 10
const parseGrade = (value: string) => {
  const grade = Number(value.replace(',', '.'))
  return value.trim() !== '' && !Number.isNaN(grade) && grade >= 0 && grade <= 10 ? Math.round(grade * 100) / 100 : null
}

function StateMessage({ icon = '✦', title, children }: { icon?: string; title: string; children?: ReactNode }) {
  return (
    <section className="eval-state">
      <span className="eval-state-icon" aria-hidden="true">{icon}</span>
      <h2>{title}</h2>
      {children}
    </section>
  )
}

type ConfirmTone = 'danger' | 'primary' | 'warning'
type ConfirmOptions = {
  title: string
  message: ReactNode
  confirmLabel?: string
  /** Omit for a notice with a single button. */
  cancelLabel?: string | null
  tone?: ConfirmTone
}

const CONFIRM_ICONS: Record<ConfirmTone, ReactNode> = {
  danger: <><rect x="5" y="11" width="14" height="10" rx="2.5" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></>,
  warning: <><path d="M12 3 2.5 20h19L12 3Z" /><path d="M12 10v4.5M12 17.5h.01" /></>,
  primary: <><circle cx="12" cy="12" r="9" /><path d="m8 12.5 2.8 2.8L16.5 9.5" /></>,
}

/** In-app replacement for window.confirm / window.alert: `await ask({...})` resolves true on confirm. */
function useConfirm() {
  const [request, setRequest] = useState<(ConfirmOptions & { resolve: (ok: boolean) => void }) | null>(null)

  const ask = (options: ConfirmOptions) => new Promise<boolean>((resolve) => setRequest({ ...options, resolve }))
  const settle = (ok: boolean) => {
    request?.resolve(ok)
    setRequest(null)
  }

  useEffect(() => {
    if (!request) return
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') settle(false) }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const tone = request?.tone ?? 'primary'
  const dialog = request && createPortal(
    <div className="eval-dialog-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) settle(false) }}>
      <section className={`eval-dialog eval-dialog-${tone}`} role="alertdialog" aria-modal="true"
        aria-labelledby="eval-dialog-title" aria-describedby="eval-dialog-message">
        <span className="eval-dialog-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            {CONFIRM_ICONS[tone]}
          </svg>
        </span>
        <h2 id="eval-dialog-title">{request.title}</h2>
        <div id="eval-dialog-message" className="eval-dialog-message">{request.message}</div>
        <div className="eval-dialog-actions">
          {request.cancelLabel !== null && (
            <button type="button" className="button button-outline" onClick={() => settle(false)}>
              {request.cancelLabel ?? 'Hủy'}
            </button>
          )}
          <button type="button" className="button eval-dialog-confirm" autoFocus onClick={() => settle(true)}>
            {request.confirmLabel ?? 'Đồng ý'}
          </button>
        </div>
      </section>
    </div>,
    document.body,
  )

  return { ask, dialog }
}

function SubmissionProgress({ view }: { view: EvaluationViewApi }) {
  const { submission } = view
  const enough = submission.submitted_count >= submission.required_count
  return (
    <div className="eval-progress">
      <div className="eval-progress-bar" aria-hidden="true">
        <span style={{ width: `${(submission.submitted_count / Math.max(submission.total, 1)) * 100}%` }} />
      </div>
      <p>
        <strong>{submission.submitted_count}/{submission.total}</strong> thành viên đã nộp phiếu
        {' · '}
        {enough
          ? 'đã đủ số phiếu để tính phần đánh giá chéo'
          : `cần ít nhất ${submission.required_count} phiếu để tính phần đánh giá chéo`}
      </p>
    </div>
  )
}

/** yyyy-mm-dd (local time) for the last day of an N-day window starting today. */
function toDateInputValue(days: number) {
  const date = new Date()
  date.setDate(date.getDate() + days - 1)
  const pad = (part: number) => String(part).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

/** Inverse of toDateInputValue: a picked yyyy-mm-dd → window length in days (1 = closes tonight). */
function daysFromDateInput(value: string) {
  const [year, month, day] = value.split('-').map(Number)
  if (!year || !month || !day) return null
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const picked = new Date(year, month - 1, day)
  return Math.round((picked.getTime() - today.getTime()) / 86_400_000) + 1
}

/** "Mở trong 1 · 2 · 3 · 5 · 7 ngày · chọn ngày · không giới hạn" with a preview of the closing time. */
function DurationPicker({ value, onChange }: { value: number | null; onChange: (days: number | null) => void }) {
  const isCustom = value !== null && !DURATION_PRESETS.includes(value)
  const [customDate, setCustomDate] = useState(isCustom ? toDateInputValue(value) : '')
  const [customError, setCustomError] = useState<string | null>(null)
  return (
    <div className="eval-duration">
      <div className="eval-chips" role="radiogroup" aria-label="Thời gian mở đánh giá">
        {DURATION_PRESETS.map((days) => (
          <button key={days} type="button" role="radio" aria-checked={value === days}
            className={value === days ? 'is-on' : ''} onClick={() => { setCustomError(null); onChange(days) }}>
            {days} ngày
          </button>
        ))}
        <label className={`eval-chip-input eval-chip-date${isCustom ? ' is-on' : ''}`}>
          <span className="eval-chip-date-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <rect x="3" y="4.5" width="18" height="16" rx="3" /><path d="M3 9.5h18M8 3v3M16 3v3" />
            </svg>
          </span>
          Đến ngày
          <input
            type="date"
            lang="vi"
            aria-label="Chọn ngày đóng đánh giá"
            min={toDateInputValue(1)}
            max={toDateInputValue(MAX_OPEN_DAYS)}
            value={customDate}
            onChange={(event) => {
              setCustomDate(event.target.value)
              const days = daysFromDateInput(event.target.value)
              if (days === null) return
              if (days < 1) setCustomError('Ngày đóng không được trước hôm nay.')
              else if (days > MAX_OPEN_DAYS) setCustomError(`Chỉ mở tối đa ${MAX_OPEN_DAYS} ngày (đến ${closingPreview(MAX_OPEN_DAYS).toLocaleDateString('vi-VN')}).`)
              else { setCustomError(null); onChange(days) }
            }}
          />
        </label>
        <button type="button" role="radio" aria-checked={value === null}
          className={value === null ? 'is-on' : ''} onClick={() => { setCustomError(null); onChange(null) }}>
          Không giới hạn
        </button>
      </div>
      <p className={`eval-note${customError ? ' eval-note-error' : ''}`} role={customError ? 'alert' : undefined}>
        {customError ?? (value === null
          ? 'Mở cho đến khi trưởng nhóm bấm "Đóng đánh giá".'
          : `Tự đóng lúc ${formatDateTime(closingPreview(value).toISOString())}.`)}
      </p>
    </div>
  )
}

/** Leader panel: open / extend / close / reopen, and who still has to vote. */
function LeaderControls({ view, pending, run, projectId }: { view: EvaluationViewApi; pending: boolean; run: Run; projectId: string }) {
  const [days, setDays] = useState<number | null>(3)
  const [changing, setChanging] = useState(false)
  const { ask, dialog } = useConfirm()
  const evaluation = view.evaluation
  const status = evaluation?.status ?? 'pending'
  if (!view.viewer.is_leader || status === 'finalized') return null

  const submitted = new Set(view.submission.submitted_member_ids ?? [])
  const everyoneSubmitted = view.members.length > 1 && submitted.size === view.members.length
  const open = (closesInDays: number | null) => run(() => openEvaluationRequest(projectId, closesInDays))
    .then((ok) => { if (ok) setChanging(false) })

  return (
    <section className="eval-panel eval-leader">
      {dialog}
      <div className="eval-panel-heading">
        <h2>Quản lý đánh giá</h2>
        <span className="eval-badge">Trưởng nhóm</span>
      </div>

      {status === 'open' && evaluation && (
        <div className="eval-open-status">
          <p>
            Đang mở · {evaluation.closes_at
              ? <>tự đóng lúc <strong>{formatDateTime(evaluation.closes_at)}</strong></>
              : <strong>không giới hạn thời gian</strong>}
          </p>
          {everyoneSubmitted && <p className="eval-ready">Tất cả thành viên đã nộp phiếu — bạn có thể đóng đánh giá.</p>}
          <div className="eval-inline">
            {evaluation.closes_at && [1, 3].map((extra) => (
              <button key={extra} type="button" className="button button-outline" disabled={pending}
                onClick={() => void open(daysUntil(evaluation.closes_at!) + extra)}>
                Gia hạn +{extra} ngày
              </button>
            ))}
            <button type="button" className="button button-outline" disabled={pending} onClick={() => setChanging((value) => !value)}>
              Đổi thời hạn
            </button>
            <button
              type="button"
              className="button button-primary"
              disabled={pending}
              onClick={async () => {
                const missing = view.members.length - submitted.size
                const ok = await ask({
                  tone: 'danger',
                  title: 'Đóng đánh giá ngay?',
                  message: (
                    <>
                      <p>Sau khi đóng, thành viên chưa nộp sẽ <strong>không thể nộp phiếu</strong> nữa và kết quả đánh giá chéo sẽ được công bố.</p>
                      <div className="eval-dialog-stat">
                        <span><strong>{submitted.size}/{view.members.length}</strong> đã nộp phiếu</span>
                        {missing > 0 ? <span className="is-warn">{missing} người chưa nộp</span> : <span className="is-ok">Đủ phiếu</span>}
                      </div>
                      <p className="eval-dialog-hint">Bạn vẫn có thể mở lại đánh giá sau — phiếu đã nộp được giữ nguyên.</p>
                    </>
                  ),
                  confirmLabel: 'Đóng đánh giá',
                })
                if (ok) void run(() => closeEvaluationRequest(projectId))
              }}
            >
              Đóng đánh giá
            </button>
          </div>
        </div>
      )}

      {(status !== 'open' || changing) && (
        <form
          className="eval-open-form"
          onSubmit={(event) => {
            event.preventDefault()
            void open(days)
          }}
        >
          <span className="field-label">
            {status === 'open' ? 'Thời hạn mới (tính từ hôm nay)' : status === 'closed' ? 'Mở lại đánh giá trong' : 'Mở đánh giá trong'}
          </span>
          <DurationPicker value={days} onChange={setDays} />
          <div className="eval-inline">
            <button type="submit" className="button button-primary" disabled={pending}>
              {status === 'open' ? 'Áp dụng' : status === 'closed' ? 'Mở lại' : 'Mở đánh giá'}
            </button>
            {status === 'closed' && <span className="eval-note">Phiếu đã nộp được giữ nguyên.</span>}
          </div>
        </form>
      )}

      {evaluation && status !== 'pending' && view.members.length > 1 && (
        <ul className="eval-submitters" aria-label="Tình trạng nộp phiếu">
          {view.members.map((member) => (
            <li key={member.id} className={submitted.has(member.id) ? 'is-done' : ''}>
              <span aria-hidden="true">{submitted.has(member.id) ? '✓' : '…'}</span>
              {member.display_name}
              <small>{submitted.has(member.id) ? 'Đã nộp' : 'Chưa nộp'}</small>
            </li>
          ))}
        </ul>
      )}
      <p className="eval-note">Bạn chỉ thấy ai đã nộp phiếu, không thấy nội dung phiếu. Có thể nhập điểm nhóm ở trang Kết quả bất cứ lúc nào.</p>
    </section>
  )
}

// ---------------------------------------------------------------- rating screen

type Draft = Record<string, { stars: number; comment: string }>

function StarPicker({ value, onChange, label }: { value: number; onChange: (stars: number) => void; label: string }) {
  return (
    <div className="eval-stars" role="radiogroup" aria-label={label}>
      {[1, 2, 3, 4, 5].map((stars) => (
        <button
          key={stars}
          type="button"
          role="radio"
          aria-checked={value === stars}
          aria-label={`${stars} sao – ${STAR_LABELS[stars]}`}
          className={stars <= value ? 'is-on' : ''}
          onClick={() => onChange(stars)}
        >
          ★
        </button>
      ))}
      <span className="eval-stars-label">{value ? STAR_LABELS[value] : 'Chưa chấm'}</span>
    </div>
  )
}

function RatingForm({ view, pending, run, projectId }: { view: EvaluationViewApi; pending: boolean; run: Run; projectId: string }) {
  const others = view.members.filter((member) => member.id !== view.viewer.member_id)
  const [draft, setDraft] = useState<Draft>(() => Object.fromEntries(view.my_ratings.map((rating) => [
    rating.ratee_member_id,
    { stars: rating.stars, comment: rating.comment ?? '' },
  ])))
  const [saved, setSaved] = useState(false)
  const [touched, setTouched] = useState(false)

  const missingStars = others.filter((member) => !draft[member.id]?.stars)
  const missingReason = others.filter((member) => {
    const entry = draft[member.id]
    return entry && entry.stars > 0 && entry.stars <= LOW_STARS && !entry.comment.trim()
  })

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setTouched(true)
    setSaved(false)
    if (missingStars.length || missingReason.length) return
    const ok = await run(() => submitRatingsRequest(projectId, others.map((member) => ({
      ratee_member_id: member.id,
      stars: draft[member.id].stars,
      comment: draft[member.id].comment.trim() || null,
    }))))
    if (ok) setSaved(true)
  }

  return (
    <form className="eval-panel eval-rating-form" onSubmit={(event) => void submit(event)}>
      <div className="eval-panel-heading">
        <h2>Phiếu đánh giá của bạn</h2>
        {view.submission.has_submitted && <span className="eval-badge eval-badge-success">Đã nộp</span>}
      </div>
      <p className="eval-hint">
        Hãy nghĩ đến <strong>chất lượng công việc</strong>, <strong>tinh thần trách nhiệm</strong> (họp, phản hồi, giữ cam kết)
        và <strong>hỗ trợ đồng đội</strong>. Phiếu được giữ ẩn danh; chấm 1–2 sao cần ghi lý do.
      </p>

      <ol className="eval-rating-list">
        {others.map((member) => {
          const entry = draft[member.id] ?? { stars: 0, comment: '' }
          const needsReason = entry.stars > 0 && entry.stars <= LOW_STARS
          const showError = touched && (!entry.stars || (needsReason && !entry.comment.trim()))
          return (
            <li key={member.id} className={showError ? 'has-error' : ''}>
              <div className="eval-rating-person">
                <span className="eval-avatar" aria-hidden="true">{member.display_name.trim().charAt(0).toLocaleUpperCase()}</span>
                <strong>{member.display_name}</strong>
              </div>
              <StarPicker
                value={entry.stars}
                label={`Chấm sao cho ${member.display_name}`}
                onChange={(stars) => setDraft((current) => ({ ...current, [member.id]: { ...entry, stars } }))}
              />
              <textarea
                rows={2}
                maxLength={500}
                value={entry.comment}
                aria-label={`Nhận xét cho ${member.display_name}`}
                placeholder={needsReason ? 'Bắt buộc: lý do chấm thấp…' : 'Nhận xét (không bắt buộc)'}
                onChange={(event) => setDraft((current) => ({ ...current, [member.id]: { ...entry, comment: event.target.value } }))}
              />
              {showError && (
                <p className="eval-field-error">{!entry.stars ? 'Hãy chấm sao cho thành viên này.' : 'Vui lòng ghi lý do khi chấm 1–2 sao.'}</p>
              )}
            </li>
          )
        })}
      </ol>

      <div className="eval-actions">
        {saved && <span className="eval-saved" role="status">Đã lưu phiếu. Bạn có thể sửa cho đến khi đánh giá đóng.</span>}
        <button type="submit" className="button button-primary" disabled={pending}>
          {pending ? 'Đang lưu…' : view.submission.has_submitted ? 'Cập nhật phiếu' : 'Nộp phiếu'}
        </button>
      </div>
    </form>
  )
}

export function RatingScreen({ projectId, heading, onViewResults }: {
  projectId: string
  heading: ReactNode
  onViewResults: () => void
}) {
  const { view, loadError, actionError, pending, run } = useEvaluation(projectId)

  let body: ReactNode
  if (loadError) body = <p className="auth-error" role="alert">{loadError}</p>
  else if (!view) body = <StateMessage icon="…" title="Đang tải đánh giá…" />
  else if (view.members.length <= 1) {
    body = (
      <StateMessage title="Không cần đánh giá chéo">
        <p>Đồ án chỉ có một thành viên nên điểm cá nhân bằng điểm nhóm.</p>
        <button type="button" className="button button-outline" onClick={onViewResults}>Xem kết quả</button>
      </StateMessage>
    )
  } else {
    const status = view.evaluation?.status ?? 'pending'
    body = (
      <>
        <LeaderControls view={view} pending={pending} run={run} projectId={projectId} />
        {status === 'pending' && !view.viewer.is_leader && (
          <StateMessage title="Chưa mở đánh giá">
            <p>Trưởng nhóm sẽ mở đánh giá và quyết định thời gian chấm. Khi đó bạn chấm sao cho từng thành viên còn lại.</p>
          </StateMessage>
        )}
        {status === 'open' && view.evaluation && (
          <>
            <div className="eval-deadline">
              {view.evaluation.closes_at
                ? <span>Hạn nộp phiếu: <strong>{formatDateTime(view.evaluation.closes_at)}</strong></span>
                : <span>Đánh giá mở <strong>không giới hạn thời gian</strong> — trưởng nhóm sẽ đóng khi mọi người chấm xong.</span>}
            </div>
            <SubmissionProgress view={view} />
            <RatingForm key={view.evaluation.opened_at} view={view} pending={pending} run={run} projectId={projectId} />
          </>
        )}
        {(status === 'closed' || status === 'finalized') && (
          <StateMessage icon="✓" title={status === 'finalized' ? 'Điểm đã được chốt' : 'Đánh giá đã đóng'}>
            <p>{status === 'finalized'
              ? 'Trưởng nhóm đã chốt điểm cuối cùng.'
              : 'Không thể nộp hoặc sửa phiếu nữa. Tỷ lệ đóng góp của cả nhóm đã có ở trang kết quả.'}</p>
            <button type="button" className="button button-primary" onClick={onViewResults}>Xem kết quả</button>
          </StateMessage>
        )}
      </>
    )
  }

  return (
    <main className="workspace narrow-workspace eval-workspace">
      {heading}
      {actionError && <p className="auth-error eval-action-error" role="alert">{actionError}</p>}
      {body}
    </main>
  )
}

// ---------------------------------------------------------------- results screen

function ResultsTable({ results, previewGrade, finalScores, editable, finalized, onFinalScoreChange }: {
  results: EvaluationResultsApi
  previewGrade: number | null
  finalScores: Record<string, string>
  editable: boolean
  finalized: boolean
  onFinalScoreChange: (memberId: string, value: string) => void
}) {
  const n = results.member_count
  const stored = new Map(results.final_scores.map((score) => [score.member_id, score]))
  const showPrevious = !finalized && stored.size > 0
  const peerHint = results.peer_visible ? undefined : 'Hiện sau khi đóng đánh giá'

  return (
    <div className="eval-table-wrap">
      <table className="eval-table">
        <thead>
          <tr>
            <th>Thành viên</th>
            <th title="Số task đã được duyệt hoàn thành">Task xong</th>
            <th title="Σ độ khó × hệ số hạn chót">Điểm công việc</th>
            <th>% task <small>80%</small></th>
            <th title={peerHint}>Sao TB</th>
            <th title={peerHint}>% đánh giá <small>20%</small></th>
            <th>% đóng góp{!results.peer_visible && <small>tạm tính</small>}</th>
            <th title="Điểm gợi ý = điểm nhóm × hệ số">Hệ số</th>
            <th>Điểm gợi ý</th>
            {showPrevious && <th title="Điểm đã chốt trước khi mở khóa">Chốt lần trước</th>}
            {(editable || finalized) && <th>Điểm chốt</th>}
          </tr>
        </thead>
        <tbody>
          {results.members.map((member) => {
            // Same formula as the server; recomputed here only for the "try a group grade" preview.
            const coefficient = 0.5 + 0.5 * n * (member.final_share / 100)
            const suggested = member.suggested_score ?? (previewGrade === null ? null : roundScore(previewGrade * coefficient))
            const storedScore = stored.get(member.member_id)
            return (
              <tr key={member.member_id} className={member.warning ? 'has-warning' : ''}>
                <td className="eval-member-cell">
                  <strong>{member.display_name}</strong>
                  {member.warning && (
                    <span className="eval-warning" title="Đóng góp theo task cao nhưng bị chấm rất thấp — nên xem lại lý do trước khi chốt điểm.">
                      ⚠ Đánh giá trái ngược dữ liệu task
                    </span>
                  )}
                  <small>
                    {member.late_tasks > 0 && `${member.late_tasks} trễ hạn`}
                    {member.late_tasks > 0 && member.no_deadline_tasks > 0 && ' · '}
                    {member.no_deadline_tasks > 0 && `${member.no_deadline_tasks} không có hạn`}
                  </small>
                </td>
                <td>{member.completed_tasks}</td>
                <td>{member.task_points}</td>
                <td>{formatPercent(member.task_share)}</td>
                <td title={peerHint}>{member.average_stars === null ? '—' : `${member.average_stars.toFixed(1)} ★`}</td>
                <td title={peerHint}>{formatPercent(member.peer_share)}</td>
                <td><strong>{formatPercent(member.final_share)}</strong></td>
                <td>×{member.coefficient.toFixed(2)}</td>
                <td className={member.suggested_score === null && suggested !== null ? 'is-preview' : ''}>
                  <strong>{formatScore(suggested)}</strong>
                </td>
                {showPrevious && <td>{formatScore(storedScore?.final_score)}</td>}
                {(editable || finalized) && (
                  <td>
                    {finalized
                      ? <strong className="eval-final">{formatScore(storedScore?.final_score)}</strong>
                      : (
                        <input
                          className="eval-score-input"
                          type="number"
                          min={0}
                          max={10}
                          step={0.1}
                          value={finalScores[member.member_id] ?? ''}
                          aria-label={`Điểm chốt của ${member.display_name}`}
                          onChange={(event) => onFinalScoreChange(member.member_id, event.target.value)}
                        />
                      )}
                  </td>
                )}
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

function GradeForm({ initial, pending, onSave, onCancel }: {
  initial: number | null
  pending: boolean
  onSave: (grade: number) => void
  onCancel?: () => void
}) {
  const [draft, setDraft] = useState(initial === null ? '' : String(initial))
  const grade = parseGrade(draft)
  return (
    <form
      className="eval-grade-form"
      onSubmit={(event) => {
        event.preventDefault()
        if (grade !== null) onSave(grade)
      }}
    >
      <label className="field-label" htmlFor="eval-group-grade">Điểm nhóm chính thức (0–10)</label>
      <div className="eval-inline">
        <input id="eval-group-grade" type="number" min={0} max={10} step={0.01} value={draft} onChange={(event) => setDraft(event.target.value)} required />
        <button type="submit" className="button button-primary" disabled={pending || grade === null}>Lưu điểm nhóm</button>
        {onCancel && <button type="button" className="button button-outline" onClick={onCancel}>Hủy</button>}
      </div>
    </form>
  )
}

function stageInfo(view: EvaluationViewApi) {
  const status = view.evaluation?.status ?? 'pending'
  if (status === 'pending') {
    return { tone: 'info', text: 'Chưa mở đánh giá chéo. % đóng góp hiện chỉ tính từ công việc (tạm tính) — phần đánh giá chéo 20% đang chia đều.' }
  }
  if (status === 'open') {
    const deadline = view.evaluation?.closes_at ? `hạn ${formatDateTime(view.evaluation.closes_at)}` : 'không giới hạn thời gian'
    return { tone: 'info', text: `Đánh giá đang mở (${view.submission.submitted_count}/${view.submission.total} phiếu, ${deadline}). Phần đánh giá chéo sẽ hiện khi đóng — số liệu bên dưới là tạm tính.` }
  }
  if (status === 'closed') return { tone: 'success', text: 'Đã đóng đánh giá — % đóng góp đã đầy đủ cả phần công việc và đánh giá chéo.' }
  return { tone: 'success', text: 'Điểm đã được chốt.' }
}

export function ResultsScreen({ projectId, heading, onGoToRating }: {
  projectId: string
  heading: ReactNode
  onGoToRating: () => void
}) {
  const { view, loadError, actionError, pending, run } = useEvaluation(projectId)
  const { ask, dialog } = useConfirm()
  const [previewGrade, setPreviewGrade] = useState('')
  const [editingGrade, setEditingGrade] = useState(false)
  // Leader's edits to the final scores, tied to the group grade they were made for:
  // changing the grade drops them so the fields fall back to the new suggestions.
  const [overrides, setOverrides] = useState<{ grade: number | null; values: Record<string, string> }>({ grade: null, values: {} })

  const results = view?.results ?? null
  const evaluation = view?.evaluation ?? null
  const status = evaluation?.status ?? 'pending'
  const finalized = status === 'finalized'
  const isLeader = Boolean(view?.viewer.is_leader)
  const groupGrade = evaluation?.group_grade ?? null
  const finalDraft: Record<string, string> = Object.fromEntries((results?.members ?? []).map((member) => [
    member.member_id,
    (overrides.grade === groupGrade ? overrides.values[member.member_id] : undefined) ?? formatScore(member.suggested_score),
  ]))
  const previewValue = parseGrade(previewGrade)

  function saveGrade(grade: number) {
    void run(() => setGroupGradeRequest(projectId, grade)).then((ok) => { if (ok) setEditingGrade(false) })
  }

  async function finalize() {
    if (!results) return
    const scores = results.members.map((member) => ({ member_id: member.member_id, final_score: parseGrade(finalDraft[member.member_id] ?? '') }))
    if (scores.some((score) => score.final_score === null)) {
      await ask({
        tone: 'warning',
        title: 'Điểm chốt chưa hợp lệ',
        message: <p>Điểm chốt của mỗi thành viên phải nằm trong khoảng <strong>0 – 10</strong>. Vui lòng kiểm tra lại bảng điểm.</p>,
        confirmLabel: 'Đã hiểu',
        cancelLabel: null,
      })
      return
    }
    const ok = await ask(status === 'closed'
      ? {
          tone: 'primary',
          title: 'Chốt điểm cuối cùng?',
          message: <p>Điểm sẽ được khóa lại và hiển thị cho cả nhóm. Bạn vẫn có thể mở khóa để sửa sau.</p>,
          confirmLabel: 'Chốt điểm',
        }
      : {
          tone: 'danger',
          title: 'Chốt điểm và đóng đánh giá?',
          message: <p>Đánh giá chéo vẫn đang mở. Chốt điểm sẽ <strong>đóng đánh giá luôn</strong> — thành viên chưa nộp phiếu sẽ không thể nộp nữa.</p>,
          confirmLabel: 'Chốt điểm',
        })
    if (!ok) return
    void run(() => finalizeScoresRequest(projectId, scores.map((score) => ({ member_id: score.member_id, final_score: score.final_score! }))))
  }

  let body: ReactNode
  if (loadError) body = <p className="auth-error" role="alert">{loadError}</p>
  else if (!view || !results) body = <StateMessage icon="…" title="Đang tải kết quả…" />
  else {
    const stage = stageInfo(view)
    const reasonsByMember = new Map<string, { stars: number; comment: string }[]>()
    results.low_rating_reasons.forEach((reason) => {
      reasonsByMember.set(reason.member_id, [...(reasonsByMember.get(reason.member_id) ?? []), reason])
    })
    const memberName = new Map(results.members.map((member) => [member.member_id, member.display_name]))

    body = (
      <>
        <div className={`eval-stage eval-stage-${stage.tone}`}>
          <span>{stage.text}</span>
          {(status === 'pending' || status === 'open') && (
            <button type="button" className="text-button" onClick={onGoToRating}>
              {status === 'pending' ? (isLeader ? 'Mở đánh giá' : 'Xem trang đánh giá') : 'Đến trang đánh giá'}
            </button>
          )}
        </div>

        <section className="eval-summary">
          <article>
            <span>Tỷ trọng</span>
            <strong>80% task · 20% đánh giá</strong>
            <small>Mức chia đều {formatPercent(results.fair_share)} / người</small>
          </article>
          <article>
            <span>Đánh giá chéo</span>
            <strong>{results.peer.submitted_count}/{results.member_count} phiếu</strong>
            <small>{!results.peer_visible
              ? (status === 'pending' ? 'Chưa mở đánh giá' : 'Kết quả hiện sau khi đóng')
              : results.peer.applied
                ? `Đã áp dụng · phiếu thiếu tính đều ${results.peer.neutral_stars?.toFixed(2)} ★`
                : `Chưa đủ ${results.peer.required_count} phiếu · phần 20% chia đều`}</small>
          </article>
          <article>
            <span>Điểm nhóm</span>
            <strong>{groupGrade === null ? 'Chưa nhập' : groupGrade.toFixed(2)}</strong>
            <small>{finalized ? 'Đã chốt điểm' : groupGrade === null ? 'Trưởng nhóm nhập bất cứ lúc nào' : 'Điểm gợi ý đã được tính'}</small>
          </article>
        </section>

        {!finalized && (groupGrade === null || (isLeader && editingGrade)) && (
          <section className="eval-panel eval-grade-panel">
            {groupGrade === null && (
              <>
                <label className="field-label" htmlFor="eval-preview-grade">Thử với điểm nhóm</label>
                <div className="eval-inline">
                  <input id="eval-preview-grade" type="number" min={0} max={10} step={0.1} placeholder="VD: 8"
                    value={previewGrade} onChange={(event) => setPreviewGrade(event.target.value)} />
                  <span className="eval-note">Chỉ để xem trước, không lưu lại.</span>
                </div>
              </>
            )}
            {isLeader && (
              <GradeForm
                key={groupGrade ?? 'none'}
                initial={groupGrade}
                pending={pending}
                onSave={saveGrade}
                onCancel={editingGrade ? () => setEditingGrade(false) : undefined}
              />
            )}
          </section>
        )}

        <section className="eval-panel">
          <div className="eval-panel-heading">
            <h2>Tỷ lệ đóng góp</h2>
            <div className="eval-inline">
              {isLeader && groupGrade !== null && !finalized && !editingGrade && (
                <button type="button" className="text-button" disabled={pending} onClick={() => setEditingGrade(true)}>Sửa điểm nhóm</button>
              )}
              {isLeader && finalized && (
                <button
                  type="button"
                  className="button button-outline"
                  disabled={pending}
                  onClick={async () => {
                    const ok = await ask({
                      tone: 'warning',
                      title: 'Mở khóa để sửa điểm?',
                      message: <p>Điểm đã chốt được giữ lại để đối chiếu và hành động này sẽ được <strong>ghi vào nhật ký</strong>.</p>,
                      confirmLabel: 'Mở khóa',
                    })
                    if (ok) void run(() => unlockScoresRequest(projectId))
                  }}
                >
                  Mở khóa để sửa
                </button>
              )}
            </div>
          </div>
          <ResultsTable
            results={results}
            previewGrade={previewValue}
            finalScores={finalDraft}
            editable={isLeader && !finalized && groupGrade !== null}
            finalized={finalized}
            onFinalScoreChange={(memberId, value) => setOverrides((current) => ({
              grade: groupGrade,
              values: { ...(current.grade === groupGrade ? current.values : {}), [memberId]: value },
            }))}
          />
          {isLeader && !finalized && groupGrade !== null && (
            <div className="eval-actions">
              <span className="eval-note">
                {status === 'closed'
                  ? 'Bạn có thể chỉnh điểm chốt trước khi chốt.'
                  : 'Đánh giá chéo chưa đóng — chốt điểm bây giờ sẽ đóng đánh giá luôn.'}
              </span>
              <button type="button" className="button button-primary" disabled={pending} onClick={() => void finalize()}>Chốt điểm</button>
            </div>
          )}
        </section>

        {isLeader && reasonsByMember.size > 0 && (
          <section className="eval-panel">
            <div className="eval-panel-heading"><h2>Lý do chấm thấp</h2><span className="eval-badge">Chỉ trưởng nhóm thấy · ẩn danh</span></div>
            <ul className="eval-reasons">
              {[...reasonsByMember.entries()].map(([memberId, reasons]) => (
                <li key={memberId}>
                  <strong>{memberName.get(memberId)}</strong>
                  {reasons.map((reason, index) => (
                    <p key={index}><span className="eval-reason-stars">{'★'.repeat(reason.stars)}</span> {reason.comment}</p>
                  ))}
                </li>
              ))}
            </ul>
          </section>
        )}

        <details className="eval-explain">
          <summary>Cách tính điểm</summary>
          <ol>
            <li><strong>Điểm công việc</strong> = Σ độ khó (Dễ 1 · Trung bình 2 · Khó 3 · Rất khó 5) × hạn chót (trễ ×0,9; đúng hạn hoặc không có hạn ×1), chỉ tính task đã được duyệt hoàn thành.</li>
            <li><strong>% task</strong> = điểm công việc / tổng của nhóm. <strong>% đánh giá</strong> = sao trung bình / tổng; cần ít nhất một nửa nhóm nộp phiếu, phiếu thiếu được tính là chấm đều. Phần này chỉ hiện sau khi đóng đánh giá để giữ ẩn danh.</li>
            <li><strong>% đóng góp</strong> = 80% × % task + 20% × % đánh giá.</li>
            <li><strong>Điểm gợi ý</strong> = điểm nhóm × hệ số, với hệ số = 0,5 + 0,5 × số thành viên × % đóng góp (nửa quỹ điểm chia đều, nửa chia theo đóng góp). Tối đa 10 điểm; trung bình của nhóm luôn bằng điểm nhóm.</li>
          </ol>
        </details>
      </>
    )
  }

  return (
    <main className="workspace eval-workspace">
      {heading}
      {actionError && <p className="auth-error eval-action-error" role="alert">{actionError}</p>}
      {body}
      {dialog}
    </main>
  )
}
