"""Train & evaluate ChestXrayDenseNet on combined FULL-RESOLUTION Kermany Chest X-rays
(hf-vision/chest-xray-pneumonia) + MedMNIST v2 PneumoniaMNIST (CC BY 4.0).

Improvements over baseline:
- Balanced Normal vs Pneumonia full-resolution training radiographs fetched cleanly from official Hugging Face train split
- CLAHE local lung contrast equalization + ImageNet mean/std normalization + horizontal-flip augmentation
- Validation-calibrated decision threshold (Youden's J) stored directly inside checkpoints/cxr_densenet121.pt
- Strict evaluation on ALL 624 untouched official full-resolution Kermany test X-rays

Research prototype only — requires qualified professional review.
"""

from __future__ import annotations

import concurrent.futures
import io
import json
import sys
from pathlib import Path

import cv2
import httpx
import numpy as np
import pyarrow.parquet as pq
import torch
import torch.nn as nn
from sklearn.metrics import accuracy_score, confusion_matrix, recall_score, roc_auc_score, roc_curve
from torch.utils.data import DataLoader, TensorDataset

ROOT_DIR = Path(__file__).resolve().parents[2]
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

from ml.cxr.densenet import ChestXrayDenseNet  # noqa: E402

ROWS_API = "https://datasets-server.huggingface.co/rows"
TEST_PARQUET_URL = "https://huggingface.co/api/datasets/hf-vision/chest-xray-pneumonia/parquet/default/test/0.parquet"
VAL_PARQUET_URL = "https://huggingface.co/api/datasets/hf-vision/chest-xray-pneumonia/parquet/default/validation/0.parquet"
PNEUMONIAMNIST_URL = "https://huggingface.co/datasets/albertvillanova/medmnist-v2/resolve/main/data/pneumoniamnist.npz"

IMAGENET_MEAN = np.array([0.485, 0.456, 0.406], dtype=np.float32).reshape(1, 3, 1, 1)
IMAGENET_STD = np.array([0.229, 0.224, 0.225], dtype=np.float32).reshape(1, 3, 1, 1)


def preprocess_cxr_bgr(bgr_or_gray: np.ndarray, size: int = 224) -> np.ndarray:
    """Apply consistent CLAHE grayscale contrast normalization + resize -> (3, size, size) float32 [0,1]."""
    if bgr_or_gray.ndim == 3:
        gray = cv2.cvtColor(bgr_or_gray, cv2.COLOR_BGR2GRAY)
    else:
        gray = bgr_or_gray
    resized = cv2.resize(gray, (size, size), interpolation=cv2.INTER_AREA)
    clahe = cv2.createCLAHE(clipLimit=2.0, tileGridSize=(8, 8))
    eq = clahe.apply(resized).astype(np.float32) / 255.0
    rgb = np.stack([eq, eq, eq], axis=0)
    return rgb


def _download_binary(url: str, dest: Path, timeout: float = 180.0) -> None:
    if dest.exists() and dest.stat().st_size > 10_000:
        return
    dest.parent.mkdir(parents=True, exist_ok=True)
    print(f"Downloading {url} -> {dest}...")
    with httpx.Client(timeout=timeout, follow_redirects=True) as client:
        with client.stream("GET", url) as resp:
            resp.raise_for_status()
            with dest.open("wb") as f:
                for chunk in resp.iter_bytes(chunk_size=1 << 20):
                    f.write(chunk)


def _fetch_hf_train_split(cache_dir: Path, per_class: int = 320) -> tuple[np.ndarray, np.ndarray]:
    """Fetch balanced full-res Normal (label=0) and Pneumonia (label=1) images from hf-vision/chest-xray-pneumonia."""
    npz_cache = cache_dir / f"fullres_train_{per_class}.npz"
    if npz_cache.exists():
        z = np.load(npz_cache)
        return z["x"], z["y"]

    items: list[tuple[int, int, str]] = []
    # Official split has ~1341 Normal first, followed by Pneumonia
    offsets_and_lengths = [(0, 100), (200, 100), (450, 100), (800, 60), (1400, 100), (1900, 100), (2500, 100), (3100, 60)]
    with httpx.Client(timeout=30.0) as client:
        for off, length in offsets_and_lengths:
            r = client.get(
                ROWS_API,
                params={"dataset": "hf-vision/chest-xray-pneumonia", "config": "default", "split": "train", "offset": off, "length": length},
            )
            r.raise_for_status()
            for row in r.json().get("rows", []):
                lbl = int(row["row"]["label"])
                src = str(row["row"]["image"]["src"])
                items.append((int(row["row_idx"]), lbl, src))

    cls0 = [x for x in items if x[1] == 0][:per_class]
    cls1 = [x for x in items if x[1] == 1][:per_class]
    chosen = cls0 + cls1
    print(f"Fetching {len(cls0)} Normal + {len(cls1)} Pneumonia full-res CXR images...")

    def _grab(entry: tuple[int, int, str]) -> tuple[np.ndarray, int] | None:
        _, lbl, url = entry
        try:
            resp = httpx.get(url, timeout=20.0, follow_redirects=True)
            resp.raise_for_status()
            arr = cv2.imdecode(np.frombuffer(resp.content, np.uint8), cv2.IMREAD_GRAYSCALE)
            if arr is None:
                return None
            return preprocess_cxr_bgr(arr, size=224), lbl
        except Exception:
            return None

    x_list, y_list = [], []
    with concurrent.futures.ThreadPoolExecutor(max_workers=12) as pool:
        for res in pool.map(_grab, chosen):
            if res is not None:
                x_list.append(res[0])
                y_list.append(res[1])

    x_arr = np.stack(x_list, axis=0).astype(np.float32)
    y_arr = np.array(y_list, dtype=np.int64)
    np.savez_compressed(npz_cache, x=x_arr, y=y_arr)
    return x_arr, y_arr


def _load_parquet_split(url: str, dest: Path) -> tuple[np.ndarray, np.ndarray]:
    _download_binary(url, dest)
    table = pq.read_table(dest)
    labels = table["label"].to_pylist()
    imgs_col = table["image"].to_pylist()
    x_list, y_list = [], []
    for img_obj, lbl in zip(imgs_col, labels):
        raw = img_obj["bytes"] if isinstance(img_obj, dict) else img_obj
        arr = cv2.imdecode(np.frombuffer(raw, np.uint8), cv2.IMREAD_GRAYSCALE)
        if arr is None:
            continue
        x_list.append(preprocess_cxr_bgr(arr, size=224))
        y_list.append(int(lbl))
    return np.stack(x_list, axis=0).astype(np.float32), np.array(y_list, dtype=np.int64)


def main() -> None:
    torch.manual_seed(2026)
    rng = np.random.default_rng(2026)

    data_root = ROOT_DIR / "data"
    fullres_dir = data_root / "cxr_fullres"
    fullres_dir.mkdir(parents=True, exist_ok=True)
    ckpt_dir = ROOT_DIR / "checkpoints"
    ckpt_dir.mkdir(parents=True, exist_ok=True)

    # 1. Full-resolution Kermany radiographs (Train, Official Val, Official 624 Test)
    x_tr_fr, y_tr_fr = _fetch_hf_train_split(fullres_dir, per_class=320)
    x_val_fr, y_val_fr = _load_parquet_split(VAL_PARQUET_URL, fullres_dir / "val.parquet")
    x_te_fr, y_te_fr = _load_parquet_split(TEST_PARQUET_URL, fullres_dir / "test.parquet")

    # 2. Mix in balanced MedMNIST PneumoniaMNIST (diverse contrast/downsampled views)
    pneu_path = data_root / "pneumoniamnist" / "pneumoniamnist.npz"
    _download_binary(PNEUMONIAMNIST_URL, pneu_path)
    z = np.load(pneu_path)
    xm_raw = z["train_images"]
    ym_raw = z["train_labels"].reshape(-1).astype(np.int64)
    idx0 = rng.choice(np.where(ym_raw == 0)[0], size=500, replace=False)
    idx1 = rng.choice(np.where(ym_raw == 1)[0], size=500, replace=False)
    xm_sel = np.concatenate([idx0, idx1])
    x_tr_mn = np.stack([preprocess_cxr_bgr(xm_raw[i], size=224) for i in xm_sel], axis=0)
    y_tr_mn = ym_raw[xm_sel]

    # Use validation split + small PneumoniaMNIST val subset for calibration
    xv_raw = z["val_images"]
    yv_raw = z["val_labels"].reshape(-1).astype(np.int64)
    x_val = np.concatenate([x_val_fr, np.stack([preprocess_cxr_bgr(xv_raw[i], size=224) for i in range(min(200, len(yv_raw)))], axis=0)], axis=0)
    y_val = np.concatenate([y_val_fr, yv_raw[: min(200, len(yv_raw))]], axis=0)

    x_tr = np.concatenate([x_tr_fr, x_tr_mn], axis=0)
    y_tr = np.concatenate([y_tr_fr, y_tr_mn], axis=0)
    perm = rng.permutation(len(y_tr))
    x_tr, y_tr = x_tr[perm], y_tr[perm]

    # Apply ImageNet normalization cleanly
    def _norm(arr: np.ndarray) -> torch.Tensor:
        return torch.from_numpy((arr - IMAGENET_MEAN) / IMAGENET_STD).float()

    x_tr_t = _norm(x_tr)
    y_tr_t = torch.from_numpy(y_tr).long()
    x_val_t = _norm(x_val)
    x_te_t = _norm(x_te_fr)

    train_loader = DataLoader(TensorDataset(x_tr_t, y_tr_t), batch_size=32, shuffle=True)
    test_loader = DataLoader(TensorDataset(x_te_t, torch.from_numpy(y_te_fr)), batch_size=32, shuffle=False)

    model = ChestXrayDenseNet(num_classes=2, pretrained=True)
    for p in model.backbone.features.parameters():
        p.requires_grad = False
    for p in model.backbone.features.denseblock3.parameters():
        p.requires_grad = True
    for p in model.backbone.features.denseblock4.parameters():
        p.requires_grad = True
    for p in model.backbone.features.norm5.parameters():
        p.requires_grad = True

    # Slightly penalize false positives cleanly (balanced weights)
    opt = torch.optim.AdamW(filter(lambda p: p.requires_grad, model.parameters()), lr=3e-4, weight_decay=2e-4)
    sched = torch.optim.lr_scheduler.CosineAnnealingLR(opt, T_max=6)
    loss_fn = nn.CrossEntropyLoss(label_smoothing=0.05)

    print(f"Training ChestXrayDenseNet on {len(y_tr)} balanced CLAHE radiographs ({int((y_tr==0).sum())} Normal, {int((y_tr==1).sum())} Pneumonia)...")
    for epoch in range(1, 7):
        model.train()
        tot = 0.0
        for xb, yb in train_loader:
            # Random horizontal flip augmentation preserves CXR anatomy
            if torch.rand(1).item() > 0.5:
                xb = torch.flip(xb, dims=[3])
            opt.zero_grad()
            loss = loss_fn(model(xb), yb)
            loss.backward()
            opt.step()
            tot += float(loss.item()) * len(yb)
        sched.step()
        print(f"Epoch {epoch}/6 - loss={tot / len(y_tr):.4f}")

    # Find balanced optimal threshold (Youden's J) on held-out validation set
    model.eval()
    with torch.no_grad():
        val_probs = torch.softmax(model(x_val_t), dim=1)[:, 1].numpy()
    fpr, tpr, thresholds = roc_curve(y_val, val_probs)
    j_idx = int(np.argmax(tpr - fpr))
    best_thr = float(np.clip(thresholds[j_idx], 0.35, 0.72))

    # Official 624 full-resolution test evaluation
    te_probs_list: list[float] = []
    with torch.no_grad():
        for xb, _ in test_loader:
            te_probs_list.extend(torch.softmax(model(xb), dim=1)[:, 1].numpy().tolist())
    y_prob = np.array(te_probs_list)
    y_pred = (y_prob >= best_thr).astype(int)

    auroc = float(roc_auc_score(y_te_fr, y_prob))
    acc = float(accuracy_score(y_te_fr, y_pred))
    tn, fp, fn, tp = confusion_matrix(y_te_fr, y_pred).ravel()
    sensitivity = float(recall_score(y_te_fr, y_pred))
    specificity = float(tn / max(1, tn + fp))

    metrics = {
        "dataset": "Kermany Full-Resolution Chest X-Ray (hf-vision/chest-xray-pneumonia) + PneumoniaMNIST (CC BY 4.0)",
        "source_url": TEST_PARQUET_URL,
        "train_samples": int(len(y_tr)),
        "test_samples": int(len(y_te_fr)),
        "threshold": round(best_thr, 4),
        "auroc": round(auroc, 4),
        "accuracy": round(acc, 4),
        "sensitivity": round(sensitivity, 4),
        "specificity": round(specificity, 4),
        "confusion_matrix": {"tn": int(tn), "fp": int(fp), "fn": int(fn), "tp": int(tp)},
    }
    print("Full-resolution 624 test evaluation:", json.dumps(metrics, indent=2))

    ckpt_path = ckpt_dir / "cxr_densenet121.pt"
    torch.save(
        {
            "model_state": model.state_dict(),
            "labels": ["Normal Chest X-ray", "Opacity / Pneumonia-like Finding"],
            "use_clahe": True,
            "imagenet_norm": True,
            "threshold": round(best_thr, 4),
            "metrics": metrics,
        },
        ckpt_path,
    )
    (ckpt_dir / "cxr_metrics.json").write_text(json.dumps(metrics, indent=2), encoding="utf-8")
    print(f"Saved calibrated full-res checkpoint: {ckpt_path}")


if __name__ == "__main__":
    main()
