# AYUSETHU — Full System Repair & Verification Report

## 1. What Was Broken (Verified in Baseline Audit)
- Mobile browsers on a phone could not reach the laptop backend because `apps/web/src/lib/env.ts` passed `127.0.0.1:8000` verbatim and CORS allowed only `localhost`/`127.0.0.1`.
- CareLink `createTransfer` in `CareLinkPage.tsx` wrote a 25% simulated stub into IndexedDB rather than creating server manifests and uploading verified SHA-256 chunks, lacked `/cancel`, `/ice-config`, transfer receiver QR pairing, and browser `RTCPeerConnection` DataChannel logic.
- Authentication lacked RFC 6238 TOTP MFA, single-use backup codes, 30-second OTP resend cooldown, SMS delivery abstraction, and profile update endpoints.
- Personal pages (`GoalsPage`, `Medications`, `NotificationsPage`, `PrivacySecurityPage`, `ProfilePage`, `SettingsPage`) used client-only toggles or returned empty live arrays because `/goals`, `/medications`, `/consents`, and MFA endpoints were missing or disconnected.
- AI integration lacked Groq and Gemini REST adapters with fallback, prescription extraction safety endpoints, `/cxr/analyse` Grad-CAM API execution, and checkpoint-driven `WoundUNet` execution in `/wound/analyse`.
- `apps/api/alembic/versions/` was empty, `alembic.ini` missed `qualname` logging keys (causing `KeyError: 'qualname'`), and `alembic/script.py.mako` was missing.
- `SpecialistsPage` had no grounded public hospital directory or administrative verification workflow.

## 2. What Was Fixed
- **Mobile LAN Connectivity & Diagnostics**: Dynamic loopback-to-LAN host rewriting in `env.ts` + `client.ts`, `/api/v1/system/network-info`, development-only RFC1918 CORS regex in `main.py`, QR LAN URL resolution in `DashboardPage.tsx`, HTTP camera-sheet fallback note in `MobileCameraPairPage.tsx`, `scripts/lan-diagnostics.ps1`, and `docs/MOBILE_LAN_SETUP.md`.
- **CareLink + WebRTC Signalling**: `webrtc.ts` (`WebRTCDataChannelClient`), upgraded `/ws/carelink/{session_id}` peer room broker, `/ice-config`, `/cancel`, `/pair`, `/pair/{token}/confirm`, `/download`, pagination, and full real chunk upload/resume/verify/acknowledge UI in `CareLinkPage.tsx`.
- **TOTP MFA & Auth Hardening**: `totp.py`, `sms.py`, encrypted `UserMfaSecret` + HMAC `MfaBackupCode` tables, 30s OTP resend cooldown, login MFA challenge enforcement, `/auth/profile` patch, and full `PrivacySecurityPage.tsx` integration.
- **Groq, Gemini & CV/DL/ANN**: `ai_providers.py` (`groq` -> `gemini` fallback, exponential backoff retry, zero PHI logging), `assistant.py` integration, `/ai/providers/health`, `/ai/prescription-extract`, checkpoint-driven `WoundUNet` mask & `ChestXrayDenseNet` Grad-CAM PNG endpoints, `ml/cv/quality.py` v1.1 (`contrast`, `orientation`, `retake_recommended`), and `ml/carelink_ann/experiment.py` chunk policy comparison.
- **Grounded Discovery & Personal CRUD**: Curated public Indian hospital portal directory (`/api/v1/hospitals`), admin-only `/specialists/{id}/verify`, specialist filters & favourites, plus `/goals`, `/medications`, `/appointments/{id}`, `/followups/{id}`, and `/notifications/{id}/read`.
- **Database Migrations**: Fixed `alembic.ini`, added `alembic/script.py.mako`, generated initial migration `45309aa66717`, and verified `alembic upgrade head` in automated tests.

## 3. Files Changed / Added
- **Docs & Scripts**: `docs/BASELINE_AUDIT.md`, `docs/MOBILE_LAN_SETUP.md`, `docs/AI_PROVIDER_SETUP.md`, `docs/DATASET_TRAINING_GUIDE.md`, `docs/REPAIR_REPORT.md`, `scripts/lan-diagnostics.ps1`, updated root governance docs (`IMPLEMENTATION_STATUS.md`, `MODEL_REGISTRY.md`, `TEST_RESULTS.md`, `KNOWN_LIMITATIONS.md`, `SECURITY_REPORT.md`, `API_CONTRACTS.md`, `DATASET_REGISTER.md`).
- **Backend (`apps/api/`)**: `.env.example`, `alembic.ini`, `alembic/script.py.mako`, `alembic/versions/45309aa66717_initial_ayusethu_schema.py`, `app/main.py`, `app/core/{config.py,security.py,totp.py,sms.py,ai_providers.py}`, `app/db/models.py`, `app/api/v1/{system.py,auth.py,transfers.py,ai.py,assistant.py,connected.py}`, `tests/test_ayusethu_api.py`.
- **ML (`ml/`)**: `ml/cv/quality.py`, `ml/carelink_ann/experiment.py`, `ml/carelink_ann/benchmark_results.json`.
- **Frontend (`apps/web/`)**: `.env.example`, `src/lib/env.ts`, `src/types/domain.ts`, `src/services/api/{client.ts,endpoints.ts}`, `src/services/queries.ts`, `src/services/carelink/webrtc.ts`, `src/features/dashboard/DashboardPage.tsx`, `src/features/carelink/{CareLinkPage.tsx,MobileCameraPairPage.tsx}`, `src/features/security/PrivacySecurityPage.tsx`, `src/features/personal/PersonalPages.tsx`, `src/features/clinician/SpecialistsPage.tsx`.

## 4. Tests Actually Executed & Passed / Failed
- `apps/api`: `12 passed, 1 warning in 18.13s` (0 failed) — note `test_groq_gemini_fallback_and_prescription_safety` uses `httpx.MockTransport` and `test_wound_unet_and_densenet_gradcam_real_checkpoint_inference` uses temporary `.pt` checkpoints.
- `ml/tests/test_ml_pipelines.py`: `5 passed in 9.22s` (0 failed).
- `ml/carelink_ann/experiment.py`: executed cleanly (`PyTorch MLP MAE=0.2431 Mbps, RMSE=0.3118 Mbps, chunk accuracy=0.9333` on synthetic telemetry split).
- `scripts/lan-diagnostics.ps1`: **7/7 LAN checks passed** over Wi-Fi IPv4 `10.166.168.101`.
- `apps/web`: `tsc -b` (0 errors), `oxlint` (0 errors), `vitest run` (`11/11` passed), `vite build` clean.
- Live Browser QA (`127.0.0.1:4173`): all inspected routes passed with 0 console errors and 0 HTTP 5xx responses.

## 5. Services Confirmed Working
- Local FastAPI (`0.0.0.0:8000`) with SQLite + AES-256-GCM encrypted vault + TTL ephemeral RAM chat.
- Prebuilt React/Vite PWA (`0.0.0.0:4173`).
- CareLink resumable chunk relay, SHA-256 verification, WebSocket signalling room broker (`/ws/carelink/{session_id}`), and RFC 6238 TOTP MFA.

## 6. Credentials Still Missing (Names Only)
- `DATABASE_URL`, `DATABASE_MIGRATION_URL`, `REDIS_URL`, `CHAT_REDIS_URL`
- `GROQ_API_KEY`, `GEMINI_API_KEY`, `HF_TOKEN`, `VERTEX_AI_ENDPOINT`
- `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY`, `GOOGLE_APPLICATION_CREDENTIALS`
- `SMTP_HOST`, `SMTP_USERNAME`, `SMTP_PASSWORD`, `SMS_PROVIDER`, `SMS_API_KEY`
- `MINIO_ENDPOINT`, `MINIO_ACCESS_KEY`, `MINIO_SECRET_KEY`, `ORTHANC_URL`, `TURN_URL`, `TURN_USERNAME`, `TURN_CREDENTIAL`

## 7. Models Trained vs Awaiting Datasets
- **Trained / Evaluated locally:** `ayusethu-carelink-ann` (PyTorch MLP benchmark on synthetic telemetry) and deterministic OpenCV quality v1.1 (`ayusethu-cv-quality`).
- **Ready architectures & inference APIs awaiting licensed dataset checkpoints:** `ayusethu-wound-unet` (`ml/woundlens/`) and `ayusethu-cxr-densenet121` (`ml/cxr/`). Both run end-to-end when checkpoints exist and honestly return `model_unavailable` when absent.

## 8. CareLink & Mobile-to-Laptop Test Results
- Deterministic API tests verified chunk upload, corrupt chunk rejection (`400`), resume missing chunk reporting (`[1]`), final SHA-256 verification, specialist acknowledgement, cancellation, transfer QR pairing confirmation, ICE config, and WebSocket SDP relay between two clients.
- `scripts/lan-diagnostics.ps1` verified mobile-reachable Wi-Fi IPv4 `10.166.168.101:8000` and `:4173`, CORS preflight, encrypted file upload, camera QR token issue, and WebSocket handshake. Live browser QA verified the generated camera QR code embeds `http://10.166.168.101:4173/camera-pair/...`.

## 9. Database Migration Status
- Alembic migration `45309aa66717_initial_ayusethu_schema.py` generated cleanly and verified via `alembic upgrade head` against a fresh temporary SQLite database in `test_alembic_upgrade_head_and_account_deletion`.

## 10. Remaining Blockers & Next Actions
1. Add real `GROQ_API_KEY` / `GEMINI_API_KEY` (and optional `HF_TOKEN`, `SMTP_*`, `SMS_API_KEY`, `DATABASE_URL`, `REDIS_URL`, `TURN_URL`) to `apps/api/.env` for live cloud inference, persistent Postgres/Redis, and real OTP delivery.
2. Serve frontend + backend behind an HTTPS reverse proxy (e.g., Caddy or Cloudflare Tunnel) if testing live `getUserMedia` camera streaming directly from a remote phone.
3. Supply licensed FUSeg/AZH wound and credentialed MIMIC-CXR / NIH ChestX-ray14 datasets to train `checkpoints/wound_unet.pt` and `checkpoints/cxr_densenet121.pt` per [`DATASET_TRAINING_GUIDE.md`](./DATASET_TRAINING_GUIDE.md).
