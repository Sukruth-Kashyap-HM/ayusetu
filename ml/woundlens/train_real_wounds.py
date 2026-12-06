"""Train & evaluate WoundUNet on larger real paired UWM Wound Segmentation images
PLUS healthy/non-wound skin crops (all-zero masks) so healthy skin does not trigger false wound masks.

Research prototype only — requires qualified clinical review.
"""

from __future__ import annotations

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

from ml.woundlens.unet import DiceBCELoss, WoundUNet, dice_iou_scores  # noqa: E402

UWM_WOUND_ZIP_URL = "https://github.com/uwm-bigdata/wound-segmentation/archive/refs/heads/master.zip"


def _load_real_wound_and_healthy_pairs(data_dir: Path, img_size: int = 128) -> tuple[torch.Tensor, torch.Tensor, dict[str, int]]:
    zip_path = data_dir / "uwm_wound_segmentation.zip"
    if not zip_path.exists() or zip_path.stat().st_size < 1_000_000:
        with httpx.Client(timeout=180.0, follow_redirects=True) as client:
            with client.stream("GET", UWM_WOUND_ZIP_URL) as resp:
                resp.raise_for_status()
                with zip_path.open("wb") as f:
                    for chunk in resp.iter_bytes(chunk_size=1 << 20):
                        f.write(chunk)

    imgs: dict[str, bytes] = {}
    masks: dict[str, bytes] = {}
    with zipfile.ZipFile(zip_path, "r") as zf:
        for info in zf.infolist():
            if info.is_dir():
                continue
            low = info.filename.lower()
            if not low.endswith((".png", ".jpg", ".jpeg")) or "/data/" not in low:
                continue
            stem = Path(info.filename).stem
            if "/labels/" in low or "/masks/" in low:
                masks[stem] = zf.read(info.filename)
            elif "/images/" in low:
                imgs[stem] = zf.read(info.filename)

    common = sorted(set(imgs.keys()) & set(masks.keys()))
    selected = common[:500]
    x_list: list[np.ndarray] = []
    y_list: list[np.ndarray] = []
    healthy_negatives = 0

    for key in selected:
        bgr = cv2.imdecode(np.frombuffer(imgs[key], np.uint8), cv2.IMREAD_COLOR)
        msk = cv2.imdecode(np.frombuffer(masks[key], np.uint8), cv2.IMREAD_GRAYSCALE)
        if bgr is None or msk is None:
            continue
        rgb = cv2.cvtColor(cv2.resize(bgr, (img_size, img_size)), cv2.COLOR_BGR2RGB).astype(np.float32) / 255.0
        m_bin = (cv2.resize(msk, (img_size, img_size), interpolation=cv2.INTER_NEAREST) > 127).astype(np.float32)
        x_list.append(np.transpose(rgb, (2, 0, 1)))
        y_list.append(m_bin[None, ...])

        # Extract healthy/non-wound border skin patch when top strip has zero wound pixels
        if healthy_negatives < 80 and float(m_bin[:32, :].sum()) == 0.0:
            crop = cv2.resize(rgb[:32, :, :], (img_size, img_size))
            x_list.append(np.transpose(crop, (2, 0, 1)))
            y_list.append(np.zeros((1, img_size, img_size), dtype=np.float32))
            healthy_negatives += 1

    return (
        torch.from_numpy(np.stack(x_list)),
        torch.from_numpy(np.stack(y_list)),
        {"total_pairs_in_repo": len(common), "wound_pairs_used": len(selected), "healthy_negative_crops": healthy_negatives},
    )


def main() -> None:
    torch.manual_seed(2026)
    np.random.seed(2026)

    raw_dir = ROOT_DIR / "data" / "wound_segmentation"
    raw_dir.mkdir(parents=True, exist_ok=True)
    ckpt_dir = ROOT_DIR / "checkpoints"
    ckpt_dir.mkdir(parents=True, exist_ok=True)

    X, Y, meta = _load_real_wound_and_healthy_pairs(raw_dir, img_size=128)
    n = len(X)
    perm = torch.randperm(n)
    split = int(0.8 * n)
    tr_idx, te_idx = perm[:split], perm[split:]

    train_loader = DataLoader(TensorDataset(X[tr_idx], Y[tr_idx]), batch_size=16, shuffle=True)
    x_test, y_test = X[te_idx], Y[te_idx]

    model = WoundUNet(in_channels=3, out_channels=1, base=32)
    criterion = DiceBCELoss()
    opt = torch.optim.AdamW(model.parameters(), lr=1e-3, weight_decay=1e-4)

    print(f"Training WoundUNet on {len(tr_idx)} real wound + healthy-skin images ({len(te_idx)} held-out test)...")
    model.train()
    for epoch in range(1, 13):
        tot = 0.0
        for xb, yb in train_loader:
            if torch.rand(1).item() > 0.5:
                xb = torch.flip(xb, dims=[3])
                yb = torch.flip(yb, dims=[3])
            opt.zero_grad()
            loss = criterion(model(xb), yb)
            loss.backward()
            opt.step()
            tot += float(loss.item()) * len(xb)
        print(f"Epoch {epoch}/12 - loss={tot / len(tr_idx):.4f}")

    model.eval()
    with torch.no_grad():
        logits = model(x_test)
        dice, iou = dice_iou_scores(logits, y_test)

    metrics = {
        "dataset": "uwm-bigdata/wound-segmentation + healthy non-wound negative patches",
        "source_url": UWM_WOUND_ZIP_URL,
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


if __name__ == "__main__":
    main()
