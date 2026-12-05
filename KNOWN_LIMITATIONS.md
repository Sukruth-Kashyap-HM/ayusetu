# AYUSETHU — Known Limitations & External Blockers

1. **External Infrastructure Credentials**: `DATABASE_URL` (Neon), `REDIS_URL`, `FIREBASE_*`, `SMTP_*`, `SMS_PROVIDER`/`SMS_API_KEY`, `MINIO_*`, `ORTHANC_*`, `GROQ_API_KEY`, `GEMINI_API_KEY`, `HF_TOKEN`, and `TURN_URL` are not set in this environment. The platform runs locally against SQLite + AES-256-GCM encrypted vault + TTL RAM chat while keeping all cloud adapters ready.
2. **Docker / Orthanc / Coturn**: Docker is not installed on this machine, so local Orthanc DICOM server and `coturn` STUN/TURN containers cannot be started automatically here (configured in `infra/docker-compose.yml`).
3. **PyTorch CPU Wheel & Gated Models**: Python 3.14 currently has `torch 2.12.1+cpu` installed (even though an RTX 5050 8 GB GPU is present), and Hugging Face MedGemma 2 E4B / MedSigLIP / MedASR require `HF_TOKEN` + HAI-DEF licence acceptance.
4. **Medical Datasets & Clinical Validation**: Wound segmentation (`ml/woundlens/`) and chest X-ray classification (`ml/cxr/`) require externally downloaded, licensed datasets before trained checkpoints can be produced. Output remains strictly labelled as research/assistive support.
5. **Playwright Browser Binaries**: `$env:LOCALAPPDATA\ms-playwright` is empty in this environment; browser visual QA is performed via the integrated browser inspector against live `uvicorn` + `vite preview`.
6. **Multilingual Legal/Medical Review**: English, Hindi, and Kannada UI translations require native medical & legal review before any public clinical pilot.
