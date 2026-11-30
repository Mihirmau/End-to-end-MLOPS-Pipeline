import type { ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Card, CardHeader } from '@/components/ui/Card'

interface ChartCardProps {
  title: string
  description?: ReactNode
  action?: ReactNode
  icon?: LucideIcon
  children: ReactNode
  className?: string
  bodyClassName?: string
}

export function ChartCard({
  title,
  description,
  action,
  icon,
  children,
  className,
  bodyClassName,
}: ChartCardProps) {
  return (
    <Card className={cn('flex flex-col', className)}>
      <CardHeader title={title} description={description} action={action} icon={icon} />
      <div className={cn('mt-3 flex-1 px-4 pb-4 pt-1', bodyClassName)}>{children}</div>
    </Card>
  )
}

export function ChartLegend({
  items,
  className,
}: {
  items: { label: string; color: string; dashed?: boolean }[]
  className?: string
}) {
  return (
    <ul className={cn('flex flex-wrap items-center gap-x-4 gap-y-1.5', className)}>
      {items.map((item) => (
        <li key={item.label} className="flex items-center gap-1.5 text-[11px] font-medium text-ink-500">
          <span
            className={cn('size-2 rounded-[3px]', item.dashed && 'opacity-70')}
            style={{ backgroundColor: item.color }}
            aria-hidden="true"
          />
          {item.label}
        </li>
      ))}
    </ul>
  )
}

export interface TooltipEntry {
  name?: string | number
  value?: number | string
  color?: string
  dataKey?: string | number
  payload?: Record<string, unknown>
}

export function ChartTooltip({
  active,
  payload,
  label,
  valueFormatter = (value: number) => value.toFixed(3),
  labelFormatter,
}: {
  active?: boolean
  payload?: readonly TooltipEntry[]
  label?: string | number
  valueFormatter?: (value: number) => string
  labelFormatter?: (label: string | number) => string
}) {
  if (!active || !payload?.length) return null
  return (
    <div className="min-w-[150px] rounded-xl border border-line bg-white/98 px-3 py-2 shadow-raised backdrop-blur">
      {label !== undefined ? (
        <p className="mb-1.5 border-b border-line pb-1.5 text-[11px] font-semibold text-ink-800">
          {labelFormatter ? labelFormatter(label) : label}
        </p>
      ) : null}
      <ul className="space-y-1">
        {payload.map((entry, index) => (
          <li
            key={`${entry.dataKey ?? entry.name ?? index}`}
            className="flex items-center justify-between gap-4 text-[11px]"
          >
            <span className="flex items-center gap-1.5 text-ink-500">
              <span
                className="size-1.5 rounded-full"
                style={{ backgroundColor: entry.color ?? '#94a3b8' }}
                aria-hidden="true"
              />
              {entry.name}
            </span>
            <span className="num font-semibold text-ink-900">
              {typeof entry.value === 'number' ? valueFormatter(entry.value) : entry.value}
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}
