/** Shared presentation types for the original UI components. */
export type {
  AgeBand,
  ApprovInAdv,
  BusinessOrCommercial,
  CoApplicantCreditType,
  ConstructionType,
  CreditWorthiness,
  DataSource,
  DeploymentStatus,
  FairnessAttributeResult,
  FairnessGroupMetrics,
  FairnessMetrics,
  HealthStatus,
  InterestOnly,
  LoanLimit,
  LoanPurpose,
  LoanType,
  LumpSumPayment,
  ModelComparisonEntry,
  ModelLifecycleStatus,
  ModelMetrics,
  ModelRegistryEntry,
  ModelVersionHistoryEntry,
  NegAmortization,
  OccupancyType,
  OpenCredit,
  PipelineStage,
  PipelineStageStatus,
  PipelineStatus,
  PredictionRequest,
  PredictionResponse,
  Region,
  RiskCategory,
  SecuredBy,
  SecurityType,
  ShapContribution,
  ShapFeatureImportance,
  ShapSummaryPoint,
  SHAPExplanation,
  SubmissionOfApplication,
} from '../mocks/demoTypes'

/** Outcome of a page-level API request. */
export type ResourceStatus = 'loading' | 'live' | 'fallback'

export interface RiskThresholds {
  low: number
  high: number
}

export interface ApiConnectionState {
  state: 'checking' | 'online' | 'offline'
  baseUrl: string
  latencyMs: number | null
  lastChecked: string | null
  message: string
  modelName: string | null
  modelVersion: string | null
}
