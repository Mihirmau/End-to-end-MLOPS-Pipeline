import { cn } from '@/lib/utils'

interface SegmentedProps<T extends string> {
  options: { value: T; label: string }[]
  value: T
  onChange: (value: T) => void
  ariaLabel: string
  className?: string
}

export function Segmented<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
  className,
}: SegmentedProps<T>) {
  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className={cn(
        'inline-flex items-center gap-0.5 rounded-xl border border-line bg-ink-50/70 p-0.5',
        className,
      )}
    >
      {options.map((option) => {
        const active = option.value === value
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(option.value)}
            className={cn(
              'rounded-[9px] px-2.5 py-1.5 text-[11.5px] font-semibold transition-colors',
              active
                ? 'bg-white text-ink-900 shadow-[0_1px_2px_rgba(8,17,31,0.08)]'
                : 'text-ink-500 hover:text-ink-800',
            )}
          >
            {option.label}
          </button>
        )
      })}
    </div>
  )
}
