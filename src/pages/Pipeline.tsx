import { useEffect, useState, type FormEvent } from 'react'
import { useSearchParams } from 'react-router-dom'
import { PageHeader } from '@/components/ui/PageHeader'
import { DatasetOverview } from '@/components/ui/DatasetOverview'
import { Panel, ReportPanel, ReportValue, Resource } from '@/components/ui/ApiReport'
import { Button } from '@/components/ui/Button'
import { FormField, TextInput } from '@/components/ui/form'
import { getReport, paths } from '@/services/api'
import { useApiResource } from '@/hooks/useApiResource'
import { stringValue } from '@/services/contracts'

const uuid = /^(?:[0-9a-f]{32}|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i

function JobStatus({ id }: { id: string }) {
  const [returnedId, setReturnedId] = useState(id)
  const path = paths.job(returnedId)
  const resource = useApiResource(path, async (signal) => {
    const report = await getReport(path, signal)
    const jobId = stringValue(report.job_id, 'job_id')
    if (jobId.replaceAll('-', '').toLowerCase() !== id.replaceAll('-', '').toLowerCase())
      throw new Error('The service returned a different job ID.')
    stringValue(report.status, 'status')
    return report
  })
  const { data, refresh } = resource
  useEffect(() => {
    if (!data || !['queued', 'running'].includes(String(data.status))) return
    const timer = window.setTimeout(() => {
      if (data.job_id !== returnedId) setReturnedId(String(data.job_id))
      else refresh()
    }, 4000)
    return () => window.clearTimeout(timer)
  }, [data, returnedId, refresh])
  return (
    <Resource name="Retraining job" resource={resource}>
      {(report) => <ReportValue value={report} />}
    </Resource>
  )
}

export function Pipeline() {
  const [query, setQuery] = useSearchParams()
  const job = query.get('job_id') ?? ''
  const [input, setInput] = useState(job)
  const [error, setError] = useState('')
  function track(e: FormEvent) {
    e.preventDefault()
    if (!uuid.test(input.trim())) {
      setError('Enter the UUID returned by the retraining service.')
      return
    }
    setError('')
    setQuery({ job_id: input.trim() })
  }
  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Govern"
        title="Release pipeline"
        description="Dataset statistics, DVC pipeline status and historical retraining jobs."
      />
      <div className="grid gap-4 xl:grid-cols-2">
        <ReportPanel title="DVC pipeline status" path={paths.pipeline} />
        <DatasetOverview />
      </div>
      <Panel title="Retraining">
        <p className="text-sm text-ink-600">
          Starting a job requires an authenticated server-side administrator integration. Track an
          existing job using the ID returned by the backend.
        </p>
        <Button type="button" disabled>
          Start historical retraining
        </Button>
        <form onSubmit={track} className="flex flex-wrap items-end gap-3">
          <FormField
            id="job-id"
            label="Job ID"
            error={error || (job && !uuid.test(job) ? 'Invalid job ID in URL.' : '')}
            className="min-w-0 flex-1"
          >
            <TextInput
              id="job-id"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              required
              placeholder="Job UUID"
            />
          </FormField>
          <Button variant="secondary" type="submit">
            Track job
          </Button>
        </form>
        {uuid.test(job) && <JobStatus key={job} id={job} />}
      </Panel>
    </div>
  )
}
