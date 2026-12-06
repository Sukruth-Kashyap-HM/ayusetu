"""Train & evaluate classical Machine Learning (scikit-learn) and PyTorch ANN (MLP)
models on 24-dim real medical image radiomic features from PneumoniaMNIST (Chest X-Ray)
and OrganAMNIST (Abdominal CT).

Saves:
- checkpoints/radiomics_ml.joblib + checkpoints/radiomics_ml_metrics.json
- checkpoints/radiomics_ann.pt    + checkpoints/radiomics_ann_metrics.json
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

import joblib
import numpy as np
import torch
import torch.nn as nn
from sklearn.ensemble import HistGradientBoostingClassifier, RandomForestClassifier
from sklearn.metrics import accuracy_score, f1_score, roc_auc_score
from sklearn.preprocessing import StandardScaler
from torch.utils.data import DataLoader, TensorDataset

ROOT_DIR = Path(__file__).resolve().parents[2]
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

from ml.radiomics.features import RADIOMICS_DIM, RadiomicsANN, extract_radiomics_24  # noqa: E402


def _extract_batch(imgs: np.ndarray) -> np.ndarray:
    return np.stack([extract_radiomics_24(img) for img in imgs], axis=0)


def _train_task(name: str, modality: str, dataset_name: str, npz_path: Path, max_train: int, max_test: int, labels: list[str], seed: int) -> tuple[dict, dict, dict]:
    z = np.load(npz_path)
    x_tr_raw = z["train_images"]
    y_tr_raw = z["train_labels"].reshape(-1).astype(np.int64)
    x_te_raw = z["test_images"]
    y_te_raw = z["test_labels"].reshape(-1).astype(np.int64)

    rng = np.random.default_rng(seed)
    tr_idx = rng.choice(len(y_tr_raw), size=min(max_train, len(y_tr_raw)), replace=False)
    te_idx = rng.choice(len(y_te_raw), size=min(max_test, len(y_te_raw)), replace=False) if len(y_te_raw) > max_test else np.arange(len(y_te_raw))

    print(f"Extracting {RADIOMICS_DIM}-dim radiomics for {name}: train={len(tr_idx)} test={len(te_idx)}...")
    x_tr = _extract_batch(x_tr_raw[tr_idx])
    y_tr = y_tr_raw[tr_idx]
    x_te = _extract_batch(x_te_raw[te_idx])
    y_te = y_te_raw[te_idx]

    scaler = StandardScaler()
    x_tr_s = scaler.fit_transform(x_tr).astype(np.float32)
    x_te_s = scaler.transform(x_te).astype(np.float32)

    # 1. Classical ML: RandomForest + HistGradientBoosting
    rf = RandomForestClassifier(n_estimators=180, max_depth=14, random_state=seed, n_jobs=-1)
    rf.fit(x_tr_s, y_tr)
    rf_probs = rf.predict_proba(x_te_s)

    hgb = HistGradientBoostingClassifier(max_iter=120, learning_rate=0.08, random_state=seed)
    hgb.fit(x_tr_s, y_tr)
    hgb_probs = hgb.predict_proba(x_te_s)

    ml_probs = 0.5 * rf_probs + 0.5 * hgb_probs
    ml_preds = ml_probs.argmax(axis=1)
    ml_acc = float(accuracy_score(y_te, ml_preds))
    ml_f1 = float(f1_score(y_te, ml_preds, average="macro", zero_division=0))
    ml_auc = float(roc_auc_score(y_te, ml_probs[:, 1])) if len(labels) == 2 else float(roc_auc_score(y_te, ml_probs, multi_class="ovr"))

    # 2. PyTorch ANN (3-layer MLP over radiomic features)
    torch.manual_seed(seed)
    ann = RadiomicsANN(in_features=RADIOMICS_DIM, num_classes=len(labels))
    opt = torch.optim.AdamW(ann.parameters(), lr=2e-3, weight_decay=1e-4)
    loss_fn = nn.CrossEntropyLoss()
    loader = DataLoader(TensorDataset(torch.from_numpy(x_tr_s), torch.from_numpy(y_tr)), batch_size=64, shuffle=True)

    ann.train()
    for _ in range(18):
        for bx, by in loader:
            opt.zero_grad()
            loss = loss_fn(ann(bx), by)
            loss.backward()
            opt.step()

    ann.eval()
    with torch.no_grad():
        ann_probs = torch.softmax(ann(torch.from_numpy(x_te_s)), dim=1).numpy()
    ann_preds = ann_probs.argmax(axis=1)
    ann_acc = float(accuracy_score(y_te, ann_preds))
    ann_f1 = float(f1_score(y_te, ann_preds, average="macro", zero_division=0))
    ann_auc = float(roc_auc_score(y_te, ann_probs[:, 1])) if len(labels) == 2 else float(roc_auc_score(y_te, ann_probs, multi_class="ovr"))

    print(f"  [{name}] ML Ensemble acc={ml_acc:.4f} auroc={ml_auc:.4f} | ANN MLP acc={ann_acc:.4f} auroc={ann_auc:.4f}")

    ml_bundle = {"scaler": scaler, "rf": rf, "hgb": hgb, "labels": labels}
    ann_bundle = {"state_dict": ann.state_dict(), "scaler_mean": scaler.mean_.tolist(), "scaler_scale": scaler.scale_.tolist(), "labels": labels, "num_classes": len(labels)}

    ml_metrics = {
        "task": name,
        "modality": modality,
        "dataset": dataset_name,
        "train_samples": int(len(tr_idx)),
        "test_samples": int(len(te_idx)),
        "accuracy": round(ml_acc, 4),
        "f1_macro": round(ml_f1, 4),
        "auroc": round(ml_auc, 4),
    }
    ann_metrics = {
        "task": name,
        "modality": modality,
        "dataset": dataset_name,
        "train_samples": int(len(tr_idx)),
        "test_samples": int(len(te_idx)),
        "accuracy": round(ann_acc, 4),
        "f1_macro": round(ann_f1, 4),
        "auroc": round(ann_auc, 4),
    }
    return ml_bundle, ann_bundle, {"ml": ml_metrics, "ann": ann_metrics}


def _train_cxr_combined(cxr_npz: Path, fullres_dir: Path, seed: int) -> tuple[dict, dict, dict]:
    """Train CXR Radiomics ML + ANN across combined PneumoniaMNIST + full-res Kermany CXR and evaluate on all 624 full-res test X-rays."""
    import cv2
    import pyarrow.parquet as pq

    labels = ["Normal Chest X-ray", "Opacity / Pneumonia-like Finding"]
    z = np.load(cxr_npz)
    x_mn, y_mn = z["train_images"], z["train_labels"].reshape(-1).astype(np.int64)
    rng = np.random.default_rng(seed)
    idx0 = rng.choice(np.where(y_mn == 0)[0], size=800, replace=False)
    idx1 = rng.choice(np.where(y_mn == 1)[0], size=800, replace=False)
    mn_sel = np.concatenate([idx0, idx1])

    x_tr_list = [extract_radiomics_24(x_mn[i]) for i in mn_sel]
    y_tr_list = [int(y_mn[i]) for i in mn_sel]

    fr_train = fullres_dir / "fullres_train_320.npz"
    if fr_train.exists():
        frz = np.load(fr_train)
        fr_x = frz["x"]
        fr_y = frz["y"].astype(np.int64)
        for i in range(len(fr_y)):
            gray_u8 = np.clip(fr_x[i, 0] * 255.0, 0, 255).astype(np.uint8)
            x_tr_list.append(extract_radiomics_24(gray_u8))
            y_tr_list.append(int(fr_y[i]))

    x_tr = np.stack(x_tr_list, axis=0).astype(np.float32)
    y_tr = np.array(y_tr_list, dtype=np.int64)

    test_pq = fullres_dir / "test.parquet"
    if test_pq.exists():
        tbl = pq.read_table(test_pq)
        te_feats, te_y = [], []
        for img_obj, lbl in zip(tbl["image"].to_pylist(), tbl["label"].to_pylist()):
            raw = img_obj["bytes"] if isinstance(img_obj, dict) else img_obj
            arr = cv2.imdecode(np.frombuffer(raw, np.uint8), cv2.IMREAD_GRAYSCALE)
            if arr is None:
                continue
            clahe = cv2.createCLAHE(clipLimit=2.0, tileGridSize=(8, 8)).apply(cv2.resize(arr, (224, 224), interpolation=cv2.INTER_AREA))
            te_feats.append(extract_radiomics_24(clahe))
            te_y.append(int(lbl))
        x_te = np.stack(te_feats, axis=0).astype(np.float32)
        y_te = np.array(te_y, dtype=np.int64)
        ds_name = "Kermany Full-Res Chest X-Ray Test (624) + PneumoniaMNIST Balanced Train"
    else:
        te_raw = z["test_images"]
        y_te = z["test_labels"].reshape(-1).astype(np.int64)
        x_te = _extract_batch(te_raw)
        ds_name = "MedMNIST v2 PneumoniaMNIST (CC BY 4.0)"

    scaler = StandardScaler()
    x_tr_s = scaler.fit_transform(x_tr).astype(np.float32)
    x_te_s = scaler.transform(x_te).astype(np.float32)

    rf = RandomForestClassifier(n_estimators=220, max_depth=14, class_weight="balanced", random_state=seed, n_jobs=-1)
    rf.fit(x_tr_s, y_tr)
    hgb = HistGradientBoostingClassifier(max_iter=150, learning_rate=0.07, random_state=seed)
    hgb.fit(x_tr_s, y_tr)

    ml_probs = 0.5 * rf.predict_proba(x_te_s) + 0.5 * hgb.predict_proba(x_te_s)
    ml_preds = ml_probs.argmax(axis=1)
    ml_acc = float(accuracy_score(y_te, ml_preds))
    ml_f1 = float(f1_score(y_te, ml_preds, average="macro", zero_division=0))
    ml_auc = float(roc_auc_score(y_te, ml_probs[:, 1]))

    torch.manual_seed(seed)
    ann = RadiomicsANN(in_features=RADIOMICS_DIM, num_classes=2)
    opt = torch.optim.AdamW(ann.parameters(), lr=2e-3, weight_decay=2e-4)
    loss_fn = nn.CrossEntropyLoss()
    loader = DataLoader(TensorDataset(torch.from_numpy(x_tr_s), torch.from_numpy(y_tr)), batch_size=64, shuffle=True)
    ann.train()
    for _ in range(22):
        for bx, by in loader:
            opt.zero_grad()
            loss = loss_fn(ann(bx), by)
            loss.backward()
            opt.step()
    ann.eval()
    with torch.no_grad():
        ann_probs = torch.softmax(ann(torch.from_numpy(x_te_s)), dim=1).numpy()
    ann_preds = ann_probs.argmax(axis=1)
    ann_acc = float(accuracy_score(y_te, ann_preds))
    ann_f1 = float(f1_score(y_te, ann_preds, average="macro", zero_division=0))
    ann_auc = float(roc_auc_score(y_te, ann_probs[:, 1]))

    print(f"  [CXR Full-Res + MedMNIST] ML acc={ml_acc:.4f} auroc={ml_auc:.4f} | ANN acc={ann_acc:.4f} auroc={ann_auc:.4f}")
    ml_bundle = {"scaler": scaler, "rf": rf, "hgb": hgb, "labels": labels}
    ann_bundle = {"state_dict": ann.state_dict(), "scaler_mean": scaler.mean_.tolist(), "scaler_scale": scaler.scale_.tolist(), "labels": labels, "num_classes": 2}
    return (
        ml_bundle,
        ann_bundle,
        {
            "ml": {"task": "Chest X-Ray Radiomics (Normal vs Opacity)", "modality": "cxr", "dataset": ds_name, "train_samples": int(len(y_tr)), "test_samples": int(len(y_te)), "accuracy": round(ml_acc, 4), "f1_macro": round(ml_f1, 4), "auroc": round(ml_auc, 4)},
            "ann": {"task": "Chest X-Ray Radiomics (Normal vs Opacity)", "modality": "cxr", "dataset": ds_name, "train_samples": int(len(y_tr)), "test_samples": int(len(y_te)), "accuracy": round(ann_acc, 4), "f1_macro": round(ann_f1, 4), "auroc": round(ann_auc, 4)},
        },
    )


def main() -> None:
    ckpt_dir = ROOT_DIR / "checkpoints"
    ckpt_dir.mkdir(parents=True, exist_ok=True)

    cxr_npz = ROOT_DIR / "data" / "pneumoniamnist" / "pneumoniamnist.npz"
    ct_npz = ROOT_DIR / "data" / "organamnist" / "organamnist.npz"
    fullres_dir = ROOT_DIR / "data" / "cxr_fullres"
    if not cxr_npz.exists() or not ct_npz.exists():
        raise FileNotFoundError("Run ml/cxr/train_pneumoniamnist.py and ml/multimodal/train_ct_mri_skin.py first so datasets exist in data/.")

    cxr_ml, cxr_ann, cxr_m = _train_cxr_combined(cxr_npz, fullres_dir, seed=2026)
    ct_ml, ct_ann, ct_m = _train_task(
        name="Abdominal CT Organ Radiomics (11 Organs)",
        modality="ct",
        dataset_name="MedMNIST v2 OrganAMNIST (CC BY 4.0)",
        npz_path=ct_npz,
        max_train=4000,
        max_test=1500,
        labels=["Bladder", "Femur (Left)", "Femur (Right)", "Heart", "Kidney (Left)", "Kidney (Right)", "Liver", "Lung (Left)", "Lung (Right)", "Pancreas", "Spleen"],
        seed=2027,
    )

    joblib.dump({"cxr": cxr_ml, "ct": ct_ml}, ckpt_dir / "radiomics_ml.joblib", compress=3)
    torch.save({"cxr": cxr_ann, "ct": ct_ann}, ckpt_dir / "radiomics_ann.pt")

    ml_report = {
        "model_id": "ayusethu-radiomics-ml",
        "paradigm": "ML",
        "architecture": "RandomForest + HistGradientBoosting (24-dim OpenCV/NumPy radiomics)",
        "checkpoint": "checkpoints/radiomics_ml.joblib",
        "tasks": [cxr_m["ml"], ct_m["ml"]],
    }
    ann_report = {
        "model_id": "ayusethu-radiomics-ann",
        "paradigm": "ANN",
        "architecture": "PyTorch 3-layer RadiomicsANN MLP (24 -> 64 -> 32 -> C)",
        "checkpoint": "checkpoints/radiomics_ann.pt",
        "tasks": [cxr_m["ann"], ct_m["ann"]],
    }
    (ckpt_dir / "radiomics_ml_metrics.json").write_text(json.dumps(ml_report, indent=2), encoding="utf-8")
    (ckpt_dir / "radiomics_ann_metrics.json").write_text(json.dumps(ann_report, indent=2), encoding="utf-8")
    print("Saved radiomics ML & ANN checkpoints and metrics JSONs cleanly.")


if __name__ == "__main__":
    main()
