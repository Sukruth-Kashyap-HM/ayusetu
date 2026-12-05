# AYUSETHU — Model Registry

> Every model entry distinguishes between architecture readiness, locally verified benchmarks, and weights/datasets blocked by credentials or clinical validation.

| Model ID | Version | Architecture | Intended Task | Checkpoint / Runtime | Evaluation Metrics | Status |
|---|---|---|---|---|---|---|
| `ayusethu-cv-quality` | `1.0.0` | OpenCV Laplacian blur, luminance, resolution & scale-marker heuristics | Image pre-check before inference or upload | Deterministic Python/OpenCV (`ml/cv/quality.py`) | Executed unit tests (`test_opencv_quality_and_blur_detection` passed) | Tested and working |
| `ayusethu-carelink-ann` | `1.0.0` | PyTorch 2-layer MLP (`ml/carelink_ann/experiment.py`) vs Ridge & Heuristic | Estimate short-term CareLink throughput & chunk-size policy | Local synthetic telemetry holdout benchmark (450 train / 150 test) | PyTorch MLP `MAE=0.2431, RMSE=0.3118` Mbps; Ridge `MAE=0.2759, RMSE=0.3715` Mbps; Deterministic `MAE=2.529, RMSE=2.902` Mbps | Tested and working |
| `ayusethu-wound-unet` | `0.1.0` | PyTorch U-Net encoder-decoder (`ml/woundlens/unet.py`) | Visible wound-region segmentation mask | Architecture & training script ready; requires licensed wound dataset weights | Dice / IoU on patient-split dataset | Blocked by dataset access |
| `ayusethu-cxr-densenet121` | `0.1.0` | Torchvision DenseNet-121 + Grad-CAM (`ml/cxr/densenet.py`) | Chest X-ray research classification + activation heatmap | Architecture & training/eval script ready; requires credentialed CXR training | AUROC, sensitivity, specificity | Blocked by dataset access |
| `google/medgemma-2-e4b` | `2-e4b` | MedGemma 2 E4B (HAI-DEF) | Grounded medical document & terminology explanation | Adapter ready (`ml/llm/guardrails.py`); requires `HF_TOKEN` + HAI-DEF terms / hosted Vertex endpoint | Grounding & prompt-injection tests | Blocked by credentials |
| `google/medsiglip` | `base` | MedSigLIP | 2D medical image-text similarity retrieval (never diagnosis) | Adapter boundary defined | — | Blocked by credentials |
| `google/medasr` | `base` | MedASR | Dictated clinical handoff note transcription | Browser Web Speech fallback / backend adapter | — | Blocked by credentials |
