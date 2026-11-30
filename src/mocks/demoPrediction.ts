import { DECISION_THRESHOLD } from '@/lib/domain'
import { logit, sigmoid } from '@/lib/utils'
import type { PredictionRequest, PredictionResponse } from '@/types'
import { SELECT_OPTIONS } from '@/config/predictionSchema'

/**
 * DEMO SCORING — a fixed, readable heuristic that runs entirely in the browser.
 *
 * It is NOT the trained model and it is NOT a real prediction. It exists so the
 * interface can be demonstrated end-to-end before FastAPI is connected. The
 * values are log-odds contributions, which keeps the SHAP waterfall internally
 * consistent (baseline + contributions = model output).
 */
export const DEMO_BASE_LOGIT = -0.85

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max)
}

export function demoContributions(request: PredictionRequest): Record<string, number> {
  const lti = request.income > 0 ? request.loan_amount / (request.income * 12) : 6
  const ageContribution: Record<PredictionRequest['age'], number> = {
    '<25': 0.15,
    '25-34': 0.05,
    '35-44': 0,
    '45-54': -0.04,
    '55-64': -0.07,
    '65-74': -0.1,
    '>74': 0.06,
  }
  const regionContribution: Record<PredictionRequest['Region'], number> = {
    North: 0.03,
    South: 0,
    Central: -0.02,
    'North-East': 0.06,
  }
  const purposeContribution: Record<PredictionRequest['loan_purpose'], number> = {
    p1: -0.08,
    p2: -0.02,
    p3: 0.03,
    p4: 0.03,
  }
  const loanTypeContribution: Record<PredictionRequest['loan_type'], number> = {
    type1: 0,
    type2: 0.06,
    type3: 0.1,
  }
  const occupancyContribution: Record<PredictionRequest['occupancy_type'], number> = {
    pr: 0,
    ir: 0.12,
    sr: 0.05,
  }

  return {
    Credit_Score: clamp(((700 - request.Credit_Score) / 100) * 0.45, -1, 1.2),
    loan_amount: clamp((lti - 4) / 4, -1, 1.5) * 0.5,
    income: clamp((1 - request.income / 8000) * 0.14, -0.14, 0.14),
    term: clamp((request.term - 240) / 120, -1, 1) * 0.15,
    loan_limit: request.loan_limit === 'ncf' ? 0.12 : 0,
    approv_in_adv: request.approv_in_adv === 'pre' ? -0.1 : 0,
    loan_type: loanTypeContribution[request.loan_type],
    loan_purpose: purposeContribution[request.loan_purpose],
    Credit_Worthiness: request.Credit_Worthiness === 'l2' ? 0.3 : 0,
    open_credit: request.open_credit === 'opc' ? 0.15 : 0,
    business_or_commercial: request.business_or_commercial === 'b/c' ? 0.22 : 0,
    Neg_ammortization: request.Neg_ammortization === 'neg_amm' ? 0.28 : 0,
    interest_only: request.interest_only === 'int_only' ? 0.18 : 0,
    lump_sum_payment: request.lump_sum_payment === 'lpsm' ? 0.1 : 0,
    construction_type: request.construction_type === 'mh' ? 0.08 : 0,
    occupancy_type: occupancyContribution[request.occupancy_type],
    Secured_by: request.Secured_by === 'land' ? 0.05 : 0,
    total_units: (request.total_units - 1) * 0.06,
    'co-applicant_credit_type': request['co-applicant_credit_type'] === 'EXP' ? -0.03 : 0,
    age: ageContribution[request.age],
    submission_of_application: request.submission_of_application === 'to_inst' ? 0.04 : 0,
    Region: regionContribution[request.Region],
    Security_Type: request.Security_Type === 'Indriect' ? 0.05 : 0,
  }
}

export function demoLogit(request: PredictionRequest) {
  const total = Object.values(demoContributions(request)).reduce((sum, value) => sum + value, 0)
  return DEMO_BASE_LOGIT + total
}

export function demoProbability(request: PredictionRequest) {
  return clamp(sigmoid(demoLogit(request)), 0.02, 0.98)
}

export function createDemoPrediction(
  request: PredictionRequest,
  modelName: string,
  modelVersion: string,
): PredictionResponse {
  const probability = demoProbability(request)
  const predictedClass = probability >= DECISION_THRESHOLD ? 1 : 0
  const applicationId = `APP-${Date.now().toString(36).toUpperCase()}`
  return {
    applicationId,
    predictedClass,
    probability,
    threshold: DECISION_THRESHOLD,
    modelName,
    modelVersion,
    timestamp: new Date().toISOString(),
    request,
    dataSource: 'demo',
  }
}

const baseApplication: PredictionRequest = {
  loan_amount: 265_000,
  term: 360,
  income: 8_200,
  Credit_Score: 762,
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
  total_units: 1,
  'co-applicant_credit_type': 'CIB',
  age: '35-44',
  submission_of_application: 'to_inst',
  Region: 'South',
  Security_Type: 'direct',
}

export interface DemoApplication {
  applicationId: string
  label: string
  subtitle: string
  request: PredictionRequest
}

export const DEMO_APPLICATIONS: DemoApplication[] = [
  {
    applicationId: 'DEMO-1042',
    label: 'First-home purchase · strong bureau file',
    subtitle: 'Conforming loan · 1 unit · primary residence',
    request: { ...baseApplication },
  },
  {
    applicationId: 'DEMO-1088',
    label: 'Commercial property · negative amortisation',
    subtitle: 'Non-conforming · open credit · 2 units',
    request: {
      ...baseApplication,
      loan_amount: 540_000,
      income: 7_500,
      Credit_Score: 604,
      loan_limit: 'ncf',
      loan_type: 'type2',
      loan_purpose: 'p4',
      Credit_Worthiness: 'l2',
      open_credit: 'opc',
      business_or_commercial: 'b/c',
      Neg_ammortization: 'neg_amm',
      occupancy_type: 'ir',
      Secured_by: 'land',
      total_units: 2,
      age: '25-34',
      submission_of_application: 'not_inst',
      Region: 'North-East',
    },
  },
  {
    applicationId: 'DEMO-1121',
    label: 'Joint applicants · pre-approved',
    subtitle: '300-month term · secondary residence',
    request: {
      ...baseApplication,
      loan_amount: 410_000,
      term: 300,
      income: 9_400,
      Credit_Score: 688,
      approv_in_adv: 'pre',
      loan_type: 'type2',
      loan_purpose: 'p3',
      occupancy_type: 'sr',
      total_units: 2,
      'co-applicant_credit_type': 'EXP',
      age: '45-54',
      Region: 'Central',
    },
  },
  {
    applicationId: 'DEMO-1176',
    label: 'Interest-only investment loan',
    subtitle: 'Non-conforming · lump-sum payment structure',
    request: {
      ...baseApplication,
      loan_amount: 780_000,
      term: 240,
      income: 6_100,
      Credit_Score: 641,
      loan_limit: 'ncf',
      loan_type: 'type3',
      loan_purpose: 'p4',
      Credit_Worthiness: 'l2',
      interest_only: 'int_only',
      lump_sum_payment: 'lpsm',
      occupancy_type: 'ir',
      Secured_by: 'land',
      total_units: 3,
      age: '55-64',
      Region: 'North',
    },
  },
]

export function formatFeatureValue(field: keyof PredictionRequest, value: string | number) {
  const options = SELECT_OPTIONS[field as keyof typeof SELECT_OPTIONS]
  if (options) {
    const match = options.find((option) => option.value === String(value))
    if (match) return match.label.split(' — ')[0]
  }
  if (typeof value === 'number') {
    return field === 'term' ? `${value} mo` : value.toLocaleString('en-IN')
  }
  return String(value)
}

/** Convenience for rendering where a probability needs log-odds. */
export function probabilityToLogit(probability: number) {
  return logit(probability)
}
