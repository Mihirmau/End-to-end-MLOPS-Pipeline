import type { ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'
import { AlertTriangle, Inbox, Loader2, RotateCcw } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from './Button'

export function LoadingState({
  label = 'Loading…',
  className,
}: {
  label?: string
  className?: string
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={cn('flex flex-col items-center justify-center gap-3 py-16 text-center', className)}
    >
      <span className="flex size-10 items-center justify-center rounded-full border border-line bg-white shadow-sm">
        <Loader2 size={18} className="animate-spin text-brand-600" aria-hidden="true" />
      </span>
      <p className="text-[13px] font-medium text-ink-500">{label}</p>
    </div>
  )
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('animate-pulse rounded-lg bg-ink-100/80', className)} />
}

export function EmptyState({
  icon: Icon = Inbox,
  title,
  description,
  action,
  className,
}: {
  icon?: LucideIcon
  title: string
  description?: ReactNode
  action?: ReactNode
  className?: string
}) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center rounded-xl border border-dashed border-line-strong bg-ink-50/40 px-6 py-12 text-center',
        className,
      )}
    >
      <span className="flex size-11 items-center justify-center rounded-full border border-line bg-white text-ink-400 shadow-sm">
        <Icon size={19} aria-hidden="true" />
      </span>
      <p className="mt-3 text-[13.5px] font-semibold text-ink-800">{title}</p>
      {description ? (
        <p className="mt-1 max-w-sm text-[12px] leading-5 text-ink-400">{description}</p>
      ) : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  )
}

export function ErrorState({
  title = 'Could not load this view',
  description,
  onRetry,
  className,
}: {
  title?: string
  description?: ReactNode
  onRetry?: () => void
  className?: string
}) {
  return (
    <div
      role="alert"
      className={cn(
        'flex flex-col items-center justify-center rounded-xl border border-[#f6d7de] bg-danger-soft/60 px-6 py-10 text-center',
        className,
      )}
    >
      <span className="flex size-10 items-center justify-center rounded-full border border-[#f4c9d3] bg-white text-[#be123c]">
        <AlertTriangle size={18} aria-hidden="true" />
      </span>
      <p className="mt-3 text-[13.5px] font-semibold text-ink-900">{title}</p>
      {description ? (
        <p className="mt-1 max-w-md text-[12px] leading-5 text-ink-500">{description}</p>
      ) : null}
      {onRetry ? (
        <Button variant="secondary" size="sm" icon={RotateCcw} className="mt-4" onClick={onRetry}>
          Try again
        </Button>
      ) : null}
    </div>
  )
}
