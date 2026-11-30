import { useMemo } from 'react'
import { cn, formatFeatureName } from '@/lib/utils'
interface LocalWaterfall {
  baseValue: number
  outputValue: number
  contributions: { feature: string; shapValue: number; displayValue: string; direction: string }[]
}

const POSITIVE = '#d92d5c'
const NEGATIVE = '#2563eb'

export function WaterfallChart({ explanation }: { explanation: LocalWaterfall }) {
  const rows = useMemo(() => {
    let cursor = explanation.baseValue
    return explanation.contributions.map((contribution) => {
      const start = cursor
      const end = cursor + contribution.shapValue
      cursor = end
      return { ...contribution, start, end }
    })
  }, [explanation])

  const values = [explanation.baseValue, ...rows.flatMap((row) => [row.start, row.end])]
  const min = Math.min(...values)
  const max = Math.max(...values)
  const span = max - min || 1
  const paddedMin = min - span * 0.08
  const paddedMax = max + span * 0.08
  const toPercent = (value: number) => ((value - paddedMin) / (paddedMax - paddedMin)) * 100
  const ticks = Array.from({ length: 5 }, (_, index) => paddedMin + ((paddedMax - paddedMin) / 4) * index)
  const probability = explanation.outputValue

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-[10.5px] font-medium text-ink-500">
        <span className="flex items-center gap-1.5">
          <span className="size-2 rounded-[3px]" style={{ backgroundColor: POSITIVE }} />
          Increases default risk
        </span>
        <span className="flex items-center gap-1.5">
          <span className="size-2 rounded-[3px]" style={{ backgroundColor: NEGATIVE }} />
          Decreases default risk
        </span>
        <span className="flex items-center gap-1.5 text-ink-400">
          <span className="h-3 border-l border-dashed border-ink-300" />
          Baseline E[f(x)] = {explanation.baseValue.toFixed(3)}
        </span>
        <span className="num ml-auto rounded-md bg-ink-50 px-2 py-0.5 text-[10.5px] font-semibold text-ink-600">
          f(x) = {explanation.outputValue.toFixed(3)} · {(probability * 100).toFixed(1)}% default
        </span>
      </div>

      <div className="space-y-1">
        {rows.map((row) => {
          const positive = row.shapValue >= 0
          const left = Math.min(toPercent(row.start), toPercent(row.end))
          const width = Math.abs(toPercent(row.end) - toPercent(row.start))
          return (
            <div
              key={row.feature}
              className="grid grid-cols-[minmax(92px,1.15fr)_minmax(0,2.5fr)_58px] items-center gap-2 sm:grid-cols-[164px_minmax(0,1fr)_64px] sm:gap-3"
              title={`${formatFeatureName(row.feature)} = ${row.displayValue}: ${row.shapValue > 0 ? '+' : ''}${row.shapValue.toFixed(3)} probability units · ${row.direction}`}
            >
              <div className="min-w-0">
                <p className="truncate text-[11px] font-medium leading-4 text-ink-700">
                  {formatFeatureName(row.feature)}
                </p>
                <p className="truncate text-[10px] leading-4 text-ink-400">{row.displayValue}</p>
              </div>
              <div className="relative h-6 rounded-[5px] bg-ink-50/80">
                <div
                  className="absolute inset-y-[5px] rounded-[3px] transition-[width,left] duration-300"
                  style={{
                    left: `${left}%`,
                    width: `${width}%`,
                    backgroundColor: positive ? POSITIVE : NEGATIVE,
                    opacity: row.feature === 'Other features' ? 0.55 : 0.92,
                  }}
                />
                <div
                  className="absolute inset-y-0 border-l border-dashed border-ink-200"
                  style={{ left: `${toPercent(explanation.baseValue)}%` }}
                  aria-hidden="true"
                />
              </div>
              <span
                className={cn(
                  'num text-right text-[11px] font-semibold',
                  positive ? 'text-[#be123c]' : 'text-[#1d4ed8]',
                )}
              >
                {positive ? '+' : ''}
                {row.shapValue.toFixed(3)}
              </span>
            </div>
          )
        })}
      </div>

      <div className="mt-3 grid grid-cols-[minmax(92px,1.15fr)_minmax(0,2.5fr)_58px] items-center gap-2 border-t border-line pt-3 sm:grid-cols-[164px_minmax(0,1fr)_64px] sm:gap-3">
        <p className="text-[11px] font-semibold text-ink-800">Model output</p>
        <div className="relative h-6 rounded-[5px] bg-ink-50/80">
          <div
            className="absolute inset-y-[5px] rounded-[3px] bg-ink-800/90"
            style={{ left: 0, width: `${Math.max(toPercent(explanation.outputValue), 0)}%` }}
          />
          <div
            className="absolute inset-y-0 border-l border-dashed border-ink-200"
            style={{ left: `${toPercent(explanation.baseValue)}%` }}
            aria-hidden="true"
          />
        </div>
        <span className="num text-right text-[11px] font-semibold text-ink-900">
          {explanation.outputValue.toFixed(3)}
        </span>
      </div>

      <div className="mt-1 grid grid-cols-[minmax(92px,1.15fr)_minmax(0,2.5fr)_58px] gap-2 sm:grid-cols-[164px_minmax(0,1fr)_64px] sm:gap-3">
        <span />
        <div className="relative h-4">
          {ticks.map((tick) => (
            <span
              key={tick}
              className="num absolute top-0 -translate-x-1/2 text-[9.5px] text-ink-300"
              style={{ left: `${toPercent(tick)}%` }}
            >
              {tick.toFixed(2)}
            </span>
          ))}
        </div>
        <span className="text-right text-[9.5px] text-ink-300">probability</span>
      </div>

      <p className="mt-3 text-[10.5px] leading-4 text-ink-400">
        The baseline and signed contributions reconstruct the estimated default probability.
        Values are shown for the selected application only and are not a causal claim.
      </p>
    </div>
  )
}
