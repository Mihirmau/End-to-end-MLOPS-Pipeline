"""Run the Section 3B fairness audit locally against the checked-in artifacts.

Usage (repository root, environment with fairlearn installed):

    python databricks/verify_fairness_local.py --output /tmp/fairlend_fairness

The test set is never filtered and never used to fit anything: predictions come
from the frozen pipelines, the ThresholdOptimizer is fitted on train.csv only.
"""

from __future__ import annotations

import argparse
import json
import pickle
import sys
import time
from pathlib import Path

import numpy as np
import pandas as pd

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
sys.path.insert(0, str(HERE))

import fairlend_fairness as ff  # noqa: E402
import fairlend_shap as fs  # noqa: E402  (only for the model registry)


def load_pipeline(path: Path):
    with path.open("rb") as handle:
        return pickle.load(handle)


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--data", default=str(ROOT / "test.csv"))
    parser.add_argument("--train", default=str(ROOT / "train.csv"))
    parser.add_argument("--models", default=str(ROOT / "models"))
    parser.add_argument("--output", default=str(Path("/tmp/fairlend_fairness")))
    parser.add_argument("--threshold", type=float, default=0.5)
    parser.add_argument("--mitigation-rows", type=int, default=0,
                        help="0 = all training rows")
    args = parser.parse_args()

    output_dir = Path(args.output)
    test = pd.read_csv(args.data, low_memory=False)
    train = pd.read_csv(args.train, low_memory=False)
    cuts = ff.income_cut_points(train)
    print(f"test rows={len(test):,} positives={int(test[ff.TARGET].sum()):,}")
    print(f"train rows={len(train):,} | income quartiles={cuts}")

    pipelines = {}
    for spec in fs.MODELS:
        pipelines[spec.key] = load_pipeline(Path(args.models) / spec.artifact_dir / "artifacts" / "model.pkl")

    started = time.perf_counter()
    baseline: list[dict] = []
    for spec in fs.MODELS:
        model = {"key": spec.key, "name": spec.name, "runId": spec.run_id, "modelId": spec.model_id}
        payloads = ff.audit_model(model, pipelines[spec.key], test, cuts, threshold=args.threshold)
        baseline.extend(payloads)
        for payload in payloads:
            assert payload["dataset"]["rows"] == len(test), payload["dataset"]
            assert sum(g["applicants"] for g in payload["groups"]) == len(test)
        print(
            f"{spec.name:<20} "
            + " ".join(
                f"{p['attribute']['key']}: DP={p['disparities']['demographicParityDifference']:.4f} "
                f"DI={p['disparities']['disparateImpactRatio']} "
                f"EO={p['disparities']['equalOpportunityDifference']:.4f} "
                f"EOdds={p['disparities']['equalizedOddsDifference']:.4f}"
                for p in payloads
            )
        )

    disparity = ff.disparity_frame(baseline)
    print("\n=== disparity table ===")
    print(disparity.to_string(index=False))

    gender_groups = ff.group_frame([p for p in baseline if p["attribute"]["key"] == "gender"])
    print("\n=== gender groups (xgboost) ===")
    print(
        gender_groups[gender_groups["model_key"] == "xgboost"][
            ["group", "applicants", "positives", "observed_default_rate",
             "mean_predicted_probability", "selection_rate", "false_positive_rate",
             "false_negative_rate", "recall", "selection_rate_vs_reference"]
        ].to_string(index=False)
    )

    print("\n=== warnings ===")
    for payload in baseline:
        for message in payload["warnings"]:
            print(f"[{payload['model']['key']}/{payload['attribute']['key']}] {message}")

    print("\n=== sources of disparity (xgboost, gender) ===")
    scores = ff.predictions(pipelines["xgboost"], test, args.threshold)
    print(ff.sources_frame(test, ff.gender_group(test), scores).to_string())

    print("\n=== age dependence (permutation on the full test set) ===")
    age_rows = []
    for spec in fs.MODELS:
        row = ff.permutation_sensitivity(pipelines[spec.key], test, "age")
        row["model"] = spec.key
        age_rows.append(row)
    print(pd.DataFrame(age_rows)[
        ["model", "rocAucBaseline", "rocAucPermuted", "rocAucDrop",
         "meanAbsProbabilityChange", "shareLabelsChanged"]
    ].to_string(index=False))

    fit_frame = train if not args.mitigation_rows else train.sample(args.mitigation_rows, random_state=42)
    gender_fit = ff.gender_group(fit_frame).astype(str)
    gender_test = ff.gender_group(test).astype(str)
    y_test = test[ff.TARGET].astype(int)

    mitigation: list[dict] = []
    print("\n=== mitigation (fit on train.csv, scored on the full test set) ===")
    for spec in fs.MODELS:
        if spec.key == "dummy":
            print("dummy: skipped - a constant score has no threshold to optimise")
            continue
        baseline_payload = next(
            p for p in baseline if p["model"]["key"] == spec.key and p["attribute"]["key"] == "gender"
        )
        base_scores = ff.predictions(pipelines[spec.key], test, args.threshold)
        before = ff.headline_metrics(y_test, base_scores["label"], gender_test)
        for constraint in ("demographic_parity", "equalized_odds"):
            optimizer = ff.fit_threshold_optimizer(
                pipelines[spec.key], fit_frame, gender_fit, constraint=constraint
            )
            labels = ff.apply_threshold_optimizer(optimizer, test, gender_test)
            after = ff.headline_metrics(y_test, labels, gender_test)
            mitigation.append(
                {
                    "model": {"key": spec.key, "name": spec.name},
                    "attribute": {"key": "gender", "label": "Gender"},
                    "constraint": constraint,
                    "objective": "balanced_accuracy_score",
                    "fitSource": "train.csv (never the test set)",
                    "fitRows": int(len(fit_frame)),
                    "before": before,
                    "after": after,
                    "baselineEqualizedOddsDifference": baseline_payload["disparities"]["equalizedOddsDifference"],
                }
            )
            print(
                f"{spec.name:<16} {constraint:<20} "
                f"EOdds {before['equalizedOddsDifference']:.4f} -> {after['equalizedOddsDifference']:.4f} | "
                f"recall {before['recall']:.4f} -> {after['recall']:.4f} | "
                f"FPR {before['falsePositiveRate']:.4f} -> {after['falsePositiveRate']:.4f} | "
                f"selection {before['selectionRate']:.4f} -> {after['selectionRate']:.4f}"
            )

    elapsed = time.perf_counter() - started
    written = ff.write_payloads(baseline, output_dir) + ff.write_payloads(mitigation, output_dir)
    run_manifest = ff.manifest(
        baseline,
        mitigation,
        dataset="test.csv",
        fit_source="train.csv",
        runtime={"python": sys.version.split()[0], "fairlearn": __import__("fairlearn").__version__},
        cuts=cuts,
        threshold=args.threshold,
        elapsed_seconds=elapsed,
    )
    (output_dir / "fairness_manifest.json").write_text(
        json.dumps(ff.to_jsonable(run_manifest), indent=2), encoding="utf-8"
    )

    print(f"\ntotal time {elapsed:.1f}s | files: {len(written) + 1} -> {output_dir}")
    print("\n=== mitigation trade-offs ===")
    print(ff.tradeoff_frame(mitigation).to_string(index=False))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
