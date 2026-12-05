# AYUSETHU — Requirements Traceability Matrix

| Spec Section | Requirement | Implementation Path | Status |
|---|---|---|---|
| Dossier §1–2 | Problem statement & non-diagnostic safety boundaries | `apps/web/src/components/feedback/states.tsx`, `ml/llm/guardrails.py` | Implemented |
| Dossier §4 / Prompt §19 | DICOM ingest, Study/Series/SOP UID preservation | `apps/api/app/api/v1/studies.py`, `apps/web/src/features/imaging/ImagingViewerPage.tsx` | In progress |
| Dossier §5–6 / Prompt §28 | Offline-first chunked transfer, SHA-256, resume, acknowledgement | `apps/api/app/api/v1/transfers.py`, `apps/web/src/features/carelink/CareLinkPage.tsx` | In progress |
| Prompt §4–5 | AYUSETHU rebrand, bridge+heart SVG, 60-30-10 Polar/Glacier/Red | `apps/web/src/components/glass/logo.tsx`, `apps/web/src/styles/globals.css` | In progress |
| Prompt §6 | 4 safe anatomical ZIP sequences with Canvas ScrollTrigger | `scripts/prepare_anatomical_frames.py`, `AnatomicalFrameSequence.tsx` | In progress |
| Prompt §8–12 | Modular FastAPI, env validation, auth, consent, durable DB | `apps/api/app/` | In progress |
| Prompt §13 / §51 | Cinematic dashboard hero, floating pill nav, real measurements | `apps/web/src/features/dashboard/DashboardPage.tsx` | In progress |
| Prompt §14 / §38 | AES-256-GCM encrypted document vault, file validation | `apps/api/app/core/security.py`, `apps/api/app/api/v1/documents.py` | In progress |
| Prompt §15–21 | OpenCV quality, U-Net, CXR DenseNet, CareLink ANN, Model Registry | `ml/` | In progress |
| Prompt §22–26 | MedGemma adapter, ephemeral TTL chat, consented health facts, guardrails | `apps/api/app/api/v1/assistant.py`, `ml/llm/guardrails.py` | In progress |
| Prompt §27 | Mobile-to-laptop QR camera companion workflow | `apps/api/app/api/v1/camera.py`, `apps/web/src/features/carelink/MobileCameraPairPage.tsx` | In progress |
| Prompt §29–35 | Opt-in specialists, PDF reports, SSE notifications, i18n, voice, SchemeBridge, CommunityCare | `apps/api/app/api/v1/connected.py`, `apps/web/src/features/` | In progress |
| Prompt §36–41 | Security headers, rate limit, hash-chained audit, privacy export & deletion | `apps/api/app/core/security.py`, `apps/api/app/api/v1/connected.py` | In progress |
