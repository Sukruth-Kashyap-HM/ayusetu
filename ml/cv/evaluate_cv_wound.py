"""Evaluate the OpenCV Computer Vision pipeline (sharpness, exposure, LAB/HSV wound redness
heuristic) on the 52 held-out UWM Wound Segmentation test images and record CV metrics JSON.
"""

from __future__ import annotations

import json
import sys
import zipfile
from pathlib import Path

import cv2
import numpy as np

ROOT_DIR = Path(__file__).resolve().parents[2]
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

from ml.cv.quality import assess_image_quality  # noqa: E402


def _hsv_lab_wound_mask(bgr: np.ndarray) -> np.ndarray:
    """Classical OpenCV LAB a*-channel Otsu + erythema baseline."""
    lab = cv2.cvtColor(bgr, cv2.COLOR_BGR2LAB)
    a_chan = lab[:, :, 1]
    # Otsu threshold on a* (red-green chromaticity) or adaptive floor above neutral 128
    thresh_val, mask = cv2.threshold(a_chan, 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)
    if thresh_val < 131:
        mask = (a_chan > 132).astype(np.uint8)
    else:
        mask = (mask > 0).astype(np.uint8)
    kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5))
    mask = cv2.morphologyEx(mask, cv2.MORPH_OPEN, kernel)
    mask = cv2.morphologyEx(mask, cv2.MORPH_CLOSE, kernel)
    return mask


def main() -> None:
    zip_path = ROOT_DIR / "data" / "wound_segmentation" / "uwm_wound_segmentation.zip"
    if not zip_path.exists():
        raise FileNotFoundError("Expected UWM wound dataset archive at data/wound_segmentation/uwm_wound_segmentation.zip")

    imgs: dict[str, str] = {}
    lbls: dict[str, str] = {}
    with zipfile.ZipFile(zip_path, "r") as zf:
        for name in zf.namelist():
            low = name.lower()
            if not low.endswith((".png", ".jpg", ".jpeg")) or "/data/" not in low:
                continue
            stem = Path(name).stem
            if "/labels/" in low or "/masks/" in low:
                lbls[stem] = name
            elif "/images/" in low:
                imgs[stem] = name

        common = sorted(set(imgs.keys()) & set(lbls.keys()))
        # Use same slice end-offset (52 held-out paired images) as train_real_wounds.py
        selected = common[208:260] if len(common) >= 260 else common[-52:]
        blur_scores, luminances, passed_q, dices, ious = [], [], 0, [], []
        for stem in selected:
            raw_img = zf.read(imgs[stem])
            raw_lbl = zf.read(lbls[stem])
            q = assess_image_quality(raw_img, min_width=128, min_height=128)
            blur_scores.append(q.blur_score)
            luminances.append(q.brightness)
            if not q.retake_recommended:
                passed_q += 1

            bgr = cv2.imdecode(np.frombuffer(raw_img, np.uint8), cv2.IMREAD_COLOR)
            lbl_gray = cv2.imdecode(np.frombuffer(raw_lbl, np.uint8), cv2.IMREAD_GRAYSCALE)
            if bgr is None or lbl_gray is None:
                continue
            bgr_r = cv2.resize(bgr, (256, 256))
            gt = (cv2.resize(lbl_gray, (256, 256), interpolation=cv2.INTER_NEAREST) > 127).astype(np.float32)
            pred = _hsv_lab_wound_mask(bgr_r).astype(np.float32)

            inter = float((pred * gt).sum())
            dices.append((2.0 * inter + 1e-5) / (float(pred.sum() + gt.sum()) + 1e-5))
            union = float(pred.sum() + gt.sum()) - inter
            ious.append((inter + 1e-5) / (union + 1e-5))

    metrics = {
        "model_id": "ayusethu-cv-quality",
        "paradigm": "CV",
        "architecture": "OpenCV Laplacian Quality + LAB a* Otsu Erythema Classical Mask Baseline",
        "dataset": "UWM Wound Segmentation paired test subset",
        "test_samples": len(selected),
        "quality_pass_rate": round(passed_q / max(len(selected), 1), 4),
        "mean_blur_laplacian": round(float(np.mean(blur_scores)), 2),
        "mean_luminance": round(float(np.mean(luminances)), 2),
        "classical_cv_dice": round(float(np.mean(dices)), 4),
        "classical_cv_iou": round(float(np.mean(ious)), 4),
    }
    out_path = ROOT_DIR / "checkpoints" / "cv_wound_metrics.json"
    out_path.write_text(json.dumps(metrics, indent=2), encoding="utf-8")
    print(json.dumps(metrics, indent=2))


if __name__ == "__main__":
    main()
