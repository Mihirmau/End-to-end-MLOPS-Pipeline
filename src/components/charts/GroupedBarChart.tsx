import {
  Bar,
  BarChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { ChartLegend, ChartTooltip } from './ChartKit'

export interface BarSeries {
  key: string
  label: string
  color: string
}

interface GroupedBarChartProps {
  data: Record<string, string | number>[]
  xKey: string
  series: BarSeries[]
  height?: number
  yDomain?: [number, number]
  valueFormatter?: (value: number) => string
  maxBarSize?: number
  barGap?: number
  showLegend?: boolean
  xTickFormatter?: (value: string) => string
  referenceLine?: { value: number; label: string }
}

export function GroupedBarChart({
  data,
  xKey,
  series,
  height = 240,
  yDomain,
  valueFormatter = (value) => value.toFixed(3),
  maxBarSize = 26,
  barGap = 3,
  showLegend = true,
  xTickFormatter,
  referenceLine,
}: GroupedBarChartProps) {
  return (
    <div>
      <div className="scroll-slim w-full overflow-x-auto">
        <div style={{ height, minWidth: data.length * 72 }} className="w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={data}
              margin={{ top: 8, right: 8, left: -14, bottom: 0 }}
              barGap={barGap}
            >
              <CartesianGrid stroke="#eef2f7" strokeDasharray="3 4" vertical={false} />
              <XAxis
                dataKey={xKey}
                tickLine={false}
                axisLine={{ stroke: '#e4e9f1' }}
                tickMargin={8}
                interval={0}
                tickFormatter={xTickFormatter}
              />
              <YAxis
                tickLine={false}
                axisLine={false}
                width={54}
                domain={yDomain}
                tickFormatter={(value: number) => valueFormatter(value)}
              />
              <Tooltip
                cursor={{ fill: 'rgba(18, 177, 139, 0.06)' }}
                content={<ChartTooltip valueFormatter={valueFormatter} />}
              />
              {referenceLine ? (
                <ReferenceLine
                  y={referenceLine.value}
                  stroke="#93a4b9"
                  strokeDasharray="4 4"
                  label={{
                    value: referenceLine.label,
                    position: 'insideTopRight',
                    style: { fontSize: 9.5, fill: '#93a4b9', fontWeight: 500 },
                  }}
                />
              ) : null}
              {series.map((entry) => (
                <Bar
                  key={entry.key}
                  dataKey={entry.key}
                  name={entry.label}
                  fill={entry.color}
                  radius={[5, 5, 0, 0]}
                  maxBarSize={maxBarSize}
                />
              ))}
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
      {showLegend ? (
        <ChartLegend
          className="mt-3 pl-1"
          items={series.map((entry) => ({ label: entry.label, color: entry.color }))}
        />
      ) : null}
    </div>
  )
}
