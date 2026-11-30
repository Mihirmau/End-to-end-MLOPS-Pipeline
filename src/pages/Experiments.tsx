import { useState } from 'react'
import { PageHeader } from '@/components/ui/PageHeader'
import { EmptyState } from '@/components/ui/States'
import { Drawer } from '@/components/ui/Drawer'
import { Button } from '@/components/ui/Button'
import { ReportPanel, ReportValue, Rows, display } from '@/components/ui/ApiReport'
import { paths } from '@/services/api'
import { records, stringValue } from '@/services/contracts'

export function Experiments() {
  const [run, setRun] = useState('')
  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Govern"
        title="Experiment tracking"
        description="Inspect MLflow runs, model parameters and Optuna trials."
      />
      <ReportPanel title="MLflow experiments" path={paths.experiments}>
        {(report) => {
          const experiments = records(report.experiments, 'experiments')
          return experiments.length ? (
            experiments.map((exp) => (
              <section key={String(exp.experiment_id)} className="space-y-2">
                <h3 className="text-sm font-semibold">
                  {display(exp.experiment_name)} · {display(exp.run_count)} runs
                </h3>
                <Rows
                  rows={records(exp.runs, 'runs')}
                  columns={['run_name', 'run_id', 'status', 'start_time', 'end_time']}
                  action={(row) => (
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => setRun(stringValue(row.run_id, 'run_id'))}
                    >
                      Inspect run
                    </Button>
                  )}
                />
              </section>
            ))
          ) : (
            <EmptyState title="No experiments reported" />
          )
        }}
      </ReportPanel>
      <ReportPanel title="Optimization trials" path={paths.trials}>
        {(report) => <ReportValue value={report} />}
      </ReportPanel>
      <Drawer open={!!run} title="Experiment run" subtitle={run} onClose={() => setRun('')}>
        {run && <ReportPanel title="Run details" path={paths.run(run)} />}
      </Drawer>
    </div>
  )
}
