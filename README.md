# FairLend Credit Risk Console

FairLend is a React, TypeScript and Vite frontend for academic credit-risk assessment. It keeps the existing React Router navigation, Axios client, Tailwind components and Recharts charts, and every screen reads the sibling FastAPI backend (`../Fairlend-Backend`). Failed requests show the service's error and a retry control. No mock predictions or invented metrics are substituted.

## Start on Windows

The backend is the real FastAPI application. Its sibling checkout already has a Python 3.13 virtual environment and the restored inference artifacts.

**Backend**

```powershell
Set-Location -LiteralPath 'C:\Users\Dell\OneDrive\Desktop\Fairlend-Backend'
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

**Frontend**

```powershell
Set-Location -LiteralPath 'C:\Users\Dell\OneDrive\Desktop\MLOPS Project'
$env:VITE_API_BASE_URL = 'http://127.0.0.1:8000/api/v1'
npm.cmd run dev
```

Open `http://127.0.0.1:5173`. `npm.cmd run start:local` starts both processes in the background and waits for `/health` before returning; logs go to `$env:TEMP\fairlend-local-logs`. Port 5173 is allowed by the backend CORS configuration. Node 22 is specified in `package.json`.

### If the backend says `[Errno 10048]` (or `WinError 10048`)

That message means something is **already** listening on `127.0.0.1:8000` — usually an earlier copy of uvicorn that is still running. It is not a backend bug: the old process already serves the API. Check and clear the port, then start again:

```powershell
Get-NetTCPConnection -LocalPort 8000 -State Listen | ForEach-Object { Stop-Process -Id $_.OwningProcess -Force }
```

Use the same pattern with `-LocalPort 5173` for the frontend. Vite is configured with `strictPort`, so if 5173 is taken it stops with an error instead of moving to 5174 — the backend CORS allow-list only includes 5173, so a shifted port would make every API call fail. Only one copy of each process should run; `npm.cmd run start:local` refuses to start duplicates.

`VITE_API_BASE_URL` defaults to `http://127.0.0.1:8000/api/v1`; `VITE_API_TIMEOUT_MS` defaults to 8000. Heavy reports (`/data/summary`, `/pipeline/status`, `/models/comparison`) allow 60 seconds and local SHAP (`/predictions/{id}/explanation`) allows 180 seconds. Vite variables are public.

## Screen and action mapping

Paths are relative to the API base. "GET" applies unless stated otherwise.

| Frontend view | Backend operations | Displayed values |
| --- | --- | --- |
| Overview, `/` | `/dashboard`, `/models/comparison`, `/data/summary`, `/system/status`, `/health`, `/registry/active` | Dataset sizes and class distribution, baseline models and final ensemble, saved-prediction activity, risk distribution, evaluation metrics, model status, promotion-gate counts, fairness outcome, component health |
| Application form, `/predict` | `/schema`, `/samples`, POST `/predict` | Runtime JSON Schema (types, required, nullable, categories, numeric bounds), named synthetic applicants, estimate and model identity |
| Prediction history and detail, `/predict?entry=<id>` | `/predictions`, `/predictions/{id}`, POST `/predictions/{id}/feedback` | Newest predictions, detail without applicant data, recorded simulated outcome |
| Local SHAP, result panel and `/explainability?application=<id>` | `/predictions/{id}/explanation` | Baseline and output probabilities, 22 signed contributions, values, directions, reconstruction and additivity error |
| Global SHAP, `/explainability` | `/explain/global`, `/explain/global/plot` | Feature importance bars from `mean_abs_shap`, evaluation metadata, and the PNG plot as an image |
| Model performance and comparison, `/models` | `/models/performance`, `/models/comparison` | Final metrics, confusion matrix, configuration, baseline metrics keyed by model name, feature/tuning/calibration/ensemble comparisons |
| Fairness, `/fairness` | `/fairness`, `/fairness/comparison` | Group selection/error rates, disparity measures, policy, gate outcome and comparison reports |
| Experiment tracking, `/experiments` | `/experiments`, `/experiments/{run_id}`, `/optimization/trials` | MLflow runs with parameters/metrics, run drawer, Optuna trials per model |
| Data and pipeline, `/pipeline` | `/data/summary`, `/pipeline/status` | Dataset sizes, feature counts, missing values, class distribution, DVC status and changed outputs |
| Monitoring, `/monitoring` | `/monitoring`, `/monitoring/drift`, `/monitoring/alerts` | Prediction/feedback counts, latency, drift sample requirement, PSI per feature, alerts |
| Retraining status, `/pipeline?job_id=<uuid>` | `/jobs/{job_id}` | Job status, timestamps, result or error. Queued/running jobs poll every four seconds |

### Prediction contract

The form is built from `GET /schema` (`$defs` referenced from `properties.applicant` and `properties.audit`). Only three figures are required: loan amount, income and credit score. The remaining attributes are pre-filled from **`GET /samples`** (Applicant A) and stay editable under **Other applicant details**. **Load Applicant A/B/C** replaces every value with that API sample. Submission sends `{ "applicant": { ... }, "audit": { "Gender": ..., "age": ... } }`; `Gender` and `age` exist only in the optional audit object. Categorical codes are preserved exactly (`1U`, `Indriect`, `nob/c`, `co-applicant_credit_type`). Nullable blanks are sent as `null` only where the schema permits it; nothing is silently invented. Zero income remains `0`.

The result panel shows `default_probability` as a percentage together with `predicted_class`, `risk_category`, `recommendation`, `decision_threshold`, model name/version/SHA-256, inference time, `deployment_mode` and `production_approved`. It is labelled an academic credit-risk estimate, and a low-risk estimate is never presented as a loan approval. The local explanation has its own loading, error and retry state keyed by `prediction_id`, so a SHAP failure leaves the score visible.

### Governance data and administrative operations

Registry aliases and promotion gates are shown on `/models`, and the candidate status (`promotion_blocked`, 6 of 10 gates passed, fairness gates failing) plus `production_approved: false` are shown on the overview. There is no separate governance page.

Approve, reject, promote, rollback and starting retraining require `Authorization: Bearer <FAIRLEND_ADMIN_TOKEN>`. This browser application has no trusted server-side component, so the token is never stored in code, environment variables or browser storage and those actions are shown as unavailable. They can be run from the backend Swagger UI or an authenticated service; a job started there can be tracked on `/pipeline` by its `job_id`.

## Model artifacts in the sibling backend

The GitHub checkout ships DVC pointers only (`models/fairlend_final.joblib.dvc`, `models/fairlend_final_meta.json.dvc`) and the shared DVC configuration is empty, so `dvc pull` cannot restore them. The original artifact was therefore reproduced by running the backend's own unchanged `src/retrain.py` (`historical_demo` mode), which trains the configured soft-voting ensemble, calibrates it, evaluates it, runs the fairness analysis and promotion gates, and logs an MLflow run.

- `models/fairlend_final.joblib` and `models/fairlend_final_meta.json` come from that run; SHA-256 `6a065765…8243`, decision threshold `0.25197`.
- `reports/final_metrics.json`, `final_fairness.json`, `final_fairness_groups.csv`, `final_fairness_summary.csv`, `promotion_gates.json` and the decision threshold in `final_model_config.json` were replaced with the same run's outputs so the reported metrics describe the model that is served.
- `reports/registry_status.json` and the MLflow model `FairLend-CreditRisk` version 1 were rebuilt from that run with `approval_status: pending`, `promotion_allowed: false`, `fairness_gate_passed: false`; the `candidate` alias is set and no `champion` exists.
- `reports/shap/*` were regenerated with `src/generate_shap.py` against the served model.

The backend's machine-learning, scoring and governance logic was not modified. Because `mlflow.db` was empty in this checkout, the original experiment history is not available; `/experiments` shows the runs created here.

## Contract and checks

`openapi/fairlend.openapi.json` is copied from backend commit `0f9c1ad`; `npm.cmd run generate:contracts` regenerates `src/types/api.generated.ts`. Many GET responses are untyped in the spec, so the client validates required fields from the routers and services.

```powershell
npm.cmd run build
npm.cmd run lint
npm.cmd test
```

All three pass (43 tests). The pages were exercised against the live backend on `127.0.0.1:8000`:

- Loaded Applicant A from `/samples`, submitted the three required figures with the remaining 19 attributes pre-filled, received `4.72%` default probability with `risk_category: low`, `recommendation: manual_review`, threshold `0.25197` and `production_approved: false`.
- Opened the saved history entry, loaded its 22-contribution permutation-SHAP explanation (baseline `0.205` → `0.047`, additivity error `1.4e-17`), and rendered the global SHAP PNG.
- Overview, models, fairness, explainability, experiments, monitoring and pipeline screens returned live data with no error states. `/pipeline/status` and `/data/summary` take roughly 17–20 seconds on a cold file cache, which the client timeout covers.

### Known limitations

- Drift reports `insufficient_data` until 100 predictions have been stored; the screen shows that state rather than a fabricated drift score.
- Retraining was not started: `POST /retrain` needs the admin token and only job tracking is exercised from the browser.
- `/pipeline/status` shells out to `dvc status`; if several requests run at once (for example React Strict Mode's double mount in development) the backend can return its generic `DVC status check failed` message. Refreshing the panel returns the real status.
- The demo modules in `src/mocks` are retained but have no runtime callers in the live screens.
