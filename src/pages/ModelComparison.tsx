import { useState } from 'react'
import { PageHeader } from '@/components/ui/PageHeader'
import { Button } from '@/components/ui/Button'
import { Drawer } from '@/components/ui/Drawer'
import { Panel, ReportPanel, ReportValue, Resource, Rows, display } from '@/components/ui/ApiReport'
import { EmptyState } from '@/components/ui/States'
import { MetricCard } from '@/components/ui/MetricCard'
import { GroupedBarChart } from '@/components/charts/GroupedBarChart'
import { PrecisionRecallScatter } from '@/components/charts/PrecisionRecallScatter'
import { MODEL_SERIES_COLORS } from '@/config/chartColors'
import { paths } from '@/services/api'
import { object, records, type Report } from '@/services/contracts'
import { useApp } from '@/context/AppContext'
import { formatMetric } from '@/lib/utils'

export function ModelComparison() {
  const { active } = useApp()
  const [inspected, setInspected] = useState<Report>()
  const [version, setVersion] = useState('')
  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Assess"
        title="Model comparison"
        description="Compare candidate performance and inspect model versions and promotion gates."
      />
      <ReportPanel title="Final model performance" path={paths.performance}>
        {(report) => {
          const { metrics, ...details } = report
          const values = object(metrics, 'metrics')
          return (
            <>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {['roc_auc', 'pr_auc', 'f1', 'brier_score'].map((key) => (
                  <MetricCard
                    key={key}
                    label={key.replaceAll('_', ' ')}
                    value={formatMetric(typeof values[key] === 'number' ? values[key] : null)}
                  />
                ))}
              </div>
              <ReportValue value={{ ...details, metrics: values }} />
            </>
          )
        }}
      </ReportPanel>
      <ReportPanel title="Model comparison" path={paths.comparison}>
        {(report) => {
          const { baseline, ...comparisons } = report
          const rows = Object.entries(object(baseline, 'baseline')).map(
            ([name, value]): Report => ({ name, ...object(value, name) }),
          )
          const scatter = rows.flatMap((r) =>
            typeof r.precision === 'number' &&
            typeof r.recall === 'number' &&
            typeof r.roc_auc === 'number'
              ? [
                  {
                    name: String(r.name),
                    precision: r.precision,
                    recall: r.recall,
                    rocAuc: r.roc_auc,
                  },
                ]
              : [],
          )
          const chart = rows.map((r) => {
            const point: Record<string, string | number> = { name: String(r.name) }
            for (const key of ['accuracy', 'precision', 'recall', 'roc_auc'])
              if (typeof r[key] === 'number') point[key] = r[key]
            return point
          })
          return (
            <>
              <Rows
                rows={rows}
                columns={['name', 'accuracy', 'precision', 'recall', 'f1', 'roc_auc', 'pr_auc']}
                action={(row) => (
                  <Button size="sm" variant="ghost" onClick={() => setInspected(row)}>
                    Inspect
                  </Button>
                )}
              />
              <div className="grid gap-4 lg:grid-cols-2">
                {rows.length > 0 && (
                  <GroupedBarChart
                    data={chart}
                    xKey="name"
                    yDomain={[0, 1]}
                    series={['accuracy', 'precision', 'recall', 'roc_auc'].map((key, i) => ({
                      key,
                      label: key,
                      color: MODEL_SERIES_COLORS[i],
                    }))}
                  />
                )}
                {scatter.length > 0 && (
                  <PrecisionRecallScatter models={scatter} colors={MODEL_SERIES_COLORS} />
                )}
              </div>
              <ReportValue value={comparisons} />
            </>
          )
        }}
      </ReportPanel>
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Serving model and aliases">
          <Resource resource={active} name="Active registry">
            {(report) => <ReportValue value={report} />}
          </Resource>
        </Panel>
        <Panel title="Administrative actions">
          <p className="text-sm text-ink-600">
            Approval, rejection, promotion and rollback require an authenticated server-side
            administrator integration. This frontend has read-only registry access.
          </p>
        </Panel>
      </div>
      <ReportPanel title="Model registry" path={paths.registry}>
        {(report) => {
          const versions = records(report.versions, 'versions')
          const selected =
            version || String(active.data?.candidate_version ?? versions[0]?.version ?? '')
          return (
            <>
              <ReportValue value={{ model_name: report.model_name, aliases: report.aliases }} />
              <Rows
                rows={versions}
                action={(row) => (
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => setVersion(String(row.version))}
                  >
                    View gates
                  </Button>
                )}
              />
              {selected ? (
                <ReportPanel
                  title={'Promotion gates · version ' + selected}
                  path={paths.gates(selected)}
                />
              ) : (
                <EmptyState title="No version available for gate evaluation" />
              )}
            </>
          )
        }}
      </ReportPanel>
      <Drawer
        open={!!inspected}
        onClose={() => setInspected(undefined)}
        title={display(inspected?.name)}
        subtitle="Baseline evaluation"
      >
        <ReportValue value={inspected} />
      </Drawer>
    </div>
  )
}
