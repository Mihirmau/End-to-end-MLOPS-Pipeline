import { cn } from '@/lib/utils'

const TONES = {
  brand: 'bg-brand-500',
  navy: 'bg-ink-700',
  amber: 'bg-[#d97706]',
  rose: 'bg-[#e11d48]',
  blue: 'bg-[#3b82f6]',
} as const

export function ProgressBar({
  value,
  tone = 'brand',
  className,
  label,
}: {
  value: number
  tone?: keyof typeof TONES
  className?: string
  label?: string
}) {
  const clamped = Math.min(Math.max(value, 0), 1)
  return (
    <div
      className={cn('h-1.5 w-full overflow-hidden rounded-full bg-ink-100', className)}
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(clamped * 100)}
      aria-label={label}
    >
      <div
        className={cn('h-full rounded-full transition-[width] duration-500', TONES[tone])}
        style={{ width: `${clamped * 100}%` }}
      />
    </div>
  )
}
