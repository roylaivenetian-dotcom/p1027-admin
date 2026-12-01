import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  where,
  type Firestore,
  type Unsubscribe,
} from 'firebase/firestore'
import type {
  CreateLeavePayload,
  FoodOrderDoc,
  LeaveRecordDoc,
  MenuItem,
  MenuPhotoDoc,
  Person,
  UpsertOrderPayload,
} from '../types'
import { buildOrderDoc } from '../lib/pricing'
import { getDb, firebaseConfigured } from '../lib/firebase'
import { getWriteToken } from '../lib/writeToken'
import { dayBeforeIso } from '../lib/menuDates'

/** Collection names — must match shared Bot feed contract. */
export const COLLECTIONS = {
  people: 'people',
  menuItems: 'menuItems',
  menuPhotos: 'menuPhotos',
  orders: 'orders',
  leaveRequests: 'leaveRequests',
  weeklyReports: 'weeklyReports',
  feedJobs: 'feedJobs',
} as const

export async function fetchPeople(db: Firestore): Promise<Person[]> {
  const snap = await getDocs(collection(db, COLLECTIONS.people))
  return snap.docs.map((d) => {
    const data = d.data() as Partial<Person> & { name?: string }
    return {
      id: d.id,
      name: data.name ?? d.id,
      nameEn: data.nameEn,
      active: data.active ?? true,
      sortOrder: data.sortOrder ?? 0,
    }
  })
}

export async function fetchMenu(db: Firestore): Promise<MenuItem[]> {
  const snap = await getDocs(collection(db, COLLECTIONS.menuItems))
  return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<MenuItem, 'id'>) }))
}

function asMenuPhoto(id: string, data: Omit<MenuPhotoDoc, 'id'>): MenuPhotoDoc {
  return {
    id,
    effectiveFrom: data.effectiveFrom,
    effectiveTo: data.effectiveTo ?? null,
    imageDataUrl: data.imageDataUrl ?? null,
    imageUrl: data.imageUrl ?? null,
    contentType: data.contentType ?? null,
    byteLength: data.byteLength ?? null,
    note: data.note ?? null,
    updatedAt: data.updatedAt ?? '',
  }
}

export async function fetchMenuPhotos(db: Firestore): Promise<MenuPhotoDoc[]> {
  try {
    const q = query(collection(db, COLLECTIONS.menuPhotos), orderBy('effectiveFrom', 'desc'))
    const snap = await getDocs(q)
    return snap.docs.map((d) => asMenuPhoto(d.id, d.data() as Omit<MenuPhotoDoc, 'id'>))
  } catch {
    const snap = await getDocs(collection(db, COLLECTIONS.menuPhotos))
    return snap.docs
      .map((d) => asMenuPhoto(d.id, d.data() as Omit<MenuPhotoDoc, 'id'>))
      .sort((a, b) => b.effectiveFrom.localeCompare(a.effectiveFrom))
  }
}

async function resolveWriteToken(db: Firestore): Promise<string> {
  const fromEnv = getWriteToken()
  if (fromEnv) return fromEnv
  for (const name of [COLLECTIONS.menuPhotos, COLLECTIONS.feedJobs] as const) {
    const snap = await getDocs(query(collection(db, name), limit(5)))
    for (const item of snap.docs) {
      const token = item.get('writeToken')
      if (typeof token === 'string' && token.length >= 8) return token
    }
  }
  throw new Error('Missing write token — cannot save menu photos')
}

export type SaveMenuPhotoInput = {
  id?: string
  effectiveFrom: string
  effectiveTo: string | null
  imageDataUrl: string
  note?: string | null
}

export async function saveMenuPhotoDoc(db: Firestore, input: SaveMenuPhotoInput): Promise<MenuPhotoDoc> {
  const writeToken = await resolveWriteToken(db)
  const id = input.id ?? `menu_${input.effectiveFrom}_${Date.now()}`
  const record: MenuPhotoDoc = {
    id,
    effectiveFrom: input.effectiveFrom,
    effectiveTo: input.effectiveTo,
    imageDataUrl: input.imageDataUrl,
    imageUrl: null,
    contentType: 'image/jpeg',
    byteLength: Math.round((input.imageDataUrl.length * 3) / 4),
    note: input.note?.trim() || null,
    updatedAt: new Date().toISOString(),
    writeToken,
  }
  const { id: _id, ...data } = record
  await setDoc(doc(db, COLLECTIONS.menuPhotos, id), data, { merge: true })
  return record
}

export async function deleteMenuPhotoDoc(db: Firestore, id: string): Promise<void> {
  await deleteDoc(doc(db, COLLECTIONS.menuPhotos, id))
}

/**
 * When a new menu starts on `newStart`, end open-ended earlier photos the day
 * before. Those documents stay so earlier days still match the old photo.
 */
export async function closeOpenEndedMenuPhotosBefore(db: Firestore, newStart: string): Promise<number> {
  const until = dayBeforeIso(newStart)
  const photos = await fetchMenuPhotos(db)
  const writeToken = await resolveWriteToken(db)
  let n = 0
  for (const p of photos) {
    if (p.effectiveTo != null) continue
    if (p.effectiveFrom >= newStart) continue
    if (until < p.effectiveFrom) continue
    await setDoc(
      doc(db, COLLECTIONS.menuPhotos, p.id),
      {
        effectiveTo: until,
        updatedAt: new Date().toISOString(),
        writeToken,
      },
      { merge: true },
    )
    n++
  }
  return n
}

export function subscribeFoodOrdersMonth(
  db: Firestore,
  year: number,
  month: number,
  onData: (orders: FoodOrderDoc[]) => void,
  onError?: (err: Error) => void,
): Unsubscribe {
  const start = `${year}-${String(month).padStart(2, '0')}-01`
  const endDay = new Date(Date.UTC(year, month, 0)).getUTCDate()
  const end = `${year}-${String(month).padStart(2, '0')}-${String(endDay).padStart(2, '0')}`
  const q = query(
    collection(db, COLLECTIONS.orders),
    where('date', '>=', start),
    where('date', '<=', end),
    orderBy('date', 'asc'),
  )
  return onSnapshot(
    q,
    (snap) =>
      onData(
        snap.docs.map((d) => {
          const data = d.data() as Omit<FoodOrderDoc, 'id'>
          return { id: d.id, ...data }
        }),
      ),
    (err) => onError?.(err),
  )
}

export async function fetchLeaveForMonth(db: Firestore, month: string): Promise<LeaveRecordDoc[]> {
  const q = query(collection(db, COLLECTIONS.leaveRequests), where('month', '==', month))
  const snap = await getDocs(q)
  return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<LeaveRecordDoc, 'id'>) }))
}

export async function upsertFoodOrderDoc(
  db: Firestore,
  payload: UpsertOrderPayload,
  menu: MenuItem[],
): Promise<FoodOrderDoc> {
  const docData = buildOrderDoc(payload, menu)
  const { id, ...rest } = docData
  await setDoc(doc(db, COLLECTIONS.orders, id), rest, { merge: true })
  return docData
}

export async function createLeaveRecordDoc(db: Firestore, payload: CreateLeavePayload): Promise<LeaveRecordDoc> {
  const id = `${payload.person}_${payload.month}_${payload.dates[0] ?? 'na'}`
  const record: LeaveRecordDoc = {
    id,
    person: payload.person,
    month: payload.month,
    type: payload.type ?? 'leave',
    dates: payload.dates,
    note: payload.note ?? null,
    sourceJid: null,
    sourceMessageId: null,
    updatedAt: new Date().toISOString(),
  }
  const { id: _id, ...data } = record
  await setDoc(doc(db, COLLECTIONS.leaveRequests, id), data, { merge: true })
  return record
}

export function tryGetDb(): Firestore | null {
  if (!firebaseConfigured) return null
  return getDb()
}
