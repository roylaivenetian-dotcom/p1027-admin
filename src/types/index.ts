/** Domain types aligned with whatsapp-food-feed Bot feed (see docs/food-leave-app.md). */

export type MenuCategory = 'meal' | 'soup' | 'drink' | 'other'

export interface Person {
  id: string
  /** Canonical display name used in orders.person */
  name: string
  nameEn?: string
  active: boolean
  sortOrder: number
}

export interface MenuItem {
  id: string
  nameZh: string
  nameEn?: string
  category: MenuCategory
  priceHkd: number
  aliases?: string[]
  active: boolean
}

/**
 * Firestore `menuPhotos/{id}` — dated menu photos. No OCR fields.
 * Grok bot picks the photo whose [effectiveFrom, effectiveTo] covers the order date,
 * then matches the WhatsApp line to that photo's weekday column (Mon–Sat).
 */
export interface MenuPhotoDoc {
  id: string
  /** Inclusive start date YYYY-MM-DD (HKT) */
  effectiveFrom: string
  /** Inclusive end date YYYY-MM-DD, or null = open-ended */
  effectiveTo: string | null
  imageDataUrl: string | null
  imageUrl: string | null
  contentType: string | null
  byteLength: number | null
  note: string | null
  updatedAt: string
  writeToken?: string
}

/**
 * Firestore `orders/{orderId}` — written by whatsapp-food-feed.
 */
export interface FoodOrderDoc {
  id: string
  person: string
  date: string
  dish: string
  soup: boolean
  drink: string | null
  extras: string[]
  onMenu: boolean
  /** 50, 55, or 0 if off-menu */
  amount: number
  remark: string | null
  sourceJid: string | null
  sourceMessageId: string | null
  updatedAt: string
}

/**
 * Firestore `leaveRequests/{recordId}`
 */
export interface LeaveRecordDoc {
  id: string
  person: string
  /** YYYY-MM */
  month: string
  /** sick / annual, or anything else (CL, BL, special) shown as Other */
  type: string
  dates: string[]
  /** AM or PM when the WhatsApp note was a half day */
  halfDay?: string | boolean | null
  note: string | null
  sourceJid: string | null
  sourceMessageId: string | null
  updatedAt: string
}

export interface WeeklyReportDoc {
  id: string
  weekId: string
  weekStart: string
  weekEnd: string
  timezone: string
  personTotals: { person: string; total: number; orderCount: number; pricedCount: number }[]
  grandTotal: number
  orders: FoodOrderDoc[]
  generatedAt: string
  updatedAt: string
  note?: string
}

/** UI helpers derived from FoodOrderDoc */
export type OrderLineStatus = 'priced' | 'unpriced' | 'provisional'

export interface FoodOrderView {
  id: string
  personName: string
  date: string
  dish: string
  soup: boolean
  drink: string | null
  extras: string[]
  onMenu: boolean
  amount: number
  remark: string | null
  status: OrderLineStatus
}

export type LeaveType = 'annual' | 'sick' | 'unpaid' | 'leave' | 'other'

export interface LeaveView {
  id: string
  personName: string
  month: string
  type: string
  dates: string[]
  note: string | null
  status: 'submitted' | 'cancelled'
}

export interface CreateLeavePayload {
  person: string
  month: string
  type?: string
  dates: string[]
  note?: string
}

export interface UpsertOrderPayload {
  person: string
  date: string
  dish: string
  soup?: boolean
  drink?: string | null
  extras?: string[]
  onMenu?: boolean
  amount?: number
  remark?: string | null
  sourceJid?: string | null
  sourceMessageId?: string | null
}
