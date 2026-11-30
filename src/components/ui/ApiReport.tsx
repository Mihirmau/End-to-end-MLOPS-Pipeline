import { Component, useState, type ReactNode } from 'react'
import { RefreshCw } from 'lucide-react'
import { Card, CardHeader } from './Card'
import { Button } from './Button'
import { EmptyState, ErrorState, LoadingState } from './States'
import { TableWrap, Table, Td, Th } from './table'
import { getReport } from '@/services/api'
import { useApiResource } from '@/hooks/useApiResource'
import type { Json, Report } from '@/services/contracts'

export function label(key: string) {
  return key.replaceAll('_', ' ')
}
export function display(value: Json | undefined): string {
  if (value === null || value === undefined) return '—'
  return String(value)
}

class ResponseBoundary extends Component<
  { children: ReactNode; retry: () => void },
  { message?: string }
> {
  state: { message?: string } = {}
  static getDerivedStateFromError(error: Error) {
    return { message: error.message }
  }
  render() {
    return this.state.message ? (
      <ErrorState
        title="Could not display the API response"
        description={this.state.message}
        onRetry={this.props.retry}
      />
    ) : (
      this.props.children
    )
  }
}

export function Resource<T>({
  resource,
  children,
  name,
}: {
  resource: ReturnType<typeof useApiResource<T>>
  children: (data: T) => ReactNode
  name: string
}) {
  if (resource.loading) return <LoadingState label={'Loading ' + name + '…'} />
  if (resource.error || resource.data === undefined)
    return (
      <ErrorState
        title={name + ' unavailable'}
        description={resource.error}
        onRetry={resource.refresh}
      />
    )
  return (
    <ResponseBoundary retry={resource.refresh}>
      <Render data={resource.data} render={children} />
    </ResponseBoundary>
  )
}
function Render<T>({ data, render }: { data: T; render: (data: T) => ReactNode }) {
  return render(data)
}

export function Panel({
  title,
  children,
  action,
}: {
  title: string
  children: ReactNode
  action?: ReactNode
}) {
  return (
    <Card className="min-w-0">
      <CardHeader title={title} action={action} />
      <div className="min-w-0 space-y-4 p-4 sm:p-5">{children}</div>
    </Card>
  )
}

export function ReportPanel({
  title,
  path,
  children,
}: {
  title: string
  path: string
  children?: (report: Report) => ReactNode
}) {
  const resource = useApiResource(path, (signal) => getReport(path, signal))
  return (
    <Panel
      title={title}
      action={
        <Button
          variant="ghost"
          size="sm"
          type="button"
          disabled={resource.loading}
          aria-label={'Refresh ' + title}
          title={'Refresh GET ' + path}
          onClick={resource.refresh}
        >
          <RefreshCw size={14} aria-hidden="true" />
        </Button>
      }
    >
      <Resource resource={resource} name={title}>
        {children ?? ((data) => <ReportValue value={data} />)}
      </Resource>
    </Panel>
  )
}

export function Rows({
  rows,
  columns,
  action,
}: {
  rows: Report[]
  columns?: string[]
  action?: (row: Report) => ReactNode
}) {
  const [page, setPage] = useState(0)
  if (!rows.length) return <EmptyState title="No records reported" />
  const keys = columns ?? [...new Set(rows.flatMap((row) => Object.keys(row)))]
  const size = 12
  const last = Math.ceil(rows.length / size) - 1
  const current = Math.min(page, last)
  return (
    <div className="min-w-0">
      <TableWrap>
        <Table>
          <thead>
            <tr>
              {action && <Th>Details</Th>}
              {keys.map((k) => (
                <Th key={k}>{label(k)}</Th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.slice(current * size, (current + 1) * size).map((row, i) => (
              <tr key={i}>
                {action && <Td>{action(row)}</Td>}
                {keys.map((k) => (
                  <Td key={k}>
                    <ReportValue value={row[k]} />
                  </Td>
                ))}
              </tr>
            ))}
          </tbody>
        </Table>
      </TableWrap>
      {last > 0 && (
        <div className="mt-3 flex items-center justify-end gap-3 text-xs">
          <Button
            size="sm"
            variant="secondary"
            disabled={!current}
            onClick={() => setPage(current - 1)}
          >
            Previous
          </Button>
          {current + 1} / {last + 1}
          <Button
            size="sm"
            variant="secondary"
            disabled={current === last}
            onClick={() => setPage(current + 1)}
          >
            Next
          </Button>
        </div>
      )}
    </div>
  )
}

export function ReportValue({ value }: { value: Json | undefined }) {
  if (Array.isArray(value)) {
    if (!value.length) return <span className="text-ink-400">No entries reported</span>
    if (value.every((v) => v !== null && typeof v === 'object' && !Array.isArray(v)))
      return <Rows rows={value as Report[]} />
    return (
      <ul className="space-y-1">
        {value.map((v, i) => (
          <li key={i}>
            <ReportValue value={v} />
          </li>
        ))}
      </ul>
    )
  }
  if (value && typeof value === 'object') {
    if (!Object.keys(value).length) return <span className="text-ink-400">No entries reported</span>
    return (
      <dl className="divide-y divide-line text-[12px]">
        {Object.entries(value).map(([key, v]) => {
          const nested = v !== null && typeof v === 'object'
          return (
            <div
              key={key}
              className={
                nested
                  ? 'min-w-0 py-2'
                  : 'grid grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] gap-3 py-2'
              }
            >
              <dt className="font-medium text-ink-500 first-letter:uppercase">{label(key)}</dt>
              <dd className={'min-w-0 break-words text-ink-900 ' + (nested ? 'mt-2' : '')}>
                <ReportValue value={v} />
              </dd>
            </div>
          )
        })}
      </dl>
    )
  }
  return <span className="break-words">{display(value)}</span>
}
