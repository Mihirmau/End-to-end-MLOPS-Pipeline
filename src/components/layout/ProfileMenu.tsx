import { useEffect, useRef, useState } from 'react'
import { ChevronDown, Info, ShieldCheck } from 'lucide-react'
import { cn } from '@/lib/utils'

export function ProfileMenu() {
  const [open, setOpen] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const handlePointerDown = (event: MouseEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) setOpen(false)
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [open])

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-haspopup="menu"
        aria-expanded={open}
        className="flex items-center gap-2 rounded-xl py-1 pl-1 pr-1 transition-colors hover:bg-ink-50 sm:pr-2"
      >
        <span className="flex size-8 items-center justify-center rounded-full border border-brand-200 bg-brand-50 text-[11px] font-bold text-brand-800">
          CA
        </span>
        <span className="hidden text-left xl:block">
          <span className="block text-[12px] font-semibold leading-4 text-ink-900">
            Credit Analyst
          </span>
          <span className="block text-[10px] leading-3.5 text-ink-400">Risk analytics</span>
        </span>
        <ChevronDown
          size={13}
          className={cn('hidden text-ink-400 transition-transform sm:block', open && 'rotate-180')}
          aria-hidden="true"
        />
      </button>

      {open ? (
        <div
          role="menu"
          className="fade-up absolute right-0 top-full z-40 mt-2 w-72 rounded-2xl border border-line bg-white p-3.5 shadow-pop"
        >
          <div className="flex items-center gap-2.5">
            <span className="flex size-9 items-center justify-center rounded-full border border-brand-200 bg-brand-50 text-[12px] font-bold text-brand-800">
              CA
            </span>
            <div className="min-w-0">
              <p className="text-[12.5px] font-semibold text-ink-900">Credit Analyst</p>
              <p className="truncate text-[11px] text-ink-400">analyst@fairlend.local</p>
            </div>
          </div>

          <div className="mt-3 flex items-start gap-2 rounded-lg border border-[#f2ddb4] bg-amber-soft/70 px-2.5 py-2 text-[10.5px] leading-4 text-[#6d4a10]">
            <Info size={12} className="mt-0.5 shrink-0" aria-hidden="true" />
            <span>
              Profile placeholder. Authentication and role-based access are outside this frontend
              phase.
            </span>
          </div>

          <div className="mt-2 space-y-0.5">
            <div className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-[11.5px] text-ink-500">
              <ShieldCheck size={14} className="text-ink-400" aria-hidden="true" />
              Role · analyst (placeholder)
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}
