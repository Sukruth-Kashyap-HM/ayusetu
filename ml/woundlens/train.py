"""Reproducible WoundLens U-Net training script.

Expects an appropriately licensed wound dataset split by patient ID with
images/ and masks/ directories. Never generates fake checkpoints without data.
"""

from __future__ import annotations

import argparse
import hashlib
import json
from pathlib import Path

import cv2
import numpy as np
import torch
from torch.utils.data import DataLoader, Dataset

from ml.woundlens.unet import DiceBCELoss, WoundUNet, dice_iou_scores


class WoundMaskDataset(Dataset):
    def __init__(self, image_paths: list[Path], mask_dir: Path, size: int = 256) -> None:
        self.image_paths = image_paths
        self.mask_dir = mask_dir
        self.size = size

    def __len__(self) -> int:
        return len(self.image_paths)

    def __getitem__(self, idx: int) -> tuple[torch.Tensor, torch.Tensor]:
        ip = self.image_paths[idx]
        mp = self.mask_dir / ip.name
        img = cv2.cvtColor(cv2.imread(str(ip)), cv2.COLOR_BGR2RGB)
        mask = cv2.imread(str(mp), cv2.IMREAD_GRAYSCALE)
        img = cv2.resize(img, (self.size, self.size)).astype(np.float32) / 255.0
        mask = (cv2.resize(mask, (self.size, self.size)) > 127).astype(np.float32)
        return torch.from_numpy(img.transpose(2, 0, 1)), torch.from_numpy(mask[None, ...])


def train(data_dir: Path, out_ckpt: Path, epochs: int = 20, batch_size: int = 8, lr: float = 3e-4, seed: int = 42) -> None:
    torch.manual_seed(seed)
    img_dir = data_dir / "images"
    mask_dir = data_dir / "masks"
    if not img_dir.exists() or not mask_dir.exists():
        raise FileNotFoundError(f"Licensed dataset not found under {data_dir}. Provide images/ and masks/.")

    all_imgs = sorted(img_dir.glob("*.*"))
    if len(all_imgs) < 10:
        raise ValueError("Insufficient annotated samples for train/val/test split.")

    n_train = int(0.7 * len(all_imgs))
    n_val = int(0.15 * len(all_imgs))
    train_ds = WoundMaskDataset(all_imgs[:n_train], mask_dir)
    val_ds = WoundMaskDataset(all_imgs[n_train : n_train + n_val], mask_dir)

    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    model = WoundUNet().to(device)
    opt = torch.optim.AdamW(model.parameters(), lr=lr, weight_decay=1e-4)
    crit = DiceBCELoss()

    best_dice = -1.0
    patience = 5
    no_improve = 0

    for ep in range(1, epochs + 1):
        model.train()
        for x, y in DataLoader(train_ds, batch_size=batch_size, shuffle=True):
            x, y = x.to(device), y.to(device)
            opt.zero_grad()
            loss = crit(model(x), y)
            loss.backward()
            opt.step()

        model.eval()
        dices = []
        with torch.no_grad():
            for x, y in DataLoader(val_ds, batch_size=batch_size):
                d, _ = dice_iou_scores(model(x.to(device)), y.to(device))
                dices.append(d)
        mean_dice = sum(dices) / max(1, len(dices))
        print(f"epoch={ep} val_dice={mean_dice:.4f}")
        if mean_dice > best_dice:
            best_dice = mean_dice
            no_improve = 0
            out_ckpt.parent.mkdir(parents=True, exist_ok=True)
            torch.save(model.state_dict(), out_ckpt)
        else:
            no_improve += 1
            if no_improve >= patience:
                break

    if out_ckpt.exists():
        digest = hashlib.sha256(out_ckpt.read_bytes()).hexdigest()
        out_ckpt.with_suffix(".meta.json").write_text(json.dumps({"best_val_dice": best_dice, "sha256": digest}, indent=2))


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("--data-dir", type=Path, required=True)
    p.add_argument("--out-ckpt", type=Path, default=Path("checkpoints/wound_unet.pt"))
    p.add_argument("--epochs", type=int, default=20)
    args = p.parse_args()
    train(args.data_dir, args.out_ckpt, epochs=args.epochs)
