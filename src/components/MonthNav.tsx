import { useEffect, useState } from 'react'
import {
  createFeedJob,
  subscribeFeedJob,
  type FeedJobDoc,
  type FeedJobKind,
} from '../services/firestoreData'
import { monthKey } from '../lib/dates'

const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC']

interface Props {
  year: number
  month: number
  onChange: (year: number, month: number) => void
  /** Which Grok feed buttons to show for this tab (food summary vs leave). */
  updateKinds?: FeedJobKind[]
}

type JobUi = {
  kind: FeedJobKind
  jobId: string
  status: FeedJobDoc['status']
  error: string | null
  detail: string | null
}

function statusLabel(job: JobUi | null, idle: string): string {
  if (!job) return idle
  if (job.status === 'pending') return 'Queued — waiting for Grok bot…'
  if (job.status === 'running') return 'Grok bot running…'
  if (job.status === 'done') return job.detail || 'Done'
  if (job.status === 'error') return job.error || 'Failed'
  return idle
}

export function MonthNav({ year, month, onChange, updateKinds = ['food', 'leave'] }: Props) {
  const [foodJob, setFoodJob] = useState<JobUi | null>(null)
  const [leaveJob, setLeaveJob] = useState<JobUi | null>(null)
  const [busy, setBusy] = useState<FeedJobKind | null>(null)
  const [localError, setLocalError] = useState<string | null>(null)

  const monthLabel = monthKey(year, month)

  useEffect(() => {
    const job = foodJob
    if (!job || job.status === 'done' || job.status === 'error') return
    return subscribeFeedJob(job.jobId, (doc) => {
      if (!doc) return
      setFoodJob({
        kind: 'food',
        jobId: doc.id,
        status: doc.status,
        error: doc.error,
        detail: doc.detail,
      })
    })
  }, [foodJob?.jobId, foodJob?.status])

  useEffect(() => {
    const job = leaveJob
    if (!job || job.status === 'done' || job.status === 'error') return
    return subscribeFeedJob(job.jobId, (doc) => {
      if (!doc) return
      setLeaveJob({
        kind: 'leave',
        jobId: doc.id,
        status: doc.status,
        error: doc.error,
        detail: doc.detail,
      })
    })
  }, [leaveJob?.jobId, leaveJob?.status])

  async function queue(kind: FeedJobKind) {
    setLocalError(null)
    setBusy(kind)
    try {
      const job = await createFeedJob(kind, monthLabel)
      const ui: JobUi = {
        kind,
        jobId: job.id,
        status: job.status,
        error: job.error,
        detail: job.detail,
      }
      if (kind === 'food') setFoodJob(ui)
      else setLeaveJob(ui)
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : String(err))
    } finally {
      setBusy(null)
    }
  }

  const showFood = updateKinds.includes('food')
  const showLeave = updateKinds.includes('leave')
  const foodBusy = busy === 'food' || foodJob?.status === 'pending' || foodJob?.status === 'running'
  const leaveBusy = busy === 'leave' || leaveJob?.status === 'pending' || leaveJob?.status === 'running'
  const hintTarget =
    showFood && showLeave
      ? 'orders / leave'
      : showFood
        ? 'orders'
        : showLeave
          ? 'leave'
          : 'feed'

  return (
    <header className="month-nav">
      <div className="month-nav-row">
        <button
          type="button"
          className="nav-arrow"
          aria-label="Previous year"
          onClick={() => onChange(year - 1, month)}
        >
          ‹
        </button>
        <button
          type="button"
          className="nav-chip year-chip"
          onClick={() => onChange(year, month)}
          title="Selected year"
        >
          {year}
        </button>
        <button
          type="button"
          className="nav-arrow"
          aria-label="Next year"
          onClick={() => onChange(year + 1, month)}
        >
          ›
        </button>
        {MONTHS.map((label, i) => {
          const m = i + 1
          return (
            <button
              key={label}
              type="button"
              className={`nav-chip month-chip${m === month ? ' active' : ''}`}
              onClick={() => onChange(year, m)}
            >
              {label}
            </button>
          )
        })}
      </div>

      {(showFood || showLeave) && (
        <div className="month-nav-actions">
          {showFood && (
            <button
              type="button"
              className="btn-primary month-update-btn"
              disabled={foodBusy}
              onClick={() => void queue('food')}
            >
              {foodBusy ? 'Updating food…' : `Update food · ${monthLabel}`}
            </button>
          )}
          {showLeave && (
            <button
              type="button"
              className="btn-primary month-update-btn"
              disabled={leaveBusy}
              onClick={() => void queue('leave')}
            >
              {leaveBusy ? 'Updating leave…' : `Update leave · ${monthLabel}`}
            </button>
          )}
        </div>
      )}

      <div className="month-nav-status" aria-live="polite">
        {showFood && foodJob && (
          <p className={`month-job-status status-${foodJob.status}`}>
            Food: {statusLabel(foodJob, '')}
            {foodJob.jobId ? ` · job ${foodJob.jobId}` : ''}
          </p>
        )}
        {showLeave && leaveJob && (
          <p className={`month-job-status status-${leaveJob.status}`}>
            Leave: {statusLabel(leaveJob, '')}
            {leaveJob.jobId ? ` · job ${leaveJob.jobId}` : ''}
          </p>
        )}
        {localError && <p className="menu-error">{localError}</p>}
        {(showFood || showLeave) && (
          <p className="form-hint month-job-hint">
            Queues Grok bot for {monthLabel} WhatsApp → {hintTarget}. Status updates when the job finishes.
          </p>
        )}
      </div>
    </header>
  )
}
