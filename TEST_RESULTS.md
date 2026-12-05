# AYUSETHU — Automated Test & Verification Results

*Only actually executed results observed in tool outputs are recorded.*

## 1. Backend Integration & Security Suite (`apps/api`)
- Command: `python -m pytest -v` (in `apps/api`)
- Result: **6 passed, 1 warning in 9.86s** (exit code 0)
- Cases verified:
  - `test_health_and_ready`
  - `test_auth_security_rbac_logout_and_persistence`
  - `test_otp_rate_and_invalid_rejected`
  - `test_encrypted_vault_idor_and_share_revocation`
  - `test_dicom_import_and_carelink_chunk_resume_verify_ack`
  - `test_camera_pair_wound_cv_pdf_ephemeral_chat_and_privacy`

## 2. ML, Computer Vision & Guardrail Suite (`ml/`)
- Command: `python -m pytest -v ml/tests/test_ml_pipelines.py` (in `e:\GAT HACKATHON`)
- Result: **5 passed in 28.13s** (exit code 0)
- Cases verified:
  - `test_opencv_quality_and_blur_detection`
  - `test_wound_unet_forward_and_loss`
  - `test_cxr_densenet_and_real_gradcam`
  - `test_carelink_ann_experiment_runs`
  - `test_llm_guardrails`

## 3. CareLink ANN Telemetry Benchmark (`ml/carelink_ann/benchmark_results.json`)
- Dataset split: 450 temporal training samples / 150 holdout test samples (synthetic telemetry; not hospital RF field telemetry)
- Deterministic baseline: `MAE = 2.529 Mbps`, `RMSE = 2.902 Mbps`
- Ridge baseline: `MAE = 0.2759 Mbps`, `RMSE = 0.3715 Mbps`
- PyTorch MLP: `MAE = 0.2431 Mbps`, `RMSE = 0.3118 Mbps`

## 4. Frontend Typecheck, Lint, Unit Tests & Production Build (`apps/web`)
- Commands: `npm run typecheck; npm run lint; npm test; npm run build` (in `apps/web`)
- `tsc -b`: **0 errors** (exit code 0)
- `oxlint`: **0 errors, 40 warnings** across 68 files
- `vitest run`: **3 test files passed, 11 tests passed (11)** (`utils.test.ts`, `transfer-state.test.ts`, `components.test.tsx`)
- `vite build`: **clean build in 1.93s** (3666 modules transformed)

## 5. Anatomical Sequence Frame Extraction (`scripts/prepare_anatomical_frames.py`)
- Executed safely with path-traversal validation (`0` unsafe archive entries):
  - `living-heart`: 51 WebP frames (`1280x720`, `1820 KB`) + `hero.webp` + `poster.webp`
  - `lungs-airflow`: 56 WebP frames (`1280x720`, `2987 KB`) + `poster.webp`
  - `anatomical-tree`: 48 WebP frames (`1280x720`, `3155 KB`) + `poster.webp`
  - `heart-blood`: 51 WebP frames (`1280x720`, `2603 KB`) + `poster.webp`

## 6. Live Full-Stack Browser QA (`http://127.0.0.1:4173` + `http://127.0.0.1:8000`)
- Verified live FastAPI-backed signup (`Asha Rao`), BP measurement persistence (`120/80 mmHg` surviving reload), QR phone-camera pairing modal, Light/Dark theme switching, `/app/specialists`, `/app/carelink`, `/app/woundlens`, and all 4 anatomical WebP sequences on desktop & mobile viewports.
- Final recheck after `AuthShell` + `NativeSelect` fix confirmed dark translucent glass inputs on `/auth/signup`, single centered native dropdown arrow on both `/auth/signup` Role `<select>` and `/app` header language `<select>`, and zero console or 5xx network errors.
