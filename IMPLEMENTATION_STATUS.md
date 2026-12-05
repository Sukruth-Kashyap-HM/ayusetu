# AYUSETHU — Implementation Status

Allowed status values: `Not started`, `In progress`, `Implemented`, `Tested and working`, `Blocked by credentials`, `Blocked by hardware`, `Blocked by dataset access`, `Requires clinical validation`, `Requires external service approval`.

| Area | Feature / Module | Location | Dependencies | Verification | Status |
|---|---|---|---|---|---|
| Rebranding | AYUSETHU identity, bridge+heart SVG logo, metadata | `apps/web/src/components/glass/logo.tsx`, `index.html` | Vite, Tailwind | Build + Browser QA | Tested and working |
| Palette & UI | 60-30-10 Polar White / Glacier Blue / Racing Red + Dark mode | `apps/web/src/styles/globals.css` | Tailwind CSS v4 | Build + Browser QA | Tested and working |
| Anatomical Media | 4 WebP frame sequences + Canvas ScrollTrigger component | `apps/web/public/frames/`, `AnatomicalFrameSequence.tsx` | PIL, GSAP ScrollTrigger | Script + Browser QA | Tested and working |
| Dashboard Redesign | Cinematic hero + Floating pill nav + Sections A–E | `apps/web/src/features/dashboard/DashboardPage.tsx` | FastAPI `/measurements`, `/records`, `/transfers` | Vitest + Live Browser QA | Tested and working |
| Backend Core | FastAPI app, SQLAlchemy, security headers, rate limit, audit | `apps/api/app/` | FastAPI, SQLAlchemy, Cryptography | Pytest (`6/6`) | Tested and working |
| Database | Durable schema (users, measurements, facts, vault, transfers, audit) | `apps/api/app/db/` | SQLAlchemy SQLite (local) / Neon PostgreSQL (prod) | Pytest (`6/6`) | Tested and working |
| Auth & OTP | Local signed sessions + Firebase ID token adapter + Email OTP | `apps/api/app/api/v1/auth.py` | Local HMAC sessions tested; Firebase Admin / SMTP adapters | Pytest + Live Browser QA | Tested and working |
| HealthBridge Vault | Authenticated upload, AES-256-GCM envelope crypto, OCR, shares | `apps/api/app/api/v1/documents.py` | Cryptography, local vault / MinIO adapter | Pytest (`6/6`) | Tested and working |
| CareLink Relay | Manifest, chunk upload, SHA-256 verify, resume, WebSocket, QR pair | `apps/api/app/api/v1/transfers.py`, `camera.py` | FastAPI, WebSockets, IndexedDB | Pytest + Live Browser QA | Tested and working |
| DICOM & Viewer | `pydicom` study ingest & metadata; OHIF/Cornerstone3D boundary | `apps/api/app/api/v1/studies.py`, `ImagingViewerPage.tsx` | pydicom, Orthanc URL (optional) | Pytest (`6/6`) | Tested and working |
| ML / CV / DL | OpenCV quality, U-Net wound model, DenseNet CXR + Grad-CAM | `ml/cv/`, `ml/woundlens/`, `ml/cxr/` | PyTorch, OpenCV, Torchvision | Pytest (`5/5`) | Implemented |
| CareLink ANN | MLP vs Ridge vs Heuristic throughput/chunk experiment | `ml/carelink_ann/experiment.py` | PyTorch, scikit-learn | Executed benchmark (`MAE=0.2431`, `RMSE=0.3118`) | Tested and working |
| MedGemma / Hosted LLM | Guardrails, prompt-injection defense, HF/Vertex adapter | `ml/llm/guardrails.py`, `apps/api/app/api/v1/assistant.py` | `HF_TOKEN` / `VERTEX_AI_ENDPOINT` | Unit test (`test_llm_guardrails`) | Blocked by credentials |
| Ephemeral Chat & Facts | TTL RAM/Redis chat + consented persistent health facts | `apps/api/app/api/v1/assistant.py`, `health.py` | RAM TTL local / Redis prod, DB | Pytest (`6/6`) | Tested and working |
| External Cloud Infra | Neon DB, Redis Cloud, Firebase Auth, SMTP, MinIO, Orthanc | `apps/api/.env.example`, `infra/docker-compose.yml` | Provider accounts / Docker | Startup & config check | Blocked by credentials |
| Clinical Use | Medical diagnosis, triage, real-patient deployment | Platform-wide | Regulatory, legal, clinical trials | Clinical review | Requires clinical validation |
