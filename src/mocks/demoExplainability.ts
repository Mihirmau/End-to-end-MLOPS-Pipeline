import { hashString, logit, mulberry32 } from '@/lib/utils'
import type { PredictionRequest, SHAPExplanation, ShapFeatureImportance, ShapSummaryPoint } from '@/types'
import { demoContributions, demoProbability, formatFeatureValue } from './demoPrediction'

/**
 * DEMO SHAP ARTEFACTS — deterministic synthetic values for layout review only.
 * They were not produced by TreeExplainer and must not be read as feature
 * importance for the trained model.
 */

export const DEMO_GLOBAL_IMPORTANCE: ShapFeatureImportance[] = [
  { feature: 'Credit_Score', meanAbsShap: 0.412, meanShap: -0.286 },
  { feature: 'loan_amount', meanAbsShap: 0.286, meanShap: 0.201 },
  { feature: 'income', meanAbsShap: 0.241, meanShap: -0.152 },
  { feature: 'term', meanAbsShap: 0.198, meanShap: 0.104 },
  { feature: 'loan_purpose', meanAbsShap: 0.156, meanShap: 0.031 },
  { feature: 'Neg_ammortization', meanAbsShap: 0.142, meanShap: 0.096 },
  { feature: 'loan_limit', meanAbsShap: 0.118, meanShap: 0.061 },
  { feature: 'Credit_Worthiness', meanAbsShap: 0.104, meanShap: 0.058 },
  { feature: 'Region', meanAbsShap: 0.092, meanShap: 0.014 },
  { feature: 'age', meanAbsShap: 0.081, meanShap: 0.006 },
  { feature: 'interest_only', meanAbsShap: 0.068, meanShap: 0.041 },
  { feature: 'business_or_commercial', meanAbsShap: 0.061, meanShap: 0.044 },
  { feature: 'occupancy_type', meanAbsShap: 0.052, meanShap: 0.021 },
  { feature: 'lump_sum_payment', meanAbsShap: 0.044, meanShap: 0.019 },
  { feature: 'open_credit', meanAbsShap: 0.031, meanShap: 0.022 },
  { feature: 'Secured_by', meanAbsShap: 0.026, meanShap: 0.011 },
  { feature: 'construction_type', meanAbsShap: 0.018, meanShap: 0.007 },
  { feature: 'submission_of_application', meanAbsShap: 0.016, meanShap: 0.005 },
  { feature: 'total_units', meanAbsShap: 0.014, meanShap: 0.004 },
  { feature: 'approv_in_adv', meanAbsShap: 0.012, meanShap: -0.006 },
  { feature: 'loan_type', meanAbsShap: 0.011, meanShap: 0.004 },
  { feature: 'Security_Type', meanAbsShap: 0.009, meanShap: 0.002 },
  { feature: 'co-applicant_credit_type', meanAbsShap: 0.007, meanShap: -0.002 },
]

interface SummaryFeatureConfig {
  feature: string
  spread: number
  direction: number
  binary?: boolean
}

const SUMMARY_CONFIG: SummaryFeatureConfig[] = [
  { feature: 'Credit_Score', spread: 0.62, direction: -1 },
  { feature: 'loan_amount', spread: 0.44, direction: 1 },
  { feature: 'income', spread: 0.34, direction: -1 },
  { feature: 'term', spread: 0.28, direction: 1 },
  { feature: 'loan_purpose', spread: 0.22, direction: 1 },
  { feature: 'Neg_ammortization', spread: 0.26, direction: 1, binary: true },
  { feature: 'loan_limit', spread: 0.2, direction: 1, binary: true },
  { feature: 'Credit_Worthiness', spread: 0.18, direction: 1, binary: true },
  { feature: 'Region', spread: 0.15, direction: 0.45 },
  { feature: 'age', spread: 0.13, direction: 0.35 },
  { feature: 'interest_only', spread: 0.12, direction: 1, binary: true },
  { feature: 'business_or_commercial', spread: 0.1, direction: 1, binary: true },
]

const POINTS_PER_FEATURE = 110

export const DEMO_SHAP_SUMMARY: ShapSummaryPoint[] = SUMMARY_CONFIG.flatMap((config, index) => {
  const random = mulberry32(hashString(config.feature) + index)
  return Array.from({ length: POINTS_PER_FEATURE }, () => {
    const featureValue = config.binary ? (random() < 0.22 ? 0.87 + random() * 0.1 : random() * 0.28) : random()
    const signal = config.direction * config.spread * (featureValue - 0.5) * 2
    const noise = (random() - 0.5) * (config.binary ? 0.12 : 0.1)
    return {
      feature: config.feature,
      shapValue: Number((signal + noise).toFixed(4)),
      featureValue: Number(featureValue.toFixed(3)),
    }
  })
})

export const DEMO_SHAP_SAMPLE_SIZE = 1000

interface DemoExplanationInput {
  applicationId: string
  request: PredictionRequest
  probability?: number
  modelName?: string
  modelVersion?: string
}

export function buildDemoExplanation({
  applicationId,
  request,
  probability,
  modelName = 'XGBoost',
  modelVersion = '3.0.0',
}: DemoExplanationInput): SHAPExplanation {
  const resolvedProbability = probability ?? demoProbability(request)
  const outputValue = logit(resolvedProbability)
  const contributionMap = demoContributions(request)

  const ranked = Object.entries(contributionMap)
    .map(([feature, shapValue]) => ({
      feature,
      shapValue,
      displayValue: formatFeatureValue(
        feature as keyof PredictionRequest,
        request[feature as keyof PredictionRequest],
      ),
    }))
    .sort((a, b) => Math.abs(b.shapValue) - Math.abs(a.shapValue))

  const top = ranked.slice(0, 10)
  const remainder = ranked.slice(10)
  const remainderTotal = remainder.reduce((sum, entry) => sum + entry.shapValue, 0)

  const contributions = remainder.length
    ? [
        ...top,
        {
          feature: 'Other features',
          shapValue: Number(remainderTotal.toFixed(4)),
          displayValue: `${remainder.length} remaining model inputs`,
        },
      ]
    : top

  const totalContribution = contributions.reduce((sum, entry) => sum + entry.shapValue, 0)

  return {
    applicationId,
    modelName,
    modelVersion,
    generatedAt: new Date().toISOString(),
    sampleSize: DEMO_SHAP_SAMPLE_SIZE,
    outputScale: 'log_odds',
    baseValue: Number((outputValue - totalContribution).toFixed(4)),
    outputValue: Number(outputValue.toFixed(4)),
    globalImportance: DEMO_GLOBAL_IMPORTANCE,
    summary: DEMO_SHAP_SUMMARY,
    contributions,
    dataSource: 'demo',
  }
}
