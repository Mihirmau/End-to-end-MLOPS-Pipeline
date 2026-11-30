import type { ReactNode } from 'react'
import { FlaskConical } from 'lucide-react'
import { cn } from '@/lib/utils'

interface DemoNoticeProps {
  title?: string
  children: ReactNode
  className?: string
  compact?: boolean
}

export function DemoNotice({
  title = 'Demonstration data',
  children,
  className,
  compact = false,
}: DemoNoticeProps) {
  return (
    <div
      role="note"
      className={cn(
        'flex gap-3 rounded-xl border border-[#f2ddb4] bg-amber-soft/70 text-[#6d4a10]',
        compact ? 'px-3 py-2' : 'px-4 py-3',
        className,
      )}
    >
      <FlaskConical
        size={compact ? 15 : 17}
        className="mt-0.5 shrink-0 text-[#a16207]"
        aria-hidden="true"
      />
      <div className={cn('leading-relaxed', compact ? 'text-[11.5px]' : 'text-[12.5px]')}>
        <span className="font-semibold text-[#5c3d0a]">{title} · </span>
        <span>{children}</span>
      </div>
    </div>
  )
}
