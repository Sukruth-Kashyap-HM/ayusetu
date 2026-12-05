# AYUSETHU — Security Report & Threat Verification

## Controls Implemented
- **Identity & Sessions**: Firebase ID token verification adapter (`firebase_admin`) + local HMAC-SHA256 signed revocable sessions stored in DB (`user_sessions`). Logout revokes the active session and clears ephemeral AI chat.
- **Role-Based Access Control (Deny-by-Default)**: Signup prevents self-granting `clinician`, `facility_operator`, `facility_admin`, or `ai_reviewer` privileges (requires administrative/backend authorisation). Every protected route enforces actor ownership or facility membership.
- **Cryptographic OTP & RFC 6238 TOTP MFA**: Email OTP enforces 30s resend cooldown, 10-minute TTL, single-use, invalidates prior unconsumed challenges, and stores keyed HMAC-SHA256 verifiers; authenticator TOTP secrets are AES-256-GCM encrypted at rest alongside HMAC-hashed single-use backup codes.
- **AES-256-GCM Envelope Encryption**: Every document stored in the HealthBridge vault generates a fresh 256-bit DEK and unique 96-bit nonce via `AESGCM`, wrapped with the configured KEK (`KEY_ENCRYPTION_CONFIGURATION` / dev ephemeral-local key persisted only in local `.vault_kek` outside Git).
- **Upload & Archive Security**: Strict allowlist of MIME types & magic bytes; executable/script payloads rejected; ZIP anatomical extractor verifies against `..`, absolute paths, drive letters, and uncompressed size limits.
- **CareLink Integrity**: Per-chunk `X-Chunk-SHA256` validation, idempotency keys, whole-object SHA-256 verification, and tamper rejection recorded to hash-chained `audit_events`.
- **AI & Prompt-Injection Defense**: Uploaded document snippets are wrapped in untrusted-data delimiters; system rules block autonomous diagnosis, prescribing, and instruction overrides.
- **HTTP Security Headers & Rate Limiting**: CSP, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, and per-IP/route sliding-window throttling.

## Documented Limitations
- Hash-chained `audit_events` provide tamper-evidence within the application database; true WORM immutability requires external append-only log shipping in production.
- Browser camera access requires HTTPS (or `localhost` / `127.0.0.1` secure context).
- Not certified for HIPAA, DPDP Act compliance, or CDSCO medical-device deployment without independent legal, security, and clinical review.
