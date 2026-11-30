import type { ReactNode } from 'react'
import { AlertTriangle, CheckCircle2, Loader2, RotateCcw } from 'lucide-react'
import { cn, formatDateTime } from '@/lib/utils'
import { Badge } from './Badge'
import type { ResourceStatus } from '@/types'

export function DataSourceBadge({
  status,
  className,
}: {
  status: ResourceStatus
  className?: string
}) {
  if (status === 'live') {
    return (
      <Badge tone="success" dot className={className}>
        Live API data
      </Badge>
    )
  }
  if (status === 'loading') {
    return (
      <Badge tone="info" className={cn('gap-1', className)}>
        <Loader2 size={10} className="animate-spin" aria-hidden="true" />
        Loading API
      </Badge>
    )
  }
  return (
    <Badge tone="warning" dot className={className}>
      Demo fallback
    </Badge>
  )
}

interface DataSourceStatusProps {
  status: ResourceStatus
  endpoint: string
  error?: string | null
  updatedAt?: string | null
  onRetry?: () => void
  children?: ReactNode
  className?: string
  /** Overrides the default "showing demo data" failure heading. */
  fallbackTitle?: string
  /** Overrides the default "Live API data" success label. */
  liveLabel?: string
}

/**
 * One-line provenance strip shown under page headers. Loading and failure are
 * explicit; failure always states that the visible values are demo data.
 */
export function DataSourceStatus({
  status,
  endpoint,
  error,
  updatedAt,
  onRetry,
  children,
  className,
  fallbackTitle = 'Live request failed · showing demo data',
  liveLabel = 'Live API data',
}: DataSourceStatusProps) {
  if (status === 'loading') {
    return (
      <div
        role="status"
        aria-live="polite"
        className={cn(
          'flex flex-wrap items-center gap-x-2 gap-y-1 rounded-xl border border-line bg-white px-3.5 py-2 text-[11px] text-ink-500',
          className,
        )}
      >
        <Loader2 size={13} className="animate-spin text-ink-400" aria-hidden="true" />
        <span className="font-medium">Loading live data from</span>
        <code className="font-mono text-[10px] text-ink-600">{endpoint}</code>
        <span className="text-ink-400">· demo values are shown until the response arrives</span>
      </div>
    )
  }

  if (status === 'live') {
    return (
      <div
        role="status"
        className={cn(
          'flex flex-wrap items-center gap-x-2 gap-y-1 rounded-xl border border-brand-100 bg-brand-50/70 px-3.5 py-2 text-[11px] text-brand-800',
          className,
        )}
      >
        <CheckCircle2 size={13} className="shrink-0" aria-hidden="true" />
        <span className="font-semibold">{liveLabel}</span>
        <code className="font-mono text-[10px] text-brand-700/90">{endpoint}</code>
        {updatedAt ? (
          <span className="text-[10.5px] text-brand-700/70">· updated {formatDateTime(updatedAt)}</span>
        ) : null}
        {onRetry ? (
          <button
            type="button"
            onClick={onRetry}
            className="ml-auto inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-semibold text-brand-800 transition-colors hover:bg-brand-100/70"
          >
            <RotateCcw size={10} aria-hidden="true" />
            Refresh
          </button>
        ) : null}
        {children}
      </div>
    )
  }

  return (
    <div
      role="alert"
      className={cn(
        'flex flex-col gap-2 rounded-xl border border-[#f2ddb4] bg-amber-soft/70 px-3.5 py-2.5 text-[11px] text-[#6d4a10] sm:flex-row sm:items-start',
        className,
      )}
    >
      <AlertTriangle size={13} className="mt-0.5 shrink-0 text-[#a16207]" aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <p className="font-semibold text-[#5c3d0a]">{fallbackTitle}</p>
        <p className="mt-0.5 leading-4 text-[#6d4a10]/90">
          <code className="font-mono text-[10px]">{endpoint}</code>
          {error ? <span> — {error}</span> : null}
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        {children}
        {onRetry ? (
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex items-center gap-1 rounded-lg border border-[#e8cd9a] bg-white/70 px-2 py-1 text-[10.5px] font-semibold text-[#6d4a10] transition-colors hover:bg-white"
          >
            <RotateCcw size={10} aria-hidden="true" />
            Retry
          </button>
        ) : null}
      </div>
    </div>
  )
}
