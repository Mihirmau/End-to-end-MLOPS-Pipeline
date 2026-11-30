import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { PageHeader } from '@/components/ui/PageHeader'
import { EmptyState } from '@/components/ui/States'
import { FormField, SelectInput } from '@/components/ui/form'
import { Panel, ReportPanel, ReportValue, Resource } from '@/components/ui/ApiReport'
import { ImportanceChart } from '@/components/charts/ImportanceChart'
import { WaterfallChart } from '@/components/charts/WaterfallChart'
import { getHistory, getPlot, paths } from '@/services/api'
import { numeric, records, stringValue } from '@/services/contracts'
import { useApiResource } from '@/hooks/useApiResource'

export function LocalExplanation({ id }: { id: string }) {
  return (
    <ReportPanel title="Local SHAP explanation" path={paths.explanation(id)}>
      {(report) => {
        if (report.prediction_id !== id)
          throw new Error('The explanation belongs to a different prediction.')
        const { base_probability, default_probability, contributions, ...details } = report
        const rows = records(contributions, 'contributions').map((row) => ({
          feature: stringValue(row.feature, 'feature'),
          displayValue: String(row.value ?? 'Unspecified'),
          shapValue: numeric(row.shap_value, 'shap_value'),
          direction: stringValue(row.direction, 'direction'),
        }))
        return (
          <>
            {rows.length ? (
              <WaterfallChart
                explanation={{
                  baseValue: numeric(base_probability, 'base_probability'),
                  outputValue: numeric(default_probability, 'default_probability'),
                  contributions: rows,
                }}
              />
            ) : (
              <EmptyState title="No SHAP contributions reported" />
            )}
            <ReportValue value={details} />
          </>
        )
      }}
    </ReportPanel>
  )
}

function Plot({ blob }: { blob: Blob }) {
  const [url, setUrl] = useState('')
  useEffect(() => {
    const image = URL.createObjectURL(blob)
    setUrl(image)
    return () => URL.revokeObjectURL(image)
  }, [blob])
  return url ? (
    <img
      src={url}
      className="mx-auto h-auto max-w-full"
      alt="Backend global SHAP feature importance plot"
    />
  ) : null
}

export function Explainability() {
  const history = useApiResource(paths.history, getHistory)
  const plot = useApiResource(paths.plot, getPlot)
  const [query, setQuery] = useSearchParams()
  const id = query.get('application') ?? history.data?.[0]?.prediction_id
  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Explain"
        title="SHAP explainability"
        description="Explore feature importance across the evaluation sample and contributions to an individual risk estimate."
      />
      <div className="grid gap-4 xl:grid-cols-2">
        <ReportPanel title="Global feature importance" path={paths.global}>
          {(report) => {
            const { feature_importance, ...details } = report
            const data = records(feature_importance, 'feature_importance').map((row) => ({
              feature: stringValue(row.feature, 'feature'),
              meanAbsShap: numeric(row.mean_abs_shap, 'mean_abs_shap'),
            }))
            return (
              <>
                {data.length ? (
                  <ImportanceChart data={data} />
                ) : (
                  <EmptyState title="No features reported" />
                )}
                <ReportValue value={details} />
              </>
            )
          }}
        </ReportPanel>
        <Panel title="Global SHAP plot">
          <Resource name="SHAP image" resource={plot}>
            {(blob) => <Plot blob={blob} />}
          </Resource>
        </Panel>
      </div>
      <Panel title="Application selector">
        <Resource name="Prediction history" resource={history}>
          {(rows) =>
            rows.length ? (
              <FormField id="shap-id" label="Saved prediction">
                <SelectInput
                  id="shap-id"
                  value={id ?? ''}
                  options={rows.map((row) => ({
                    value: row.prediction_id,
                    label: row.prediction_id + ' · ' + row.timestamp,
                  }))}
                  onChange={(e) => setQuery({ application: e.target.value })}
                />
              </FormField>
            ) : (
              <EmptyState title="No saved predictions" />
            )
          }
        </Resource>
      </Panel>
      {id && <LocalExplanation id={id} />}
    </div>
  )
}
