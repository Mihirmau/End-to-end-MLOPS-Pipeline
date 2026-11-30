import type { PredictionRequest } from '@/types'

export interface SelectOption {
  value: string
  label: string
}

type NumberField = 'loan_amount' | 'term' | 'income' | 'Credit_Score' | 'total_units'

export interface NumberFieldConfig {
  label: string
  hint: string
  placeholder: string
  min: number
  max: number
  step: number
  prefix?: string
  suffix?: string
  /** Example values observed in the training extract — guidance only. */
  observed: string
}

export const NUMBER_FIELDS: Record<NumberField, NumberFieldConfig> = {
  loan_amount: {
    label: 'Loan amount',
    hint: 'Requested principal. Dataset extract spans 16,500 – 3,576,500.',
    placeholder: 'e.g. 320000',
    min: 1,
    max: 100_000_000,
    step: 1000,
    observed: '16.5K – 3.58M in the training extract',
  },
  term: {
    label: 'Term',
    hint: 'Loan tenure in months. Common dataset values are 180, 240, 300 and 360.',
    placeholder: 'e.g. 360',
    min: 1,
    max: 600,
    step: 1,
    suffix: 'months',
    observed: '96 – 360 months in the training extract',
  },
  income: {
    label: 'Applicant income',
    hint: 'Monthly income, in the dataset’s original unit. The dataset does not state a currency.',
    placeholder: 'e.g. 6500',
    min: 0,
    max: 100_000_000,
    step: 100,
    observed: '0 – 578,580 in the training extract',
  },
  Credit_Score: {
    label: 'Credit score',
    hint: 'Bureau score supplied with the application.',
    placeholder: 'e.g. 720',
    min: 300,
    max: 900,
    step: 1,
    observed: '500 – 900 in the training extract',
  },
  total_units: {
    label: 'Total units',
    hint: 'Number of dwelling units securing the loan (1–4).',
    placeholder: 'e.g. 1',
    min: 1,
    max: 4,
    step: 1,
    observed: '1–4 units in the training extract',
  },
}

export const SELECT_OPTIONS: Record<
  Exclude<keyof PredictionRequest, NumberField>,
  SelectOption[]
> = {
  loan_limit: [
    { value: 'cf', label: 'cf — conforming' },
    { value: 'ncf', label: 'ncf — non-conforming' },
  ],
  approv_in_adv: [
    { value: 'nopre', label: 'nopre — not pre-approved' },
    { value: 'pre', label: 'pre — pre-approved' },
  ],
  loan_type: [
    { value: 'type1', label: 'type1' },
    { value: 'type2', label: 'type2' },
    { value: 'type3', label: 'type3' },
  ],
  loan_purpose: [
    { value: 'p1', label: 'p1' },
    { value: 'p2', label: 'p2' },
    { value: 'p3', label: 'p3' },
    { value: 'p4', label: 'p4' },
  ],
  Credit_Worthiness: [
    { value: 'l1', label: 'l1' },
    { value: 'l2', label: 'l2' },
  ],
  open_credit: [
    { value: 'nopc', label: 'nopc — no open credit' },
    { value: 'opc', label: 'opc — open credit' },
  ],
  business_or_commercial: [
    { value: 'nob/c', label: 'nob/c — not business / commercial' },
    { value: 'b/c', label: 'b/c — business / commercial' },
  ],
  Neg_ammortization: [
    { value: 'not_neg', label: 'not_neg — not negative amortisation' },
    { value: 'neg_amm', label: 'neg_amm — negative amortisation' },
  ],
  interest_only: [
    { value: 'not_int', label: 'not_int — not interest-only' },
    { value: 'int_only', label: 'int_only — interest-only' },
  ],
  lump_sum_payment: [
    { value: 'not_lpsm', label: 'not_lpsm — no lump sum' },
    { value: 'lpsm', label: 'lpsm — lump sum payment' },
  ],
  construction_type: [
    { value: 'sb', label: 'sb' },
    { value: 'mh', label: 'mh' },
  ],
  occupancy_type: [
    { value: 'pr', label: 'pr — primary' },
    { value: 'ir', label: 'ir — investment' },
    { value: 'sr', label: 'sr — secondary' },
  ],
  Secured_by: [
    { value: 'home', label: 'home' },
    { value: 'land', label: 'land' },
  ],
  'co-applicant_credit_type': [
    { value: 'CIB', label: 'CIB' },
    { value: 'EXP', label: 'EXP' },
  ],
  age: [
    { value: '<25', label: 'Under 25' },
    { value: '25-34', label: '25 – 34' },
    { value: '35-44', label: '35 – 44' },
    { value: '45-54', label: '45 – 54' },
    { value: '55-64', label: '55 – 64' },
    { value: '65-74', label: '65 – 74' },
    { value: '>74', label: 'Over 74' },
  ],
  submission_of_application: [
    { value: 'to_inst', label: 'to_inst — to institution' },
    { value: 'not_inst', label: 'not_inst — not to institution' },
  ],
  Region: [
    { value: 'North', label: 'North' },
    { value: 'South', label: 'South' },
    { value: 'Central', label: 'Central' },
    { value: 'North-East', label: 'North-East' },
  ],
  Security_Type: [
    { value: 'direct', label: 'direct' },
    { value: 'Indriect', label: 'Indriect — indirect (dataset spelling)' },
  ],
}

export interface FormSection {
  id: string
  title: string
  description: string
  fields: (keyof PredictionRequest)[]
}

/** The only inputs an analyst has to provide; everything else defaults to a typical value. */
export const ESSENTIAL_FIELDS: (keyof PredictionRequest)[] = [
  'loan_amount',
  'income',
  'Credit_Score',
]

export const FORM_SECTIONS: FormSection[] = [
  {
    id: 'loan-details',
    title: 'Loan details',
    description: 'Requested amount, tenure and product classification.',
    fields: ['loan_amount', 'term', 'loan_type', 'loan_purpose', 'loan_limit', 'approv_in_adv'],
  },
  {
    id: 'financial-information',
    title: 'Financial information',
    description: 'Income, bureau score and credit characteristics.',
    fields: [
      'income',
      'Credit_Score',
      'Credit_Worthiness',
      'open_credit',
      'business_or_commercial',
    ],
  },
  {
    id: 'applicant-information',
    title: 'Applicant information',
    description: 'Applicant segment and application channel.',
    fields: ['age', 'co-applicant_credit_type', 'submission_of_application'],
  },
  {
    id: 'property-characteristics',
    title: 'Property & loan characteristics',
    description: 'Collateral, occupancy and repayment structure.',
    fields: [
      'construction_type',
      'occupancy_type',
      'Secured_by',
      'Security_Type',
      'total_units',
      'Region',
      'Neg_ammortization',
      'interest_only',
      'lump_sum_payment',
    ],
  },
]

export type PredictionFormValues = Record<keyof PredictionRequest, string>

export const EMPTY_PREDICTION_FORM: PredictionFormValues = {
  loan_amount: '',
  term: '',
  income: '',
  Credit_Score: '',
  loan_limit: '',
  approv_in_adv: '',
  loan_type: '',
  loan_purpose: '',
  Credit_Worthiness: '',
  open_credit: '',
  business_or_commercial: '',
  Neg_ammortization: '',
  interest_only: '',
  lump_sum_payment: '',
  construction_type: '',
  occupancy_type: '',
  Secured_by: '',
  total_units: '',
  'co-applicant_credit_type': '',
  age: '',
  submission_of_application: '',
  Region: '',
  Security_Type: '',
}

/** A demo application used by the "Load sample" affordance. Clearly illustrative. */
export const SAMPLE_PREDICTION_FORM: PredictionFormValues = {
  loan_amount: '320000',
  term: '360',
  income: '6500',
  Credit_Score: '712',
  loan_limit: 'cf',
  approv_in_adv: 'nopre',
  loan_type: 'type1',
  loan_purpose: 'p1',
  Credit_Worthiness: 'l1',
  open_credit: 'nopc',
  business_or_commercial: 'nob/c',
  Neg_ammortization: 'not_neg',
  interest_only: 'not_int',
  lump_sum_payment: 'not_lpsm',
  construction_type: 'sb',
  occupancy_type: 'pr',
  Secured_by: 'home',
  total_units: '1',
  'co-applicant_credit_type': 'CIB',
  age: '35-44',
  submission_of_application: 'to_inst',
  Region: 'South',
  Security_Type: 'direct',
}

/**
 * Starting point for the form: only the essential fields are blank, every other feature is
 * pre-filled with a typical value so an analyst can score with three inputs.
 */
export const DEFAULT_PREDICTION_FORM: PredictionFormValues = {
  ...SAMPLE_PREDICTION_FORM,
  loan_amount: '',
  income: '',
  Credit_Score: '',
}

export type FieldErrors = Partial<Record<keyof PredictionRequest, string>>

export function validatePredictionForm(values: PredictionFormValues): FieldErrors {
  const errors: FieldErrors = {}
  const allFields = Object.keys(EMPTY_PREDICTION_FORM) as (keyof PredictionRequest)[]

  for (const field of allFields) {
    const raw = values[field]?.trim()
    if (!raw) {
      errors[field] = 'This field is required.'
      continue
    }

    if (field in NUMBER_FIELDS) {
      const config = NUMBER_FIELDS[field as NumberField]
      const numeric = Number(raw)
      if (!Number.isFinite(numeric)) {
        errors[field] = 'Enter a valid number.'
      } else if (numeric < config.min || numeric > config.max) {
        const bounds =
          field === 'total_units' ? '1 and 4' : `${config.min} and ${config.max}`
        errors[field] = `Enter a value between ${bounds}.`
      } else if (field === 'total_units' && !Number.isInteger(numeric)) {
        errors[field] = 'Total units must be a whole number.'
      }
    }
  }

  return errors
}

export function toPredictionRequest(values: PredictionFormValues): PredictionRequest {
  const numeric = (key: NumberField) => Number(values[key])
  return {
    loan_amount: numeric('loan_amount'),
    term: numeric('term'),
    income: numeric('income'),
    Credit_Score: numeric('Credit_Score'),
    loan_limit: values.loan_limit as PredictionRequest['loan_limit'],
    approv_in_adv: values.approv_in_adv as PredictionRequest['approv_in_adv'],
    loan_type: values.loan_type as PredictionRequest['loan_type'],
    loan_purpose: values.loan_purpose as PredictionRequest['loan_purpose'],
    Credit_Worthiness: values.Credit_Worthiness as PredictionRequest['Credit_Worthiness'],
    open_credit: values.open_credit as PredictionRequest['open_credit'],
    business_or_commercial:
      values.business_or_commercial as PredictionRequest['business_or_commercial'],
    Neg_ammortization: values.Neg_ammortization as PredictionRequest['Neg_ammortization'],
    interest_only: values.interest_only as PredictionRequest['interest_only'],
    lump_sum_payment: values.lump_sum_payment as PredictionRequest['lump_sum_payment'],
    construction_type: values.construction_type as PredictionRequest['construction_type'],
    occupancy_type: values.occupancy_type as PredictionRequest['occupancy_type'],
    Secured_by: values.Secured_by as PredictionRequest['Secured_by'],
    total_units: numeric('total_units'),
    'co-applicant_credit_type': values[
      'co-applicant_credit_type'
    ] as PredictionRequest['co-applicant_credit_type'],
    age: values.age as PredictionRequest['age'],
    submission_of_application:
      values.submission_of_application as PredictionRequest['submission_of_application'],
    Region: values.Region as PredictionRequest['Region'],
    Security_Type: values.Security_Type as PredictionRequest['Security_Type'],
  }
}
