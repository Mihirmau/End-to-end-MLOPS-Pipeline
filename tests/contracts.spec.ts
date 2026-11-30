import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { buildApplication, prediction, schemaFields } from '@/services/contracts'
import result from './fixtures/predict.json'
import sample from './fixtures/predict-request.json'

const spec = JSON.parse(readFileSync('openapi/fairlend.openapi.json', 'utf8'))
const defs = JSON.parse(
  JSON.stringify(spec.components.schemas).replaceAll('#/components/schemas/', '#/$defs/'),
)
const fields = schemaFields({ ...defs.PredictionRequest, $defs: defs })
const inputs = Object.fromEntries(
  Object.entries(sample.applicant).map(([k, v]) => ['applicant.' + k, String(v)]),
)
describe('prediction contract', () => {
  it('uses the exact aliases and categorical codes from the service', () => {
    const values = {
      ...inputs,
      'audit.Gender': 'Male',
      'audit.age': '35-44',
      'applicant.income': '0',
    }
    const { payload, errors } = buildApplication(fields, values)
    expect(errors).toEqual({})
    expect(payload.audit).toEqual({ Gender: 'Male', age: '35-44' })
    expect(payload.applicant).toEqual({ ...sample.applicant, income: 0 })
    expect(payload.applicant).not.toHaveProperty('Gender')
    expect(payload.applicant).not.toHaveProperty('age')
  })
  it('preserves nullable blanks and omits an empty audit object', () => {
    const { payload, errors } = buildApplication(fields, { ...inputs, 'applicant.income': '' })
    expect(errors).toEqual({})
    expect(payload.applicant.income).toBeNull()
    expect(payload).not.toHaveProperty('audit')
  })
  it.each([
    ['loan_amount', ''],
    ['term', '200.1'],
    ['Credit_Score', '499'],
    ['Security_Type', 'Indirect'],
    ['total_units', '1'],
  ])('identifies invalid %s', (key, value) => {
    expect(
      buildApplication(fields, { ...inputs, ['applicant.' + key]: value }).errors[
        'applicant.' + key
      ],
    ).toBeTruthy()
  })
  it('preserves a zero probability and a false approval flag', () => {
    expect(prediction(result)).toMatchObject({ default_probability: 0, production_approved: false })
  })
  it.each([null, -0.01, 1.01, '0'])('rejects invalid probability %s', (value) => {
    expect(() => prediction({ ...result, default_probability: value })).toThrow()
  })
  it('rejects a schema assigning audit fields to the predictive section', () => {
    const definitions = structuredClone(defs)
    definitions.ApplicantInput.properties.age = { type: 'string' }
    expect(() => schemaFields({ ...defs.PredictionRequest, $defs: definitions })).toThrow(
      'audit attribute',
    )
  })
})
