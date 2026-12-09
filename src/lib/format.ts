/** Parse Internet Archive durations: "507.1" (seconds), "08:26", or "1:12:14". */
export function parseIaLength(value: string | undefined): number {
  if (!value) return 0
  const trimmed = value.trim()
  if (!trimmed.includes(':')) {
    const seconds = Number.parseFloat(trimmed)
    return Number.isFinite(seconds) ? seconds : 0
  }
  return trimmed
    .split(':')
    .reduce((total, part) => total * 60 + (Number.parseFloat(part) || 0), 0)
}

/** Format seconds as "8:26" or "1:12:14" (hours only when needed). */
export function formatDuration(totalSeconds: number): string {
  if (!Number.isFinite(totalSeconds) || totalSeconds <= 0) return '0:00'
  const rounded = Math.round(totalSeconds)
  const hours = Math.floor(rounded / 3600)
  const minutes = Math.floor((rounded % 3600) / 60)
  const seconds = rounded % 60
  const mm = hours > 0 ? String(minutes).padStart(2, '0') : String(minutes)
  const ss = String(seconds).padStart(2, '0')
  return hours > 0 ? `${hours}:${mm}:${ss}` : `${mm}:${ss}`
}

/** Format a long duration compactly, e.g. "2h 58m". */
export function formatDurationLong(totalSeconds: number): string {
  if (!Number.isFinite(totalSeconds) || totalSeconds <= 0) return '0 mins'
  const hours = Math.floor(totalSeconds / 3600)
  const minutes = Math.round((totalSeconds % 3600) / 60)
  if (hours === 0) return `${minutes} mins`
  return minutes > 0 ? `${hours}h ${minutes}m` : `${hours}h`
}

export function formatCount(value: number | undefined): string {
  if (!value) return '0'
  if (value >= 1_000_000) return `${trimZero(value / 1_000_000)}M`
  if (value >= 1_000) return `${trimZero(value / 1_000)}K`
  return String(value)
}

function trimZero(value: number): string {
  const fixed = value.toFixed(1)
  return fixed.endsWith('.0') ? fixed.slice(0, -2) : fixed
}
