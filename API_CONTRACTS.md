# AYUSETHU — API Contracts

OpenAPI documentation is served automatically by FastAPI at `/openapi.json` and `/docs`.

## Auth, Verification & Privacy
- `POST /api/v1/auth/signup` — Register user, require Terms & Privacy acknowledgement, optional AI consent; prevents self-granting privileged clinical roles.
- `POST /api/v1/auth/login` — Authenticate and create revocable session (`session_id`, JWT).
- `POST /api/v1/auth/logout` — Revoke current session and wipe active temporary chat state.
- `POST /api/v1/auth/session` — Validate Firebase ID token (when configured) or active session and return backend-enforced roles & facility scope.
- `POST /api/v1/auth/otp/request` & `POST /api/v1/auth/otp/verify` — Cryptographic email OTP challenge (HMAC-SHA256 verifier, single-use, attempt-limited, rate-limited, never returned in response).
- `GET /api/v1/auth/sessions` & `DELETE /api/v1/auth/sessions/{id}` — Active session management.
- `GET /api/v1/privacy/export` — Machine-readable JSON export of user profile, measurements, facts, consents, records metadata, and audit history.
- `POST /api/v1/privacy/delete-account` — Re-authenticated account deletion workflow.

## Health Measurements & Consented Facts
- `GET /api/v1/measurements` & `POST /api/v1/measurements` — Store/list real recorded BP, glucose, weight, heart rate, SpO2 (`value`, `unit`, `source`, `recorded_at`).
- `GET /api/v1/health-facts`, `POST /api/v1/health-facts`, `PATCH /api/v1/health-facts/{id}`, `DELETE /api/v1/health-facts/{id}` — Explicit user-confirmed durable health facts.

## HealthBridge (Encrypted Document Vault)
- `GET /api/v1/records`, `POST /api/v1/records/upload`, `GET /api/v1/records/{id}/download`, `PATCH /api/v1/records/{id}`, `DELETE /api/v1/records/{id}`
- `GET /api/v1/shares`, `POST /api/v1/shares`, `POST /api/v1/shares/{id}/revoke`

## DICOM Studies, CareLink & Camera Pairing
- `GET /api/v1/studies`, `POST /api/v1/studies/import`, `GET /api/v1/studies/{id}`
- `GET /api/v1/transfers`, `POST /api/v1/transfers`, `GET /api/v1/transfers/{id}`
- `PUT /api/v1/transfers/{id}/objects/{oid}/chunks/{n}` — Idempotent chunk upload with `X-Chunk-SHA256` verification
- `POST /api/v1/transfers/{id}/resume`, `POST /api/v1/transfers/{id}/verify`, `POST /api/v1/transfers/{id}/acknowledge`
- `WS /ws/carelink/{session_id}` — Authenticated WebRTC SDP/ICE signalling
- `POST /api/v1/camera/pair`, `GET /api/v1/camera/pair/{token}`, `POST /api/v1/camera/pair/{token}/upload`, `DELETE /api/v1/camera/pair/{token}`

## Multimodal AI, Ephemeral Assistant & PDF Reports
- `POST /api/v1/wound/analyse`, `POST /api/v1/ai/jobs`, `GET /api/v1/ai/jobs/{id}`, `GET /api/v1/models`
- `POST /api/v1/reports/pdf` — Downloadable ReportLab PDF research report stored in encrypted vault
- `POST /api/v1/assistant/chat`, `DELETE /api/v1/assistant/chat/{session_id}` — Ephemeral TTL chat (never persisted in PostgreSQL/SQLite)

## Connected Care & System
- `GET /api/v1/specialists`, `POST /api/v1/specialists/onboard`
- `GET /api/v1/appointments`, `POST /api/v1/appointments`, `GET /api/v1/followups`, `POST /api/v1/followups`
- `GET /api/v1/schemes`, `GET /api/v1/grievances`, `POST /api/v1/grievances`
- `GET /api/v1/notifications`, `POST /api/v1/notifications/read-all`, `GET /api/v1/notifications/stream` (SSE)
- `GET /api/v1/audit/events`
- `GET /health`, `GET /ready`
