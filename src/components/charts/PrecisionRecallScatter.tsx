import {
  CartesianGrid,
  Cell,
  LabelList,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from 'recharts'
import { formatPercent } from '@/lib/utils'
type ModelComparisonEntry = Omit<ScatterPoint, 'color'>

interface ScatterPoint {
  name: string
  recall: number
  precision: number
  rocAuc: number
  color: string
}

function PointTooltip({ active, payload }: { active?: boolean; payload?: readonly { payload?: ScatterPoint }[] }) {
  if (!active || !payload?.length) return null
  const point = payload[0]?.payload
  if (!point) return null
  return (
    <div className="rounded-xl border border-line bg-white/98 px-3 py-2 shadow-raised backdrop-blur">
      <p className="text-[11px] font-semibold text-ink-900">{point.name}</p>
      <dl className="mt-1.5 space-y-0.5 text-[11px] text-ink-500">
        <div className="flex justify-between gap-6">
          <dt>Recall</dt>
          <dd className="num font-semibold text-ink-900">{formatPercent(point.recall)}</dd>
        </div>
        <div className="flex justify-between gap-6">
          <dt>Precision</dt>
          <dd className="num font-semibold text-ink-900">{formatPercent(point.precision)}</dd>
        </div>
        <div className="flex justify-between gap-6">
          <dt>ROC-AUC</dt>
          <dd className="num font-semibold text-ink-900">{point.rocAuc.toFixed(3)}</dd>
        </div>
      </dl>
    </div>
  )
}

export function PrecisionRecallScatter({
  models,
  colors,
}: {
  models: ModelComparisonEntry[]
  colors: string[]
}) {
  const data: ScatterPoint[] = models.map((model, index) => ({
    name: model.name,
    recall: model.recall,
    precision: model.precision,
    rocAuc: model.rocAuc,
    color: colors[index % colors.length],
  }))
  const averageRecall = data.reduce((sum, point) => sum + point.recall, 0) / data.length

  return (
    <div className="h-[286px] w-full">
      <ResponsiveContainer width="100%" height="100%">
        <ScatterChart margin={{ top: 26, right: 20, left: -14, bottom: 8 }}>
          <CartesianGrid stroke="#eef2f7" strokeDasharray="3 4" />
          <XAxis
            type="number"
            dataKey="recall"
            name="Recall"
            domain={[0, 1]}
            ticks={[0, 0.25, 0.5, 0.75, 1]}
            tickFormatter={(value: number) => formatPercent(value, 0)}
            tickLine={false}
            axisLine={{ stroke: '#e4e9f1' }}
            label={{
              value: 'Recall',
              position: 'insideBottom',
              offset: -4,
              style: { fontSize: 10.5, fill: '#93a4b9', fontWeight: 600 },
            }}
          />
          <YAxis
            type="number"
            dataKey="precision"
            name="Precision"
            domain={[0, 1]}
            ticks={[0, 0.25, 0.5, 0.75, 1]}
            tickFormatter={(value: number) => formatPercent(value, 0)}
            tickLine={false}
            axisLine={false}
            width={54}
          />
          <ZAxis range={[120, 120]} />
          <ReferenceLine
            x={averageRecall}
            stroke="#c3cede"
            strokeDasharray="4 4"
            label={{
              value: 'mean recall',
              position: 'insideTopRight',
              style: { fontSize: 10, fill: '#93a4b9' },
            }}
          />
          <Tooltip cursor={{ strokeDasharray: '3 3' }} content={<PointTooltip />} />
          <Scatter name="Models" data={data} fillOpacity={0.9}>
            {data.map((point) => (
              <Cell key={point.name} fill={point.color} />
            ))}
            <LabelList
              dataKey="name"
              position="top"
              offset={9}
              style={{ fontSize: 10, fontWeight: 600, fill: '#485c76' }}
            />
          </Scatter>
        </ScatterChart>
      </ResponsiveContainer>
    </div>
  )
}
