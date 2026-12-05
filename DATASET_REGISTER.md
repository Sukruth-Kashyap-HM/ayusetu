# AYUSETHU — Dataset & Source Catalogue Register

| Dataset / Source | Modality / Domain | Licence & Access Terms | Use in AYUSETHU | Limitations & Leakage Controls |
|---|---|---|---|---|
| User-supplied anatomical archives (`5c1a7e6d`, `7a21b095`, `9aa1c556`, `caf98067`) | WebP scroll-driven educational frames | Project-supplied visual assets | Editorial landing & anatomical chapter visualisations | Explicitly labelled illustrative; never live patient telemetry |
| Synthetic DICOM / `pydicom` test objects | DICOM CT / CR / MR test headers | Generated locally for automated tests | CareLink chunked transfer, SHA-256 verification, DICOM metadata tests | Clearly labelled synthetic |
| Non-identifying CareLink telemetry | Numeric throughput, RTT, chunk size, retry counts | Generated deterministic/simulated network profiles | CareLink ANN vs Ridge baseline experiment (`ml/carelink_ann/experiment.py`) | Temporal train/test split; never mixes medical or user IDs |
| MIMIC-CXR / NIH ChestX-ray14 | Chest radiographs | Credentialed / specific dataset terms apply | Target dataset for `ml/cxr/train.py` | Must split strictly by patient ID; currently `Blocked by dataset access` |
| Public Wound Segmentation datasets | Wound photos + binary masks | Dataset-specific research licences | Target dataset for `ml/woundlens/train.py` | Skin-tone & lighting bias; requires scale marker for physical area |
| Official Indian Public Health Portals | PM-JAY, AB-ArK, PMBJP, NHM, PMNDP, RAN | Public government information portals | SchemeBridge source-backed catalogue | Never guarantee eligibility; shows official URL & verification status |
