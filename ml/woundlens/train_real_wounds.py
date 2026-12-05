"""Download real open-access wound images + binary masks and train WoundUNet.

Source: UWM BigData Chronic Wound Segmentation public repository
(https://github.com/uwm-bigdata/wound-segmentation).
Evaluates held-out Dice and IoU and saves checkpoints/wound_unet.pt.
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
from torch.utils.data import DataLoader, TensorDataset

ROOT_DIR = Path(__file__).resolve().parents[2]
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

from ml.woundlens.unet import DiceBCELoss, WoundUNet, dice_iou_scores

WOUND_ZIP_URL = "https://github.com/uwm-bigdata/wound-segmentation/archive/refs/heads/master.zip"


def _load_real_wound_pairs(raw_dir: Path, img_size: int = 128) -> tuple[torch.Tensor, torch.Tensor, dict]:
    zip_path = raw_dir / "uwm_wound_segmentation.zip"
    if not zip_path.exists():
        print(f"Downloading real wound segmentation dataset from {WOUND_ZIP_URL}...")
        with httpx.Client(timeout=120.0, follow_redirects=True) as client:
            r = client.get(WOUND_ZIP_URL)
            r.raise_for_status()
            zip_path.write_bytes(r.content)
        print(f"Downloaded {zip_path.stat().st_size / (1024 * 1024):.2f} MB")

    imgs: dict[str, bytes] = {}
    masks: dict[str, bytes] = {}
    with zipfile.ZipFile(zip_path, "r") as zf:
        for info in zf.infolist():
            if info.is_dir():
                continue
            low = info.filename.lower()
            if not low.endswith((".png", ".jpg", ".jpeg")):
                continue
            if "/data/" not in low:
                continue
            stem = Path(info.filename).stem
            if "/labels/" in low or "/masks/" in low:
                masks[stem] = zf.read(info.filename)
            elif "/images/" in low:
                imgs[stem] = zf.read(info.filename)

    common = sorted(set(imgs.keys()) & set(masks.keys()))
    if len(common) < 20:
        raise RuntimeError(f"Expected >= 20 paired wound images/masks in archive, found {len(common)}.")

    # Limit to 260 diverse paired images max so CPU training runs rapidly
    selected = common[:260]
    x_list: list[np.ndarray] = []
    y_list: list[np.ndarray] = []
    for key in selected:
        bgr = cv2.imdecode(np.frombuffer(imgs[key], np.uint8), cv2.IMREAD_COLOR)
        msk = cv2.imdecode(np.frombuffer(masks[key], np.uint8), cv2.IMREAD_GRAYSCALE)
        if bgr is None or msk is None:
            continue
        rgb = cv2.cvtColor(cv2.resize(bgr, (img_size, img_size)), cv2.COLOR_BGR2RGB).astype(np.float32) / 255.0
        m_bin = (cv2.resize(msk, (img_size, img_size), interpolation=cv2.INTER_NEAREST) > 127).astype(np.float32)
        x_list.append(np.transpose(rgb, (2, 0, 1)))
        y_list.append(m_bin[None, ...])

    X = torch.from_numpy(np.stack(x_list))
    Y = torch.from_numpy(np.stack(y_list))
    return X, Y, {"total_pairs_in_repo": len(common), "used_pairs": len(x_list)}


def main() -> None:
    torch.manual_seed(2026)
    np.random.seed(2026)

    raw_dir = ROOT_DIR / "data" / "wound_segmentation"
    raw_dir.mkdir(parents=True, exist_ok=True)
    ckpt_dir = ROOT_DIR / "checkpoints"
    ckpt_dir.mkdir(parents=True, exist_ok=True)

    X, Y, meta = _load_real_wound_pairs(raw_dir, img_size=128)
    n = len(X)
    perm = torch.randperm(n)
    split = int(0.8 * n)
    tr_idx, te_idx = perm[:split], perm[split:]

    train_loader = DataLoader(TensorDataset(X[tr_idx], Y[tr_idx]), batch_size=16, shuffle=True)
    x_test, y_test = X[te_idx], Y[te_idx]

    model = WoundUNet(in_channels=3, out_channels=1, base=32)
    criterion = DiceBCELoss()
    opt = torch.optim.AdamW(model.parameters(), lr=1e-3, weight_decay=1e-4)

    print(f"Training WoundUNet on {len(tr_idx)} real images ({len(te_idx)} held-out test)...")
    model.train()
    for epoch in range(1, 11):
        tot = 0.0
        for xb, yb in train_loader:
            opt.zero_grad()
            loss = criterion(model(xb), yb)
            loss.backward()
            opt.step()
            tot += float(loss.item()) * len(xb)
        print(f"Epoch {epoch}/10 - train DiceBCE loss: {tot / len(tr_idx):.4f}")

    model.eval()
    with torch.no_grad():
        logits = model(x_test)
        dice, iou = dice_iou_scores(logits, y_test)

    metrics = {
        "dataset": "uwm-bigdata/wound-segmentation (GitHub open research repo)",
        "source_url": "https://github.com/uwm-bigdata/wound-segmentation",
        "train_samples": int(len(tr_idx)),
        "test_samples": int(len(te_idx)),
        "dice": dice,
        "iou": iou,
        **meta,
    }
    print("Held-out test evaluation:", json.dumps(metrics, indent=2))

    ckpt_path = ckpt_dir / "wound_unet.pt"
    torch.save({"model_state": model.state_dict(), "metrics": metrics}, ckpt_path)
    (ckpt_dir / "wound_metrics.json").write_text(json.dumps(metrics, indent=2), encoding="utf-8")
    print(f"Saved checkpoint: {ckpt_path}")


if __name__ == "__main__":
    main()
