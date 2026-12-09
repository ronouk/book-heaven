export const IDENTIFIER_RE = /^[A-Za-z0-9_-]{1,128}$/
export const DATE_KEY_RE = /^\d{4}-\d{2}-\d{2}$/
export const SHELF_STATUSES = ['WANT_TO_READ', 'CURRENTLY_READING', 'FINISHED_READING']

export function isValidIdentifier(value) {
  return typeof value === 'string' && IDENTIFIER_RE.test(value)
}

export function toCappedInt(value, min, max, fallback) {
  const num = typeof value === 'number' ? value : Number(value)
  if (!Number.isFinite(num)) return fallback
  return Math.min(max, Math.max(min, Math.round(num)))
}

export function toNonNegativeNumber(value, fallback = 0) {
  const num = typeof value === 'number' ? value : Number(value)
  return Number.isFinite(num) && num >= 0 ? num : fallback
}

export function toStringArray(value) {
  if (!Array.isArray(value)) return []
  return value.filter((v) => typeof v === 'string' && v.trim()).slice(0, 20)
}

export function safeJsonParse(value, fallback) {
  try {
    const parsed = JSON.parse(value)
    return parsed ?? fallback
  } catch {
    return fallback
  }
}
