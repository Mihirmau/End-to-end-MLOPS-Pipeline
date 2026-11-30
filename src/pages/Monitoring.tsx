import { Activity, ClipboardList, Clock, MessageSquare } from 'lucide-react'
import { PageHeader } from '@/components/ui/PageHeader'
import { MetricCard } from '@/components/ui/MetricCard'
import { Badge } from '@/components/ui/Badge'
import { ReportPanel, ReportValue, Rows, display } from '@/components/ui/ApiReport'
import { EmptyState } from '@/components/ui/States'
import { paths } from '@/services/api'
import { records } from '@/services/contracts'
import { formatPercent } from '@/lib/utils'

export function Monitoring() {
  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Monitor"
        title="Prediction monitoring"
        description="Prediction volume, outcome feedback and distribution shifts reported by the monitoring service."
      />
      <ReportPanel title="Prediction monitoring" path={paths.monitoring}>
        {(report) => {
          const {
            total_predictions,
            average_default_probability,
            average_inference_time_ms,
            feedback_received,
            ...details
          } = report
          return (
            <>
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                <MetricCard
                  label="Predictions"
                  value={display(total_predictions)}
                  icon={ClipboardList}
                />
                <MetricCard
                  label="Mean default probability"
                  value={formatPercent(
                    typeof average_default_probability === 'number'
                      ? average_default_probability
                      : null,
                  )}
                  icon={Activity}
                />
                <MetricCard
                  label="Mean inference time (ms)"
                  value={display(average_inference_time_ms)}
                  icon={Clock}
                />
                <MetricCard
                  label="Feedback received"
                  value={display(feedback_received)}
                  icon={MessageSquare}
                />
              </div>
              <ReportValue value={details} />
            </>
          )
        }}
      </ReportPanel>
      <div className="grid gap-4 xl:grid-cols-2">
        <ReportPanel title="Feature drift" path={paths.drift}>
          {(report) => {
            const { status, features, ...details } = report
            return (
              <>
                <Badge tone="info">{display(status)}</Badge>
                <ReportValue value={details} />
                <Rows rows={records(features, 'features')} />
              </>
            )
          }}
        </ReportPanel>
        <ReportPanel title="Monitoring alerts" path={paths.alerts}>
          {(report) => {
            const rows = records(report.alerts, 'alerts')
            return (
              <>
                <ReportValue value={{ alert_count: report.alert_count }} />
                {rows.length ? (
                  rows.map((r, i) => (
                    <div className="rounded-xl border border-line p-3" key={i}>
                      <Badge
                        tone={
                          r.severity === 'high'
                            ? 'danger'
                            : r.severity === 'medium'
                              ? 'warning'
                              : 'info'
                        }
                      >
                        {display(r.severity)}
                      </Badge>
                      <p className="my-2 text-sm font-medium">{display(r.message)}</p>
                      <ReportValue
                        value={Object.fromEntries(
                          Object.entries(r).filter(
                            ([key]) => key !== 'message' && key !== 'severity',
                          ),
                        )}
                      />
                    </div>
                  ))
                ) : (
                  <EmptyState title="No alerts reported" />
                )}
              </>
            )
          }}
        </ReportPanel>
      </div>
    </div>
  )
}
