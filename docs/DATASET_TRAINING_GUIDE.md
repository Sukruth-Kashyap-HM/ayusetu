# AYUSETHU — Licensed Dataset Download & Model Training Guide

## 1. WoundLens Segmentation (`ml/woundlens/train.py`)
- **Permitted Datasets:** Foot Ulcer Segmentation Challenge (FUSeg) / AZH Chronic Wound dataset under signed research licence.
- **Safety Boundaries:** Outputs segmentation masks only; never diagnoses infection or tissue necrosis without a dedicated clinically validated classifier; physical wound area (`cm^2`) is suppressed unless a calibration scale marker is detected.
- **Patient-Split Training Command:**
  ```powershell
  python ml/woundlens/train.py --data-dir "<PATH_TO_LICENSED_WOUND_DATASET>" --epochs 25 --out "checkpoints/wound_unet.pt"
  ```
- **API Activation:** Once `checkpoints/wound_unet.pt` exists (or `WOUND_UNET_CHECKPOINT` points to it), `POST /api/v1/wound/analyse` executes real `WoundUNet` inference and returns a PNG mask artifact.

## 2. Chest X-ray Research Classifier (`ml/cxr/train.py`)
- **Permitted Datasets:** Credentialed MIMIC-CXR (PhysioNet DUA signed) or NIH ChestX-ray14 (`clinical` research licence). Never train on unverified scraped web images.
- **Safety Boundaries:** Patient-ID stratified split to prevent slice leakage; computes AUROC, sensitivity, specificity, confusion matrix, and real `denseblock4` Grad-CAM heatmaps.
- **API Activation:** Place trained checkpoint at `checkpoints/cxr_densenet121.pt` (or set `CXR_DENSENET_CHECKPOINT`), enabling `POST /api/v1/cxr/analyse`.

## 3. CareLink Throughput ANN (`ml/carelink_ann/experiment.py`)
- Runs locally without protected health data (`samples_train=450`, `samples_test=150` temporal split):
  ```powershell
  python ml/carelink_ann/experiment.py
  ```
