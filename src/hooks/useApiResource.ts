import { useCallback, useEffect, useRef, useState } from 'react'
import { normaliseApiError } from '@/services/api'

export function useApiResource<T>(key: string, fetcher: (signal: AbortSignal) => Promise<T>) {
  const latest = useRef(fetcher)
  latest.current = fetcher
  const [attempt, setAttempt] = useState(0)
  const [snapshot, setSnapshot] = useState<{
    key: string
    attempt: number
    data?: T
    error?: string
  }>()
  useEffect(() => {
    const controller = new AbortController()
    latest
      .current(controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setSnapshot({ key, attempt, data })
      })
      .catch((error) => {
        if (!controller.signal.aborted)
          setSnapshot({ key, attempt, error: normaliseApiError(error).message })
      })
    return () => controller.abort()
  }, [key, attempt])
  const current = snapshot?.key === key && snapshot.attempt === attempt ? snapshot : undefined
  const refresh = useCallback(() => setAttempt((v) => v + 1), [])
  return { data: current?.data, error: current?.error, loading: !current, refresh }
}
