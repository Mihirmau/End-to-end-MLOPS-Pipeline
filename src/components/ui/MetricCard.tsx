import type { ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'

type MetricTone = 'brand' | 'navy' | 'amber' | 'rose' | 'blue'

const ICON_TONES: Record<MetricTone, string> = {
  brand: 'bg-brand-50 text-brand-700',
  navy: 'bg-ink-50 text-ink-600',
  amber: 'bg-amber-soft text-[#a16207]',
  rose: 'bg-danger-soft text-[#be123c]',
  blue: 'bg-[#eff4ff] text-[#1d4ed8]',
}

interface MetricCardProps {
  label: string
  value: ReactNode
  hint?: ReactNode
  icon?: LucideIcon
  tone?: MetricTone
  badge?: ReactNode
  footer?: ReactNode
  className?: string
}

export function MetricCard({
  label,
  value,
  hint,
  icon: Icon,
  tone = 'brand',
  badge,
  footer,
  className,
}: MetricCardProps) {
  return (
    <div
      className={cn(
        'flex flex-col rounded-[16px] border border-line bg-white p-4 shadow-card transition-shadow duration-200 hover:shadow-raised',
        className,
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <p className="text-[11px] font-semibold uppercase tracking-[0.07em] text-ink-400">{label}</p>
        {Icon ? (
          <span
            className={cn('flex size-7 shrink-0 items-center justify-center rounded-lg', ICON_TONES[tone])}
          >
            <Icon size={14} aria-hidden="true" />
          </span>
        ) : badge}
      </div>
      <div className="mt-2 flex flex-wrap items-baseline gap-x-2 gap-y-1">
        <p className="num text-[27px] font-semibold leading-8 tracking-[-0.02em] text-ink-950">
          {value}
        </p>
        {badge && Icon ? badge : null}
      </div>
      {hint ? <p className="mt-1.5 text-[11.5px] leading-4 text-ink-400">{hint}</p> : null}
      {footer ? (
        <div className="mt-auto border-t border-line/80 pt-2.5 text-[11px] leading-4 text-ink-400">
          {footer}
        </div>
      ) : null}
    </div>
  )
}
