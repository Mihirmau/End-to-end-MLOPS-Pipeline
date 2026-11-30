import axios, { isAxiosError } from 'axios'
import { API_CONFIG } from '@/config/env'
import { object, prediction, records, schemaFields, type Application } from './contracts'

export const apiClient = axios.create({
  baseURL: API_CONFIG.baseUrl,
  timeout: API_CONFIG.timeoutMs,
})

export class ApiError extends Error {
  readonly status: number | null
  readonly fields: Record<string, string>
  constructor(message: string, status: number | null, fields: Record<string, string> = {}) {
    super(message)
    this.status = status
    this.fields = fields
  }
}

export function normaliseApiError(error: unknown): ApiError {
  if (error instanceof ApiError) return error
  if (!isAxiosError(error))
    return new ApiError(error instanceof Error ? error.message : 'Request failed.', null)
  const status = error.response?.status ?? null
  const data = error.response?.data
  const detail = data?.detail ?? data
  const fields: Record<string, string> = {}
  let reason: string
  if (Array.isArray(detail)) {
    reason = detail
      .map((entry) => {
        const key = Array.isArray(entry?.loc)
          ? entry.loc.filter((part: unknown) => part !== 'body').join('.')
          : ''
        const msg = String(entry?.msg ?? 'Invalid value')
        if (key) fields[key] = msg
        return key ? key + ': ' + msg : msg
      })
      .join(' · ')
  } else if (typeof detail === 'string' && detail.length) reason = detail
  else if (detail && typeof detail === 'object') reason = JSON.stringify(detail)
  else reason = error.code === 'ECONNABORTED'
    ? 'Request timed out.'
    : !status
      ? `Cannot reach ${API_CONFIG.baseUrl}. Start the local services with npm run start:local.`
      : error.message
  return new ApiError((status ? 'HTTP ' + status + ' · ' : '') + reason, status, fields)
}

function part(value: string) {
  return encodeURIComponent(value)
}
export const paths = {
  health: '/health',
  dashboard: '/dashboard',
  system: '/system/status',
  schema: '/schema',
  samples: '/samples',
  predict: '/predict',
  history: '/predictions',
  global: '/explain/global',
  plot: '/explain/global/plot',
  performance: '/models/performance',
  comparison: '/models/comparison',
  fairness: '/fairness',
  fairnessComparison: '/fairness/comparison',
  experiments: '/experiments',
  trials: '/optimization/trials',
  registry: '/registry',
  active: '/registry/active',
  data: '/data/summary',
  pipeline: '/pipeline/status',
  monitoring: '/monitoring',
  drift: '/monitoring/drift',
  alerts: '/monitoring/alerts',
  detail: (id: string) => '/predictions/' + part(id),
  explanation: (id: string) => '/predictions/' + part(id) + '/explanation',
  feedback: (id: string) => '/predictions/' + part(id) + '/feedback',
  run: (id: string) => '/experiments/' + part(id),
  gates: (version: string) => '/registry/' + part(version) + '/gates',
  job: (id: string) => '/jobs/' + part(id),
} as const

export async function getReport(path: string, signal?: AbortSignal) {
  // These reports read large CSV extracts or hash DVC outputs on the server.
  const heavy = path === paths.pipeline || path === paths.data || path === paths.comparison
  const slow = path.endsWith('/explanation')
  const timeout = slow
    ? Math.max(API_CONFIG.timeoutMs, 180000)
    : heavy
      ? Math.max(API_CONFIG.timeoutMs, 60000)
      : API_CONFIG.timeoutMs
  const response = await apiClient.get<unknown>(path, { signal, timeout })
  return object(response.data, path)
}
export async function getSchema(signal?: AbortSignal) {
  return schemaFields(await getReport(paths.schema, signal))
}
export async function getSamples(signal?: AbortSignal) {
  return records((await getReport(paths.samples, signal)).samples, 'samples')
}
export async function postPredict(payload: Application) {
  return prediction((await apiClient.post(paths.predict, payload)).data)
}
export async function getHistory(signal?: AbortSignal) {
  return records((await apiClient.get(paths.history, { signal })).data, paths.history).map(
    prediction,
  )
}
export async function getPrediction(id: string, signal?: AbortSignal) {
  const result = prediction(await getReport(paths.detail(id), signal))
  if (result.prediction_id !== id)
    throw new Error('The returned prediction ID does not match the requested entry.')
  return result
}
export async function saveFeedback(id: string, outcome: number) {
  return object(
    (await apiClient.post(paths.feedback(id), { actual_default: outcome })).data,
    'feedback',
  )
}
export async function getPlot(signal?: AbortSignal) {
  try {
    const result = await apiClient.get<Blob>(paths.plot, { responseType: 'blob', signal })
    if (result.data.type.split(';')[0] !== 'image/png')
      throw new Error('The SHAP endpoint returned an unexpected image format.')
    return result.data
  } catch (error) {
    if (isAxiosError(error) && error.response?.data instanceof Blob) {
      const body = await error.response.data.text()
      try {
        error.response.data = JSON.parse(body)
      } catch {
        error.response.data = body
      }
    }
    throw error
  }
}
