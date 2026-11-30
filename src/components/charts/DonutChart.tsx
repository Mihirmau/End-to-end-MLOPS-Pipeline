import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts'
import { formatInteger, formatPercent } from '@/lib/utils'
import { ChartTooltip } from './ChartKit'

interface DonutSegment {
  name: string
  value: number
  color: string
}

export function DonutChart({
  segments,
  centerLabel,
  centerValue,
  height = 208,
}: {
  segments: DonutSegment[]
  centerLabel: string
  centerValue: string
  height?: number
}) {
  const total = segments.reduce((sum, segment) => sum + segment.value, 0)
  return (
    <div>
      <div className="relative w-full" style={{ height }}>
        <ResponsiveContainer width="100%" height="100%">
          <PieChart margin={{ top: 0, right: 0, bottom: 0, left: 0 }}>
            <Pie
              data={segments}
              dataKey="value"
              nameKey="name"
              innerRadius="62%"
              outerRadius="88%"
              paddingAngle={2}
              stroke="#ffffff"
              strokeWidth={2}
              startAngle={90}
              endAngle={-270}
            >
              {segments.map((segment) => (
                <Cell key={segment.name} fill={segment.color} />
              ))}
            </Pie>
            <Tooltip content={<ChartTooltip valueFormatter={(value) => formatInteger(value)} />} />
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <p className="num text-[24px] font-semibold leading-7 tracking-[-0.02em] text-ink-950">
            {centerValue}
          </p>
          <p className="mt-0.5 text-[10px] font-semibold uppercase tracking-[0.07em] text-ink-400">
            {centerLabel}
          </p>
        </div>
      </div>
      <ul className="mt-3 space-y-2">
        {segments.map((segment) => (
          <li key={segment.name} className="flex items-center justify-between gap-3 text-[12px]">
            <span className="flex items-center gap-2 text-ink-600">
              <span
                className="size-2 rounded-full"
                style={{ backgroundColor: segment.color }}
                aria-hidden="true"
              />
              {segment.name}
            </span>
            <span className="num flex items-baseline gap-2">
              <span className="font-semibold text-ink-900">{formatInteger(segment.value)}</span>
              <span className="text-[11px] text-ink-400">
                {formatPercent(total ? segment.value / total : 0)}
              </span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}
