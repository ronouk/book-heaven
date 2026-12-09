import { useEffect } from 'react'
import { mergeGuestData, useAuth } from '../lib/auth'
import { getGoals, setGoals } from '../lib/stats'

const mergedKey = (userId: string) => `book-heaven:merged:${userId}`

/** On sign-in, merges this device's guest data into the account once per browser session. */
export default function AuthSync() {
  const { user, loading } = useAuth()

  useEffect(() => {
    if (loading || !user) return
    let cancelled = false
    const key = mergedKey(user.id)
    try {
      if (sessionStorage.getItem(key)) return
    } catch {
      // Session storage unavailable; merge anyway (server merge is idempotent).
    }
    void mergeGuestData().then((ok) => {
      if (!ok || cancelled) return
      try {
        sessionStorage.setItem(key, '1')
      } catch {
        // Non-fatal: worst case the idempotent merge runs again next load.
      }
      const local = getGoals()
      if (local.dailyMinutes !== user.preferences.dailyMinutes || local.yearlyBooks !== user.preferences.yearlyBooks) {
        setGoals(user.preferences)
      }
    })
    return () => {
      cancelled = true
    }
  }, [loading, user])

  return null
}
