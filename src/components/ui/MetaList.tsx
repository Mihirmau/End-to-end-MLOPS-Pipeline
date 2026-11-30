import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

export interface MetaItem {
  label: string
  value: ReactNode
  mono?: boolean
}

export function MetaList({
  items,
  columns = 1,
  className,
}: {
  items: MetaItem[]
  columns?: 1 | 2 | 3
  className?: string
}) {
  return (
    <dl
      className={cn(
        'grid gap-x-6 gap-y-4',
        columns === 2 ? 'grid-cols-1 sm:grid-cols-2' : columns === 3 ? 'sm:grid-cols-3' : '',
        className,
      )}
    >
      {items.map((item) => (
        <div key={item.label} className="min-w-0">
          <dt className="text-[10.5px] font-semibold uppercase tracking-[0.06em] text-ink-400">
            {item.label}
          </dt>
          <dd
            className={cn(
              'mt-0.5 text-[12.5px] font-medium leading-5 text-ink-800',
              item.mono && 'font-mono text-[11.5px]',
            )}
          >
            {item.value}
          </dd>
        </div>
      ))}
    </dl>
  )
}
