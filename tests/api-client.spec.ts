import { afterEach, describe, expect, it } from 'vitest'
import { AxiosError, AxiosHeaders, type InternalAxiosRequestConfig } from 'axios'
import {
  getHistory,
  getPlot,
  getPrediction,
  getReport,
  getSamples,
  getSchema,
  normaliseApiError,
  paths,
  postPredict,
  saveFeedback,
  apiClient,
} from '@/services/api'
import { readFileSync } from 'node:fs'
import prediction from './fixtures/predict.json'
import sample from './fixtures/predict-request.json'
import type { PredictionRequest } from '@/types/api.generated'

const spec = JSON.parse(readFileSync('openapi/fairlend.openapi.json', 'utf8'))
const original = apiClient.defaults.adapter
afterEach(() => {
  apiClient.defaults.adapter = original
})
function respond(data: unknown) {
  const calls: InternalAxiosRequestConfig[] = []
  apiClient.defaults.adapter = async (config) => {
    calls.push(config)
    return { status: 200, statusText: 'OK', headers: new AxiosHeaders(), data, config }
  }
  return calls
}
const schema = JSON.parse(
  JSON.stringify(spec.components.schemas).replaceAll('#/components/schemas/', '#/$defs/'),
)
describe('FastAPI wiring', () => {
  it.each(
    Object.entries(paths).filter(
      ([, p]) =>
        typeof p === 'string' && p !== paths.predict && p !== paths.plot && p !== paths.history,
    ),
  )('GET %s exists in OpenAPI', async (_, path) => {
    const calls = respond({})
    await getReport(String(path))
    expect(spec.paths['/api/v1' + calls[0].url]?.get).toBeDefined()
    expect(calls[0].method).toBe('get')
  })
  it('builds fields from GET /schema and reads GET /samples', async () => {
    const calls = respond({ ...schema.PredictionRequest, $defs: schema })
    expect((await getSchema()).filter((f) => f.section === 'applicant')).toHaveLength(22)
    expect(calls[0].url).toBe('/schema')
    respond({ samples: [{ name: 'Example', applicant: sample.applicant }] })
    expect(await getSamples()).toHaveLength(1)
  })
  it('posts the wrapped payload, follows the saved ID, and uses the history array', async () => {
    const calls = respond(prediction)
    const result = await postPredict(sample as PredictionRequest)
    expect(calls[0].method).toBe('post')
    expect(calls[0].url).toBe('/predict')
    expect(JSON.parse(calls[0].data)).toEqual(sample)
    await getPrediction(result.prediction_id)
    await getReport(paths.explanation(result.prediction_id))
    expect(calls.slice(1).map((c) => c.url)).toEqual([
      '/predictions/' + result.prediction_id,
      '/predictions/' + result.prediction_id + '/explanation',
    ])
    const history = respond([prediction])
    expect((await getHistory())[0].default_probability).toBe(0)
    expect(history[0].url).toBe('/predictions')
  })
  it('checks history shape and detail identity', async () => {
    respond({ predictions: [] })
    await expect(getHistory()).rejects.toThrow('array')
    respond(prediction)
    await expect(getPrediction('unrelated')).rejects.toThrow('ID')
  })
  it('requests the binary plot and rejects a JSON success body', async () => {
    const calls = respond(new Blob(['test'], { type: 'image/png' }))
    expect((await getPlot()).type).toBe('image/png')
    expect(calls[0].responseType).toBe('blob')
    respond(new Blob(['{}'], { type: 'application/json' }))
    await expect(getPlot()).rejects.toThrow('image')
  })
  it('posts simulated non-default feedback without losing zero', async () => {
    const calls = respond({ status: 'feedback_recorded' })
    await saveFeedback('FL-test', 0)
    expect(calls[0].url).toBe('/predictions/FL-test/feedback')
    expect(JSON.parse(calls[0].data)).toEqual({ actual_default: 0 })
  })
  it.each([401, 404, 409, 503])('preserves service rejection %i', (status) => {
    const error = Object.assign(new AxiosError(), {
      response: { status, data: { detail: 'Backend reason' } },
    })
    expect(normaliseApiError(error).message).toContain('Backend reason')
  })
  it('keeps FastAPI validation locations', () => {
    const error = Object.assign(new AxiosError(), {
      response: {
        status: 422,
        data: { detail: [{ loc: ['body', 'applicant', 'Credit_Score'], msg: 'Invalid score' }] },
      },
    })
    expect(normaliseApiError(error).fields).toEqual({ 'applicant.Credit_Score': 'Invalid score' })
  })
})
