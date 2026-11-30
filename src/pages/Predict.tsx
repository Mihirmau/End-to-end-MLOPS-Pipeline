import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ChevronDown, ClipboardList, Sparkles, Activity } from 'lucide-react'
import { PageHeader } from '@/components/ui/PageHeader'
import { Button, buttonStyles } from '@/components/ui/Button'
import { Card, CardHeader } from '@/components/ui/Card'
import { ProgressBar } from '@/components/ui/Progress'
import { Badge } from '@/components/ui/Badge'
import { MetricCard } from '@/components/ui/MetricCard'
import { FormField, SelectInput, TextInput } from '@/components/ui/form'
import { EmptyState, ErrorState } from '@/components/ui/States'
import { useApp } from '@/context/AppContext'
import { display, Panel, ReportValue, Resource, Rows } from '@/components/ui/ApiReport'
import {
  getHistory,
  getPrediction,
  getSamples,
  getSchema,
  normaliseApiError,
  paths,
  postPredict,
  saveFeedback,
} from '@/services/api'
import {
  buildApplication,
  object,
  type Field,
  type Prediction,
  type Report,
} from '@/services/contracts'
import { useApiResource } from '@/hooks/useApiResource'
import { formatFeatureName, formatPercent } from '@/lib/utils'
import { LocalExplanation } from './Explainability'

/** The only inputs an analyst has to type; every other schema field is pre-filled. */
const ESSENTIAL_KEYS = ['loan_amount', 'income', 'Credit_Score']
const isEssential = (field: Field) =>
  field.section === 'applicant' && ESSENTIAL_KEYS.includes(field.key)

function Result({ data }: { data: Prediction }) {
  const { default_probability, risk_category, recommendation, ...details } = data
  return (
    <Panel title="Academic credit-risk estimate">
      <div className="grid gap-3 sm:grid-cols-3" aria-live="polite">
        <MetricCard
          label="Default probability"
          value={formatPercent(default_probability, 2)}
          icon={Activity}
        />
        <MetricCard
          label="Risk category"
          value={
            <Badge
              dot
              tone={
                risk_category === 'high'
                  ? 'danger'
                  : risk_category === 'medium'
                    ? 'warning'
                    : 'neutral'
              }
            >
              {risk_category}
            </Badge>
          }
        />
        <MetricCard
          label="Recommendation"
          value={<span className="break-all text-lg">{recommendation}</span>}
        />
      </div>
      <ProgressBar value={default_probability} label="Estimated probability of default" />
      <ReportValue value={details} />
      <Link
        className={buttonStyles({ variant: 'secondary', size: 'sm' })}
        to={'/explainability?application=' + encodeURIComponent(data.prediction_id)}
      >
        <Sparkles size={14} />
        Open explainability
      </Link>
    </Panel>
  )
}

function Feedback({ id, onSaved }: { id: string; onSaved: () => void }) {
  const [outcome, setOutcome] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  async function submit(e: FormEvent) {
    e.preventDefault()
    if (busy || !outcome) return
    setBusy(true)
    try {
      const result = await saveFeedback(id, Number(outcome))
      setMessage(display(result.status))
      onSaved()
    } catch (error) {
      setMessage(normaliseApiError(error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <Panel title="Simulated outcome feedback">
      <form onSubmit={submit} className="space-y-3">
        <FormField id="feedback" label="Simulated outcome" hint="Feedback is unverified.">
          <SelectInput
            id="feedback"
            value={outcome}
            required
            onChange={(e) => setOutcome(e.target.value)}
            options={[
              { value: '0', label: '0 · Non-default' },
              { value: '1', label: '1 · Default' },
            ]}
          />
        </FormField>
        <Button loading={busy} disabled={outcome === ''} type="submit">
          Record feedback
        </Button>
        <p role="status" className="text-xs">
          {message}
        </p>
      </form>
    </Panel>
  )
}

function HistoryEntry({ id, refreshHistory }: { id: string; refreshHistory: () => void }) {
  const resource = useApiResource(paths.detail(id), (signal) => getPrediction(id, signal))
  return (
    <Resource name="Prediction details" resource={resource}>
      {(data) => (
        <div className="space-y-4">
          <Result data={data} />
          <LocalExplanation id={id} />
          <Feedback
            id={id}
            onSaved={() => {
              resource.refresh()
              refreshHistory()
            }}
          />
        </div>
      )}
    </Resource>
  )
}

function ApplicationForm({
  fields,
  onResult,
  onSubmitStart,
}: {
  fields: Field[]
  onSubmitStart: () => void
  onResult: (value: Prediction) => void
}) {
  const samples = useApiResource(paths.samples, getSamples)
  const [values, setValues] = useState<Record<string, string>>({})
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [showOther, setShowOther] = useState(false)
  const [loaded, setLoaded] = useState('')
  const prefilled = useRef(false)

  const fill = useCallback(
    (row: Report, name: string) => {
      const applicant = object(row.applicant, 'sample.applicant')
      const audit = row.audit ? object(row.audit, 'sample.audit') : {}
      const next: Record<string, string> = {}
      for (const field of fields) {
        const value = (field.section === 'audit' ? audit : applicant)[field.key]
        if (value != null) next[field.section + '.' + field.key] = String(value)
      }
      setValues(next)
      setErrors({})
      setError('')
      setLoaded(name)
    },
    [fields],
  )

  // Pre-fill the advanced attributes once, from the backend's own synthetic sample.
  useEffect(() => {
    if (prefilled.current || !samples.data?.length) return
    const preferred =
      samples.data.find((row) => String(row.name ?? '').toLowerCase().includes('applicant a')) ??
      samples.data[0]
    try {
      fill(preferred, display(preferred.name))
      prefilled.current = true
    } catch (cause) {
      setError(normaliseApiError(cause).message)
    }
  }, [samples.data, fill])

  // Any validation problem in a hidden attribute should reveal that panel.
  useEffect(() => {
    const hidden = Object.keys(errors).filter((key) => !ESSENTIAL_KEYS.includes(key.split('.')[1]))
    if (hidden.length) setShowOther(true)
  }, [errors])

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    const validated = buildApplication(fields, values)
    setError('')
    setErrors(validated.errors)
    const invalid = Object.keys(validated.errors)[0]
    if (invalid) {
      if (!ESSENTIAL_KEYS.includes(invalid.split('.')[1])) setShowOther(true)
      document.getElementById(invalid)?.focus()
      return
    }
    setBusy(true)
    onSubmitStart()
    try {
      onResult(await postPredict(validated.payload))
    } catch (cause) {
      const failure = normaliseApiError(cause)
      setError(failure.message)
      setErrors(failure.fields)
      document.getElementById(Object.keys(failure.fields)[0])?.focus()
    } finally {
      setBusy(false)
    }
  }

  function renderField(field: Field) {
    const id = field.section + '.' + field.key
    const change = (value: string) => {
      setValues((current) => ({ ...current, [id]: value }))
      setErrors((current) => ({ ...current, [id]: '' }))
    }
    const common = {
      id,
      name: field.key,
      value: values[id] ?? '',
      invalid: !!errors[id],
      required: field.required && !field.nullable,
    }
    return (
      <FormField
        key={id}
        id={id}
        label={formatFeatureName(field.key)}
        required={common.required}
        error={errors[id]}
        hint={field.min != null && field.max != null ? field.min + ' – ' + field.max : undefined}
      >
        {field.options ? (
          <SelectInput
            {...common}
            onChange={(e) => change(e.target.value)}
            options={field.options.map((value) => ({ value, label: value }))}
            placeholder={field.nullable ? 'Unspecified' : 'Select an option'}
          />
        ) : (
          <TextInput
            {...common}
            type={field.type === 'string' ? 'text' : 'number'}
            step={field.type === 'integer' ? 1 : 'any'}
            min={field.min}
            max={field.max}
            onChange={(e) => change(e.target.value)}
          />
        )}
      </FormField>
    )
  }

  const essentials = fields.filter(isEssential)
  const other = fields.filter((field) => !isEssential(field))

  return (
    <Card>
      <CardHeader
        title="Score an application"
        description="Enter three figures. All other attributes are pre-filled from the backend's synthetic example and can be edited below."
        icon={ClipboardList}
      />
      <form onSubmit={submit} noValidate className="space-y-5 p-4 sm:p-5">
        <fieldset disabled={busy} className="min-w-0 space-y-5">
          <Resource name="Synthetic applicants" resource={samples}>
            {(rows) =>
              rows.length ? (
                <div className="space-y-2">
                  <p className="text-[12px] font-semibold text-ink-700">Start from an API sample</p>
                  <div className="flex flex-wrap gap-2">
                    {rows.map((row, i) => (
                      <Button
                        key={i}
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => {
                          try {
                            fill(row, display(row.name))
                          } catch (cause) {
                            setError(normaliseApiError(cause).message)
                          }
                        }}
                      >
                        Load {display(row.name)}
                      </Button>
                    ))}
                  </div>
                  <p className="text-[11px] text-ink-400">
                    {loaded
                      ? 'Loaded “' + loaded + '” from GET /samples. Adjust any value that differs.'
                      : 'Values come from GET /samples on the API.'}
                  </p>
                </div>
              ) : (
                <p className="text-sm text-ink-500">
                  No synthetic applicants available. Fill in the fields below.
                </p>
              )
            }
          </Resource>
          <fieldset>
            <legend className="mb-3 text-sm font-semibold">Required inputs</legend>
            <div className="grid gap-4 sm:grid-cols-3">{essentials.map(renderField)}</div>
          </fieldset>
          <div className="rounded-xl border border-line bg-ink-50/40">
            <button
              type="button"
              aria-expanded={showOther}
              onClick={() => setShowOther((value) => !value)}
              className="flex w-full items-center justify-between gap-3 px-3 py-2.5 text-left text-[12.5px] font-semibold text-ink-800"
            >
              <span>Other applicant details · {other.length} fields</span>
              <span className="flex items-center gap-1 text-[11px] font-medium text-ink-500">
                {showOther ? 'Hide' : 'Show'}
                <ChevronDown
                  size={13}
                  aria-hidden="true"
                  className={showOther ? 'rotate-180 transition-transform' : 'transition-transform'}
                />
              </span>
            </button>
            {showOther && (
              <div className="space-y-5 border-t border-line px-3 py-4">
                <p className="text-[11px] text-ink-400">
                  Pre-filled from the selected API sample. Change any value that differs for this
                  applicant.
                </p>
                <fieldset>
                  <legend className="mb-3 text-[12.5px] font-semibold">
                    Applicant attributes
                  </legend>
                  <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                    {other.filter((field) => field.section === 'applicant').map(renderField)}
                  </div>
                </fieldset>
                <fieldset>
                  <legend className="mb-3 text-[12.5px] font-semibold">
                    Optional fairness audit
                  </legend>
                  <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                    {other.filter((field) => field.section === 'audit').map(renderField)}
                  </div>
                </fieldset>
              </div>
            )}
          </div>
          {error && (
            <p role="alert" className="rounded-xl bg-danger-soft p-3 text-sm text-rose-800">
              {error}
            </p>
          )}
          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" loading={busy}>
              Score application
            </Button>
            <p className="text-[11px] text-ink-400">
              Academic credit-risk estimate only — not a lending decision.
            </p>
          </div>
        </fieldset>
      </form>
    </Card>
  )
}

export function Predict() {
  const { health } = useApp()
  const schema = useApiResource(paths.schema, getSchema)
  const history = useApiResource(paths.history, getHistory)
  const [result, setResult] = useState<Prediction>()
  const [query, setQuery] = useSearchParams()
  const selected = query.get('entry')
  const resultRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (selected || result) resultRef.current?.scrollIntoView({ block: 'start' })
  }, [selected, result])
  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Assess"
        title="Score a loan application"
        description="Estimate the probability of default for academic credit-risk assessment. Lending decisions require separate review."
      />
      {health.error && (
        <ErrorState
          title="Scoring service unavailable"
          description={health.error}
          onRetry={health.refresh}
        />
      )}
      <div className="grid gap-4 xl:grid-cols-12">
        <div className="min-w-0 space-y-4 xl:col-span-8">
          <div ref={resultRef} className="scroll-mt-20 space-y-4">
            {selected ? (
              <HistoryEntry key={selected} id={selected} refreshHistory={history.refresh} />
            ) : result ? (
              <>
                <Result data={result} />
                <LocalExplanation id={result.prediction_id} />
              </>
            ) : (
              <EmptyState
                icon={ClipboardList}
                title="No application selected"
                description="Submit the form or open a prediction from history."
              />
            )}
          </div>
          <Resource name="Applicant schema" resource={schema}>
            {(fields) => (
              <ApplicationForm
                fields={fields}
                onSubmitStart={() => {
                  setResult(undefined)
                  setQuery({})
                }}
                onResult={(data) => {
                  setResult(data)
                  setQuery({})
                  history.refresh()
                }}
              />
            )}
          </Resource>
        </div>
        <aside className="min-w-0 xl:col-span-4">
          <Panel title="Prediction history">
            <Button type="button" variant="secondary" size="sm" onClick={history.refresh}>
              Refresh history
            </Button>
            <Resource name="Prediction history" resource={history}>
              {(rows) =>
                rows.length ? (
                  <Rows
                    rows={rows}
                    columns={['timestamp', 'risk_category']}
                    action={(row) => (
                      <Link
                        className="font-semibold text-brand-700"
                        aria-label={'Open prediction ' + row.prediction_id}
                        to={'?entry=' + encodeURIComponent(String(row.prediction_id))}
                      >
                        Open
                      </Link>
                    )}
                  />
                ) : (
                  <EmptyState title="No predictions recorded" />
                )
              }
            </Resource>
          </Panel>
        </aside>
      </div>
    </div>
  )
}
