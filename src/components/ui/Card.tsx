import type { HTMLAttributes, ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'

export function Card({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn('rounded-[16px] border border-line bg-white shadow-card', className)}
      {...props}
    />
  )
}

interface CardHeaderProps {
  title: ReactNode
  description?: ReactNode
  action?: ReactNode
  icon?: LucideIcon
  className?: string
  align?: 'start' | 'center'
}

export function CardHeader({
  title,
  description,
  action,
  icon: Icon,
  className,
  align = 'start',
}: CardHeaderProps) {
  return (
    <div
      className={cn(
        'flex justify-between gap-4 px-5 pt-5',
        align === 'center' ? 'items-center' : 'items-start',
        className,
      )}
    >
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          {Icon ? (
            <span className="flex size-7 items-center justify-center rounded-lg bg-ink-50 text-ink-500">
              <Icon size={15} aria-hidden="true" />
            </span>
          ) : null}
          <h2 className="text-[15px] font-semibold leading-6 text-ink-900">{title}</h2>
        </div>
        {description ? (
          <p className="mt-1 max-w-xl text-[12.5px] leading-5 text-ink-400">{description}</p>
        ) : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  )
}
