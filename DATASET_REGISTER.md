# AYUSETHU — Dataset & Source Catalogue Register

| Dataset / Source | Modality / Domain | Licence & Access Terms | Use in AYUSETHU | Limitations & Leakage Controls |
|---|---|---|---|---|
| User-supplied anatomical archives (`5c1a7e6d`, `7a21b095`, `9aa1c556`, `caf98067`) | WebP scroll-driven educational frames | Project-supplied visual assets | Editorial landing & anatomical chapter visualisations | Explicitly labelled illustrative; never live patient telemetry |
| Synthetic DICOM / `pydicom` test objects | DICOM CT / CR / MR test headers | Generated locally for automated tests | CareLink chunked transfer, SHA-256 verification, DICOM metadata tests | Clearly labelled synthetic |
| Non-identifying CareLink telemetry | Numeric throughput, RTT, chunk size, retry counts | Generated deterministic/simulated network profiles | CareLink ANN vs Ridge baseline experiment (`ml/carelink_ann/experiment.py`) | Temporal train/test split; never mixes medical or user IDs |
| MIMIC-CXR / NIH ChestX-ray14 | Chest radiographs | Credentialed / specific dataset terms apply | Optional future scale-up for `ml/cxr/train.py` | Requires credentialed hospital access |
| MedMNIST v2 `pneumoniamnist` (`albertvillanova/medmnist-v2`, Kermany et al. 2018) | Pediatric Chest X-rays (normal vs opacity/pneumonia) | CC BY 4.0 | Trained & evaluated `checkpoints/cxr_densenet121.pt` (`800` balanced train / `624` official held-out test images) via `ml/cxr/train_pneumoniamnist.py` | Pediatric AP radiographs; binary research triage only, never standalone diagnosis |
| UWM Wound Segmentation (`uwm-bigdata/wound-segmentation`) | Clinical wound photographs + binary masks | Public research repository | Trained & evaluated `checkpoints/wound_unet.pt` (`208` train / `52` held-out test images from `1,162` paired repo frames) via `ml/woundlens/train_real_wounds.py` | Skin-tone & lighting bias; requires scale marker for calibrated area in cm2 |
| Official Indian Public Health Portals | PM-JAY, AB-ArK, PMBJP, NHM, PMNDP, RAN | Public government information portals | SchemeBridge source-backed catalogue | Never guarantee eligibility; shows official URL & verification status |
