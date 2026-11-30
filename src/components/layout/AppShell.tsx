import { useEffect, useState } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import { ShieldCheck } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Sidebar } from './Sidebar'
import { Topbar } from './Topbar'

function AppFooter() {
  return (
    <footer className="mt-10 flex flex-col gap-2 border-t border-line pt-5 text-[10.5px] text-ink-400 sm:flex-row sm:items-center sm:justify-between">
      <p className="flex items-center gap-1.5">
        <ShieldCheck size={12} className="text-ink-300" aria-hidden="true" />
        FairLend · explainable credit-risk console
      </p>
      <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span>Academic credit-risk assessment</span>
      </p>
    </footer>
  )
}

export function AppShell() {
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const location = useLocation()

  useEffect(() => {
    setSidebarOpen(false)
  }, [location.pathname])

  useEffect(() => {
    if (!sidebarOpen) return
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setSidebarOpen(false)
    }
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.body.style.overflow = previous
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [sidebarOpen])

  return (
    <div className="min-h-screen bg-canvas">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:rounded-lg focus:bg-ink-900 focus:px-4 focus:py-2 focus:text-[12px] focus:font-semibold focus:text-white"
      >
        Skip to content
      </a>

      <div className="fixed inset-y-0 left-0 z-40 hidden w-[268px] lg:block">
        <Sidebar />
      </div>

      {sidebarOpen ? (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="absolute inset-0 bg-ink-950/50 backdrop-blur-[2px]"
            onClick={() => setSidebarOpen(false)}
            aria-hidden="true"
          />
          <div className="relative h-full w-[280px] max-w-[86vw] shadow-pop">
            <Sidebar onNavigate={() => setSidebarOpen(false)} onClose={() => setSidebarOpen(false)} />
          </div>
        </div>
      ) : null}

      <div className={cn('flex min-h-screen flex-col lg:pl-[268px]')}>
        <Topbar onOpenSidebar={() => setSidebarOpen(true)} />
        <main
          id="main-content"
          tabIndex={-1}
          className="mx-auto w-full max-w-[1480px] flex-1 px-4 pb-8 pt-5 outline-none sm:px-6 lg:px-8 lg:pt-7"
        >
          <Outlet />
          <AppFooter />
        </main>
      </div>
    </div>
  )
}
