import type { LeaveRecordDoc } from '../types'

export type LeaveColumn = 'sick' | 'annual' | 'other'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

export function leaveColumn(type: string): LeaveColumn {
  const t = type.trim().toLowerCase()
  if (t === 'sick' || t === 'sl') return 'sick'
  if (t === 'annual' || t === 'al') return 'annual'
  return 'other'
}

export function halfDayLabel(value: LeaveRecordDoc['halfDay']): 'AM' | 'PM' | null {
  if (typeof value !== 'string') return null
  const label = value.trim().toUpperCase()
  if (label === 'AM' || label === 'PM') return label
  return null
}

/** "2–4 Nov" / "4 Nov, PM" — same shape as the monthly WhatsApp summary. */
export function formatLeaveWhen(dates: string[], half: 'AM' | 'PM' | null): string {
  const sorted = [...dates].filter(Boolean).sort()
  if (!sorted.length) return '—'
  const parts = sorted.map((iso) => {
    const [year, month, day] = iso.split('-').map(Number)
    return { year, month, day }
  })
  const sameMonth = parts.every((p) => p.year === parts[0].year && p.month === parts[0].month)
  const contiguous = parts.every((p, i) => {
    if (i === 0) return true
    const prev = Date.UTC(parts[i - 1].year, parts[i - 1].month - 1, parts[i - 1].day)
    const cur = Date.UTC(p.year, p.month - 1, p.day)
    return cur - prev === 86_400_000
  })
  let label: string
  if (sameMonth && contiguous) {
    const mon = MONTHS[parts[0].month - 1] ?? ''
    label =
      parts[0].day === parts[parts.length - 1].day
        ? `${parts[0].day} ${mon}`
        : `${parts[0].day}–${parts[parts.length - 1].day} ${mon}`
  } else if (sameMonth) {
    const mon = MONTHS[parts[0].month - 1] ?? ''
    label = `${parts.map((p) => p.day).join(', ')} ${mon}`
  } else {
    label = sorted.join(', ')
  }
  if (half) label += `, ${half}`
  return label
}

function otherTag(record: LeaveRecordDoc): string | null {
  const note = record.note?.trim()
  if (note && note !== 'null' && note.length <= 12) return note
  const type = record.type.trim()
  if (!['special', 'other', 'leave', 'unpaid'].includes(type.toLowerCase())) return type
  return null
}

export interface LeaveLine {
  id: string
  column: LeaveColumn
  sortKey: string
  text: string
}

/** One line per person + column + dates + half day. Later duplicates drop out. */
export function leaveLinesForMonth(records: LeaveRecordDoc[], monthKey: string): LeaveLine[] {
  const seen = new Set<string>()
  const lines: LeaveLine[] = []
  for (const record of records) {
    const dates = record.dates.filter((d) => d.startsWith(monthKey)).sort()
    if (!dates.length && record.month !== monthKey) continue
    const shown = dates.length ? dates : [...record.dates].sort()
    if (!shown.some((d) => d.startsWith(monthKey)) && record.month !== monthKey) continue
    const column = leaveColumn(record.type)
    const half = halfDayLabel(record.halfDay)
    const key = `${column}|${record.person}|${shown.join(',')}|${half ?? ''}`
    if (seen.has(key)) continue
    seen.add(key)
    const when = formatLeaveWhen(shown, half)
    const tag = column === 'other' ? otherTag(record) : null
    lines.push({
      id: record.id,
      column,
      sortKey: `${shown[0] ?? ''}|${record.person}`,
      text: `${when} — ${record.person}${tag ? ` (${tag})` : ''}`,
    })
  }
  lines.sort((a, b) => a.sortKey.localeCompare(b.sortKey, 'zh-HK') || a.text.localeCompare(b.text, 'zh-HK'))
  return lines
}
