# AYUSETHU — Automated Test & Verification Results

*Only actually executed results observed in tool outputs are recorded.*

## 1. Backend Integration, Security & Acceptance Suite (`apps/api`)
- Command: `cd "e:\GAT HACKATHON\apps\api"; python -m pytest -v`
- Result: **12 passed, 1 warning in 18.13s** (exit code 0)
- Cases verified:
  - `test_health_and_ready`
  - `test_auth_security_rbac_logout_and_persistence`
  - `test_otp_rate_and_invalid_rejected`
  - `test_encrypted_vault_idor_and_share_revocation`
  - `test_dicom_import_and_carelink_chunk_resume_verify_ack`
  - `test_camera_pair_wound_cv_pdf_ephemeral_chat_and_privacy`
  - `test_otp_resend_cooldown_and_totp_mfa_with_backup_codes`
  - `test_lan_network_info_cors_carelink_pair_cancel_ice_and_ws`
  - `test_wound_unet_and_densenet_gradcam_real_checkpoint_inference` (verified both `model_unavailable` without weights and real PNG segmentation mask / Grad-CAM PNG heatmap with temporary `.pt` checkpoints)
  - `test_groq_gemini_fallback_and_prescription_safety` (verified Groq 503 -> Gemini 200 fallback via `httpx.MockTransport` and `/api/v1/ai/prescription-extract` verification guard)
  - `test_personal_crud_grounded_hospitals_and_specialist_admin_verify`
  - `test_alembic_upgrade_head_and_account_deletion`

## 2. ML, Computer Vision & Guardrail Suite (`ml/`)
- Command: `cd "e:\GAT HACKATHON"; python -m pytest -v ml/tests/test_ml_pipelines.py`
- Result: **5 passed in 9.22s** (exit code 0)
- Cases verified:
  - `test_opencv_quality_and_blur_detection`
  - `test_wound_unet_forward_and_loss`
  - `test_cxr_densenet_and_real_gradcam`
  - `test_carelink_ann_experiment_runs`
  - `test_llm_guardrails`

## 3. CareLink ANN Synthetic Telemetry Benchmark (`ml/carelink_ann/benchmark_results.json`)
- Executed via `python ml/carelink_ann/experiment.py` (450 temporal training / 150 test samples; explicitly labelled `synthetic_link_simulation`, not hospital RF field telemetry):
  - Deterministic baseline: `MAE = 2.529 Mbps`, `RMSE = 2.902 Mbps`, `chunk_policy_accuracy = 0.6667`
  - Ridge baseline: `MAE = 0.2759 Mbps`, `RMSE = 0.3715 Mbps`
  - PyTorch MLP: `MAE = 0.2431 Mbps`, `RMSE = 0.3118 Mbps`, `chunk_policy_accuracy = 0.9333`

## 4. Mobile-to-Laptop PowerShell LAN Diagnostics (`scripts/lan-diagnostics.ps1`)
- Executed live against Wi-Fi interface IPv4 `10.166.168.101` with Uvicorn bound to `0.0.0.0:8000` and Vite preview bound to `0.0.0.0:4173`:
  - `[PASS] Backend /health` (`bind=0.0.0.0:8000`)
  - `[PASS] /api/v1/system/network-info` (`lanIps=10.166.168.101`, `lanCors=True`)
  - `[PASS] CORS preflight` (`Origin: http://10.166.168.101:4173` allowed)
  - `[PASS] Frontend HTTP 200` (`http://10.166.168.101:4173`)
  - `[PASS] Camera QR Pair route` (`/api/v1/camera/pair`)
  - `[PASS] Upload route` (`/api/v1/records/upload`)
  - `[PASS] WebSocket handshake` (`/ws/carelink/diag-room` -> `Open`)

## 5. Frontend Checks & Production Build (`apps/web`)
- Verified cleanly with latest build after TOTP backup-code UI wrap polish (see latest run output in `REPAIR_REPORT.md` / step log).

## 6. Live End-to-End Browser QA (`http://127.0.0.1:4173`)
- Verified signup (`Kavya Nair`), Dashboard "Pair Phone Camera" modal emitting LAN IPv4 QR URL `http://10.166.168.101:4173/camera-pair/...`, `/app/specialists` rendering 6 grounded public hospital portals, `/app/appointments`, `/app/goals` live goal creation (`Morning walk`), `/app/privacy` live RFC 6238 TOTP QR + Base32 secret + 8 backup codes enrollment, `/app/settings` `/health` ping (`Connected: AYUSETHU (development) on 0.0.0.0:8000`), and `/app/carelink` with **0 console errors and 0 HTTP 5xx responses**.
