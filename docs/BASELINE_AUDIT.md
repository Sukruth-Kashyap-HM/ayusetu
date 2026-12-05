# AYUSETHU / RAD-RELAY — Baseline Repository & System Audit

**Generated before PASS 2 repairs** · Repository: `https://github.com/Sukruth-Kashyap-HM/ayusetu` (`main`)

## 1. Baseline Test Results (Executed Pre-Repair)

| Suite | Command | Result |
|---|---|---|
| FastAPI Backend | `cd "e:\GAT HACKATHON\apps\api"; python -m pytest -v` | **6 passed, 1 warning in 4.53s** |
| ML / CV / DL / ANN | `cd "e:\GAT HACKATHON"; python -m pytest -v ml/tests/test_ml_pipelines.py` | **5 passed in 9.53s** |
| Frontend Typecheck | `cd "e:\GAT HACKATHON\apps\web"; npm run typecheck` | **0 errors** (`tsc -b`) |
| Frontend Unit Tests | `cd "e:\GAT HACKATHON\apps\web"; npm test` | **3 files, 11 passed in 5.28s** (`vitest run`) |

## 2. Installed Python Packages & Missing Credentials Audit

- **Installed Python packages verified:** `torch`, `torchvision`, `cv2` (OpenCV), `pydicom`, `sklearn`, `reportlab`, `aiosmtplib`, `alembic`, `httpx`.
- **Optional Python SDK packages absent:** `groq`, `google.genai`, `google.generativeai`, `pyotp` (we can implement standard `httpx` REST adapters for Groq/Gemini and RFC 6238 HMAC-SHA1 TOTP with stdlib `hmac`/`hashlib`/`base64` with zero third-party SDK risk).
- **Environment variables currently unset (names only):** `DATABASE_URL`, `REDIS_URL`, `GROQ_API_KEY`, `GEMINI_API_KEY`, `GOOGLE_API_KEY`, `HF_TOKEN`, `FIREBASE_PROJECT_ID`, `SMTP_HOST`, `SMS_API_KEY`, `MINIO_ENDPOINT`, `ORTHANC_BASE_URL`, `TURN_URLS`.

## 3. Feature Inventory (Pre-Repair Baseline)

| Feature | Frontend | Backend | Database | External dependency | Existing tests | Actual status |
|---|---|---|---|---|---|---|
| Landing & 4 Anatomical Sequences | `LandingPage.tsx`, `AnatomicalFrameSequence.tsx` | Static assets (`public/frames/`) | None | None | Vitest + Browser QA | Tested and working |
| Auth & Email OTP | `AuthPage.tsx`, `VerifyOtpPage.tsx` | `auth.py` (signup, login, logout, sessions, OTP) | `users`, `user_sessions`, `otp_challenges`, `consent_records` | Firebase Admin / SMTP | Backend pytest (`test_auth_security_rbac_logout_and_persistence`, `test_otp_rate_and_invalid_rejected`) | Implemented (missing TOTP MFA, backup codes, SMS adapter, OTP cooldown) |
| Dashboard & Measurements | `DashboardPage.tsx` | `/api/v1/measurements` | `health_measurements` | None | Browser QA | Tested and working |
| Mobile LAN Connectivity | `env.ts` (hardcoded `127.0.0.1:8000`) | `main.py` CORS fixed localhost; no `/network-info` | None | Local Wi-Fi / HTTPS | None | **Broken for remote phone over LAN** |
| CareLink Relay & P2P | `CareLinkPage.tsx` (`createTransfer` stores local stub!) | `transfers.py` + basic WS forwarder | `transfers`, `transfer_chunks` | Coturn STUN/TURN | Backend pytest covers chunk/resume/verify/ack | **Partially broken** (frontend `createTransfer` didn't upload real chunks; missing `/cancel`, `/ice-config`, transfer QR pairing, WebRTC DataChannel client) |
| Camera Pairing | `MobileCameraPairPage.tsx`, `DashboardPage.tsx` | `camera.py` | `camera_pair_sessions` | HTTPS for mobile `getUserMedia` | Backend pytest (`test_camera_pair...`) | Works on localhost; QR URL fails on mobile if laptop is on `localhost` |
| HealthBridge Vault | `HealthBridgePage.tsx` | `documents.py` (AES-256-GCM) | `medical_documents`, `share_grants` | MinIO (optional) | Backend pytest (`test_encrypted_vault_idor_and_share_revocation`) | Tested and working |
| DICOM & Viewer | `ImagingViewerPage.tsx`, `RadiologyPage.tsx` | `studies.py` (`pydicom`) | `studies` | Orthanc / OHIF (optional) | Backend pytest | Implemented |
| WoundLens & CXR AI | `WoundLensPage.tsx`, `RadiologyPage.tsx` | `ai.py` (`/wound/analyse`, PDF) | `ai_jobs` | Licensed wound & CXR datasets | ML pytest + API pytest | OpenCV CV ready; UNet/DenseNet inference endpoints need checkpoint inference wiring & `/cxr/analyse` |
| AI Assistant (Groq/Gemini/MedGemma) | `AssistantPage.tsx` | `assistant.py` (RAM TTL chat) | `persistent_health_facts` | `GROQ_API_KEY` / `GEMINI_API_KEY` / `HF_TOKEN` | ML guardrails test + API test | Missing Groq & Gemini adapters & `/prescription-extract` |
| Personal Pages (Appointments, Goals, Notifications, Profile, Settings) | `PersonalPages.tsx` | Partial (`/appointments`, `/followups`, `/notifications`) | `appointments`, `followups`, `notifications` | None | None | **Incomplete** (`useGoals`/`useMedications` return `[]`, read/revoke toggles client-only, Profile/Settings don't persist profile updates) |
| Privacy & Security Centre | `PrivacySecurityPage.tsx` | `/privacy/export`, `/privacy/delete-account`, `/shares` | `audit_events`, `share_grants` | None | Backend pytest (`test_privacy`) | UI toggles (`mfaRequested`, `aiConsent`, `revoked`) client-only; no TOTP enroll UI |
| Specialists & Hospitals | `SpecialistsPage.tsx` | `/specialists`, `/specialists/onboard` | `specialist_profiles` | NMC / ABDM / Public directories | None | Missing grounded hospitals endpoint, admin verification endpoint, filters & favourites |
| Alembic Database Migrations | — | `alembic/env.py` | All SQLAlchemy tables | Neon PostgreSQL / SQLite | None | **`alembic/versions/` empty (0 migrations)** |

## 4. Confirmed Broken / Incomplete Items Scheduled for Immediate Repair
1. Mobile-to-laptop LAN URL resolution (`env.ts`, QR modal URL, CORS for LAN origins, `/api/v1/system/network-info`, diagnostics script).
2. CareLink real frontend chunk upload/resume/verify/acknowledge + WebRTC `RTCPeerConnection` DataChannel & `/ice-config` + `/cancel` + receiver QR pairing.
3. RFC 6238 TOTP MFA + encrypted secrets + hashed single-use backup codes + 30s OTP resend cooldown + SMS OTP adapter.
4. Complete CRUD for Goals, Medication Reminders, Appointments status, Notification read state, User profile updates, Privacy & Security real API wiring.
5. Groq & Gemini async `httpx` provider abstraction with fallback, retry, prescription extraction safety, `/cxr/analyse`, and real WoundUNet / DenseNet checkpoint execution.
6. Grounded public Hospital & Telemedicine Portal directory (`/api/v1/hospitals`), Specialist admin verification workflow, and initial Alembic migration (`0001`).
