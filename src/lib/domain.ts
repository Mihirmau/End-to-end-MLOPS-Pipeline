import type {
  DeploymentStatus,
  ModelLifecycleStatus,
  PipelineStageStatus,
  RiskCategory,
  RiskThresholds,
} from '@/types'

export type BadgeTone = 'neutral' | 'success' | 'warning' | 'danger' | 'info' | 'brand'

export interface StatusMeta {
  label: string
  tone: BadgeTone
  description?: string
}

export const MODEL_STATUS_META: Record<ModelLifecycleStatus, StatusMeta> = {
  candidate: {
    label: 'Candidate',
    tone: 'info',
    description: 'Trained and registered, awaiting formal evaluation.',
  },
  under_evaluation: {
    label: 'Under Evaluation',
    tone: 'warning',
    description: 'Metrics and explainability artefacts are being reviewed.',
  },
  approved: {
    label: 'Approved',
    tone: 'success',
    description: 'Cleared by the approval workflow; eligible for promotion.',
  },
  rejected: {
    label: 'Rejected',
    tone: 'danger',
    description: 'Not cleared for deployment by the approval workflow.',
  },
}

export const DEPLOYMENT_STATUS_META: Record<DeploymentStatus, StatusMeta> = {
  not_deployed: { label: 'Not deployed', tone: 'neutral' },
  staging: { label: 'Staging', tone: 'info' },
  production: { label: 'Production', tone: 'brand' },
  retired: { label: 'Retired', tone: 'neutral' },
}

export const PIPELINE_STATUS_META: Record<PipelineStageStatus, StatusMeta> = {
  pending: { label: 'Pending', tone: 'neutral' },
  in_progress: { label: 'In Progress', tone: 'info' },
  completed: { label: 'Completed', tone: 'success' },
  failed: { label: 'Failed', tone: 'danger' },
}

export const RISK_META: Record<RiskCategory, StatusMeta> = {
  Low: { label: 'Low risk', tone: 'success' },
  Elevated: { label: 'Elevated risk', tone: 'warning' },
  High: { label: 'High risk', tone: 'danger' },
}

export const DEFAULT_THRESHOLDS: RiskThresholds = { low: 0.35, high: 0.65 }

export const DECISION_THRESHOLD = 0.5

export function riskCategoryFor(probability: number, thresholds: RiskThresholds): RiskCategory {
  if (probability < thresholds.low) return 'Low'
  if (probability < thresholds.high) return 'Elevated'
  return 'High'
}

export const MODEL_STATUS_ORDER: ModelLifecycleStatus[] = [
  'candidate',
  'under_evaluation',
  'approved',
  'rejected',
]

export const DEPLOYMENT_STATUS_ORDER: DeploymentStatus[] = [
  'not_deployed',
  'staging',
  'production',
  'retired',
]
