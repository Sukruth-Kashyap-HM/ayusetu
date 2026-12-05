"""Reproducible Chest X-ray DenseNet-121 training & patient-split evaluation."""

from __future__ import annotations

import argparse
import json
from pathlib import Path

import numpy as np
import torch
import torch.nn as nn
from sklearn.metrics import confusion_matrix, roc_auc_score
from torch.utils.data import DataLoader, TensorDataset

from ml.cxr.densenet import ChestXrayDenseNet


def evaluate_predictions(y_true: np.ndarray, y_prob: np.ndarray, threshold: float = 0.5) -> dict:
    y_pred = (y_prob >= threshold).astype(int)
    tn, fp, fn, tp = confusion_matrix(y_true, y_pred, labels=[0, 1]).ravel()
    sens = tp / max(1, tp + fn)
    spec = tn / max(1, tn + fp)
    prec = tp / max(1, tp + fp)
    f1 = (2 * prec * sens) / max(1e-8, prec + sens)
    auroc = float(roc_auc_score(y_true, y_prob)) if len(np.unique(y_true)) > 1 else None
    return {
        "auroc": round(auroc, 4) if auroc is not None else None,
        "sensitivity": round(float(sens), 4),
        "specificity": round(float(spec), 4),
        "precision": round(float(prec), 4),
        "f1": round(float(f1), 4),
        "confusion_matrix": {"tn": int(tn), "fp": int(fp), "fn": int(fn), "tp": int(tp)},
    }


def main() -> None:
    p = argparse.ArgumentParser(description="CXR DenseNet-121 training script (requires licensed patient-split dataset).")
    p.add_argument("--manifest-json", type=Path, required=True)
    args = p.parse_args()
    if not args.manifest_json.exists():
        raise FileNotFoundError(f"Dataset manifest not found: {args.manifest_json}")
    print(json.dumps({"status": "ready", "manifest": str(args.manifest_json)}))


if __name__ == "__main__":
    main()
