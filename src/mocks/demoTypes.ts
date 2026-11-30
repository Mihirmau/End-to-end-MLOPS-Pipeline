// Legacy presentation and demo types.
export type DataSource = 'demo' | 'api'

export type RiskCategory = 'Low' | 'Elevated' | 'High'

export type ModelLifecycleStatus = 'candidate' | 'under_evaluation' | 'approved' | 'rejected'

export type DeploymentStatus = 'not_deployed' | 'staging' | 'production' | 'retired'

export type PipelineStageStatus = 'pending' | 'in_progress' | 'completed' | 'failed'

export type LoanLimit = 'cf' | 'ncf'

export type ApprovInAdv = 'pre' | 'nopre'

export type LoanType = 'type1' | 'type2' | 'type3'

export type LoanPurpose = 'p1' | 'p2' | 'p3' | 'p4'

export type CreditWorthiness = 'l1' | 'l2'

export type OpenCredit = 'nopc' | 'opc'

export type BusinessOrCommercial = 'nob/c' | 'b/c'

export type NegAmortization = 'neg_amm' | 'not_neg'

export type InterestOnly = 'int_only' | 'not_int'

export type LumpSumPayment = 'lpsm' | 'not_lpsm'

export type ConstructionType = 'sb' | 'mh'

export type OccupancyType = 'pr' | 'ir' | 'sr'

export type SecuredBy = 'home' | 'land'

export type CoApplicantCreditType = 'CIB' | 'EXP'

export type AgeBand = '<25' | '25-34' | '35-44' | '45-54' | '55-64' | '65-74' | '>74'

export type SubmissionOfApplication = 'to_inst' | 'not_inst'

export type Region = 'North' | 'South' | 'Central' | 'North-East'

export type SecurityType = 'direct' | 'Indriect'

/** Evaluation metrics shared by comparison and registry entries. */
export interface ModelMetrics {
  accuracy: number
  /** Area under the ROC curve. */
  rocAuc: number
  precision: number
  recall: number
  f1: number
  /** Area under the precision-recall curve. */
  prAuc: number
}

export interface ModelComparisonEntry {
  id: string
  name: string
  /** Human-readable model family, e.g. Gradient boosted trees. */
  family: string
  version: string | null
  status: ModelLifecycleStatus
  selected: boolean
  notes: string
  accuracy: number
  /** Area under the ROC curve. */
  rocAuc: number
  precision: number
  recall: number
  f1: number
  /** Area under the precision-recall curve. */
  prAuc: number
}

export interface ModelVersionHistoryEntry {
  version: string
  createdAt: string
  accuracy: number
  rocAuc: number
  approvalStatus: ModelLifecycleStatus
  deploymentStatus: DeploymentStatus
  runId: string
  note: string
}

export interface ModelRegistryEntry {
  id: string
  name: string
  version: string
  framework: string
  trainingDate: string
  approvalStatus: ModelLifecycleStatus
  deploymentStatus: DeploymentStatus
  runId: string
  owner: string
  artifactUri: string
  description: string
  /** Present when GET /models/{model_id} returns version history. */
  versionHistory?: ModelVersionHistoryEntry[]
  accuracy: number
  /** Area under the ROC curve. */
  rocAuc: number
  precision: number
  recall: number
  f1: number
  /** Area under the precision-recall curve. */
  prAuc: number
}

export interface FairnessGroupMetrics {
  group: string
  sampleSize: number
  selectionRate: number
  falsePositiveRate: number
  falseNegativeRate: number
  recall: number
}

export interface FairnessAttributeResult {
  attribute: 'gender' | 'age'
  label: string
  protectedAttribute: string
  groups: FairnessGroupMetrics[]
}

export interface FairnessMetrics {
  evaluationStatus: 'demo' | 'pending' | 'complete'
  dataSource?: DataSource
  datasetName: string
  modelName: string
  modelVersion: string
  evaluationDate: string | null
  sampleSize: number
  attributes: FairnessAttributeResult[]
  notes: string
}

export interface ShapFeatureImportance {
  feature: string
  meanAbsShap: number
  meanShap: number
}

export interface ShapSummaryPoint {
  feature: string
  shapValue: number
  featureValue: number
}

export interface ShapContribution {
  feature: string
  displayValue: string
  shapValue: number
}

export interface SHAPExplanation {
  applicationId: string
  modelName: string
  modelVersion: string
  generatedAt: string
  sampleSize: number
  outputScale: 'log_odds' | 'probability'
  baseValue: number
  outputValue: number
  globalImportance: ShapFeatureImportance[]
  summary: ShapSummaryPoint[]
  contributions: ShapContribution[]
  dataSource?: DataSource
}

export interface PipelineStage {
  id: string
  order: number
  name: string
  description: string
  status: PipelineStageStatus
  startedAt: string | null
  completedAt: string | null
  owner: string
  ownerRole: string
  artifacts: string[]
}

export interface PipelineStatus {
  overallStatus: PipelineStageStatus
  runId: string | null
  lastUpdated: string | null
  stages: PipelineStage[]
  dataSource?: DataSource
}

export interface HealthStatus {
  status: string
  modelLoaded?: boolean
  modelName?: string
  modelVersion?: string
  /** Measured client-side; not part of the FastAPI payload. */
  latencyMs?: number
}

/** The 23 declared model features accepted by POST /predict. */
export interface PredictionRequest {
  loan_amount: number
  term: number
  income: number
  Credit_Score: number
  loan_limit: LoanLimit
  approv_in_adv: ApprovInAdv
  loan_type: LoanType
  loan_purpose: LoanPurpose
  Credit_Worthiness: CreditWorthiness
  open_credit: OpenCredit
  business_or_commercial: BusinessOrCommercial
  Neg_ammortization: NegAmortization
  interest_only: InterestOnly
  lump_sum_payment: LumpSumPayment
  construction_type: ConstructionType
  occupancy_type: OccupancyType
  Secured_by: SecuredBy
  total_units: number
  'co-applicant_credit_type': CoApplicantCreditType
  age: AgeBand
  submission_of_application: SubmissionOfApplication
  Region: Region
  Security_Type: SecurityType
}

export interface PredictionResponse {
  applicationId: string
  predictedClass: 0 | 1
  probability: number
  threshold: number
  riskCategory?: RiskCategory
  modelName: string
  modelVersion: string
  timestamp: string
  /** Present on browser-generated demo responses only. */
  request?: PredictionRequest
  dataSource?: DataSource
}
