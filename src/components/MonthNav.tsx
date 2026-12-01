import { useState } from 'react'
import { monthKey } from '../lib/dates'
import { requestManualUpdate, type FeedJobKind } from '../lib/manualUpdate'

const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC']

interface Props {
  year: number
  month: number
  onChange: (year: number, month: number) => void
  jobKind: FeedJobKind
}

export function MonthNav({ year, month, onChange, jobKind }: Props) {
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)

  async function onManualUpdate() {
    setBusy(true)
    setFailed(false)
    setNote(null)
    try {
      const result = await requestManualUpdate(jobKind, monthKey(year, month))
      if (!result.ok) {
        setFailed(true)
        setNote(result.error || 'Could not reach the feed bot')
        return
      }
      setNote(
        result.alreadyQueued
          ? 'A refresh for this month is already waiting for the feed bot.'
          : 'Queued. The feed bot refreshes this month from WhatsApp on its next run.',
      )
    } catch (error) {
      setFailed(true)
      setNote(error instanceof Error ? error.message : 'Could not reach the feed bot')
    } finally {
      setBusy(false)
    }
  }

  return (
    <header className="month-nav">
      <div className="month-nav-row">
        <button type="button" className="nav-arrow" aria-label="Previous year" onClick={() => onChange(year - 1, month)}>
          ‹
        </button>
        <span className="year-label">{year}</span>
        <button type="button" className="nav-arrow" aria-label="Next year" onClick={() => onChange(year + 1, month)}>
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
        <button type="button" className="manual-update" onClick={() => void onManualUpdate()} disabled={busy}>
          {busy ? 'Updating…' : 'Manual Update'}
        </button>
      </div>
      {note && <p className={`manual-update-note${failed ? ' failed' : ''}`}>{note}</p>}
    </header>
  )
}
