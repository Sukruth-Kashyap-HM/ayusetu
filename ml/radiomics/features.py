"""24-dimensional OpenCV/NumPy radiomic feature extraction and PyTorch ANN classifier."""

from __future__ import annotations

import cv2
import numpy as np
import torch
import torch.nn as nn


RADIOMICS_DIM = 24


def extract_radiomics_24(gray_or_bgr: np.ndarray) -> np.ndarray:
    """Extract deterministic 24-dim texture, edge, contrast, and histogram features."""
    if gray_or_bgr.ndim == 3:
        gray = cv2.cvtColor(gray_or_bgr, cv2.COLOR_BGR2GRAY)
    else:
        gray = gray_or_bgr
    gray_r = cv2.resize(gray, (64, 64), interpolation=cv2.INTER_AREA).astype(np.float32)

    norm = gray_r / 255.0
    mean_v = float(np.mean(norm))
    std_v = float(np.std(norm))
    q10, q25, q50, q75, q90 = [float(x) for x in np.quantile(norm, [0.1, 0.25, 0.5, 0.75, 0.9])]

    # Texture & edge sharpness
    gx = cv2.Sobel(norm, cv2.CV_32F, 1, 0, ksize=3)
    gy = cv2.Sobel(norm, cv2.CV_32F, 0, 1, ksize=3)
    gmag = np.sqrt(gx * gx + gy * gy)
    grad_mean = float(np.mean(gmag))
    grad_std = float(np.std(gmag))
    lap_var = float(np.var(cv2.Laplacian(norm, cv2.CV_32F)))

    # Center vs periphery intensity ratio (diagnostic organ/lung/mass centering cue)
    center = norm[16:48, 16:48]
    center_mean = float(np.mean(center))
    center_std = float(np.std(center))
    periphery_mean = float((np.sum(norm) - np.sum(center)) / (64 * 64 - 32 * 32))
    center_contrast = center_mean - periphery_mean

    # 8-bin intensity distribution & Shannon entropy
    hist, _ = np.histogram(norm, bins=8, range=(0.0, 1.0))
    probs = hist.astype(np.float32) / max(float(hist.sum()), 1.0)
    nz = probs[probs > 1e-8]
    entropy = float(-(nz * np.log2(nz)).sum()) if nz.size else 0.0

    # Symmetry & upper/lower lung or scan gradient
    lr_diff = float(np.mean(np.abs(norm[:, :32] - np.fliplr(norm[:, 32:]))))
    ud_diff = float(np.mean(norm[:32, :]) - np.mean(norm[32:, :]))

    vec = np.array(
        [
            mean_v,
            std_v,
            q10,
            q25,
            q50,
            q75,
            q90,
            grad_mean,
            grad_std,
            lap_var,
            center_mean,
            center_std,
            center_contrast,
            entropy,
            lr_diff,
            ud_diff,
            *probs.tolist(),
        ],
        dtype=np.float32,
    )
    return vec


class RadiomicsANN(nn.Module):
    """3-layer Artificial Neural Network (MLP) over 24-dim radiomic descriptors."""

    def __init__(self, in_features: int = RADIOMICS_DIM, num_classes: int = 2) -> None:
        super().__init__()
        self.net = nn.Sequential(
            nn.Linear(in_features, 64),
            nn.BatchNorm1d(64),
            nn.ReLU(),
            nn.Dropout(0.15),
            nn.Linear(64, 32),
            nn.BatchNorm1d(32),
            nn.ReLU(),
            nn.Dropout(0.10),
            nn.Linear(32, num_classes),
        )

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        return self.net(x)
