import { useState } from 'react'
import { PageHeader } from '@/components/ui/PageHeader'
import { ReportPanel, ReportValue, Rows } from '@/components/ui/ApiReport'
import { MetricCard } from '@/components/ui/MetricCard'
import { formatMetric } from '@/lib/utils'
import { EmptyState } from '@/components/ui/States'
import { FormField, SelectInput } from '@/components/ui/form'
import { GroupedBarChart } from '@/components/charts/GroupedBarChart'
import { METRIC_COLORS } from '@/config/chartColors'
import { paths } from '@/services/api'
import { records } from '@/services/contracts'

export function Fairness() {
  const [attribute, setAttribute] = useState('')
  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Explain"
        title="Fairness evaluation"
        description="Selection rates, error rates and policy checks across the reported audit groups."
      />
      <ReportPanel title="Group-wise fairness assessment" path={paths.fairness}>
        {(report) => {
          const { group_metrics, summary, fairness_report, promotion_gates, policy, ...meta } =
            report
          const groups = records(group_metrics, 'group_metrics')
          const attributes = [...new Set(groups.map((r) => String(r.attribute)))]
          const selected = attributes.includes(attribute) ? attribute : attributes[0]
          const measures = records(summary, 'summary').find((row) => row.attribute === selected)
          const rows = groups.filter((r) => r.attribute === selected)
          const chart = rows.map((row) => {
            const point: Record<string, string | number> = { group: String(row.group) }
            for (const key of ['selection_rate', 'false_positive_rate', 'recall'])
              if (typeof row[key] === 'number') point[key] = row[key]
            return point
          })
          return (
            <>
              <ReportValue value={meta} />
              <h3 className="text-sm font-semibold">Disparity measures</h3>
              <Rows rows={records(summary, 'summary')} />
              {selected && (
                <FormField id="fairness-attribute" label="Audit attribute">
                  <SelectInput
                    id="fairness-attribute"
                    value={selected}
                    onChange={(e) => setAttribute(e.target.value)}
                    options={attributes.map((value) => ({ value, label: value }))}
                  />
                </FormField>
              )}
              {measures && (
                <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                  {[
                    'demographic_parity_difference',
                    'disparate_impact_ratio',
                    'equal_opportunity_difference',
                    'equalized_odds_difference',
                  ].map((key) => (
                    <MetricCard
                      key={key}
                      label={key.replaceAll('_', ' ')}
                      value={formatMetric(typeof measures[key] === 'number' ? measures[key] : null)}
                    />
                  ))}
                </div>
              )}
              {chart.length ? (
                <GroupedBarChart
                  data={chart}
                  xKey="group"
                  yDomain={[0, 1]}
                  series={[
                    {
                      key: 'selection_rate',
                      label: 'Selection rate',
                      color: METRIC_COLORS.selectionRate,
                    },
                    {
                      key: 'false_positive_rate',
                      label: 'False positive rate',
                      color: METRIC_COLORS.falsePositiveRate,
                    },
                    { key: 'recall', label: 'Recall', color: METRIC_COLORS.recall },
                  ]}
                />
              ) : (
                <EmptyState title="No groups reported" />
              )}
              <Rows rows={rows} />
              <ReportValue value={{ fairness_report, promotion_gates, policy }} />
            </>
          )
        }}
      </ReportPanel>
      <ReportPanel path={paths.fairnessComparison} title="Fairness experiment comparison" />
    </div>
  )
}
