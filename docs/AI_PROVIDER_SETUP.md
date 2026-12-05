# AYUSETHU — Groq, Gemini & MedGemma AI Provider Setup Guide

## Architecture Overview
AI routing lives in [`apps/api/app/core/ai_providers.py`](../apps/api/app/core/ai_providers.py) and enforces strict separation of responsibilities:

| Task | Primary Provider | Fallback / Guardrail |
|---|---|---|
| Conversational health explainer & terminology Q&A | **Groq** (`GROQ_TEXT_MODEL=llama-3.3-70b-versatile`) | Falls back to **Gemini** (`GEMINI_MODEL=gemini-2.5-flash`) or honest credential blocker |
| Prescription OCR & uploaded image explanation | **Gemini** (`GEMINI_MODEL=gemini-2.5-flash`) | Structured JSON with explicit `uncertainFields`; requires human verification |
| Photo technical pre-check (blur, exposure, contrast, marker) | **OpenCV** (`ml/cv/quality.py`) | Always active offline on CPU |
| Wound segmentation | **PyTorch `WoundUNet`** (`checkpoints/wound_unet.pt`) | Returns `model_unavailable` + OpenCV quality check if weights absent |
| Chest X-ray research classification + Grad-CAM | **DenseNet-121** (`checkpoints/cxr_densenet121.pt`) | Returns `model_unavailable` if weights absent; never uses general LLMs for radiology diagnosis |

## Required Backend Environment Variables (`apps/api/.env`)
```env
GROQ_API_KEY=your_groq_key
GROQ_TEXT_MODEL=llama-3.3-70b-versatile
GROQ_VISION_MODEL=llama-3.2-11b-vision-preview

GEMINI_API_KEY=your_gemini_key
GEMINI_MODEL=gemini-2.5-flash
```

**Security Rules:**
- NEVER prefix API keys with `VITE_` or place them inside `apps/web/`.
- Check live status anytime via `GET /api/v1/ai/providers/health`.
- Transfer reliability (`CareLink`) never depends on AI provider uptime.
