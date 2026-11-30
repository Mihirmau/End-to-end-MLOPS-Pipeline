"""Model-based fairness audit for the four FairLend pipelines.

Section 3B. Like ``fairlend_shap`` this module has no Spark, MLflow or ``dbutils``
dependency, so the exact code the notebook runs is also executed locally against
the checked-in artifacts.

Definitions used throughout
---------------------------
* **Sensitive attributes** are constructed for auditing only and are never added
  to the model inputs. ``Gender`` is excluded from the pipelines by policy; ``age``
  is a model input (the agreed training policy kept it), so its fairness results
  are reported next to an explicit measurement of how much the models depend on
  it; ``income_group`` is a derived audit attribute while the raw ``income``
  column is a model input.
* **Positive class** is ``Status == 1`` (loan default); ``selection_rate`` is the
  share of applications predicted as default at the fixed 0.5 threshold.
* **Metrics** come from ``fairlearn.metrics.MetricFrame``; disparities come from
  the dedicated Fairlearn functions (``demographic_parity_difference``,
  ``demographic_parity_ratio`` for disparate impact,
  ``equal_opportunity_difference``, ``equalized_odds_difference``).
* **Rows are never dropped.** Missing ``Gender`` becomes the explicit
  ``Not Available`` group, and every payload records the row count so the caller
  can assert it equals the full test set.

The disparate impact ratio is only defined when selection rates are non-zero;
Fairlearn's ``demographic_parity_ratio`` returns ``min(rate) / max(rate)`` across
groups (1.0 = identical selection rates). It is reported as ``None`` when it
cannot be computed rather than as a misleading number.
"""

from __future__ import annotations

import json
import time
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Iterable, Sequence

import numpy as np
import pandas as pd
from fairlearn.metrics import (
    MetricFrame,
    count,
    demographic_parity_difference,
    demographic_parity_ratio,
    equal_opportunity_difference,
    equalized_odds_difference,
    false_negative_rate,
    false_positive_rate,
    selection_rate,
    true_positive_rate,
)
from sklearn.base import BaseEstimator, ClassifierMixin
from sklearn.metrics import accuracy_score, confusion_matrix, precision_score, roc_auc_score

TARGET = "Status"
POSITIVE_LABEL = 1
THRESHOLD = 0.5

# The 23 model inputs. `Gender` is deliberately absent: the training policy
# excludes it, and adding it back would change the models being audited.
FEATURES: tuple[str, ...] = (
    "loan_limit",
    "approv_in_adv",
    "loan_type",
    "loan_purpose",
    "Credit_Worthiness",
    "open_credit",
    "business_or_commercial",
    "loan_amount",
    "term",
    "Neg_ammortization",
    "interest_only",
    "lump_sum_payment",
    "construction_type",
    "occupancy_type",
    "Secured_by",
    "total_units",
    "income",
    "Credit_Score",
    "co-applicant_credit_type",
    "age",
    "submission_of_application",
    "Region",
    "Security_Type",
)

# Groups below this size are reported but flagged: rates from a handful of rows are
# not evidence of anything, and disparities driven by them must not be interpreted.
# Audit thresholds, not statistical guarantees: below them a rate difference is driven
# by a handful of rows (the '<25' age bracket has 244 rows in the test split).
MIN_GROUP_SIZE = 500
MIN_POSITIVES = 100

GENDER_ORDER = ("Female", "Joint", "Male", "Not Available")
AGE_ORDER = ("<25", "25-34", "35-44", "45-54", "55-64", "65-74", ">74", "Not Available")
INCOME_ORDER = ("Q1 (lowest)", "Q2", "Q3", "Q4 (highest)", "Not Available")


@dataclass(frozen=True)
class AttributeSpec:
    key: str
    label: str
    description: str
    reference_group: str | None = None


ATTRIBUTES: dict[str, AttributeSpec] = {
    "gender": AttributeSpec(
        key="gender",
        label="Gender",
        description=(
            "Recorded applicant gender. Missing values are kept as the explicit "
            "'Not Available' group; no row is dropped."
        ),
        reference_group="Male",
    ),
    "age_group": AttributeSpec(
        key="age_group",
        label="Age group",
        description=(
            "The dataset's own age brackets (a model input). Audited separately "
            "because the pipelines use age."
        ),
        reference_group=None,
    ),
    "income_group": AttributeSpec(
        key="income_group",
        label="Income bracket",
        description=(
            "Quartile brackets of reported income with cut points taken from the "
            "training split; missing income is kept as 'Not Available'."
        ),
        reference_group=None,
    ),
}


# --------------------------------------------------------------------------- #
# Sensitive attribute construction
# --------------------------------------------------------------------------- #


def gender_group(frame: pd.DataFrame) -> pd.Series:
    """Gender with missing values preserved as an explicit audit group."""
    return frame["Gender"].astype("string").fillna("Not Available").astype(str).rename("gender")


def age_group(frame: pd.DataFrame) -> pd.Series:
    """The dataset's age brackets, with missing values kept as their own group."""
    return frame["age"].astype("string").fillna("Not Available").astype(str).rename("age_group")


def income_cut_points(train_frame: pd.DataFrame) -> dict[str, float]:
    """Quartile cut points for income, derived from the training split only."""
    income = pd.to_numeric(train_frame["income"], errors="coerce").dropna()
    quantiles = income.quantile([0.25, 0.5, 0.75])
    return {
        "q25": float(round(quantiles.loc[0.25], 2)),
        "q50": float(round(quantiles.loc[0.5], 2)),
        "q75": float(round(quantiles.loc[0.75], 2)),
        "trainRows": int(income.shape[0]),
    }


def income_group(frame: pd.DataFrame, cuts: dict[str, float]) -> pd.Series:
    """Quartile income brackets; missing income stays visible as its own group."""
    income = pd.to_numeric(frame["income"], errors="coerce")
    values = pd.Series(
        np.select(
            [income.isna(), income <= cuts["q25"], income <= cuts["q50"], income <= cuts["q75"]],
            ["Not Available", "Q1 (lowest)", "Q2", "Q3"],
            default="Q4 (highest)",
        ),
        index=frame.index,
        dtype="object",
    )
    return values.rename("income_group")


def attribute_series(
    frame: pd.DataFrame, key: str, cuts: dict[str, float] | None = None
) -> pd.Series:
    if key == "gender":
        return gender_group(frame)
    if key == "age_group":
        return age_group(frame)
    if key == "income_group":
        if cuts is None:
            raise ValueError("income_group needs the training quartile cut points.")
        return income_group(frame, cuts)
    raise KeyError(f"Unknown sensitive attribute '{key}'.")


def group_order(key: str) -> tuple[str, ...]:
    if key == "gender":
        return GENDER_ORDER
    if key == "age_group":
        return AGE_ORDER
    return INCOME_ORDER


# --------------------------------------------------------------------------- #
# Metrics
# --------------------------------------------------------------------------- #


def _metric_frame(y_true: pd.Series, y_pred: np.ndarray, sensitive: pd.Series) -> MetricFrame:
    metrics = {
        "count": count,
        "selection_rate": selection_rate,
        "false_positive_rate": false_positive_rate,
        "false_negative_rate": false_negative_rate,
        "true_positive_rate": true_positive_rate,
        "precision": lambda yt, yp: precision_score(yt, yp, zero_division=0),
        "accuracy": accuracy_score,
    }
    return MetricFrame(
        metrics=metrics,
        y_true=y_true,
        y_pred=pd.Series(np.asarray(y_pred), index=y_true.index),
        sensitive_features=sensitive,
    )


def _extremes(values: pd.Series) -> dict[str, Any]:
    clean = values.dropna()
    if clean.empty:
        return {"minGroup": None, "minValue": None, "maxGroup": None, "maxValue": None}
    return {
        "minGroup": str(clean.idxmin()),
        "minValue": round(float(clean.min()), 6),
        "maxGroup": str(clean.idxmax()),
        "maxValue": round(float(clean.max()), 6),
    }


def _warnings(
    groups: pd.DataFrame, key: str, *, min_group_size: int, min_positives: int
) -> list[str]:
    messages: list[str] = []
    for group, row in groups[groups["applicants"] < min_group_size].iterrows():
        messages.append(
            f"{ATTRIBUTES[key].label} group '{group}' has {int(row['applicants'])} rows "
            f"(< {min_group_size}); its rates are unstable and must not be interpreted."
        )
    thin = groups[(groups["applicants"] >= min_group_size) & (groups["positives"] < min_positives)]
    for group, row in thin.iterrows():
        messages.append(
            f"{ATTRIBUTES[key].label} group '{group}' has only {int(row['positives'])} "
            f"defaults (< {min_positives}); its equal-opportunity metrics are noisy."
        )
    if key == "gender" and "Not Available" not in groups.index:
        messages.append(
            "The 'Not Available' gender group is missing, which means rows with "
            "missing Gender were dropped."
        )
    return messages


def evaluate_labels(
    *,
    model: dict[str, Any],
    key: str,
    y_true: pd.Series,
    y_pred: np.ndarray,
    probability: np.ndarray | None = None,
    sensitive: pd.Series,
    threshold: float,
    min_group_size: int = MIN_GROUP_SIZE,
    min_positives: int = MIN_POSITIVES,
) -> dict[str, Any]:
    """One model x one sensitive attribute, at a single threshold."""
    started = time.perf_counter()
    if len(sensitive) != len(y_true) or len(y_pred) != len(y_true):
        raise ValueError("Sensitive attribute, labels and predictions are not aligned.")
    y_pred = np.asarray(y_pred).astype(int)

    frame = _metric_frame(y_true, y_pred, sensitive)
    by_group = frame.by_group.copy()
    by_group.index = by_group.index.astype(str)
    groups_named = sensitive.astype(str)

    groups = pd.DataFrame(
        {
            "applicants": groups_named.value_counts(),
            "positives": y_true.groupby(groups_named).sum().astype(int),
            "observed_default_rate": y_true.groupby(groups_named).mean(),
        }
    )
    if probability is not None:
        groups["mean_predicted_probability"] = (
            pd.Series(np.asarray(probability), index=y_true.index).groupby(groups_named).mean()
        )
    groups = groups.join(by_group, how="outer")
    order = [group for group in group_order(key) if group in groups.index]
    groups = groups.reindex(order + [g for g in groups.index if g not in order])

    selection = groups["selection_rate"].dropna()
    reference = ATTRIBUTES[key].reference_group
    if reference is not None and reference in selection.index and selection.loc[reference] > 0:
        groups["selection_rate_vs_reference"] = groups["selection_rate"] / selection.loc[reference]

    dp_difference = float(demographic_parity_difference(y_true, y_pred, sensitive_features=sensitive))
    eo_difference = float(equal_opportunity_difference(y_true, y_pred, sensitive_features=sensitive))
    eodds_difference = float(equalized_odds_difference(y_true, y_pred, sensitive_features=sensitive))
    dp_ratio = (
        float(demographic_parity_ratio(y_true, y_pred, sensitive_features=sensitive))
        if (selection > 0).all() and len(selection) > 1
        else None
    )

    warnings_list = _warnings(
        groups, key, min_group_size=min_group_size, min_positives=min_positives
    )

    def optional(column: str, group: str) -> float | None:
        if column not in groups.columns:
            return None
        value = groups.loc[group, column]
        return None if pd.isna(value) else round(float(value), 6)

    return {
        "model": model,
        "attribute": {
            "key": key,
            "label": ATTRIBUTES[key].label,
            "description": ATTRIBUTES[key].description,
            "referenceGroup": reference,
        },
        "threshold": float(threshold),
        "dataset": {
            "rows": int(len(y_true)),
            "positives": int(y_true.sum()),
            "prevalence": round(float(y_true.mean()), 6),
        },
        "groups": [
            {
                "group": str(group),
                "applicants": int(row["applicants"]),
                "positives": int(row["positives"]),
                "observedDefaultRate": round(float(row["observed_default_rate"]), 6),
                "meanPredictedProbability": (
                    None
                    if "mean_predicted_probability" not in groups.columns
                    or pd.isna(row.get("mean_predicted_probability"))
                    else round(float(row["mean_predicted_probability"]), 6)
                ),
                "selectionRate": round(float(row["selection_rate"]), 6),
                "falsePositiveRate": round(float(row["false_positive_rate"]), 6),
                "falseNegativeRate": round(float(row["false_negative_rate"]), 6),
                "recall": round(float(row["true_positive_rate"]), 6),
                "precision": round(float(row["precision"]), 6),
                "accuracy": round(float(row["accuracy"]), 6),
                "selectionRateVsReference": optional("selection_rate_vs_reference", group),
            }
            for group, row in groups.iterrows()
        ],
        "disparities": {
            "demographicParityDifference": round(dp_difference, 6),
            "disparateImpactRatio": None if dp_ratio is None else round(dp_ratio, 6),
            "equalOpportunityDifference": round(eo_difference, 6),
            "equalizedOddsDifference": round(eodds_difference, 6),
        },
        "disparityAttribution": {
            "selectionRate": _extremes(groups["selection_rate"]),
            "falsePositiveRate": _extremes(groups["false_positive_rate"]),
            "falseNegativeRate": _extremes(groups["false_negative_rate"]),
            "recall": _extremes(groups["true_positive_rate"]),
        },
        "minimumGroupSize": int(groups["applicants"].min()),
        "warnings": warnings_list,
        "reliable": bool(not warnings_list),
        "runtimeSeconds": round(time.perf_counter() - started, 3),
    }


def predictions(pipeline, frame: pd.DataFrame, threshold: float = THRESHOLD) -> dict[str, np.ndarray]:
    probability = np.asarray(
        pipeline.predict_proba(frame[list(FEATURES)])[:, POSITIVE_LABEL], dtype=np.float64
    )
    return {"probability": probability, "label": (probability >= threshold).astype(int)}


def audit_model(
    model: dict[str, Any],
    pipeline,
    frame: pd.DataFrame,
    cuts: dict[str, float],
    *,
    attributes: Sequence[str] = ("gender", "age_group", "income_group"),
    threshold: float = THRESHOLD,
) -> list[dict[str, Any]]:
    """Baseline fairness audit: every sensitive attribute for one model."""
    scores = predictions(pipeline, frame, threshold)
    y_true = frame[TARGET].astype(int)
    payloads: list[dict[str, Any]] = []
    for key in attributes:
        sensitive = attribute_series(frame, key, cuts).astype(str)
        payloads.append(
            evaluate_labels(
                model=model,
                key=key,
                y_true=y_true,
                y_pred=scores["label"],
                probability=scores["probability"],
                sensitive=sensitive,
                threshold=threshold,
            )
        )
    return payloads


# --------------------------------------------------------------------------- #
# Aggregation for display and export
# --------------------------------------------------------------------------- #


def group_frame(payloads: Iterable[dict[str, Any]]) -> pd.DataFrame:
    rows = []
    for payload in payloads:
        for group in payload["groups"]:
            rows.append(
                {
                    "model_key": payload["model"]["key"],
                    "model_name": payload["model"]["name"],
                    "attribute": payload["attribute"]["key"],
                    "group": group["group"],
                    "applicants": group["applicants"],
                    "positives": group["positives"],
                    "observed_default_rate": group["observedDefaultRate"],
                    "mean_predicted_probability": group["meanPredictedProbability"],
                    "selection_rate": group["selectionRate"],
                    "false_positive_rate": group["falsePositiveRate"],
                    "false_negative_rate": group["falseNegativeRate"],
                    "recall": group["recall"],
                    "precision": group["precision"],
                    "accuracy": group["accuracy"],
                    "selection_rate_vs_reference": group["selectionRateVsReference"],
                    "threshold": payload["threshold"],
                }
            )
    return pd.DataFrame(rows)


def disparity_frame(payloads: Iterable[dict[str, Any]]) -> pd.DataFrame:
    rows = []
    for payload in payloads:
        rows.append(
            {
                "model_key": payload["model"]["key"],
                "model_name": payload["model"]["name"],
                "attribute": payload["attribute"]["key"],
                "demographic_parity_difference": payload["disparities"]["demographicParityDifference"],
                "disparate_impact_ratio": payload["disparities"]["disparateImpactRatio"],
                "equal_opportunity_difference": payload["disparities"]["equalOpportunityDifference"],
                "equalized_odds_difference": payload["disparities"]["equalizedOddsDifference"],
                "min_group_size": payload["minimumGroupSize"],
                "reliable": payload["reliable"],
                "warnings": " | ".join(payload["warnings"]),
                "threshold": payload["threshold"],
            }
        )
    return pd.DataFrame(rows)


# --------------------------------------------------------------------------- #
# Sources of disparity and the age question
# --------------------------------------------------------------------------- #


def sources_frame(
    frame: pd.DataFrame, sensitive: pd.Series, scores: dict[str, np.ndarray]
) -> pd.DataFrame:
    """Observed base rates next to model behaviour, per group.

    ``calibration_gap`` is observed default rate minus mean predicted probability.
    Comparing ``observed_default_rate`` with ``selection_rate`` shows how the fixed
    0.5 threshold turns scores into decisions for each group.
    """
    y_true = frame[TARGET].astype(int)
    groups = sensitive.astype(str)
    rows = pd.DataFrame(
        {
            "applicants": groups.value_counts(),
            "positives": y_true.groupby(groups).sum().astype(int),
            "observed_default_rate": y_true.groupby(groups).mean(),
            "mean_predicted_probability": pd.Series(scores["probability"], index=frame.index)
            .groupby(groups)
            .mean(),
            "selection_rate": pd.Series(scores["label"], index=frame.index).groupby(groups).mean(),
            "mean_income": frame.groupby(groups)["income"].mean(),
            "mean_loan_amount": frame.groupby(groups)["loan_amount"].mean(),
            "mean_credit_score": frame.groupby(groups)["Credit_Score"].mean(),
        }
    )
    rows["calibration_gap"] = rows["observed_default_rate"] - rows["mean_predicted_probability"]
    return rows.round(4)


def permutation_sensitivity(
    pipeline,
    frame: pd.DataFrame,
    feature: str,
    *,
    threshold: float = THRESHOLD,
    seed: int = 42,
) -> dict[str, Any]:
    """How much does the model depend on one input?

    Permuting the column destroys its relationship with the label while keeping its
    marginal distribution, so the ROC-AUC drop measures reliance on that input. This
    is an audit measurement on the hold-out set; no model is refitted.
    """
    y_true = frame[TARGET].astype(int)
    base_probability = predictions(pipeline, frame, threshold)["probability"]
    shuffled = frame.copy()
    rng = np.random.default_rng(seed)
    shuffled[feature] = rng.permutation(shuffled[feature].to_numpy())
    permuted_probability = predictions(pipeline, shuffled, threshold)["probability"]

    base_auc = float(roc_auc_score(y_true, base_probability))
    permuted_auc = float(roc_auc_score(y_true, permuted_probability))
    return {
        "feature": feature,
        "rocAucBaseline": round(base_auc, 6),
        "rocAucPermuted": round(permuted_auc, 6),
        "rocAucDrop": round(base_auc - permuted_auc, 6),
        "meanAbsProbabilityChange": round(
            float(np.mean(np.abs(base_probability - permuted_probability))), 6
        ),
        "maxAbsProbabilityChange": round(
            float(np.max(np.abs(base_probability - permuted_probability))), 6
        ),
        "shareLabelsChanged": round(
            float(np.mean(
                (base_probability >= threshold).astype(int)
                != (permuted_probability >= threshold).astype(int)
            )),
            6,
        ),
        "seed": int(seed),
    }


# --------------------------------------------------------------------------- #
# Mitigation (post-processing)
# --------------------------------------------------------------------------- #


class Float64ProbabilityClassifier(ClassifierMixin, BaseEstimator):
    """Fitted pipeline exposed with float64 probabilities, for Fairlearn only.

    Fairlearn's ``InterpolatedThresholder`` builds its positive-probability vector
    from the dtype of the estimator's scores. XGBoost returns float32, and pandas 3
    refuses to assign the float64 interpolation values into a float32 Series
    (``TypeError: Invalid value ... for dtype 'float32'``). Returning float64 keeps
    Fairlearn on the dtype it expects. The pipeline is not modified, retrained or
    wrapped in any way that changes its predictions.
    """

    def __init__(self, pipeline=None):
        self.pipeline = pipeline

    def fit(self, X, y=None):  # pragma: no cover - the pipeline is already fitted
        return self

    def __sklearn_is_fitted__(self) -> bool:
        return True

    @property
    def classes_(self):
        return np.asarray(self.pipeline.named_steps["model"].classes_)

    def predict_proba(self, X):
        return np.asarray(self.pipeline.predict_proba(X), dtype=np.float64)

    def predict(self, X, **kwargs):
        return self.pipeline.predict(X)


def fit_threshold_optimizer(
    pipeline,
    fit_frame: pd.DataFrame,
    sensitive: pd.Series,
    *,
    constraint: str,
    objective: str = "balanced_accuracy_score",
    grid_size: int = 1000,
):
    """Fit a Fairlearn ThresholdOptimizer on training rows only.

    Fitting on the test rows would leak the evaluation data into the mitigation and
    make the before/after comparison meaningless, so the caller passes the training
    split; the test set is only ever scored.
    """
    from fairlearn.postprocessing import ThresholdOptimizer

    optimizer = ThresholdOptimizer(
        estimator=Float64ProbabilityClassifier(pipeline),
        constraints=constraint,
        objective=objective,
        prefit=True,          # the pipeline is already fitted; never refit it here
        predict_method="predict_proba",
        grid_size=grid_size,
    )
    optimizer.fit(
        fit_frame[list(FEATURES)],
        fit_frame[TARGET].astype(int),
        sensitive_features=sensitive.astype(str).to_numpy(),
    )
    return optimizer


def apply_threshold_optimizer(optimizer, frame: pd.DataFrame, sensitive: pd.Series) -> np.ndarray:
    labels = optimizer.predict(
        frame[list(FEATURES)], sensitive_features=sensitive.astype(str).to_numpy()
    )
    return np.asarray(labels).astype(int).reshape(-1)


def headline_metrics(
    y_true: pd.Series, y_pred: np.ndarray, sensitive: pd.Series
) -> dict[str, dict[str, Any] | None]:
    """Dataset-level performance plus group-based disparity for one set of labels.

    Recall, precision, false-positive rate and accuracy are computed over every test
    row (so they match the model-level performance table). The disparity numbers come
    from the per-group rates, which is what those metrics are defined on.
    """
    y_pred = np.asarray(y_pred).astype(int)
    frame = _metric_frame(y_true, y_pred, sensitive)
    by_group = frame.by_group
    selection = by_group["selection_rate"].dropna()
    tn, fp, fn, tp = confusion_matrix(y_true, y_pred, labels=[0, 1]).ravel()
    values = {
        "selectionRate": float(y_pred.mean()),
        "demographicParityDifference": float(
            demographic_parity_difference(y_true, y_pred, sensitive_features=sensitive)
        ),
        "disparateImpactRatio": (
            float(demographic_parity_ratio(y_true, y_pred, sensitive_features=sensitive))
            if (selection > 0).all() and len(selection) > 1
            else None
        ),
        "equalOpportunityDifference": float(
            equal_opportunity_difference(y_true, y_pred, sensitive_features=sensitive)
        ),
        "equalizedOddsDifference": float(
            equalized_odds_difference(y_true, y_pred, sensitive_features=sensitive)
        ),
        "recall": float(tp / (tp + fn)) if (tp + fn) else float("nan"),
        "precision": float(tp / (tp + fp)) if (tp + fp) else float("nan"),
        "falsePositiveRate": float(fp / (fp + tn)) if (fp + tn) else float("nan"),
        "accuracy": float((tp + tn) / (tp + tn + fp + fn)),
    }
    return {
        key: (None if value is None or not np.isfinite(value) else round(value, 6))
        for key, value in values.items()
    }


def tradeoff_frame(payloads: Iterable[dict[str, Any]]) -> pd.DataFrame:
    rows = []
    for payload in payloads:
        for metric, before in payload["before"].items():
            after = payload["after"][metric]
            rows.append(
                {
                    "model_key": payload["model"]["key"],
                    "model_name": payload["model"]["name"],
                    "constraint": payload["constraint"],
                    "metric": metric,
                    "before": before,
                    "after": after,
                    "delta": (
                        None
                        if before is None or after is None
                        else round(float(after) - float(before), 6)
                    ),
                }
            )
    return pd.DataFrame(rows)


# --------------------------------------------------------------------------- #
# Export
# --------------------------------------------------------------------------- #


def to_jsonable(value: Any) -> Any:
    if isinstance(value, dict):
        return {str(key): to_jsonable(item) for key, item in value.items()}
    if isinstance(value, (list, tuple)):
        return [to_jsonable(item) for item in value]
    if isinstance(value, np.integer):
        return int(value)
    if isinstance(value, np.floating):
        return None if not np.isfinite(value) else round(float(value), 6)
    if isinstance(value, np.bool_):
        return bool(value)
    if isinstance(value, float):
        return None if not np.isfinite(value) else round(value, 6)
    return value


def write_payloads(payloads: Iterable[dict[str, Any]], output_dir) -> list[Path]:
    directory = Path(output_dir)
    directory.mkdir(parents=True, exist_ok=True)
    written: list[Path] = []
    for payload in payloads:
        model_key = payload["model"]["key"]
        if "constraint" in payload:
            # Mitigation payloads also carry the attribute they were fitted for, so the
            # constraint has to be in the name or two runs overwrite one another.
            name = f"fairness_mitigation_{model_key}_{payload['constraint']}.json"
        else:
            name = f"fairness_{model_key}_{payload['attribute']['key']}.json"
        path = directory / name
        path.write_text(json.dumps(to_jsonable(payload), indent=2), encoding="utf-8")
        written.append(path)
    return written


def manifest(
    baseline: Sequence[dict[str, Any]],
    mitigation: Sequence[dict[str, Any]],
    *,
    dataset: str,
    fit_source: str,
    runtime: dict[str, str],
    cuts: dict[str, float],
    threshold: float,
    elapsed_seconds: float,
) -> dict[str, Any]:
    return {
        "schemaVersion": "1.0",
        "generatedAt": pd.Timestamp.now(tz="UTC").isoformat(),
        "dataset": dataset,
        "rows": int(baseline[0]["dataset"]["rows"]) if baseline else None,
        "threshold": threshold,
        "sensitiveAttributes": {
            key: {
                "label": ATTRIBUTES[key].label,
                "description": ATTRIBUTES[key].description,
                "referenceGroup": ATTRIBUTES[key].reference_group,
            }
            for key in ("gender", "age_group", "income_group")
        },
        "incomeCutPoints": cuts,
        "minimumGroupSize": MIN_GROUP_SIZE,
        "minimumPositives": MIN_POSITIVES,
        "mitigation": {
            "method": "fairlearn.postprocessing.ThresholdOptimizer",
            "constraints": sorted({payload["constraint"] for payload in mitigation}),
            "objective": sorted({payload["objective"] for payload in mitigation}),
            "fitSource": fit_source,
            "testRowsUsedForFitting": 0,
        },
        "libraryVersions": runtime,
        "baselineModels": [
            {
                "model": payload["model"]["key"],
                "attribute": payload["attribute"]["key"],
                "disparities": payload["disparities"],
                "reliable": payload["reliable"],
                "warnings": payload["warnings"],
            }
            for payload in baseline
        ],
        "mitigatedModels": [
            {
                "model": payload["model"]["key"],
                "constraint": payload["constraint"],
                "before": payload["before"],
                "after": payload["after"],
            }
            for payload in mitigation
        ],
        "elapsedSeconds": round(elapsed_seconds, 2),
    }
