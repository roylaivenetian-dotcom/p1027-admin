import { collection, doc, getDocs, limit, query, setDoc, where } from 'firebase/firestore'
import { getDb } from './firebase'

export type FeedJobKind = 'food' | 'leave'

export interface ManualUpdateResult {
  ok: boolean
  id?: string
  status?: string
  alreadyQueued?: boolean
  error?: string
}

const FOOD_GROUP_JID = '85297868213-1620171799@g.us'

/**
 * Queue a `feedJobs` doc. Live rules already let MonthNav create one when it
 * copies `writeToken` from an existing job. The WhatsApp feed bot completes it.
 * The token is never hardcoded and never logged.
 */
export async function requestManualUpdate(kind: FeedJobKind, month: string): Promise<ManualUpdateResult> {
  if (kind !== 'food' && kind !== 'leave') return { ok: false, error: 'Unknown update kind' }
  if (!/^\d{4}-\d{2}$/.test(month)) return { ok: false, error: 'Month must be YYYY-MM' }

  const db = getDb()
  if (!db) return { ok: false, error: 'Firestore is not configured' }

  const pendingSnap = await getDocs(
    query(collection(db, 'feedJobs'), where('status', '==', 'pending'), limit(50)),
  )
  const existing = pendingSnap.docs.find((item) => item.get('kind') === kind && item.get('month') === month)
  if (existing) {
    return { ok: true, id: existing.id, status: 'pending', alreadyQueued: true }
  }

  const sampleSnap = await getDocs(query(collection(db, 'feedJobs'), limit(1)))
  const writeToken = sampleSnap.docs[0]?.get('writeToken')
  if (typeof writeToken !== 'string' || writeToken.length === 0) {
    return { ok: false, error: 'Feed bot is not ready for a manual update' }
  }

  const suffix = Math.random().toString(36).slice(2, 10)
  const id = `feed_${kind}_${month.replace('-', '')}_${suffix}`
  await setDoc(doc(db, 'feedJobs', id), {
    kind,
    month,
    status: 'pending',
    source: 'month-nav',
    notifyJid: FOOD_GROUP_JID,
    writeToken,
    detail: null,
    error: null,
    updatedAt: new Date().toISOString(),
  })
  return { ok: true, id, status: 'pending', alreadyQueued: false }
}
