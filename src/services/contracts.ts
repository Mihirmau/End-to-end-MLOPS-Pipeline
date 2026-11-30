export type Json = string | number | boolean | null | Json[] | Report
export interface Report {
  [key: string]: Json
}
export type Inputs = Record<string, string | number | null>
export interface Application {
  applicant: Inputs
  audit?: Inputs | null
}

export function object(value: unknown, path: string): Report {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw new Error(`Expected an object at ${path}.`)
  return value as Report
}

export function records(value: unknown, path: string): Report[] {
  if (!Array.isArray(value)) throw new Error(`Expected an array at ${path}.`)
  return value.map((row, index) => object(row, `${path}[${index}]`))
}

export function numeric(value: unknown, path: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value))
    throw new Error(`Expected a number at ${path}.`)
  return value
}

export function stringValue(value: unknown, path: string): string {
  if (typeof value !== 'string' || !value.length) throw new Error(`Expected text at ${path}.`)
  return value
}

export interface Prediction extends Report {
  prediction_id: string
  default_probability: number
  timestamp: string
  risk_category: string
  recommendation: string
}

export function prediction(value: unknown): Prediction {
  const row = object(value, 'prediction')
  for (const key of [
    'prediction_id',
    'timestamp',
    'risk_category',
    'recommendation',
    'model_name',
    'model_sha256',
    'deployment_mode',
  ])
    stringValue(row[key], key)
  const probability = numeric(row.default_probability, 'default_probability')
  if (probability < 0 || probability > 1) throw new Error('default_probability is outside [0, 1].')
  if (row.predicted_class !== 0 && row.predicted_class !== 1)
    throw new Error('Invalid predicted_class.')
  if (typeof row.production_approved !== 'boolean')
    throw new Error('Missing production_approved flag.')
  if (typeof row.model_version !== 'string' && typeof row.model_version !== 'number')
    throw new Error('Missing model_version.')
  numeric(row.inference_time_ms, 'inference_time_ms')
  numeric(row.decision_threshold, 'decision_threshold')
  return row as Prediction
}

export interface Field {
  key: string
  section: 'applicant' | 'audit'
  type: 'string' | 'integer' | 'number'
  required: boolean
  nullable: boolean
  options?: string[]
  min?: number
  max?: number
}

export function schemaFields(schema: Report): Field[] {
  const defs = object(schema.$defs, '$defs')
  const root = object(schema.properties, 'properties')
  return (['applicant', 'audit'] as const).flatMap((section) => {
    const field = object(root[section], section)
    const variants = field.anyOf ? records(field.anyOf, section) : [field]
    const ref = variants.find((v) => typeof v.$ref === 'string')?.$ref
    if (typeof ref !== 'string' || !ref.startsWith('#/$defs/'))
      throw new Error(`Unrecognized ${section} schema.`)
    const model = object(defs[ref.slice(8)], ref)
    return Object.entries(object(model.properties, ref)).map(([key, entry]) => {
      const property = object(entry, key)
      const types = property.anyOf ? records(property.anyOf, key) : [property]
      const def = types.find((v) => v.type !== 'null')
      if (!def || (def.type !== 'integer' && def.type !== 'number' && def.type !== 'string'))
        throw new Error(`Unsupported field type for ${key}.`)
      if (def.enum && (!Array.isArray(def.enum) || !def.enum.every((v) => typeof v === 'string')))
        throw new Error(`Invalid categories for ${key}.`)
      if (section === 'applicant' && ['Gender', 'age'].includes(key))
        throw new Error(`Unexpected audit attribute in applicant schema: ${key}.`)
      return {
        key,
        section,
        type: def.type,
        required: Array.isArray(model.required) && model.required.includes(key),
        nullable: types.some((v) => v.type === 'null'),
        options: def.enum as string[] | undefined,
        min: typeof def.minimum === 'number' ? def.minimum : undefined,
        max: typeof def.maximum === 'number' ? def.maximum : undefined,
      } satisfies Field
    })
  })
}

export function buildApplication(fields: Field[], values: Record<string, string>) {
  const payload: Application = { applicant: {} }
  const errors: Record<string, string> = {}
  for (const field of fields) {
    const id = field.section + '.' + field.key
    const raw = values[id] ?? ''
    if (raw === '') {
      if (field.required && !field.nullable) errors[id] = 'This field is required.'
      else if (field.section === 'applicant' && field.nullable) payload.applicant[field.key] = null
      continue
    }
    const value = field.type === 'string' ? raw : Number(raw)
    if (field.options && !field.options.includes(raw)) errors[id] = 'Select a listed category.'
    if (typeof value === 'number') {
      if (!Number.isFinite(value) || (field.type === 'integer' && !Number.isInteger(value)))
        errors[id] = 'Enter a valid ' + field.type + '.'
      else if (field.min !== undefined && value < field.min)
        errors[id] = 'Minimum value is ' + field.min + '.'
      else if (field.max !== undefined && value > field.max)
        errors[id] = 'Maximum value is ' + field.max + '.'
    }
    if (field.section === 'audit') (payload.audit ??= {})[field.key] = value
    else payload.applicant[field.key] = value
  }
  return { payload, errors }
}
