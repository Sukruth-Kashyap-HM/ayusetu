"""Train & evaluate ChestXrayDenseNet on real PneumoniaMNIST chest X-rays (CC BY 4.0).

Source: Kermany et al. (2018) / MedMNIST v2 official splits via Hugging Face mirror
(albertvillanova/medmnist-v2).
Saves versioned checkpoint to checkpoints/cxr_densenet121.pt + metrics JSON.
Research prototype only — requires qualified professional review.
"""

from __future__ import annotations

import hashlib
import json
import sys
from pathlib import Path

import httpx
import numpy as np
import torch
import torch.nn as nn
import torch.nn.functional as F
from sklearn.metrics import accuracy_score, confusion_matrix, roc_auc_score
from torch.utils.data import DataLoader, TensorDataset

ROOT_DIR = Path(__file__).resolve().parents[2]
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

from ml.cxr.densenet import ChestXrayDenseNet

HF_NPZ_URL = "https://huggingface.co/datasets/albertvillanova/medmnist-v2/resolve/main/data/pneumoniamnist.npz"
EXPECTED_MD5 = "28209eda62fecd6e6a2d98b1501bb15f"


def _ensure_pneumoniamnist_npz(path: Path) -> None:
    if path.exists() and hashlib.md5(path.read_bytes()).hexdigest() == EXPECTED_MD5:
        return
    print(f"Downloading real PneumoniaMNIST archive from {HF_NPZ_URL}...")
    with httpx.Client(timeout=120.0, follow_redirects=True) as client:
        r = client.get(HF_NPZ_URL)
        r.raise_for_status()
        path.write_bytes(r.content)
    actual_md5 = hashlib.md5(path.read_bytes()).hexdigest()
    if actual_md5 != EXPECTED_MD5:
        raise RuntimeError(f"Checksum mismatch for PneumoniaMNIST: got {actual_md5}, expected {EXPECTED_MD5}")
    print(f"Verified MD5 {actual_md5} ({path.stat().st_size} bytes)")


def main() -> None:
    torch.manual_seed(2026)
    np.random.seed(2026)

    data_dir = ROOT_DIR / "data" / "pneumoniamnist"
    data_dir.mkdir(parents=True, exist_ok=True)
    ckpt_dir = ROOT_DIR / "checkpoints"
    ckpt_dir.mkdir(parents=True, exist_ok=True)

    npz_path = data_dir / "pneumoniamnist.npz"
    _ensure_pneumoniamnist_npz(npz_path)

    archive = np.load(npz_path)
    x_tr_all = archive["train_images"]  # (N, 28, 28) uint8
    y_tr_all = archive["train_labels"].reshape(-1).astype(np.int64)
    x_te = archive["test_images"]
    y_te = archive["test_labels"].reshape(-1).astype(np.int64)

    # Balanced training subset from official Kermany/MedMNIST train split
    idx_neg = np.where(y_tr_all == 0)[0][:400]
    idx_pos = np.where(y_tr_all == 1)[0][:400]
    sel = np.concatenate([idx_neg, idx_pos])
    np.random.shuffle(sel)

    x_tr_t = torch.from_numpy(x_tr_all[sel]).float().unsqueeze(1) / 255.0
    y_tr_t = torch.from_numpy(y_tr_all[sel]).long()
    x_te_t = torch.from_numpy(x_te).float().unsqueeze(1) / 255.0
    y_te_t = torch.from_numpy(y_te).long()

    train_loader = DataLoader(TensorDataset(x_tr_t, y_tr_t), batch_size=32, shuffle=True)
    test_loader = DataLoader(TensorDataset(x_te_t, y_te_t), batch_size=64, shuffle=False)

    model = ChestXrayDenseNet(num_classes=2, pretrained=True)
    for p in model.backbone.features.parameters():
        p.requires_grad = False
    for p in model.backbone.features.denseblock4.parameters():
        p.requires_grad = True
    for p in model.backbone.features.norm5.parameters():
        p.requires_grad = True

    opt = torch.optim.AdamW(filter(lambda p: p.requires_grad, model.parameters()), lr=5e-4, weight_decay=1e-4)
    loss_fn = nn.CrossEntropyLoss()

    def prep(x: torch.Tensor) -> torch.Tensor:
        return F.interpolate(x.repeat(1, 3, 1, 1), size=(224, 224), mode="bilinear", align_corners=False)

    print(f"Training ChestXrayDenseNet on {len(sel)} balanced real PneumoniaMNIST train X-rays...")
    model.train()
    for epoch in range(1, 5):
        total_loss = 0.0
        for xb, yb in train_loader:
            opt.zero_grad()
            logits = model(prep(xb))
            loss = loss_fn(logits, yb)
            loss.backward()
            opt.step()
            total_loss += float(loss.item()) * len(yb)
        print(f"Epoch {epoch}/4 - train loss: {total_loss / len(sel):.4f}")

    model.eval()
    all_probs: list[float] = []
    all_targets: list[int] = []
    with torch.no_grad():
        for xb, yb in test_loader:
            probs = torch.softmax(model(prep(xb)), dim=1)[:, 1].cpu().numpy()
            all_probs.extend(probs.tolist())
            all_targets.extend(yb.cpu().numpy().tolist())

    y_true = np.array(all_targets)
    y_prob = np.array(all_probs)
    y_pred = (y_prob >= 0.5).astype(int)

    auroc = float(roc_auc_score(y_true, y_prob))
    acc = float(accuracy_score(y_true, y_pred))
    tn, fp, fn, tp = confusion_matrix(y_true, y_pred).ravel()
    sensitivity = float(tp / max(1, tp + fn))
    specificity = float(tn / max(1, tn + fp))

    metrics = {
        "dataset": "MedMNIST v2 PneumoniaMNIST (Kermany et al. 2018, CC BY 4.0)",
        "source_url": HF_NPZ_URL,
        "train_samples": int(len(sel)),
        "test_samples": int(len(y_true)),
        "auroc": round(auroc, 4),
        "accuracy": round(acc, 4),
        "sensitivity": round(sensitivity, 4),
        "specificity": round(specificity, 4),
        "confusion_matrix": {"tn": int(tn), "fp": int(fp), "fn": int(fn), "tp": int(tp)},
    }
    print("Official test split evaluation:", json.dumps(metrics, indent=2))

    ckpt_path = ckpt_dir / "cxr_densenet121.pt"
    torch.save(
        {
            "model_state": model.state_dict(),
            "labels": ["Normal Chest X-ray", "Opacity / Pneumonia-like Finding"],
            "metrics": metrics,
        },
        ckpt_path,
    )
    (ckpt_dir / "cxr_metrics.json").write_text(json.dumps(metrics, indent=2), encoding="utf-8")
    print(f"Saved checkpoint: {ckpt_path}")


if __name__ == "__main__":
    main()
