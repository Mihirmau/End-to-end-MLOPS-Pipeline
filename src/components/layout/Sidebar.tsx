import { Link, NavLink } from 'react-router-dom'
import { CheckCircle2, X } from 'lucide-react'
import { NAV_GROUPS } from '@/config/nav'

import { cn } from '@/lib/utils'
import { useApp } from '@/context/AppContext'
import { BrandMark } from '@/components/brand/BrandMark'

interface SidebarProps {
  onNavigate?: () => void
  onClose?: () => void
}

export function Sidebar({ onNavigate, onClose }: SidebarProps) {
  const { active } = useApp()

  return (
    <aside className="flex h-full w-full flex-col border-r border-white/5 bg-ink-950 text-ink-200">
      <div className="relative overflow-hidden">
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            backgroundImage:
              'radial-gradient(120% 90% at 0% 0%, rgba(18,177,139,0.20), transparent 62%)',
          }}
          aria-hidden="true"
        />
        <div className="relative flex h-16 items-center justify-between px-5">
          <Link to="/" onClick={onNavigate} className="flex items-center gap-2.5">
            <BrandMark size={30} />
            <span className="leading-none">
              <span className="block text-[15px] font-semibold tracking-[-0.01em] text-white">
                FairLend
              </span>
              <span className="mt-1 block text-[9.5px] font-medium uppercase tracking-[0.14em] text-ink-400">
                Credit risk console
              </span>
            </span>
          </Link>
          {onClose ? (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close navigation"
              className="flex size-8 items-center justify-center rounded-lg text-ink-300 hover:bg-white/10 hover:text-white lg:hidden"
            >
              <X size={17} aria-hidden="true" />
            </button>
          ) : null}
        </div>

        <div className="relative mx-4 mb-1 rounded-xl border border-white/10 bg-white/[0.035] px-3 py-2.5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11.5px] font-semibold text-white">Risk analytics</p>
            <span className="rounded-full border border-[#f2c56b]/25 bg-[#f2c56b]/10 px-1.5 py-px text-[9px] font-semibold uppercase tracking-[0.06em] text-[#f4d79b]">
              Academic
            </span>
          </div>
          <p className="mt-0.5 text-[10px] leading-4 text-ink-400">
            Model governance workspace
          </p>
        </div>
      </div>

      <nav
        aria-label="Primary navigation"
        className="scroll-slim mt-2 flex-1 overflow-y-auto px-3 pb-4"
      >
        {NAV_GROUPS.map((group) => (
          <div key={group.label} className="mt-4 first:mt-2">
            <p className="px-3 pb-1.5 text-[9.5px] font-semibold uppercase tracking-[0.13em] text-ink-500">
              {group.label}
            </p>
            <ul className="space-y-0.5">
              {group.items.map((item) => (
                <li key={item.to}>
                  <NavLink
                    to={item.to}
                    end={item.to === '/'}
                    onClick={onNavigate}
                    className={({ isActive }) =>
                      cn(
                        'group relative flex items-center gap-2.5 rounded-lg px-3 py-2 text-[12.5px] font-medium transition-colors duration-150',
                        isActive
                          ? 'bg-white/[0.075] text-white'
                          : 'text-ink-300 hover:bg-white/[0.045] hover:text-white',
                      )
                    }
                  >
                    {({ isActive }) => (
                      <>
                        <span
                          className={cn(
                            'absolute left-0 top-1/2 h-4 w-[2.5px] -translate-y-1/2 rounded-full bg-brand-400 transition-opacity',
                            isActive ? 'opacity-100' : 'opacity-0',
                          )}
                          aria-hidden="true"
                        />
                        <item.icon
                          size={15.5}
                          className={cn(
                            'shrink-0 transition-colors',
                            isActive ? 'text-brand-300' : 'text-ink-400 group-hover:text-ink-200',
                          )}
                          aria-hidden="true"
                        />
                        <span className="truncate">{item.label}</span>
                      </>
                    )}
                  </NavLink>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>

      <div className="mt-auto border-t border-white/10 px-3 py-3">
        <Link
          to="/models"
          onClick={onNavigate}
          className="block rounded-xl border border-white/10 bg-white/[0.035] px-3 py-2.5 transition-colors hover:border-white/20 hover:bg-white/[0.055]"
        >
          <div className="flex items-center justify-between gap-2">
            <p className="text-[9.5px] font-semibold uppercase tracking-[0.09em] text-ink-400">
              Registry candidate
            </p>
            <CheckCircle2 size={12} className="text-brand-400/80" aria-hidden="true" />
          </div>
          <div className="mt-1 flex items-center justify-between gap-2">
            <p className="truncate text-[12.5px] font-semibold text-white">{String(active.data?.registered_model ?? 'Registry')}</p>
            <span className="num shrink-0 rounded-md bg-white/10 px-1.5 py-0.5 font-mono text-[10px] text-ink-200">
              {active.data?.candidate_version != null ? 'v' + String(active.data.candidate_version) : '—'}
            </span>
          </div>
          <p className="mt-1 text-[10px] text-ink-400">
            {active.loading ? 'Loading registry…' : active.error ? 'Registry unavailable' : 'Production approval: ' + String(active.data?.production_approved ?? '—')}
          </p>
        </Link>
      </div>
    </aside>
  )
}
