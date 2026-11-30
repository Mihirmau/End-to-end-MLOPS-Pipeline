import { useMemo, useState } from 'react'
import { formatFeatureName } from '@/lib/utils'
import { useElementWidth } from '@/lib/useElementWidth'
import type { ShapFeatureImportance, ShapSummaryPoint } from '@/types'

const ROW_HEIGHT = 26
const TOP = 10
const BOTTOM = 36
const RIGHT = 18

function featureColor(value: number) {
  const hue = 214 + (348 - 214) * value
  const saturation = 84 - 16 * Math.abs(value - 0.5) * 2
  const lightness = 58 - 8 * value
  return `hsl(${hue} ${saturation}% ${lightness}%)`
}

function jitter(seed: number) {
  const raw = Math.sin(seed * 12.9898) * 43758.5453
  return raw - Math.floor(raw)
}

interface HoverState {
  point: ShapSummaryPoint
  x: number
  y: number
}

export function BeeswarmChart({
  points,
  importance,
}: {
  points: ShapSummaryPoint[]
  importance: ShapFeatureImportance[]
}) {
  const { ref, width } = useElementWidth<HTMLDivElement>()
  const [hover, setHover] = useState<HoverState | null>(null)

  const features = useMemo(() => {
    const order = [...importance].sort((a, b) => b.meanAbsShap - a.meanAbsShap)
    return order
      .map((entry) => entry.feature)
      .filter((feature) => points.some((point) => point.feature === feature))
  }, [importance, points])

  const byFeature = useMemo(() => {
    const map = new Map<string, ShapSummaryPoint[]>()
    for (const feature of features) {
      map.set(
        feature,
        points.filter((point) => point.feature === feature),
      )
    }
    return map
  }, [features, points])

  const safeWidth = Math.max(width, 320)
  const maxAbs = useMemo(
    () => Math.max(...points.map((point) => Math.abs(point.shapValue)), 0.1) * 1.12,
    [points],
  )
  const left = safeWidth < 560 ? 104 : 144
  const plotWidth = Math.max(safeWidth - left - RIGHT, 100)
  const height = TOP + features.length * ROW_HEIGHT + BOTTOM
  const xScale = (value: number) => left + ((value + maxAbs) / (2 * maxAbs)) * plotWidth
  const ticks = [-maxAbs, -maxAbs / 2, 0, maxAbs / 2, maxAbs]

  return (
    <div className="relative" ref={ref}>
      {safeWidth > 0 ? (
        <svg
          width="100%"
          height={height}
          viewBox={`0 0 ${safeWidth} ${height}`}
          role="img"
          aria-label={`SHAP summary plot across ${features.length} features and ${points.length} demo applications`}
        >
          <title>SHAP summary · demo values, not model output</title>
          {ticks.map((tick) => {
            const x = xScale(tick)
            return (
              <g key={tick}>
                <line
                  x1={x}
                  x2={x}
                  y1={TOP - 2}
                  y2={TOP + features.length * ROW_HEIGHT}
                  stroke={tick === 0 ? '#c3cede' : '#eef2f7'}
                  strokeWidth={tick === 0 ? 1.2 : 1}
                  strokeDasharray={tick === 0 ? undefined : '3 4'}
                />
                <text
                  x={x}
                  y={height - 18}
                  textAnchor="middle"
                  fontSize={10}
                  fill="#93a4b9"
                  fontWeight={500}
                >
                  {tick.toFixed(2)}
                </text>
              </g>
            )
          })}

          {features.map((feature, rowIndex) => {
            const rowPoints = byFeature.get(feature) ?? []
            const centerY = TOP + rowIndex * ROW_HEIGHT + ROW_HEIGHT / 2
            return (
              <g key={feature}>
                <text
                  x={left - 10}
                  y={centerY}
                  textAnchor="end"
                  dominantBaseline="middle"
                  fontSize={11}
                  fill="#485c76"
                  fontWeight={500}
                >
                  {formatFeatureName(feature)}
                </text>
                {rowPoints.map((point, index) => {
                  const x = xScale(point.shapValue)
                  const y = centerY + (jitter(index + rowIndex * 7) - 0.5) * (ROW_HEIGHT - 12)
                  const isHovered = hover?.point === point
                  return (
                    <circle
                      key={`${feature}-${index}`}
                      cx={x}
                      cy={y}
                      r={isHovered ? 4 : 2.7}
                      fill={featureColor(point.featureValue)}
                      fillOpacity={isHovered ? 1 : 0.72}
                      stroke={isHovered ? '#08111f' : 'none'}
                      strokeWidth={isHovered ? 1 : 0}
                      onMouseEnter={() =>
                        setHover({ point, x, y })
                      }
                      onMouseLeave={() => setHover(null)}
                    />
                  )
                })}
              </g>
            )
          })}

          <text
            x={left + plotWidth / 2}
            y={height - 2}
            textAnchor="middle"
            fontSize={10}
            fill="#93a4b9"
            fontWeight={600}
          >
            SHAP value · impact on model output (log-odds)
          </text>
        </svg>
      ) : (
        <div style={{ height }} />
      )}

      {hover ? (
        <div
          className="pointer-events-none absolute z-10 w-[178px] rounded-xl border border-line bg-white/98 px-3 py-2 shadow-raised"
          style={{
            left: Math.min(Math.max(hover.x - 88, 4), Math.max(safeWidth - 186, 4)),
            top: Math.min(hover.y + 8, height - 82),
          }}
        >
          <p className="text-[11px] font-semibold text-ink-900">
            {formatFeatureName(hover.point.feature)}
          </p>
          <dl className="mt-1 space-y-0.5 text-[10.5px] text-ink-500">
            <div className="flex justify-between gap-3">
              <dt>SHAP value</dt>
              <dd className="num font-semibold text-ink-900">
                {hover.point.shapValue > 0 ? '+' : ''}
                {hover.point.shapValue.toFixed(3)}
              </dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt>Feature value</dt>
              <dd className="num font-semibold text-ink-900">
                {hover.point.featureValue.toFixed(2)}
              </dd>
            </div>
          </dl>
          <p className="mt-1 text-[9.5px] text-ink-300">Normalised · demo sample</p>
        </div>
      ) : null}

      <div className="mt-3 flex flex-wrap items-center gap-3 pl-1 text-[10.5px] font-medium text-ink-400">
        <span>Feature value</span>
        <span>Low</span>
        <span
          className="h-2 w-28 rounded-full"
          style={{
            background: `linear-gradient(90deg, ${featureColor(0.02)}, ${featureColor(0.5)}, ${featureColor(0.98)})`,
          }}
          aria-hidden="true"
        />
        <span>High</span>
        <span className="ml-auto hidden text-ink-300 sm:inline">Hover a point for values</span>
      </div>
    </div>
  )
}
