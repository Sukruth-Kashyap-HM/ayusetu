# AYUSETHU — System Architecture

Preserves the baseline engineering architecture from `RAD_RELAY_Complete_Project_Dossier.pdf` (§10–12):

```text
React 19 PWA + Workbox + IndexedDB (`apps/web`)
   │  HTTPS / WebSocket / SSE (Bearer Firebase ID Token or signed session)
   ▼
FastAPI Application Layer (`apps/api`)
   ├── Security middleware: Request-ID, CSP/HSTS/nosniff headers, rate limiter
   ├── Identity & Consent: Firebase Admin verifier + local session/OTP fallback, T&C/Privacy/AI consent log
   ├── Durable DB: Neon PostgreSQL (SQLAlchemy 2 + Alembic) / SQLite local dev fallback
   ├── Ephemeral Memory: Redis (backup disabled, TTL 1800s) / RAM TTL fallback for temporary AI chat
   ├── Encrypted Vault: MinIO / AES-256-GCM envelope-encrypted private storage (`AESGCM` + wrapped DEKs)
   ├── Medical Imaging: Orthanc DICOMweb (`STOW-RS`, `QIDO-RS`, `WADO-RS`) + `pydicom` parser + OHIF/Cornerstone3D boundary
   ├── CareLink Relay: Persisted manifest + idempotent chunk protocol + SHA-256 verification + WebRTC signalling + QR pairing
   └── ML / CV / DL Runtime (`ml/`): OpenCV quality, U-Net WoundLens, DenseNet CXR + Grad-CAM, CareLink ANN, MedGemma/MedSigLIP guardrails
```

## Service Boundaries

1. **Identity & Facility API**: Owns users, roles, facility memberships, sessions, and OTP challenges. Never stores plaintext passwords or OTPs.
2. **Transfer Service (CareLink)**: Owns transfer state machine (`CREATED → MANIFEST → QUEUED_OFFLINE → TRANSFERRING → PAUSED → RESUMING → VERIFYING → RECEIVED → ACKNOWLEDGED`), chunk hashes, and receipt acknowledgements (separate from clinical review).
3. **Document Vault (HealthBridge)**: Stores encrypted bytes outside the relational DB; PostgreSQL keeps metadata, hashes, OCR fields, and ShareGrants.
4. **AI Workers**: Run versioned inference with explicit provenance and disclaimers. Transfer reliability never blocks on AI availability.
