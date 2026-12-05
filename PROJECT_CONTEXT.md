# AYUSETHU — Project Context

- **Product Name**: AYUSETHU (*Bridging Lives. Connecting Care.*)
- **Baseline Engineering Specification**: `RAD_RELAY_Complete_Project_Dossier.pdf` (21 pages; historical references preserved where relevant).
- **Developer Ownership**: Independent single-developer full-stack implementation covering frontend, backend, database, security, CV/ML/DL/ANN, and deployment configuration.
- **Hardware & Runtime Audit**:
  - OS: Windows
  - Python: `3.14.5` (`torch 2.12.1+cpu`, `torchvision 0.27.1+cpu`, `cv2 5.0.0`, `numpy 2.5.0`, `PIL 12.3.0`)
  - GPU: NVIDIA GeForce RTX 5050 Laptop GPU (`8151 MiB` total VRAM); note current PyTorch install is `+cpu` wheel.
  - Disk: ~198 GB free on `E:\`
  - Docker: Not installed in current environment.
- **External Credentials Audit**: No cloud secrets configured in environment (`DATABASE_URL`, `REDIS_URL`, `FIREBASE_*`, `SMTP_*`, `MINIO_*`, `ORTHANC_*`, `HF_TOKEN` absent). Local SQLite, AES-256-GCM encrypted disk storage, and TTL ephemeral memory store provide working local execution while cloud/service adapters remain ready for credential injection.
- **Anatomical Visual Archives**: 4 verified ZIP archives (`5c1a7e6d`, `7a21b095`, `9aa1c556`, `caf98067`) converted safely into WebP sequences under `apps/web/public/frames/`.
