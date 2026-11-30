import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { formatFeatureName } from '@/lib/utils'
import { CHART_COLORS } from '@/config/chartColors'
type ShapFeatureImportance = {feature: string; meanAbsShap: number}
import { ChartTooltip } from './ChartKit'

export function ImportanceChart({ data }: { data: ShapFeatureImportance[] }) {
  const sorted = [...data].sort((a, b) => b.meanAbsShap - a.meanAbsShap)
  const height = sorted.length * 30 + 26
  const max = Math.max(...sorted.map((entry) => entry.meanAbsShap))

  return (
    <div className="w-full" style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          data={sorted}
          layout="vertical"
          margin={{ top: 4, right: 42, left: 4, bottom: 0 }}
          barCategoryGap={5}
        >
          <CartesianGrid stroke="#eef2f7" strokeDasharray="3 4" horizontal={false} />
          <XAxis
            type="number"
            domain={[0, max === 0 ? 1 : max * 1.18]}
            tickLine={false}
            axisLine={false}
            tickFormatter={(value: number) => value.toFixed(2)}
            tickMargin={6}
          />
          <YAxis
            type="category"
            dataKey="feature"
            width={148}
            tickLine={false}
            axisLine={false}
            tick={{ fontSize: 11 }}
            tickFormatter={(value: string) => formatFeatureName(value)}
          />
          <Tooltip
            cursor={{ fill: 'rgba(18, 177, 139, 0.06)' }}
            content={
              <ChartTooltip
                valueFormatter={(value) => value.toFixed(3)}
                labelFormatter={(label) => formatFeatureName(String(label))}
              />
            }
          />
          <Bar dataKey="meanAbsShap" name="Mean |SHAP|" radius={[0, 6, 6, 0]} maxBarSize={17}>
            {sorted.map((entry, index) => (
              <Cell
                key={entry.feature}
                fill={index < 3 ? CHART_COLORS.brandDark : CHART_COLORS.brand}
                fillOpacity={index < 3 ? 1 : 0.78}
              />
            ))}
            <LabelList
              dataKey="meanAbsShap"
              position="right"
              formatter={(value) => Number(value).toFixed(3)}
              style={{ fill: '#64748b', fontSize: 10.5, fontWeight: 600 }}
            />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}
