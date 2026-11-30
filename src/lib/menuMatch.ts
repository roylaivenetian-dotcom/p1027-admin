/** Hardened set-lunch dish matching — do not fuzzy-match 米粉/麵/河 to 飯. */

export const OFF_MENU_REMARK = '唔喺午餐餐單'

export function normalizeDishName(name: string): string {
  return String(name ?? '')
    .replace(/[\u2060\u200b⁠]+/g, '')
    .replace(/\s*\+\s*/g, ' ')
    .replace(/\s+/g, '')
    .trim()
}

/** Eligible 飯 / 炒飯 forms for weekday photo-column matching. */
export function isSetLunchRiceForm(dish: string): boolean {
  const d = normalizeDishName(dish)
  if (!d) return false
  if (/炒飯/.test(d)) return true
  if (/飯/.test(d)) return true
  return false
}

/**
 * Noodle and non–set-lunch forms that must be off-menu (never priced at $50).
 * Includes abbreviated 乾炒牛米 / 干炒豬扒米 (米 without 飯).
 */
export function isExplicitOffMenuForm(dish: string): boolean {
  const raw = String(dish ?? '').trim()
  const d = normalizeDishName(dish)
  if (!d) return false

  if (/星洲炒米|炒米(?!飯)/.test(d)) return true
  if (/米粉|米線|牛腩麵|牛腩河|雲吞/.test(d)) return true
  if (/干?炒牛河|干?炒牛米|乾炒牛米|乾炒肉片米|干炒豬扒米|干炒牛肉米粉/.test(d)) return true
  if (/豬扒.*米線|酸辣豬扒米線|豬扒雞翼米線|菜遠肉片河/.test(d)) return true
  if (/^\d+干?炒/.test(d) && /米/.test(d) && !/飯/.test(d)) return true
  if (/干?炒.*米/.test(d) && !/米粉/.test(d) && !/飯/.test(d)) return true
  if (/[河米線]/.test(raw.replace(/\s+/g, '')) && /干?炒/.test(d) && !/飯/.test(d)) return true

  return false
}

export function classifyOffMenu(dish: string): { onMenu: false; amount: 0; remark: string } | null {
  if (isExplicitOffMenuForm(dish)) {
    return { onMenu: false, amount: 0, remark: OFF_MENU_REMARK }
  }
  if (!isSetLunchRiceForm(dish)) {
    return { onMenu: false, amount: 0, remark: OFF_MENU_REMARK }
  }
  return null
}