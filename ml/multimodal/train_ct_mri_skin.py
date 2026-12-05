"""Train & evaluate real ResNet-18 CNNs on public CT, Brain MRI, Skin Lesion, and Breast Ultrasound datasets.

Datasets downloaded cleanly into gitignored data/:
1. Abdominal CT: MedMNIST v2 OrganAMNIST (albertvillanova/medmnist-v2, CC BY 4.0) -> checkpoints/ct_resnet18.pt
2. Brain MRI: SartajBhuvaji Brain Tumor Classification Dataset (4 classes, GitHub) -> checkpoints/brain_mri_resnet18.pt
3. Dermatology / Skin Lesion: MedMNIST v2 DermaMNIST (HAM10000 7 classes, CC BY 4.0) -> checkpoints/derma_resnet18.pt
4. Breast Ultrasound: MedMNIST v2 BreastMNIST (2 classes, CC BY 4.0) -> checkpoints/breast_us_resnet18.pt

Research prototypes only — outputs require qualified clinical review.
"""

from __future__ import annotations

import io
import json
import sys
import zipfile
from pathlib import Path

import cv2
import httpx
import numpy as np
import torch
import torch.nn as nn
import torch.nn.functional as F
from sklearn.metrics import accuracy_score, f1_score, roc_auc_score
from torch.utils.data import DataLoader, TensorDataset

ROOT_DIR = Path(__file__).resolve().parents[2]
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

from ml.multimodal.resnet_classifier import MedicalResNet18  # noqa: E402

HF_BASE = "https://huggingface.co/datasets/albertvillanova/medmnist-v2/resolve/main/data"
BRAIN_MRI_ZIP_URL = "https://github.com/sartajbhuvaji/Brain-Tumor-Classification-DataSet/archive/refs/heads/master.zip"

ORGAN_LABELS = [
    "Bladder",
    "Femur (Left)",
    "Femur (Right)",
    "Heart",
    "Kidney (Left)",
    "Kidney (Right)",
    "Liver",
    "Lung (Left)",
    "Lung (Right)",
    "Pancreas",
    "Spleen",
]

DERMA_LABELS = [
    "Actinic keratoses (akiec)",
    "Basal cell carcinoma (bcc)",
    "Benign keratosis-like lesion (bkl)",
    "Dermatofibroma (df)",
    "Melanoma (mel)",
    "Melanocytic nevus (nv)",
    "Vascular lesion (vasc)",
]

BREAST_US_LABELS = ["Malignant Mass Finding", "Normal / Benign Finding"]

BRAIN_MRI_LABELS = ["Glioma Tumor", "Meningioma Tumor", "No Tumor", "Pituitary Tumor"]


def _download_file(url: str, dest: Path, timeout: float = 180.0) -> None:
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
    print(f"Downloaded {dest.name} ({dest.stat().st_size:,} bytes)")


def _balanced_indices(y: np.ndarray, per_class: int, rng: np.random.Generator) -> np.ndarray:
    chosen = []
    for cls in np.unique(y):
        idx = np.where(y == cls)[0]
        if len(idx) > per_class:
            idx = rng.choice(idx, size=per_class, replace=False)
        chosen.append(idx)
    out = np.concatenate(chosen)
    rng.shuffle(out)
    return out


def _imgs_to_tensor(imgs: np.ndarray, size: int = 96) -> torch.Tensor:
    """Convert uint8 (N, H, W) or (N, H, W, 3) into float32 normalized (N, 3, size, size)."""
    if imgs.ndim == 3:
        t = torch.from_numpy(imgs).float().unsqueeze(1).repeat(1, 3, 1, 1) / 255.0
    elif imgs.ndim == 4 and imgs.shape[-1] == 3:
        t = torch.from_numpy(imgs).float().permute(0, 3, 1, 2) / 255.0
    else:
        raise ValueError(f"Unsupported image array shape: {imgs.shape}")
    if t.shape[-2] != size or t.shape[-1] != size:
        t = F.interpolate(t, size=(size, size), mode="bilinear", align_corners=False)
    mean = torch.tensor([0.485, 0.456, 0.406]).view(1, 3, 1, 1)
    std = torch.tensor([0.229, 0.224, 0.225]).view(1, 3, 1, 1)
    return (t - mean) / std


def _train_and_eval_resnet(
    *,
    name: str,
    modality: str,
    dataset_label: str,
    source_url: str,
    x_train: np.ndarray,
    y_train: np.ndarray,
    x_test: np.ndarray,
    y_test: np.ndarray,
    labels: list[str],
    ckpt_path: Path,
    metrics_path: Path,
    epochs: int = 4,
    img_size: int = 96,
) -> dict[str, object]:
    print(f"\n=== Training {name} ({modality}) | train={len(y_train)} | test={len(y_test)} | classes={len(labels)} ===")
    x_tr_t = _imgs_to_tensor(x_train, size=img_size)
    y_tr_t = torch.from_numpy(y_train.astype(np.int64))
    x_te_t = _imgs_to_tensor(x_test, size=img_size)
    y_te_t = torch.from_numpy(y_test.astype(np.int64))

    train_loader = DataLoader(TensorDataset(x_tr_t, y_tr_t), batch_size=32, shuffle=True)
    test_loader = DataLoader(TensorDataset(x_te_t, y_te_t), batch_size=64, shuffle=False)

    model = MedicalResNet18(num_classes=len(labels), pretrained=True)
    for p in model.backbone.parameters():
        p.requires_grad = False
    for p in model.backbone.layer3.parameters():
        p.requires_grad = True
    for p in model.backbone.layer4.parameters():
        p.requires_grad = True
    for p in model.backbone.fc.parameters():
        p.requires_grad = True

    opt = torch.optim.AdamW(filter(lambda p: p.requires_grad, model.parameters()), lr=6e-4, weight_decay=1e-4)
    loss_fn = nn.CrossEntropyLoss()

    model.train()
    for ep in range(1, epochs + 1):
        tot = 0.0
        n_s = 0
        for bx, by in train_loader:
            opt.zero_grad()
            logits = model(bx)
            loss = loss_fn(logits, by)
            loss.backward()
            opt.step()
            tot += float(loss.item()) * len(bx)
            n_s += len(bx)
        print(f"  [{name}] Epoch {ep}/{epochs} loss={tot / max(n_s, 1):.4f}")

    model.eval()
    probs_all: list[np.ndarray] = []
    with torch.no_grad():
        for bx, _ in test_loader:
            p = torch.softmax(model(bx), dim=1).numpy()
            probs_all.append(p)
    probs = np.concatenate(probs_all, axis=0)
    preds = probs.argmax(axis=1)

    acc = float(accuracy_score(y_test, preds))
    f1m = float(f1_score(y_test, preds, average="macro", zero_division=0))
    auroc: float | None = None
    try:
        if len(labels) == 2:
            auroc = float(roc_auc_score(y_test, probs[:, 1]))
        else:
            present = np.unique(y_test)
            if len(present) == len(labels):
                auroc = float(roc_auc_score(y_test, probs, multi_class="ovr"))
    except ValueError:
        auroc = None

    ckpt_path.parent.mkdir(parents=True, exist_ok=True)
    torch.save(
        {
            "state_dict": model.state_dict(),
            "labels": labels,
            "num_classes": len(labels),
            "img_size": img_size,
            "modality": modality,
            "dataset": dataset_label,
        },
        ckpt_path,
    )

    metrics = {
        "model_id": ckpt_path.stem,
        "paradigm": "CNN",
        "architecture": "ResNet-18 (layer3+layer4+fc fine-tuned)",
        "modality": modality,
        "dataset": dataset_label,
        "source_url": source_url,
        "train_samples": int(len(y_train)),
        "test_samples": int(len(y_test)),
        "num_classes": len(labels),
        "labels": labels,
        "accuracy": round(acc, 4),
        "f1_macro": round(f1m, 4),
        "auroc": round(auroc, 4) if auroc is not None else None,
        "checkpoint": str(ckpt_path.relative_to(ROOT_DIR)).replace("\\", "/"),
    }
    metrics_path.write_text(json.dumps(metrics, indent=2), encoding="utf-8")
    print(f"  [{name}] Test eval -> acc={metrics['accuracy']} f1_macro={metrics['f1_macro']} auroc={metrics['auroc']}")
    return metrics


def _load_medmnist(name: str, data_dir: Path) -> tuple[np.ndarray, np.ndarray, np.ndarray, np.ndarray]:
    npz_path = data_dir / f"{name}.npz"
    _download_file(f"{HF_BASE}/{name}.npz", npz_path)
    z = np.load(npz_path)
    return (
        z["train_images"],
        z["train_labels"].reshape(-1).astype(np.int64),
        z["test_images"],
        z["test_labels"].reshape(-1).astype(np.int64),
    )


def _load_brain_mri(data_dir: Path, img_size: int = 128) -> tuple[np.ndarray, np.ndarray, np.ndarray, np.ndarray]:
    zip_path = data_dir / "brain_mri.zip"
    _download_file(BRAIN_MRI_ZIP_URL, zip_path, timeout=240.0)
    folder_map = {
        "glioma_tumor": 0,
        "meningioma_tumor": 1,
        "no_tumor": 2,
        "pituitary_tumor": 3,
    }
    x_tr, y_tr, x_te, y_te = [], [], [], []
    with zipfile.ZipFile(zip_path, "r") as zf:
        for member in zf.namelist():
            low = member.lower()
            if not (low.endswith(".jpg") or low.endswith(".jpeg") or low.endswith(".png")):
                continue
            parts = member.split("/")
            if len(parts) < 4:
                continue
            split_dir, cls_dir = parts[-3], parts[-2].lower()
            if cls_dir not in folder_map:
                continue
            raw = zf.read(member)
            arr = cv2.imdecode(np.frombuffer(raw, np.uint8), cv2.IMREAD_COLOR)
            if arr is None:
                continue
            rgb = cv2.cvtColor(cv2.resize(arr, (img_size, img_size), interpolation=cv2.INTER_AREA), cv2.COLOR_BGR2RGB)
            label = folder_map[cls_dir]
            if split_dir == "Training":
                x_tr.append(rgb)
                y_tr.append(label)
            elif split_dir == "Testing":
                x_te.append(rgb)
                y_te.append(label)
    if not x_tr or not x_te:
        raise RuntimeError("Brain MRI archive contained unexpected directory layout.")
    return np.stack(x_tr), np.array(y_tr, dtype=np.int64), np.stack(x_te), np.array(y_te, dtype=np.int64)


def main() -> None:
    torch.manual_seed(2026)
    rng = np.random.default_rng(2026)
    data_root = ROOT_DIR / "data"
    ckpt_root = ROOT_DIR / "checkpoints"
    ckpt_root.mkdir(parents=True, exist_ok=True)

    # 1. Abdominal CT (OrganAMNIST - 11 organs)
    x_tr, y_tr, x_te, y_te = _load_medmnist("organamnist", data_root / "organamnist")
    tr_idx = _balanced_indices(y_tr, 150, rng)
    te_idx = _balanced_indices(y_te, 100, rng)
    _train_and_eval_resnet(
        name="CT-OrganResNet18",
        modality="ct",
        dataset_label="MedMNIST v2 OrganAMNIST (Abdominal CT, CC BY 4.0)",
        source_url=f"{HF_BASE}/organamnist.npz",
        x_train=x_tr[tr_idx],
        y_train=y_tr[tr_idx],
        x_test=x_te[te_idx],
        y_test=y_te[te_idx],
        labels=ORGAN_LABELS,
        ckpt_path=ckpt_root / "ct_resnet18.pt",
        metrics_path=ckpt_root / "ct_metrics.json",
        epochs=4,
        img_size=96,
    )

    # 2. Brain MRI Tumor Dataset (4 classes)
    x_tr, y_tr, x_te, y_te = _load_brain_mri(data_root / "brain_mri", img_size=128)
    tr_idx = _balanced_indices(y_tr, 200, rng)
    _train_and_eval_resnet(
        name="BrainMRI-ResNet18",
        modality="mri",
        dataset_label="Brain Tumor MRI Classification Dataset (4 classes, public GitHub archive)",
        source_url=BRAIN_MRI_ZIP_URL,
        x_train=x_tr[tr_idx],
        y_train=y_tr[tr_idx],
        x_test=x_te,
        y_test=y_te,
        labels=BRAIN_MRI_LABELS,
        ckpt_path=ckpt_root / "brain_mri_resnet18.pt",
        metrics_path=ckpt_root / "brain_mri_metrics.json",
        epochs=4,
        img_size=128,
    )

    # 3. Skin / Dermatology Lesion (DermaMNIST HAM10000 - 7 classes)
    x_tr, y_tr, x_te, y_te = _load_medmnist("dermamnist", data_root / "dermamnist")
    tr_idx = _balanced_indices(y_tr, 220, rng)
    te_idx = _balanced_indices(y_te, 80, rng)
    _train_and_eval_resnet(
        name="Skin-DermaResNet18",
        modality="skin",
        dataset_label="MedMNIST v2 DermaMNIST (HAM10000 Dermoscopy, CC BY 4.0)",
        source_url=f"{HF_BASE}/dermamnist.npz",
        x_train=x_tr[tr_idx],
        y_train=y_tr[tr_idx],
        x_test=x_te[te_idx],
        y_test=y_te[te_idx],
        labels=DERMA_LABELS,
        ckpt_path=ckpt_root / "derma_resnet18.pt",
        metrics_path=ckpt_root / "derma_metrics.json",
        epochs=4,
        img_size=96,
    )

    # 4. Breast Ultrasound (BreastMNIST - 2 classes, full splits)
    x_tr, y_tr, x_te, y_te = _load_medmnist("breastmnist", data_root / "breastmnist")
    _train_and_eval_resnet(
        name="Ultrasound-BreastResNet18",
        modality="ultrasound",
        dataset_label="MedMNIST v2 BreastMNIST (Breast Ultrasound, CC BY 4.0)",
        source_url=f"{HF_BASE}/breastmnist.npz",
        x_train=x_tr,
        y_train=y_tr,
        x_test=x_te,
        y_test=y_te,
        labels=BREAST_US_LABELS,
        ckpt_path=ckpt_root / "breast_us_resnet18.pt",
        metrics_path=ckpt_root / "breast_us_metrics.json",
        epochs=5,
        img_size=96,
    )


if __name__ == "__main__":
    main()
