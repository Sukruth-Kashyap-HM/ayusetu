# RAD-RELAY Backend & ML Integration Requirements

The frontend API client (`apps/web/src/services/api/client.ts` and `endpoints.ts`) is typed against the dossier §13 API catalogue and sends `Authorization: Bearer <Firebase ID Token>` plus `X-Request-ID` and `Idempotency-Key` headers.

## Dossier §13 Endpoints (Wired in `endpoints.ts`)

| Method & Path | Purpose |
|---|---|
| `POST /api/v1/auth/session` | Exchange/validate Firebase token; return backend-enforced roles & facility scope |
| `GET /api/v1/facilities` | List authorised facilities & destinations |
| `POST /api/v1/studies/import` | Register imported DICOM study (Orthanc / STOW-RS) |
| `GET /api/v1/studies/{id}` | Study metadata, series/instance tree & validation warnings |
| `POST /api/v1/transfers` | Create persisted transfer manifest & chunk policy |
| `GET /api/v1/transfers/{id}` | Transfer state, progress & missing chunks |
| `PUT /api/v1/transfers/{id}/objects/{oid}/chunks/{n}` | Idempotent chunk upload with `X-Chunk-SHA256` verification |
| `POST /api/v1/transfers/{id}/resume` | Reconcile client/server manifest & return missing chunk indices |
| `POST /api/v1/transfers/{id}/verify` | Finalise whole-object SHA-256 verification |
| `POST /api/v1/transfers/{id}/acknowledge` | Record authenticated specialist receipt acknowledgement |
| `POST /api/v1/ai/jobs` | Queue versioned AI task (`cxr_classification`, `modality_routing`, `grounded_summary`, etc.) |
| `GET /api/v1/ai/jobs/{id}` | Poll inference job status, provenance & artifact URLs |
| `GET /api/v1/audit/events` | Paginated, authorised append-only audit log |
| `POST /api/v1/wound/analyse` | WoundLens CNN/U-Net adapter |
| `GET /api/v1/records` | List authorised HealthBridge documents |
| `POST /api/v1/shares` | Create consent-scoped share grant with expiry & revocation ID |
| `GET /api/v1/schemes` | Curated, source-backed SchemeBridge catalogue |
| `POST /api/v1/followups` | Create follow-up reminder/appointment |

## Proposed Collection Endpoints (Used by `services/queries.ts`)

To populate list views without hardcoding fixtures once the backend goes live, expose:
- `GET /api/v1/studies`
- `GET /api/v1/transfers`
- `GET /api/v1/shares`
- `GET /api/v1/followups`
- `GET /api/v1/notifications`
- `GET /api/v1/goals`
- `GET /api/v1/medications`
- `GET /api/v1/wound/entries`
- `GET /api/v1/grievances`
- `POST /api/v1/auth/verify-otp` (server-side challenge verification)

## Security Rules

1. Never expose backend secrets or service keys in `VITE_*` variables.
2. When `VITE_API_BASE_URL` is configured (`VITE_DEMO_MODE=false`), failed API calls surface explicit errors rather than silently falling back to demo data.
3. Privileged roles (`clinician`, `facility_operator`, `facility_admin`, `ai_reviewer`) must be verified via Firebase token claims / PostgreSQL RLS server-side.
