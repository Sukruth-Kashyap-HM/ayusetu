"""OpenCV medical-photo quality & scale-reference pre-checks.

Evaluates blur, exposure, contrast, orientation, corrupt images, resolution, and
optional rectangular calibration markers without mutating the original image bytes.
Technical heuristics only — never reported as a clinical diagnostic score.
"""

from __future__ import annotations

from dataclasses import dataclass

import cv2
import numpy as np

PROCESSING_VERSION = "opencv-quality-v1.1"


@dataclass
class QualityReport:
    valid: bool
    width: int
    height: int
    blur_score: float
    brightness: float
    contrast_std: float
    scale_marker_detected: bool
    warnings: list[str]
    orientation: str = "landscape"
    corrupt_image: bool = False
    retake_recommended: bool = False
    processing_version: str = PROCESSING_VERSION


def assess_image_quality(
    image_bytes: bytes,
    *,
    min_width: int = 320,
    min_height: int = 240,
    min_blur: float = 45.0,
    min_brightness: float = 45.0,
    max_brightness: float = 225.0,
    min_contrast_std: float = 12.0,
) -> QualityReport:
    if not image_bytes:
        return QualityReport(
            valid=False,
            width=0,
            height=0,
            blur_score=0.0,
            brightness=0.0,
            contrast_std=0.0,
            scale_marker_detected=False,
            warnings=["Empty image payload."],
            orientation="unknown",
            corrupt_image=True,
            retake_recommended=True,
        )

    arr = np.frombuffer(image_bytes, np.uint8)
    bgr = cv2.imdecode(arr, cv2.IMREAD_COLOR)
    if bgr is None:
        return QualityReport(
            valid=False,
            width=0,
            height=0,
            blur_score=0.0,
            brightness=0.0,
            contrast_std=0.0,
            scale_marker_detected=False,
            warnings=["Unable to decode image bytes (corrupt or unsupported image)."],
            orientation="unknown",
            corrupt_image=True,
            retake_recommended=True,
        )

    h, w = bgr.shape[:2]
    orientation = "landscape" if w > h else ("portrait" if h > w else "square")
    gray = cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY)
    blur = float(cv2.Laplacian(gray, cv2.CV_64F).var())
    brightness = float(np.mean(gray))
    contrast_std = float(np.std(gray))

    # Simple rectangular calibration card contour heuristic
    edges = cv2.Canny(cv2.GaussianBlur(gray, (5, 5), 0), 50, 150)
    contours, _ = cv2.findContours(edges, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    scale_detected = False
    img_area = float(w * h)
    for cnt in contours:
        area = cv2.contourArea(cnt)
        if 0.004 * img_area < area < 0.18 * img_area:
            peri = cv2.arcLength(cnt, True)
            approx = cv2.approxPolyDP(cnt, 0.03 * peri, True)
            if len(approx) == 4:
                scale_detected = True
                break

    warnings: list[str] = []
    if w < min_width or h < min_height:
        warnings.append(f"Resolution {w}x{h} is below recommended {min_width}x{min_height}.")
    if blur < min_blur:
        warnings.append(f"Image appears blurry (Laplacian variance={blur:.1f} < {min_blur}).")
    if brightness < min_brightness:
        warnings.append("Image is underexposed; increase diffuse lighting.")
    elif brightness > max_brightness:
        warnings.append("Image is overexposed; reduce direct flash or glare.")
    if contrast_std < min_contrast_std:
        warnings.append(f"Low tonal contrast detected (std={contrast_std:.1f} < {min_contrast_std}).")

    retake = len(warnings) > 0
    return QualityReport(
        valid=not retake,
        width=w,
        height=h,
        blur_score=round(blur, 2),
        brightness=round(brightness, 2),
        contrast_std=round(contrast_std, 2),
        scale_marker_detected=scale_detected,
        warnings=warnings,
        orientation=orientation,
        corrupt_image=False,
        retake_recommended=retake,
        processing_version=PROCESSING_VERSION,
    )
