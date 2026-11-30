export const CHART_COLORS = {
  brand: '#12b18b',
  brandDark: '#04735d',
  navy: '#0e1c30',
  slate: '#94a3b8',
  slateDark: '#64748b',
  blue: '#3b82f6',
  violet: '#7c3aed',
  amber: '#d97706',
  rose: '#e11d48',
  tealSoft: '#a7efd8',
} as const

export const MODEL_SERIES_COLORS = [
  CHART_COLORS.slate,
  CHART_COLORS.blue,
  CHART_COLORS.violet,
  CHART_COLORS.brand,
]

export const METRIC_COLORS = {
  selectionRate: CHART_COLORS.brand,
  falsePositiveRate: CHART_COLORS.amber,
  falseNegativeRate: CHART_COLORS.rose,
  recall: CHART_COLORS.blue,
}
