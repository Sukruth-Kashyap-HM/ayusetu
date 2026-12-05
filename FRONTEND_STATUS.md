# RAD-RELAY Frontend Status

Last updated: 2026-12-05

## 1. Implemented Features

- **Design System & Theme Engine**: Obsidian Teal (`#07161C`), Deep Ocean (`#102B36`), Aurora Cyan (`#37D8C5`), Electric Blue (`#398CFF`), Pearl White (`#F4F8FF`), Space Grotesk / Plus Jakarta Sans / JetBrains Mono typography, dark/light/system themes, liquid-glass surfaces, keyboard focus rings, and reduced-motion support.
- **Cinematic 3D Landing Page (`/`)**: Procedural WebGL **RAD-RELAY Medical Intelligence Core** (translucent outer shell, glowing cyan core, orbital rings, procedural ECG wave, connected network nodes, diagnostic layers, and transfer packets) driven by GSAP ScrollTrigger across Hero + Chapters 1–5, with WebGL failure/reduced-motion static SVG fallback.
- **Glassy Authentication (`/auth/login`, `/auth/signup`, `/auth/verify-otp`, `/auth/forgot-password`)**: Morphing glass login/signup card with Zod validation, password strength meter, role selection with backend-authorisation notice, required Terms/Privacy & optional AI consent checkboxes, Google/Email Firebase adapter, honest unconfigured state, and Glassy OTP challenge screen with cell paste/keyboard navigation & animated verification preview.
- **Responsive App Shell (`/app/*`)**: Expandable liquid-glass desktop sidebar (collapsed icon rail ↔ full nav, `Ctrl+K` command jump, persisted state, tooltips), floating pill mobile bottom dock with rising active orb and Scan bottom sheet, plus language switcher (`en`, `hi`, `kn`).
- **Patient Dashboard (`/app`)**: Time-of-day greeting, connectivity/queue status, quick actions, active CareLink transfers, follow-ups, recent records, AI/WoundLens summary, interactive goals, medications, scheme highlights, and notifications.
- **WoundLens (`/app/woundlens`)**: `getUserMedia` camera capture with front/rear camera switching, file upload, framing/scale-reference guidance, resolution pre-check, comparison slider, Recharts visible-area timeline (labelled fixture), and mandatory AI safety disclaimers.
- **Radiology AI (`/app/radiology`)**: Chest X-ray & DICOM file staging, modality routing, model selection, explicit unsupported-modality / unavailable-model states, Grad-CAM toggle warning, and provenance display.
- **Medical Imaging Viewer (`/app/viewer`)**: Standards-aligned OHIF / Cornerstone3D integration boundary (`VITE_OHIF_VIEWER_URL`), study/series tree, DICOM metadata, and specialist notes without fabricating a fake clinical pixel renderer.
- **CareLink (`/app/carelink`)**: Full dossier state machine (`CREATED → MANIFEST → QUEUED_OFFLINE → TRANSFERRING → PAUSED → RESUMING → VERIFYING → RECEIVED → ACKNOWLEDGED`), real IndexedDB persistence across page refreshes, real Web Crypto SHA-256 hashing for local files, QR time-limited pairing with countdown/revocation, and interactive demo simulation controls.
- **HealthBridge (`/app/healthbridge`)**: Folder navigation, search/category filters, drag-and-drop upload, editable OCR fields, chronological timeline, and consent-scoped sharing with expiry & revocation.
- **AI Health Assistant (`/app/assistant`)**: In-memory temporary chat (never persisted to `localStorage`), document context picker, required AI consent toggle, session expiry countdown, stop-generation, and MedGemma/MedSigLIP/OCR adapter readiness.
- **SchemeBridge (`/app/schemebridge`)**: Source-backed public scheme catalogue, state & criteria filters, interactive document checklists, official portal links, pending-verification tracking, and non-guarantee notice.
- **CommunityCare (`/app/communitycare`)**: Follow-up reminders, CHW/caregiver minimum-necessary scope view, hospital/hygiene grievance draft builder, official portal redirection, and user-entered reference tracker.
- **Clinician, Facility, Privacy & Security, and Personal Workspaces**: Specialist review & separate receipt acknowledgement (`/app/clinician`), facility registry & audit log (`/app/facility`), consent/MFA/share-revocation/data-rights (`/app/privacy`), plus `/app/appointments`, `/app/goals`, `/app/notifications`, `/app/profile`, `/app/settings`.

## 2. Demo-Only Functionality

- Synthetic fixture datasets (`src/mocks/fixtures.ts`), all badged `Demo data` in the UI.
- Demo workspace entry and Demo role switcher (`patient`, `clinician`, `chw`, `facility_operator`, `facility_admin`).
- CareLink interactive state transitions (network drop, resume, corrupt chunk test, SHA-256 verification, specialist acknowledgement) persisted locally in IndexedDB.
- Glassy OTP verification animation preview (`Preview OTP animation`).
- Grounded assistant notice and WoundLens synthetic fixture inspection when backend inference is not connected.

## 3. Features Awaiting Backend Integration (FastAPI + Firebase + Neon + Orthanc + MinIO)

- Live Firebase Authentication & server-side ID token / role verification (`POST /api/v1/auth/session`).
- Real server-side OTP / MFA challenge delivery and verification.
- Durable PostgreSQL persistence for studies, chunked transfers, share grants, audit events, follow-ups, and grievance records.
- Orthanc DICOMweb (`STOW-RS`, `QIDO-RS`, `WADO-RS`) + live OHIF / Cornerstone3D viewer URL (`VITE_OHIF_VIEWER_URL`).
- SMTP invitation delivery for HealthBridge sharing and WebRTC signalling/TURN coordination.

## 4. Features Awaiting ML/DL Integration

- WoundLens CNN/U-Net segmentation mask & calibrated area estimation (`POST /api/v1/wound/analyse`).
- Task-specific Chest X-ray classifier & MONAI CT/MRI bundles (`POST /api/v1/ai/jobs`).
- Grounded MedGemma 2 E4B summarisation, MedSigLIP retrieval, and OCR extraction pipelines.

## 5. Known Limitations & Notes

- Hindi (`hi`) and Kannada (`kn`) translation bundles cover navigation chrome; medical content and scheme descriptions require professional translation before clinical/public release.
- Referenced YouTube video (`DJMsXSr1jec`) could not be streamed directly inside the sandbox; the 3D landing page implements the original procedural WebGL Medical Intelligence Core specified in the prompt and dossier.
- Verified command results and browser QA screenshots are recorded after final verification in the final response.
