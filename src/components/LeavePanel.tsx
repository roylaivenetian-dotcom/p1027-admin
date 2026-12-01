import { useMemo } from 'react'
import type { LeaveRecordDoc } from '../types'
import { monthKey } from '../lib/dates'
import { leaveLinesForMonth, type LeaveColumn } from '../lib/leaveFormat'
import { MonthNav } from './MonthNav'

interface Props {
  year: number
  month: number
  onMonthChange: (year: number, month: number) => void
  leave: LeaveRecordDoc[]
  loading?: boolean
}

const COLUMNS: { id: LeaveColumn; title: string }[] = [
  { id: 'sick', title: 'Sick Leave' },
  { id: 'annual', title: 'Annual Leave' },
  { id: 'other', title: 'Other leave' },
]

export function LeavePanel({ year, month, onMonthChange, leave, loading }: Props) {
  const key = monthKey(year, month)
  const lines = useMemo(() => leaveLinesForMonth(leave, key), [leave, key])

  return (
    <section className="leave-panel">
      <MonthNav year={year} month={month} onChange={onMonthChange} jobKind="leave" />
      <p className="board-footnote leave-source">
        Monthly record from the WhatsApp group. Three columns only — Sick Leave, Annual Leave, and Other leave.
      </p>
      <div className="leave-columns">
        {COLUMNS.map((column) => {
          const items = lines.filter((line) => line.column === column.id)
          return (
            <article key={column.id} className="leave-column">
              <h2>
                {column.title}
                <span className="leave-count">{loading ? '…' : items.length}</span>
              </h2>
              {loading && items.length === 0 && <p className="empty-week">Loading…</p>}
              {!loading && items.length === 0 && <p className="empty-week">None this month</p>}
              <ul>
                {items.map((item) => (
                  <li key={item.id}>{item.text}</li>
                ))}
              </ul>
            </article>
          )
        })}
      </div>
    </section>
  )
}
