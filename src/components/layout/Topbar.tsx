import { Link, useLocation } from 'react-router-dom'
import { Cpu, Menu, RefreshCw } from 'lucide-react'
import { findNavItem } from '@/config/nav'
import { API_CONFIG } from '@/config/env'
import { cn } from '@/lib/utils'
import { useApp } from '@/context/AppContext'

import { BrandMark } from '@/components/brand/BrandMark'
import { ProfileMenu } from './ProfileMenu'

export function Topbar({ onOpenSidebar }: { onOpenSidebar: () => void }) {
  const location = useLocation()
  const current = findNavItem(location.pathname)
  const { health, active } = useApp()
  const state = health.loading ? 'checking' : health.data?.status === 'healthy' ? 'online' : 'offline'
  const modelName = String(active.data?.registered_model ?? 'Serving model')
  const version = health.data?.model_version
  const refreshHealth = () => { health.refresh(); active.refresh() }

  const statusLabel =
    state === 'online'
      ? 'API connected'
      : state === 'checking'
        ? 'Checking API'
        : 'Health unavailable'
  const statusTone =
    state === 'online'
      ? 'border-brand-100 bg-brand-50 text-brand-800 hover:bg-brand-100/70'
      : state === 'checking'
        ? 'border-line bg-ink-50 text-ink-500'
        : 'border-[#f2ddb4] bg-amber-soft text-[#7a4f0b] hover:bg-[#fdf0d8]'

  return (
    <header className="sticky top-0 z-30 border-b border-line bg-white/85 backdrop-blur-md">
      <div className="flex h-16 items-center gap-2 px-3 sm:gap-3 sm:px-4 lg:px-6">
        <button
          type="button"
          onClick={onOpenSidebar}
          aria-label="Open navigation"
          className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-line text-ink-500 transition-colors hover:bg-ink-50 hover:text-ink-900 lg:hidden"
        >
          <Menu size={17} aria-hidden="true" />
        </button>

        <Link to="/" className="flex shrink-0 items-center gap-2">
          <BrandMark size={26} />
          <span className="hidden text-[14px] font-semibold tracking-[-0.01em] text-ink-950 sm:block">
            FairLend
          </span>
        </Link>

        <span className="mx-0.5 hidden h-6 w-px bg-line sm:block" aria-hidden="true" />

        <div className="min-w-0 flex-1">
          <p className="hidden text-[9px] font-semibold uppercase tracking-[0.12em] text-ink-400 lg:block">
            Credit risk console
          </p>
          <h2 className="truncate text-[13.5px] font-semibold leading-tight text-ink-900 lg:mt-0.5">
            {current?.title ?? 'Not found'}
          </h2>
        </div>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={() => void refreshHealth()}
            title={`${statusLabel} — ${API_CONFIG.baseUrl}`}
            className={cn(
              'flex h-8 items-center gap-1.5 rounded-full border px-2 text-[10.5px] font-semibold transition-colors sm:px-2.5',
              statusTone,
            )}
          >
            <span className="relative flex size-1.5">
              <span
                className={cn(
                  'absolute inline-flex h-full w-full rounded-full opacity-60',
                  state === 'online' ? 'bg-brand-500 animate-ping' : 'hidden',
                )}
              />
              <span
                className={cn(
                  'relative inline-flex size-1.5 rounded-full',
                  state === 'online'
                    ? 'bg-brand-500'
                    : state === 'checking'
                      ? 'bg-ink-300'
                      : 'bg-[#d68a12]',
                )}
              />
            </span>
            <span className="hidden md:inline">{statusLabel}</span>
            <span className="md:hidden">
              {state === 'online' ? 'Live' : state === 'checking' ? '…' : 'Unavailable'}
            </span>
            <RefreshCw
              size={10}
              className={cn('ml-0.5 hidden opacity-60 sm:block', state === 'checking' && 'animate-spin')}
              aria-hidden="true"
            />
          </button>

          <Link
            to="/models"
            title={`${modelName} v${version} — serving model`}
            className="flex h-8 items-center gap-1.5 rounded-full border border-line bg-white px-2 text-[10.5px] font-semibold text-ink-700 transition-colors hover:border-ink-200 hover:bg-ink-50 sm:px-2.5"
          >
            <Cpu size={12} className="text-ink-400" aria-hidden="true" />
            <span className="hidden max-w-[110px] truncate lg:inline">{modelName}</span>
            <span className="num font-mono text-[10px] font-medium text-ink-500">{version != null ? 'v' + String(version) : '—'}</span>
          </Link>

          <span className="mx-0.5 hidden h-6 w-px bg-line sm:block" aria-hidden="true" />
          <ProfileMenu />
        </div>
      </div>
    </header>
  )
}
