"""Model-specific SHAP explainability for the four FairLend pipelines.

This module is the computational core used by the
``FairLend_SHAP_Fairness`` notebook. It deliberately has no Spark, MLflow or
``dbutils`` dependency so the exact same code can be executed locally against
the checked-in artifacts for validation.

Design notes
------------
* The fitted scikit-learn ``Pipeline`` is never rebuilt: preprocessing is
  applied with ``pipeline.named_steps["prep"].transform(...)`` and the
  estimator is explained on that transformed matrix.
* Contributions are computed per design-matrix column and then summed back to
  the 23 original loan attributes. One-hot columns of a single categorical
  feature form a partition of that feature, so summing them is exact for
  additive attributions.
* The positive class is verified from ``classes_`` and from the observed
  direction of the predictions against ``Status``; it is never assumed.
* The output scale is detected empirically per model (probability vs log-odds)
  and every reported contribution stays in that model's native scale. Raw
  magnitudes are therefore *not* comparable across models; the payload exposes
  a normalised ``share`` for cross-model ranking comparisons.
"""

from __future__ import annotations

import hashlib
import json
import time
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Iterable, Literal, Sequence

import numpy as np
import pandas as pd
import shap
from scipy.stats import spearmanr

TARGET = "Status"
POSITIVE_LABEL = 1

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

NUMERIC_FEATURES: tuple[str, ...] = ("loan_amount", "term", "income", "Credit_Score")

# Versions the artifacts were logged with (read from each artifact's MLmodel and
# requirements.txt). The notebook gates on these instead of hoping the runtime
# happens to be compatible.
ARTIFACT_VERSIONS = {
    "scikit-learn": "1.9.0",
    "xgboost": "3.4.1",
    "mlflow": "3.16.1",
    "python": "3.13.0",
}

ModelKind = Literal["dummy", "linear", "forest", "boosted"]


@dataclass(frozen=True)
class ModelSpec:
    key: str
    name: str
    kind: ModelKind
    run_id: str
    model_id: str
    version: str
    artifact_dir: str
    family: str


# Run IDs and model IDs were read from each artifact's MLmodel file. The
# `models/xgboost` folder is NOT named after its model ID (m-961289...), which
# is why nothing here is derived from folder names.
MODELS: tuple[ModelSpec, ...] = (
    ModelSpec(
        key="dummy",
        name="Dummy Classifier",
        kind="dummy",
        run_id="3b336fda08314fa3ae48576c6b7ff722",
        model_id="m-fc63ca7f33ce471ba1f816695aa5c7f5",
        version="1.0.0",
        artifact_dir="m-fc63ca7f33ce471ba1f816695aa5c7f5",
        family="Baseline",
    ),
    ModelSpec(
        key="logistic",
        name="Logistic Regression",
        kind="linear",
        run_id="2fe6d7ed408f41c988fead4a189e87f8",
        model_id="m-9c0b6cda352c4eb1b9327a9de90a42dd",
        version="1.0.0",
        artifact_dir="m-9c0b6cda352c4eb1b9327a9de90a42dd",
        family="Linear · interpretable",
    ),
    ModelSpec(
        key="random_forest",
        name="Random Forest",
        kind="forest",
        run_id="b244a92e257d45ae896c41b4a0229313",
        model_id="m-d1e922045f504b909af5f4e77bbc7d87",
        version="1.0.0",
        artifact_dir="m-d1e922045f504b909af5f4e77bbc7d87",
        family="Bagged trees",
    ),
    ModelSpec(
        key="xgboost",
        name="XGBoost",
        kind="boosted",
        run_id="b12424cbac3a4a798046c54db4d12c9f",
        model_id="m-961289ade770425bb432d43e673b8eb2",
        version="3.0.0",
        artifact_dir="xgboost",
        family="Gradient boosted trees",
    ),
)

EXPLAINER_METHODS: dict[str, str] = {
    "dummy": "not_applicable",
    "linear": "shap.LinearExplainer (interventional, masker = background rows)",
    "forest": "shap.TreeExplainer (interventional, TreeSHAP on the fitted forest)",
    "boosted": "shap.TreeExplainer (interventional, TreeSHAP on the fitted booster)",
}

OUTPUT_SCALE_MEANING = {
    "probability": "Contribution to the predicted default probability (0-1 scale). Base value + contributions = predict_proba[:, 1].",
    "log_odds": "Contribution to the model margin in log-odds. Base value + contributions = the model's raw score; apply sigmoid() to obtain the default probability.",
}


# --------------------------------------------------------------------------- #
# Sampling
# --------------------------------------------------------------------------- #


def add_row_keys(frame: pd.DataFrame, columns: Sequence[str] = FEATURES + (TARGET,)) -> pd.DataFrame:
    """Attach a content-derived, order-independent key to every row.

    Spark does not guarantee row order between reads, so positional indices are
    not reproducible. A hash of the row's values gives the same key on every
    run; identical rows share a key and are interchangeable for explanations.
    """
    out = frame.reset_index(drop=True).copy()
    joined = out[list(columns)].astype("string").fillna("<NA>").agg("\x1f".join, axis=1)
    out["row_key"] = joined.map(lambda value: hashlib.sha1(value.encode("utf-8")).hexdigest()[:16])
    return out


def _stratified_indices(
    frame: pd.DataFrame, n_rows: int, seed: int
) -> tuple[np.ndarray, dict[str, Any]]:
    """Pick a reproducible sample that preserves the observed class balance."""
    target = frame[TARGET].to_numpy()
    rng = np.random.default_rng(seed)
    positives = np.flatnonzero(target == POSITIVE_LABEL)
    negatives = np.flatnonzero(target != POSITIVE_LABEL)
    n_rows = min(n_rows, len(frame))
    observed = len(positives) / len(frame)
    n_pos = int(round(n_rows * observed))
    n_pos = min(max(n_pos, 1), len(positives)) if len(positives) else 0
    n_neg = min(n_rows - n_pos, len(negatives))
    # Keep the sample size exact when a class is small.
    n_pos = min(n_rows - n_neg, len(positives))

    picks = np.concatenate(
        [rng.choice(positives, size=n_pos, replace=False), rng.choice(negatives, size=n_neg, replace=False)]
    )
    picks.sort()
    meta = {
        "method": "stratified_by_target",
        "nRows": int(len(picks)),
        "requestedRows": int(n_rows),
        "seed": int(seed),
        "positives": int(n_pos),
        "negatives": int(n_neg),
        "prevalence": round(float(len(positives) / len(frame)), 6),
        "samplePrevalence": round(float(target[picks].mean()), 6),
    }
    return picks, meta


def sample_rows(
    frame: pd.DataFrame, n_rows: int, seed: int, exclude_keys: Iterable[str] = ()
) -> tuple[pd.DataFrame, dict[str, Any]]:
    excluded = set(exclude_keys)
    pool = frame[~frame["row_key"].isin(excluded)] if excluded else frame
    if pool.empty:
        raise ValueError("No rows left after excluding the explained sample from the background pool.")
    picks, meta = _stratified_indices(pool.reset_index(drop=True), n_rows, seed)
    return pool.reset_index(drop=True).iloc[picks].reset_index(drop=True), meta


# --------------------------------------------------------------------------- #
# Preprocessing and feature mapping
# --------------------------------------------------------------------------- #


class FeatureMapper:
    """Maps design-matrix columns back onto the original loan attributes."""

    def __init__(self, prep) -> None:
        self.slices: dict[str, tuple[int, int]] = {}
        self.column_names: list[str] = []
        index = 0
        for name, transformer, columns in prep.transformers_:
            if isinstance(transformer, str) and transformer == "drop":
                continue
            columns = list(columns)
            if name == "num":
                for column in columns:
                    self.slices[column] = (index, index + 1)
                    index += 1
                self.column_names.extend(
                    f"{name}__{generated}" for generated in transformer.get_feature_names_out()
                )
                continue
            encoder = transformer.named_steps["onehot"]
            for column, categories in zip(columns, encoder.categories_, strict=True):
                width = len(categories)
                self.slices[column] = (index, index + width)
                index += width
            self.column_names.extend(
                f"{name}__{generated}" for generated in encoder.get_feature_names_out(columns)
            )
        self.width = index
        self.output_names = list(prep.get_feature_names_out())

    def validate(self, matrix_width: int) -> dict[str, Any]:
        mapped = sum(end - start for start, end in self.slices.values())
        missing = [feature for feature in FEATURES if feature not in self.slices]
        extra = [feature for feature in self.slices if feature not in FEATURES]
        names_match = self.column_names == self.output_names
        return {
            "designColumns": int(matrix_width),
            "mappedColumns": int(mapped),
            "mappedFeatures": len(self.slices),
            "missingFeatures": missing,
            "unexpectedFeatures": extra,
            "columnNamesMatch": bool(names_match),
            "mismatchedColumns": [
                {"expected": left, "actual": right}
                for left, right in zip(self.column_names, self.output_names)
                if left != right
            ][:5],
            "complete": bool(
                mapped == matrix_width
                and not missing
                and not extra
                and self.width == matrix_width
                and names_match
            ),
        }

    def aggregate(self, values: np.ndarray) -> np.ndarray:
        """Sum one-hot contributions into their source feature (exact partition)."""
        values = np.asarray(values, dtype=np.float64)
        if values.shape[1] != self.width:
            raise ValueError(f"Expected {self.width} design columns, received {values.shape[1]}.")
        return np.column_stack(
            [
                values[:, self.slices[feature][0] : self.slices[feature][1]].sum(axis=1)
                for feature in FEATURES
            ]
        )


def transform_features(pipeline, frame: pd.DataFrame) -> np.ndarray:
    transformed = pipeline.named_steps["prep"].transform(frame[list(FEATURES)])
    if hasattr(transformed, "toarray"):
        transformed = transformed.toarray()
    return np.asarray(transformed, dtype=np.float64)


def verify_feature_contract(pipeline) -> dict[str, Any]:
    expected = list(getattr(pipeline, "feature_names_in_", []))
    return {
        "pipelineInputs": expected,
        "expectedInputs": list(FEATURES),
        "matches": expected == list(FEATURES),
    }


# --------------------------------------------------------------------------- #
# Explainers
# --------------------------------------------------------------------------- #


def build_explainer(kind: ModelKind, pipeline, background_matrix: np.ndarray):
    estimator = pipeline.named_steps["model"]
    # Both LinearExplainer and TreeExplainer default their background masker to
    # max_samples=100 when handed a raw array, which silently halves a 200-row
    # background. Passing an explicit masker keeps the background the payload
    # reports and the SHAP baseline identical across models.
    masker = shap.maskers.Independent(background_matrix, max_samples=len(background_matrix))
    if kind == "linear":
        # The masker type selects interventional perturbation; the deprecated
        # `feature_perturbation` argument is deliberately omitted.
        return shap.LinearExplainer(estimator, masker)
    if kind == "forest":
        return shap.TreeExplainer(
            estimator,
            data=masker,
            feature_perturbation="interventional",
            model_output="probability",
        )
    if kind == "boosted":
        return shap.TreeExplainer(
            estimator,
            data=masker,
            feature_perturbation="interventional",
            model_output="raw",
        )
    raise ValueError(f"No tree/linear explainer for kind '{kind}'.")


def _positive_values(raw: Any) -> np.ndarray:
    """Return class-1 SHAP values as a 2-D (rows, design columns) array."""
    if isinstance(raw, list):
        return np.asarray(raw[POSITIVE_LABEL if len(raw) > 1 else 0], dtype=np.float64)
    array = np.asarray(raw, dtype=np.float64)
    if array.ndim == 3:
        return array[:, :, POSITIVE_LABEL]
    if array.ndim != 2:
        raise ValueError(f"Unexpected SHAP value shape {array.shape}.")
    return array


def _positive_base(raw: Any, n_rows: int) -> np.ndarray:
    array = np.asarray(raw, dtype=np.float64).reshape(-1)
    value = array[POSITIVE_LABEL] if array.size > 1 else array[0]
    return np.full(n_rows, float(value))


def model_scores(pipeline, frame: pd.DataFrame) -> dict[str, np.ndarray]:
    """Independent model outputs used to validate the explanations."""
    probability = pipeline.predict_proba(frame[list(FEATURES)])[:, POSITIVE_LABEL]
    scores: dict[str, np.ndarray] = {"probability": np.asarray(probability, dtype=np.float64)}
    estimator = pipeline.named_steps["model"]
    if hasattr(estimator, "decision_function"):
        scores["log_odds"] = np.asarray(
            estimator.decision_function(transform_features(pipeline, frame)), dtype=np.float64
        )
    elif hasattr(estimator, "get_booster"):
        from xgboost import DMatrix

        booster = estimator.get_booster()
        scores["log_odds"] = np.asarray(
            booster.predict(DMatrix(transform_features(pipeline, frame)), output_margin=True),
            dtype=np.float64,
        )
    return scores


def detect_output_scale(
    values: np.ndarray, base: np.ndarray, scores: dict[str, np.ndarray], tolerance: float = 1e-5
) -> dict[str, Any]:
    """Decide whether contributions live on the probability or log-odds scale."""
    reconstructed = base + values.sum(axis=1)
    errors = {}
    for scale, output in scores.items():
        errors[scale] = float(np.max(np.abs(reconstructed - output)))
    scale = min(errors, key=errors.get)
    if errors[scale] > tolerance:
        raise RuntimeError(
            "SHAP values do not reconstruct any known model output. "
            f"Max absolute errors: {json.dumps(errors)}; tolerance={tolerance}."
        )
    return {"scale": scale, "errors": errors, "maxAbsError": errors[scale], "tolerance": tolerance}


# --------------------------------------------------------------------------- #
# Payload assembly
# --------------------------------------------------------------------------- #


def _jsonable(value: Any) -> Any:
    if isinstance(value, dict):
        return {str(key): _jsonable(item) for key, item in value.items()}
    if isinstance(value, (list, tuple)):
        return [_jsonable(item) for item in value]
    if isinstance(value, (np.integer,)):
        return int(value)
    if isinstance(value, (np.floating,)):
        return None if not np.isfinite(value) else round(float(value), 6)
    if isinstance(value, (np.bool_,)):
        return bool(value)
    if isinstance(value, float):
        return None if not np.isfinite(value) else round(value, 6)
    if isinstance(value, (pd.Timestamp,)):
        return value.isoformat()
    return value


to_jsonable = _jsonable  # public alias for notebooks and downstream exporters


def _feature_values(frame: pd.DataFrame) -> list[dict[str, Any]]:
    rows: list[dict[str, Any]] = []
    for record in frame[list(FEATURES)].to_dict(orient="records"):
        rows.append({key: (None if pd.isna(value) else value) for key, value in record.items()})
    return rows


def _dummy_payload(spec: ModelSpec, pipeline, sample: pd.DataFrame, scores: dict, started: float) -> dict[str, Any]:
    probability = scores["probability"]
    constant = int(np.unique(probability).size) == 1
    # Feature-permutation invariance: a model without feature-dependent
    # behaviour must return identical probabilities after shuffling every input.
    rng = np.random.default_rng(0)
    shuffled = sample.copy()
    for feature in FEATURES:
        shuffled[feature] = rng.permutation(shuffled[feature].to_numpy())
    shuffled_probability = pipeline.predict_proba(shuffled[list(FEATURES)])[:, POSITIVE_LABEL]
    permutation_gap = float(np.max(np.abs(shuffled_probability - probability)))
    payload = {
        "schemaVersion": "1.0",
        "generatedAt": pd.Timestamp.now(tz="UTC").isoformat(),
        "dataset": {"rows": int(len(sample)), "target": TARGET, "source": "constant model - no background sample used"},
        "model": {
            "key": spec.key,
            "name": spec.name,
            "family": spec.family,
            "runId": spec.run_id,
            "modelId": spec.model_id,
            "version": spec.version,
            "explainer": EXPLAINER_METHODS["dummy"],
            "outputScale": None,
        },
        "status": "not_applicable",
        "reason": (
            "DummyClassifier(strategy='prior') predicts the training base rate for every "
            "application and never reads the applicant features, so no feature-level SHAP "
            "attribution exists. No synthetic importances are produced."
        ),
        "classDefinition": {
            "positiveLabel": POSITIVE_LABEL,
            "classes": [int(value) for value in getattr(pipeline.named_steps["model"], "classes_", [])],
        },
        "baseValue": round(float(probability[0]), 6),
        "meanPrediction": round(float(probability.mean()), 6),
        "globalImportance": [],
        "featureContributions": [],
        "validation": {
            "baseRateConsistency": {
                "passed": bool(abs(float(probability.mean()) - float(sample[TARGET].mean())) <= 0.01),
                "predictedBaseRate": round(float(probability.mean()), 6),
                "observedBaseRate": round(float(sample[TARGET].mean()), 6),
                "detail": "A prior-strategy dummy must score the observed default rate.",
            },
            "constantPrediction": {
                "passed": constant,
                "uniqueProbabilities": int(np.unique(probability).size),
                "detail": "Every application receives the same default probability.",
            },
            "featurePermutationInvariance": {
                "passed": permutation_gap == 0.0,
                "maxAbsDifference": permutation_gap,
                "detail": "Shuffling all 23 applicant features must not change any prediction.",
            },
            "featureBasedShap": {"passed": True, "detail": "Correctly reported as not applicable."},
        },
        "artifacts": {},
        "runtimeSeconds": round(time.perf_counter() - started, 3),
    }
    return payload


def explain_model(
    spec: ModelSpec,
    pipeline,
    frame: pd.DataFrame,
    *,
    sample_n: int = 200,
    seed: int = 42,
    background_n: int = 200,
    background_frame: pd.DataFrame | None = None,
    background_source: str = "workspace.default.test (disjoint hold-out)",
    stability_sample_n: int = 150,
    stability_seeds: Sequence[int] = (42, 43, 44),
    tolerance: float = 1e-5,
) -> tuple[dict[str, Any], dict[str, Any]]:
    """Explain one model. Returns ``(payload, plotting_context)``."""
    started = time.perf_counter()
    if not set(FEATURES + (TARGET,)).issubset(frame.columns):
        missing = sorted(set(FEATURES + (TARGET,)) - set(frame.columns))
        raise ValueError(f"Dataset is missing required columns: {missing}")
    if "row_key" not in frame.columns:
        frame = add_row_keys(frame)

    sample, sample_meta = sample_rows(frame, sample_n, seed)
    sample_meta["fingerprint"] = hashlib.sha1(
        "|".join(sorted(sample["row_key"])).encode("utf-8")
    ).hexdigest()[:16]
    contract = verify_feature_contract(pipeline)
    if not contract["matches"]:
        raise RuntimeError(
            "Pipeline input contract does not match the documented feature list: "
            f"{contract['pipelineInputs']} != {contract['expectedInputs']}"
        )

    scores = model_scores(pipeline, sample)
    positive_index = list(pipeline.named_steps["model"].classes_).index(POSITIVE_LABEL)
    observed = sample[TARGET].to_numpy()
    class_evidence = {
        "classes": [int(value) for value in pipeline.named_steps["model"].classes_],
        "positiveIndex": int(positive_index),
        "meanProbabilityDefault": round(float(scores["probability"][observed == POSITIVE_LABEL].mean()), 6),
        "meanProbabilityNonDefault": round(float(scores["probability"][observed != POSITIVE_LABEL].mean()), 6),
    }
    class_evidence["directionVerified"] = (
        class_evidence["meanProbabilityDefault"] > class_evidence["meanProbabilityNonDefault"]
    )
    # A prior-strategy dummy is constant, so the direction check cannot apply to
    # it; the base-rate comparison in `_dummy_payload` covers that case instead.
    if spec.kind != "dummy" and not class_evidence["directionVerified"]:
        raise RuntimeError("Class 1 does not score higher than class 0; the positive class is ambiguous.")

    if spec.kind == "dummy":
        payload = _dummy_payload(spec, pipeline, sample, scores, started)
        payload["dataset"] = {"rows": int(len(frame)), "target": TARGET, "source": background_source}
        payload["background"] = None
        payload["classDefinition"].update(class_evidence)
        payload["classDefinition"]["directionVerified"] = None
        payload["classDefinition"]["directionCheckSkipped"] = (
            "Constant prior prediction: class direction cannot be inferred from scores; "
            "classes_ == [0, 1] and the predicted base rate are checked instead."
        )
        payload["sample"] = sample_meta
        return payload, {}

    pool = add_row_keys(background_frame) if background_frame is not None else frame
    background, background_meta = sample_rows(pool, background_n, seed + 1000, exclude_keys=set(sample["row_key"]))
    background_meta["source"] = background_source
    background_matrix = transform_features(pipeline, background)
    sample_matrix = transform_features(pipeline, sample)

    mapper = FeatureMapper(pipeline.named_steps["prep"])
    alignment = mapper.validate(sample_matrix.shape[1])
    if not alignment["complete"]:
        raise RuntimeError(f"Feature mapping is incomplete: {alignment}")

    explainer = build_explainer(spec.kind, pipeline, background_matrix)
    background_used = _background_rows_used(explainer, background_matrix)
    raw_values = explainer.shap_values(sample_matrix)
    design_values = _positive_values(raw_values)
    if design_values.shape[1] != mapper.width:
        raise RuntimeError(
            f"SHAP returned {design_values.shape[1]} columns but the mapper expects {mapper.width}."
        )
    base = _positive_base(getattr(explainer, "expected_value", 0.0), len(sample))
    scale = detect_output_scale(design_values, base, scores, tolerance=tolerance)

    contributions = mapper.aggregate(design_values)
    mean_abs = np.abs(contributions).mean(axis=0)
    mean_signed = contributions.mean(axis=0)
    total = float(mean_abs.sum()) or 1.0
    order = np.argsort(mean_abs)[::-1]
    global_importance = [
        {
            "feature": FEATURES[index],
            "meanAbsShap": round(float(mean_abs[index]), 6),
            "meanShap": round(float(mean_signed[index]), 6),
            "share": round(float(mean_abs[index] / total), 6),
            "rank": rank + 1,
        }
        for rank, index in enumerate(order)
    ]

    reconstructed = base + contributions.sum(axis=1)
    runtime_output = scores[scale["scale"]]
    additivity = {
        "passed": bool(np.max(np.abs(reconstructed - runtime_output)) <= tolerance),
        "maxAbsError": round(float(np.max(np.abs(reconstructed - runtime_output))), 8),
        "tolerance": tolerance,
        "scale": scale["scale"],
    }
    prediction_consistency = {
        "passed": bool(np.allclose(reconstructed, runtime_output, atol=tolerance, rtol=0.0)),
        "maxAbsError": round(float(np.max(np.abs(reconstructed - runtime_output))), 8),
        "comparedAgainst": (
            "pipeline.predict_proba[:, 1]" if scale["scale"] == "probability" else "model margin (decision_function / Booster output_margin=True)"
        ),
    }

    stability = _stability_check(
        spec,
        pipeline,
        frame,
        mapper,
        background_pool=pool,
        seeds=stability_seeds,
        n_rows=stability_sample_n,
        background_n=background_n,
        seed=seed,
        tolerance=tolerance,
    )

    probability = scores["probability"]
    waterfall_index = int(np.argmax(probability))

    payload = {
        "schemaVersion": "1.0",
        "generatedAt": pd.Timestamp.now(tz="UTC").isoformat(),
        "dataset": {"rows": int(len(frame)), "target": TARGET, "source": background_source},
        "model": {
            "key": spec.key,
            "name": spec.name,
            "family": spec.family,
            "runId": spec.run_id,
            "modelId": spec.model_id,
            "version": spec.version,
            "explainer": EXPLAINER_METHODS[spec.kind],
            "outputScale": scale["scale"],
            "outputScaleMeaning": OUTPUT_SCALE_MEANING[scale["scale"]],
            "backgroundPerturbation": "interventional",
            "classExplained": f"class {POSITIVE_LABEL} (loan default)",
        },
        "status": "ok",
        "reason": None,
        "classDefinition": {
            "positiveLabel": POSITIVE_LABEL,
            "classes": [int(value) for value in pipeline.named_steps["model"].classes_],
            **class_evidence,
        },
        "sample": sample_meta,
        "background": {**background_meta, "rowsUsedByExplainer": background_used},
        "baseValue": round(float(base[0]), 6),
        "meanPrediction": round(float(probability.mean()), 6),
        "designMatrix": {
            "columns": mapper.width,
            "mappedFeatures": len(mapper.slices),
            "complete": alignment["complete"],
            "aggregation": "one-hot columns summed into their source feature",
        },
        "globalImportance": global_importance,
        "featureContributions": [
            {
                "rowKey": str(row_key),
                "prediction": round(float(probability[position]), 6),
                "reconstructed": round(float(reconstructed[position]), 6),
                "baseValue": round(float(base[position]), 6),
                "features": _feature_values(sample.iloc[[position]])[0],
                "contributions": {
                    FEATURES[index]: round(float(contributions[position, index]), 6)
                    for index in range(len(FEATURES))
                },
            }
            for position, row_key in enumerate(sample["row_key"])
        ],
        "waterfallRowKey": str(sample["row_key"].iloc[waterfall_index]),
        "validation": {
            "modelOutput": {
                "passed": class_evidence["directionVerified"],
                **class_evidence,
                "detail": "Class 1 must be the higher-scoring default class.",
            },
            "outputScaleDetection": {
                "passed": True,
                "detected": scale["scale"],
                "errorsVsProbability": round(scale["errors"].get("probability", float("nan")), 8),
                "errorsVsLogOdds": round(scale["errors"].get("log_odds", float("nan")), 8),
                "tolerance": tolerance,
            },
            "additivity": additivity,
            "predictionConsistency": prediction_consistency,
            "featureAlignment": {
                "passed": bool(alignment["complete"]),
                "designColumns": alignment["designColumns"],
                "mappedColumns": alignment["mappedColumns"],
                "columnNamesMatch": alignment["columnNamesMatch"],
                "features": list(FEATURES),
                "detail": (
                    "Every design column maps to exactly one source feature, all 23 are covered, "
                    "and the reconstructed column names equal ColumnTransformer.get_feature_names_out()."
                ),
            },
            "stability": stability,
            "sampleBackgroundOverlap": {
                "passed": bool(not set(sample["row_key"]) & set(background["row_key"])),
                "detail": "Explained rows are excluded from the background pool.",
            },
        },
        "artifacts": {},
        "runtimeSeconds": round(time.perf_counter() - started, 3),
    }

    context = {
        "spec": spec,
        "sample": sample,
        "contributions": contributions,
        "base": base,
        "waterfall_index": waterfall_index,
        "output_scale": scale["scale"],
        "probability": probability,
    }
    return payload, context


def _background_rows_used(explainer, fallback: np.ndarray) -> int:
    masker = getattr(explainer, "masker", None)
    data = getattr(masker, "data", getattr(explainer, "data", None))
    try:
        return int(len(data))
    except TypeError:
        return int(len(fallback))


def _stability_check(
    spec: ModelSpec,
    pipeline,
    frame: pd.DataFrame,
    mapper: FeatureMapper,
    *,
    background_pool: pd.DataFrame,
    seeds: Sequence[int],
    n_rows: int,
    background_n: int,
    seed: int,
    tolerance: float,
) -> dict[str, Any]:
    """Rank stability of global importance across independent samples.

    Recomputed with the same explainer configuration and the same background
    pool size; only the evaluated rows change.
    """
    importances: list[np.ndarray] = []
    per_seed: list[dict[str, Any]] = []
    for offset, stability_seed in enumerate(seeds):
        sample, _ = sample_rows(frame, n_rows, stability_seed)
        background, _ = sample_rows(
            background_pool, background_n, seed + 1000 + offset, exclude_keys=set(sample["row_key"])
        )
        explainer = build_explainer(spec.kind, pipeline, transform_features(pipeline, background))
        values = _positive_values(explainer.shap_values(transform_features(pipeline, sample)))
        aggregated = mapper.aggregate(values)
        base = _positive_base(getattr(explainer, "expected_value", 0.0), len(sample))
        scores = model_scores(pipeline, sample)
        scale = detect_output_scale(values, base, scores, tolerance=tolerance)
        errors = float(np.max(np.abs((base + values.sum(axis=1)) - scores[scale["scale"]])))
        importances.append(np.abs(aggregated).mean(axis=0))
        per_seed.append(
            {
                "seed": int(stability_seed),
                "rows": int(len(sample)),
                "outputScale": scale["scale"],
                "maxAbsError": round(errors, 8),
            }
        )

    correlations: list[float] = []
    for first in range(len(importances)):
        for second in range(first + 1, len(importances)):
            rho = float(spearmanr(importances[first], importances[second]).statistic)
            correlations.append(round(rho, 6))

    return {
        "passed": bool(correlations and min(correlations) >= 0.9),
        "method": "Spearman rank correlation of mean |SHAP| across independent stratified samples",
        "minRankCorrelation": min(correlations) if correlations else None,
        "pairwiseRankCorrelation": correlations,
        "samples": per_seed,
        "detail": "Rankings should stay stable even though raw magnitudes move between samples.",
    }


# --------------------------------------------------------------------------- #
# Plots
# --------------------------------------------------------------------------- #


def _display_values(frame: pd.DataFrame) -> np.ndarray:
    """Human-readable feature values for the waterfall (not the colour encoding)."""
    rendered: list[list[str]] = []
    for record in frame[list(FEATURES)].to_dict(orient="records"):
        row: list[str] = []
        for feature in FEATURES:
            value = record[feature]
            if pd.isna(value):
                row.append("missing")
            elif feature in NUMERIC_FEATURES:
                row.append(f"{float(value):,.0f}")
            else:
                row.append(str(value))
        rendered.append(row)
    return np.asarray(rendered, dtype=object)


def build_explanations(
    context: dict[str, Any]
) -> tuple[shap.Explanation, shap.Explanation, dict[str, dict[str, Any]]]:
    """Build the two ``shap.Explanation`` objects the plots need.

    * the first carries the 0..1 colour encoding used by the beeswarm,
    * the second carries human-readable values so the waterfall label reads
      ``5640 = income`` instead of a colour code.

    The encoding is returned as well, because the payload documents it.
    """
    sample: pd.DataFrame = context["sample"]
    contributions: np.ndarray = context["contributions"]
    base: np.ndarray = context["base"]

    # Beeswarm colouring needs numeric data; categorical values are encoded to
    # their sorted ordinal position and normalised to 0..1 (documented below).
    encoded = np.zeros_like(contributions, dtype=np.float64)
    encoding: dict[str, dict[str, float]] = {}
    for index, feature in enumerate(FEATURES):
        column = sample[feature]
        numeric = pd.to_numeric(column, errors="coerce")
        if feature in NUMERIC_FEATURES:
            low, high = np.nanmin(numeric.to_numpy(dtype=float)), np.nanmax(numeric.to_numpy(dtype=float))
            encoded[:, index] = 0.5 if not np.isfinite(low) or high <= low else np.clip(
                (numeric.to_numpy(dtype=float) - low) / (high - low), 0.0, 1.0
            )
            encoding[feature] = {"type": "numeric", "min": float(low), "max": float(high)}
        else:
            categories = sorted(str(value) for value in column.dropna().unique())
            positions = {name: (position + 1) / (len(categories) + 1) for position, name in enumerate(categories)}
            encoded[:, index] = [
                positions.get(str(value), 0.5) if pd.notna(value) else 0.5 for value in column
            ]
            encoding[feature] = {"type": "categorical", "categories": categories}

    explanation = shap.Explanation(
        values=contributions,
        base_values=np.full(len(sample), float(base[0])),
        data=encoded,
        feature_names=list(FEATURES),
    )

    # The waterfall is read by a person, so it shows the real applicant values
    # ("5640 = income") rather than the 0..1 colour encoding used above.
    display_explanation = shap.Explanation(
        values=contributions,
        base_values=np.full(len(sample), float(base[0])),
        data=_display_values(sample),
        feature_names=list(FEATURES),
    )
    return explanation, display_explanation, encoding


def save_plots(context: dict[str, Any], payload: dict[str, Any], output_dir: Path) -> dict[str, str]:
    """Write bar, beeswarm and waterfall PNGs; returns a name -> path mapping."""
    import matplotlib

    matplotlib.use("Agg")
    import matplotlib.pyplot as plt

    output_dir.mkdir(parents=True, exist_ok=True)
    spec: ModelSpec = context["spec"]
    explanation, display_explanation, encoding = build_explanations(context)

    paths: dict[str, str] = {}

    shap.plots.bar(explanation, max_display=15, show=False)
    figure = plt.gcf()
    figure.set_size_inches(9, 7)
    bar_path = output_dir / f"{spec.key}_global_importance.png"
    figure.savefig(bar_path, dpi=160, bbox_inches="tight")
    plt.close(figure)
    paths["globalBar"] = str(bar_path)

    shap.plots.beeswarm(explanation, max_display=15, show=False)
    figure = plt.gcf()
    figure.set_size_inches(10, 7)
    beeswarm_path = output_dir / f"{spec.key}_beeswarm.png"
    figure.savefig(beeswarm_path, dpi=160, bbox_inches="tight")
    plt.close(figure)
    paths["beeswarm"] = str(beeswarm_path)

    shap.plots.waterfall(display_explanation[context["waterfall_index"]], max_display=12, show=False)
    figure = plt.gcf()
    figure.set_size_inches(9, 7)
    waterfall_path = output_dir / f"{spec.key}_waterfall.png"
    figure.savefig(waterfall_path, dpi=160, bbox_inches="tight")
    plt.close(figure)
    paths["waterfall"] = str(waterfall_path)

    payload["beeswarmColorEncoding"] = encoding
    payload["artifacts"] = paths
    return paths


# --------------------------------------------------------------------------- #
# Export helpers
# --------------------------------------------------------------------------- #


def global_importance_frame(payloads: Sequence[dict[str, Any]]) -> pd.DataFrame:
    rows = []
    for payload in payloads:
        if payload["status"] != "ok":
            continue
        for entry in payload["globalImportance"]:
            rows.append(
                {
                    "model_key": payload["model"]["key"],
                    "model_name": payload["model"]["name"],
                    "run_id": payload["model"]["runId"],
                    "output_scale": payload["model"]["outputScale"],
                    "feature": entry["feature"],
                    "rank": entry["rank"],
                    "mean_abs_shap": entry["meanAbsShap"],
                    "mean_shap": entry["meanShap"],
                    "share": entry["share"],
                    "sample_rows": payload["sample"]["nRows"],
                    "sample_seed": payload["sample"]["seed"],
                    "generated_at": payload["generatedAt"],
                }
            )
    return pd.DataFrame(rows)


def contributions_frame(payloads: Sequence[dict[str, Any]]) -> pd.DataFrame:
    rows = []
    for payload in payloads:
        if payload["status"] != "ok":
            continue
        for record in payload["featureContributions"]:
            for feature, value in record["contributions"].items():
                rows.append(
                    {
                        "model_key": payload["model"]["key"],
                        "row_key": record["rowKey"],
                        "feature": feature,
                        "shap_value": value,
                        "feature_value": (
                            None if record["features"][feature] is None else str(record["features"][feature])
                        ),
                        "prediction": record["prediction"],
                        "base_value": record["baseValue"],
                        "output_scale": payload["model"]["outputScale"],
                    }
                )
    return pd.DataFrame(rows)


def validation_frame(payloads: Sequence[dict[str, Any]]) -> pd.DataFrame:
    rows = []
    for payload in payloads:
        for check, detail in payload["validation"].items():
            rows.append(
                {
                    "model_key": payload["model"]["key"],
                    "model_name": payload["model"]["name"],
                    "status": payload["status"],
                    "check": check,
                    "passed": bool(detail.get("passed", False)),
                    "detail": json.dumps(_jsonable(detail), sort_keys=True),
                }
            )
    return pd.DataFrame(rows)


def manifest(
    payloads: Sequence[dict[str, Any]],
    *,
    dataset: str,
    runtime: dict[str, str],
    sample_n: int,
    seed: int,
    background_n: int,
    elapsed_seconds: float,
) -> dict[str, Any]:
    return {
        "schemaVersion": "1.0",
        "generatedAt": pd.Timestamp.now(tz="UTC").isoformat(),
        "dataset": dataset,
        "libraryVersions": runtime,
        "artifactVersions": ARTIFACT_VERSIONS,
        "methodology": {
            "sample": f"stratified {sample_n} rows, seed {seed}, identical across models",
            "background": f"{background_n} rows, disjoint from the explained sample",
            "perturbation": "interventional",
            "positiveClass": POSITIVE_LABEL,
            "aggregation": "one-hot contributions summed per source feature",
            "crossModelCaveat": "Raw SHAP magnitudes are not comparable across models with different output scales; compare 'share' and ranks.",
        },
        "models": [
            {
                "key": payload["model"]["key"],
                "name": payload["model"]["name"],
                "runId": payload["model"]["runId"],
                "modelId": payload["model"]["modelId"],
                "status": payload["status"],
                "reason": payload["reason"],
                "outputScale": payload["model"]["outputScale"],
                "explainer": payload["model"]["explainer"],
                "sampleFingerprint": payload.get("sample", {}).get("fingerprint"),
                "validationPassed": all(
                    check.get("passed", False) for check in payload["validation"].values()
                ),
                "artifacts": payload.get("artifacts", {}),
                "runtimeSeconds": payload["runtimeSeconds"],
            }
            for payload in payloads
        ],
        "elapsedSeconds": round(elapsed_seconds, 2),
    }


def write_payloads(payloads: Sequence[dict[str, Any]], output_dir: Path) -> list[Path]:
    output_dir.mkdir(parents=True, exist_ok=True)
    written: list[Path] = []
    for payload in payloads:
        path = output_dir / f"shap_{payload['model']['key']}.json"
        path.write_text(json.dumps(_jsonable(payload), indent=2), encoding="utf-8")
        written.append(path)
    return written
