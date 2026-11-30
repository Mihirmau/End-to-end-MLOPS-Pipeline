import { Link } from 'react-router-dom'
import { Activity, ClipboardList, Layers, ShieldCheck } from 'lucide-react'
import { PageHeader } from '@/components/ui/PageHeader'
import { MetricCard } from '@/components/ui/MetricCard'
import { Panel, ReportPanel, ReportValue, Resource, Rows, display } from '@/components/ui/ApiReport'
import { DatasetOverview } from '@/components/ui/DatasetOverview'
import { buttonStyles } from '@/components/ui/Button'
import { EmptyState } from '@/components/ui/States'
import { DonutChart } from '@/components/charts/DonutChart'
import { GroupedBarChart } from '@/components/charts/GroupedBarChart'
import { CHART_COLORS } from '@/config/chartColors'
import { paths, getReport } from '@/services/api'
import { numeric, object, type Report } from '@/services/contracts'
import { useApiResource } from '@/hooks/useApiResource'
import { formatMetric, formatPercent } from '@/lib/utils'

export function Overview() {
  const dashboard = useApiResource(paths.dashboard, (signal) => getReport(paths.dashboard, signal))
  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Monitor"
        title="Dataset and model overview"
        description="Dataset composition, model evaluation and release readiness."
        actions={
          <Link className={buttonStyles()} to="/predict">
            Score an application
          </Link>
        }
      />
      <DatasetOverview />
      <ReportPanel title="All evaluated models" path={paths.comparison}>
        {(report) => {
          const baseline = object(report.baseline, 'baseline')
          const rows: Report[] = Object.entries(baseline).map(([name, metrics]) => ({
            name,
            ...object(metrics, name),
          }))
          rows.push({
            name: 'Final calibrated ensemble',
            ...object(report.final_model, 'final_model'),
          })
          const metricKeys = ['accuracy', 'precision', 'recall', 'f1', 'roc_auc', 'pr_auc']
          const table = rows.map((row) =>
            Object.fromEntries(
              Object.entries(row)
                .filter(([key]) => key === 'name' || metricKeys.includes(key))
                .map(([key, value]) => [
                  key,
                  typeof value === 'number'
                    ? ['accuracy', 'precision', 'recall'].includes(key)
                      ? formatPercent(value)
                      : formatMetric(value)
                    : value,
                ]),
            ),
          )
          const chart = rows.map((row) => {
            const point: Record<string, string | number> = { name: String(row.name) }
            for (const key of ['roc_auc', 'pr_auc'])
              if (typeof row[key] === 'number') point[key] = row[key]
            return point
          })
          return (
            <>
              <Rows rows={table} columns={['name', ...metricKeys]} />
              <GroupedBarChart
                data={chart}
                xKey="name"
                yDomain={[0, 1]}
                series={[
                  { key: 'roc_auc', label: 'ROC-AUC', color: CHART_COLORS.brand },
                  { key: 'pr_auc', label: 'PR-AUC', color: CHART_COLORS.blue },
                ]}
              />
              <Link to="/models" className="text-sm font-semibold text-brand-700">
                Inspect models and optimization comparisons
              </Link>
            </>
          )
        }}
      </ReportPanel>
      <Resource name="Dashboard" resource={dashboard}>
        {(data) => {
          const monitor = object(data.monitoring, 'monitoring')
          const metrics = object(data.performance, 'performance')
          const gates = object(data.promotion_gates, 'promotion_gates')
          const risk = object(monitor.risk_distribution, 'risk_distribution')
          const segments = Object.entries(risk).map(([name, v], i) => ({
            name,
            value: numeric(v, name),
            color: [CHART_COLORS.brand, CHART_COLORS.amber, CHART_COLORS.rose][i % 3],
          }))
          const chart = Object.entries(metrics)
            .filter(
              ([k, v]) =>
                ['accuracy', 'precision', 'recall', 'f1', 'roc_auc', 'pr_auc'].includes(k) &&
                typeof v === 'number',
            )
            .map(([metric, v]) => ({ metric, value: Number(v) }))
          return (
            <>
              <h2 className="text-lg font-semibold">Saved application activity</h2>
              {monitor.total_predictions === 0 && (
                <p className="text-sm text-ink-500">
                  No successful predictions have been saved in this local database. Application
                  counts will update after scoring succeeds.
                </p>
              )}
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                <MetricCard
                  label="Predictions recorded"
                  value={display(monitor.total_predictions)}
                  icon={ClipboardList}
                />
                <MetricCard
                  label="Predicted defaults"
                  value={display(monitor.predicted_defaults)}
                  icon={Activity}
                />
                <MetricCard
                  label="Mean default probability"
                  value={formatPercent(
                    typeof monitor.average_default_probability === 'number'
                      ? monitor.average_default_probability
                      : null,
                  )}
                  icon={Layers}
                />
                <MetricCard
                  label="Promotion gates passed"
                  value={display(gates.passed) + ' / ' + display(gates.total)}
                  icon={ShieldCheck}
                />
              </div>
              <div className="grid gap-4 lg:grid-cols-2">
                <Panel title="Predicted risk distribution">
                  {segments.some((s) => s.value > 0) ? (
                    <DonutChart
                      segments={segments}
                      centerLabel="Predictions"
                      centerValue={display(monitor.total_predictions)}
                    />
                  ) : (
                    <EmptyState title="No predictions in the reported risk groups" />
                  )}
                </Panel>
                <Panel title="Model performance">
                  {chart.length ? (
                    <GroupedBarChart
                      data={chart}
                      xKey="metric"
                      series={[
                        { key: 'value', label: 'Evaluation metric', color: CHART_COLORS.brand },
                      ]}
                      yDomain={[0, 1]}
                    />
                  ) : (
                    <EmptyState title="No evaluation metrics reported" />
                  )}
                </Panel>
                <Panel title="Model governance">
                  <ReportValue
                    value={{
                      model_version: data.model_version,
                      model_status: data.model_status,
                      production_approved: data.production_approved,
                      deployment_mode: data.deployment_mode,
                      promotion_gates: gates,
                    }}
                  />
                </Panel>
                <Panel title="Fairness assessment">
                  <ReportValue value={data.fairness} />
                </Panel>
              </div>
            </>
          )
        }}
      </Resource>
      <ReportPanel path={paths.system} title="System status" />
    </div>
  )
}
