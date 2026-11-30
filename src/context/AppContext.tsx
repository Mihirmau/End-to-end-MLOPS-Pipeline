import { createContext, useContext, type ReactNode } from 'react'
import { getReport, paths } from '@/services/api'
import { useApiResource } from '@/hooks/useApiResource'
import type { Report } from '@/services/contracts'

type Feed = ReturnType<typeof useApiResource<Report>>
const AppContext = createContext<{ health: Feed; active: Feed } | null>(null)

export function AppProvider({ children }: { children: ReactNode }) {
  const health = useApiResource(paths.health, (signal) => getReport(paths.health, signal))
  const active = useApiResource(paths.active, (signal) => getReport(paths.active, signal))
  return <AppContext.Provider value={{ health, active }}>{children}</AppContext.Provider>
}

export function useApp() {
  const value = useContext(AppContext)
  if (!value) throw new Error('Missing AppProvider.')
  return value
}
