import { Database, Layers, Split } from 'lucide-react'
import { ReportPanel, ReportValue } from './ApiReport'
import { MetricCard } from './MetricCard'
import { DonutChart } from '@/components/charts/DonutChart'
import { CHART_COLORS } from '@/config/chartColors'
import { paths } from '@/services/api'
import { numeric, object } from '@/services/contracts'
import { formatInteger, formatPercent } from '@/lib/utils'

export function DatasetOverview() {
  return (
    <ReportPanel title="Dataset overview" path={paths.data}>
      {(report) => {
        const distribution = object(
          report.training_class_distribution,
          'training_class_distribution',
        )
        const train = numeric(report.training_samples, 'training_samples')
        const test = numeric(report.testing_samples, 'testing_samples')
        return (
          <>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <MetricCard
                label="Original dataset rows"
                value={formatInteger(numeric(report.raw_rows, 'raw_rows'))}
                icon={Database}
              />
              <MetricCard
                label="Cleaned dataset rows"
                value={formatInteger(numeric(report.cleaned_rows, 'cleaned_rows'))}
                icon={Layers}
              />
              <MetricCard label="Training samples" value={formatInteger(train)} icon={Split} />
              <MetricCard label="Test samples" value={formatInteger(test)} icon={Split} />
            </div>
            <div className="grid gap-5 md:grid-cols-2">
              <div>
                <h3 className="text-sm font-semibold">Training class distribution</h3>
                <DonutChart
                  centerLabel="Training samples"
                  centerValue={formatInteger(train)}
                  segments={[
                    {
                      name: 'Non-default',
                      value: numeric(distribution.non_default, 'non_default'),
                      color: CHART_COLORS.brand,
                    },
                    {
                      name: 'Default',
                      value: numeric(distribution.default, 'default'),
                      color: CHART_COLORS.rose,
                    },
                  ]}
                />
              </div>
              <div className="space-y-3">
                <div className="grid gap-3 sm:grid-cols-2">
                  <MetricCard
                    label="Training default rate"
                    value={formatPercent(
                      numeric(report.training_default_rate, 'training_default_rate'),
                    )}
                  />
                  <MetricCard
                    label="Test default rate"
                    value={formatPercent(
                      numeric(report.testing_default_rate, 'testing_default_rate'),
                    )}
                  />
                </div>
                <ReportValue
                  value={{
                    dataset: report.dataset,
                    target: report.target,
                    raw_columns: report.raw_columns,
                    predictive_features: report.predictive_features,
                    selected_features: report.selected_features,
                    sensitive_attributes: report.sensitive_attributes,
                    sensitive_attributes_used_for_prediction:
                      report.sensitive_attributes_used_for_prediction,
                  }}
                />
              </div>
            </div>
            <details className="text-sm">
              <summary className="cursor-pointer font-medium">
                Missing values and data sources
              </summary>
              <ReportValue
                value={{
                  missing_values: report.missing_values,
                  ...(report.sources ? { sources: report.sources } : {}),
                }}
              />
            </details>
          </>
        )
      }}
    </ReportPanel>
  )
}
