"""Run the Databricks SHAP core locally against the checked-in artifacts.

Usage (from the repository root, in an environment with shap installed):

    python databricks/verify_shap_local.py --output /tmp/fairlend_shap_local

This exercises exactly the same code the notebook runs, using `test.csv` for
the explained rows and `train.csv` for the background pool.
"""

from __future__ import annotations

import argparse
import json
import pickle
import sys
import tempfile
import time
from pathlib import Path

import pandas as pd

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
sys.path.insert(0, str(HERE))

import fairlend_shap as fs  # noqa: E402


def load_pipeline(path: Path):
    with path.open("rb") as handle:
        return pickle.load(handle)


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--data", default=str(ROOT / "test.csv"))
    parser.add_argument("--train", default=str(ROOT / "train.csv"))
    parser.add_argument("--models", default=str(ROOT / "models"))
    parser.add_argument("--output", default=str(Path(tempfile.gettempdir()) / "fairlend_shap_local"))
    parser.add_argument("--sample", type=int, default=200)
    parser.add_argument("--background", type=int, default=200)
    parser.add_argument("--seed", type=int, default=42)
    args = parser.parse_args()

    output_dir = Path(args.output)
    models_dir = Path(args.models)

    frame = fs.add_row_keys(pd.read_csv(args.data, low_memory=False))
    train = fs.add_row_keys(pd.read_csv(args.train, low_memory=False)) if Path(args.train).exists() else None
    print(f"test rows={len(frame):,} positives={int(frame[fs.TARGET].sum()):,}")
    print(f"background pool={'train' if train is not None else 'test'} rows={0 if train is None else len(train):,}")

    results = {}
    started = time.perf_counter()
    for spec in fs.MODELS:
        pipeline = load_pipeline(models_dir / spec.artifact_dir / "artifacts" / "model.pkl")
        payload, context = fs.explain_model(
            spec,
            pipeline,
            frame,
            sample_n=args.sample,
            seed=args.seed,
            background_n=args.background,
            background_frame=train,
            background_source="train.csv" if train is not None else "test.csv (disjoint hold-out)",
        )
        if context:
            fs.save_plots(context, payload, output_dir)
        results[spec.key] = payload

    elapsed = time.perf_counter() - started
    written = fs.write_payloads(list(results.values()), output_dir)
    run_manifest = fs.manifest(
        list(results.values()),
        dataset="test.csv",
        runtime={"python": sys.version.split()[0]},
        sample_n=args.sample,
        seed=args.seed,
        background_n=args.background,
        elapsed_seconds=elapsed,
    )
    (output_dir / "shap_manifest.json").write_text(json.dumps(fs._jsonable(run_manifest), indent=2), encoding="utf-8")

    failures = 0
    for key, payload in results.items():
        checks = payload["validation"]
        passed = all(check.get("passed", False) for check in checks.values())
        failures += 0 if passed else 1
        print(f"\n=== {payload['model']['name']} — status={payload['status']} valid={passed} ===")
        if payload["status"] != "ok":
            print(payload["reason"])
            continue
        print(f"output scale      : {payload['model']['outputScale']}")
        print(f"explainer         : {payload['model']['explainer']}")
        print(f"base value        : {payload['baseValue']}")
        print(f"design columns    : {payload['designMatrix']['columns']} -> {len(fs.FEATURES)} features")
        print(f"additivity error  : {checks['additivity']['maxAbsError']}")
        print(f"scale detection   : {checks['outputScaleDetection']['detected']} "
              f"(prob err {checks['outputScaleDetection']['errorsVsProbability']}, "
              f"logit err {checks['outputScaleDetection']['errorsVsLogOdds']})")
        print(f"stability min rho : {checks['stability']['minRankCorrelation']}")
        print("top features      :")
        for entry in payload["globalImportance"][:6]:
            print(f"  {entry['rank']}. {entry['feature']:<26} mean|SHAP|={entry['meanAbsShap']:<12} share={entry['share']}")

    print(f"\nTotal time: {elapsed:.1f}s")
    print("Artifacts:", ", ".join(path.name for path in written))
    if failures:
        print(f"\nFAILED: {failures} model(s) did not pass validation")
        return 1
    print("\nAll models passed SHAP validation.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
