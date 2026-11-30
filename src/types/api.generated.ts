// Generated from the backend OpenAPI export. Run npm run generate:contracts.

export type ApplicantInput = {
  "loan_limit"?: "cf" | "ncf" | null
  "approv_in_adv"?: "nopre" | "pre" | null
  "loan_type": "type1" | "type2" | "type3"
  "loan_purpose"?: "p1" | "p2" | "p3" | "p4" | null
  "Credit_Worthiness": "l1" | "l2"
  "open_credit": "nopc" | "opc"
  "business_or_commercial": "b/c" | "nob/c"
  "loan_amount": number
  "term"?: number | null
  "Neg_ammortization"?: "neg_amm" | "not_neg" | null
  "interest_only": "int_only" | "not_int"
  "lump_sum_payment": "lpsm" | "not_lpsm"
  "construction_type": "mh" | "sb"
  "occupancy_type": "ir" | "pr" | "sr"
  "Secured_by": "home" | "land"
  "total_units": "1U" | "2U" | "3U" | "4U"
  "income"?: number | null
  "Credit_Score": number
  "co-applicant_credit_type": "CIB" | "EXP"
  "submission_of_application": "not_inst" | "to_inst"
  "Region": "Central" | "North" | "North-East" | "South"
  "Security_Type": "Indriect" | "direct"
}

export type AuditAttributes = {
  "Gender"?: "Female" | "Joint" | "Male" | null
  "age"?: "<25" | "25-34" | "35-44" | "45-54" | "55-64" | "65-74" | ">74" | null
}

export type FeedbackRequest = {
  "actual_default": 0 | 1
}

export type HTTPValidationError = {
  "detail"?: Array<ValidationError>
}

export type PredictionRequest = {
  "applicant": ApplicantInput
  "audit"?: AuditAttributes | null
}

export type RejectionRequest = {
  "reason": string
}

export type RetrainingRequest = {
  "mode": "historical_demo" | "verified_feedback"
}

export type ValidationError = {
  "loc": Array<string | number>
  "msg": string
  "type": string
  "input"?: unknown
  "ctx"?: Record<string, unknown>
}

export type BackendOperation =
  | "POST /api/v1/predict"
  | "GET /api/v1/predictions"
  | "GET /api/v1/predictions/{prediction_id}"
  | "POST /api/v1/predictions/{prediction_id}/feedback"
  | "GET /api/v1/health"
  | "GET /api/v1/schema"
  | "GET /api/v1/explain/global"
  | "GET /api/v1/predictions/{prediction_id}/explanation"
  | "GET /api/v1/explain/global/plot"
  | "GET /api/v1/models/performance"
  | "GET /api/v1/models/comparison"
  | "GET /api/v1/fairness"
  | "GET /api/v1/fairness/comparison"
  | "GET /api/v1/experiments"
  | "GET /api/v1/experiments/{run_id}"
  | "GET /api/v1/optimization/trials"
  | "GET /api/v1/registry"
  | "GET /api/v1/registry/active"
  | "GET /api/v1/registry/{version}/gates"
  | "POST /api/v1/registry/{version}/approve"
  | "POST /api/v1/registry/{version}/reject"
  | "POST /api/v1/registry/{version}/promote"
  | "POST /api/v1/registry/{version}/rollback"
  | "GET /api/v1/monitoring"
  | "GET /api/v1/monitoring/drift"
  | "GET /api/v1/monitoring/alerts"
  | "POST /api/v1/retrain"
  | "GET /api/v1/jobs/{job_id}"
  | "GET /api/v1/dashboard"
  | "GET /api/v1/samples"
  | "GET /api/v1/data/summary"
  | "GET /api/v1/pipeline/status"
  | "GET /api/v1/system/status"
