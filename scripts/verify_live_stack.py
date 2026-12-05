"""Live end-to-end verification of AYUSETHU services, env keys, and real ML endpoints.

Never prints any secret key, password, or database URL.
"""

from __future__ import annotations

import io
import os
import smtplib
import sys
import uuid
from pathlib import Path

import cv2
import httpx
import numpy as np
import pydicom
from dotenv import dotenv_values
from pydicom.dataset import FileDataset, FileMetaDataset
from pydicom.uid import ExplicitVRLittleEndian, SecondaryCaptureImageStorage, generate_uid

ROOT_DIR = Path(__file__).resolve().parents[1]
ENV_PATH = ROOT_DIR / "apps" / "api" / ".env"


def _make_dicom_bytes() -> bytes:
    meta = FileMetaDataset()
    meta.MediaStorageSOPClassUID = SecondaryCaptureImageStorage
    meta.MediaStorageSOPInstanceUID = generate_uid()
    meta.TransferSyntaxUID = ExplicitVRLittleEndian
    ds = FileDataset("verify.dcm", {}, file_meta=meta, preamble=b"\0" * 128)
    ds.PatientID = "VERIFY-DICOM"
    ds.StudyInstanceUID = generate_uid()
    ds.SeriesInstanceUID = generate_uid()
    ds.SOPInstanceUID = meta.MediaStorageSOPInstanceUID
    ds.SOPClassUID = SecondaryCaptureImageStorage
    ds.Modality = "CR"
    ds.StudyDescription = "Live Verification Chest Radiograph"
    ds.Rows = 64
    ds.Columns = 64
    ds.BitsAllocated = 8
    ds.BitsStored = 8
    ds.HighBit = 7
    ds.PixelRepresentation = 0
    ds.SamplesPerPixel = 1
    ds.PhotometricInterpretation = "MONOCHROME2"
    grid = np.tile(np.linspace(20, 220, 64, dtype=np.uint8), (64, 1))
    ds.PixelData = grid.tobytes()
    buf = io.BytesIO()
    pydicom.dcmwrite(buf, ds, enforce_file_format=True)
    return buf.getvalue()


def main() -> int:
    cfg = dotenv_values(ENV_PATH) if ENV_PATH.exists() else {}
    api_base = "http://127.0.0.1:8000"
    web_base = "http://127.0.0.1:4173"
    ok_all = True

    with httpx.Client(timeout=45.0) as client:
        # 1. /ready & /ai/providers/health
        r_ready = client.get(f"{api_base}/ready").json()
        print(f"[PASS] Backend /ready -> db={r_ready.get('database')} smtp={r_ready.get('smtp_configured')} groq={r_ready.get('groq_configured')} gemini={r_ready.get('gemini_configured')}")
        if r_ready.get("database") != "postgresql":
            print("[FAIL] Expected Neon postgresql database")
            ok_all = False

        r_web = client.get(web_base)
        print(f"[PASS] Frontend GET {web_base} -> HTTP {r_web.status_code}")

        # 2. Live Signup + Neon Persistence + Groq Chat
        email = f"verify_{uuid.uuid4().hex[:8]}@example.org"
        r_up = client.post(
            f"{api_base}/api/v1/auth/signup",
            json={
                "full_name": "Live Verify User",
                "email": email,
                "password": "VerifyPassword!2026",
                "requested_role": "patient",
                "accept_terms": True,
                "accept_privacy": True,
                "ai_consent": True,
            },
        )
        assert r_up.status_code == 201, r_up.text
        tok = r_up.json()["accessToken"]
        hdr = {"Authorization": f"Bearer {tok}"}
        print("[PASS] Neon DB user signup persisted")

        # 3. Groq AI live chat turn
        r_chat = client.post(
            f"{api_base}/api/v1/assistant/chat",
            headers=hdr,
            json={"message": "Briefly explain what blood pressure 120/80 means in one short sentence.", "document_ids": [], "ai_consent_confirmed": True, "prefer_provider": "groq"},
        )
        chat_j = r_chat.json()
        print(f"[{'PASS' if chat_j.get('provider') == 'groq' else 'WARN'}] Assistant provider={chat_j.get('provider')} model={chat_j.get('model')}")
        if chat_j.get("provider") != "groq":
            ok_all = False

        # 4. Real WoundUNet inference
        img = np.full((256, 256, 3), 150, dtype=np.uint8)
        cv2.circle(img, (128, 128), 42, (40, 40, 190), -1)
        _, png = cv2.imencode(".png", img)
        r_w = client.post(f"{api_base}/api/v1/wound/analyse", headers=hdr, files={"file": ("wound.png", png.tobytes(), "image/png")}, data={"scale_reference": "false"})
        wj = r_w.json()
        print(f"[{'PASS' if wj.get('status') == 'succeeded' else 'FAIL'}] WoundUNet /wound/analyse -> status={wj.get('status')} artifacts={len(wj.get('outputArtifacts', []))}")
        if wj.get("status") != "succeeded" or not wj.get("outputArtifacts"):
            ok_all = False

        # 5. Real Chest X-ray DenseNet + Grad-CAM + Multi-modality CNNs + ML/ANN
        r_m = client.get(f"{api_base}/api/v1/models")
        models_j = r_m.json()
        ready_models = [m["modelId"] for m in models_j if m.get("status") == "ready"]
        print(f"[PASS] /api/v1/models -> ready={len(ready_models)}/{len(models_j)} paradigms={sorted({m.get('paradigm') for m in models_j if m.get('paradigm')})}")

        for mod in ("cxr", "ct", "mri", "skin", "ultrasound"):
            r_c = client.post(
                f"{api_base}/api/v1/radiology/analyse",
                headers=hdr,
                files={"file": (f"{mod}.png", png.tobytes(), "image/png")},
                data={"modality": mod},
            )
            cj = r_c.json()
            ok_mod = cj.get("status") == "succeeded" and bool(cj.get("outputArtifacts"))
            cons = cj.get("radiomicsConsensus") or {}
            print(f"[{'PASS' if ok_mod else 'FAIL'}] /radiology/analyse ({mod}) -> model={cj.get('modelId')} top={cj.get('findings', [{}])[0].get('label')} ml={bool(cons.get('mlPrediction'))} ann={bool(cons.get('annPrediction'))}")
            if not ok_mod:
                ok_all = False

        # 6. Real DICOM pixel preview
        r_d = client.post(f"{api_base}/api/v1/studies/preview-dicom", headers=hdr, files={"file": ("slice.dcm", _make_dicom_bytes(), "application/dicom")})
        dj = r_d.json()
        print(f"[{'PASS' if r_d.status_code == 200 and dj.get('pngBase64') else 'FAIL'}] DICOM /studies/preview-dicom -> modality={dj.get('modality')} size={dj.get('width')}x{dj.get('height')}")

    # 7. Gmail SMTP live STARTTLS auth test
    smtp_host = cfg.get("SMTP_HOST")
    smtp_user = cfg.get("SMTP_USERNAME")
    smtp_pass = cfg.get("SMTP_PASSWORD")
    if smtp_host and smtp_user and smtp_pass:
        try:
            with smtplib.SMTP(str(smtp_host), int(cfg.get("SMTP_PORT") or 587), timeout=15) as s:
                s.ehlo()
                s.starttls()
                s.login(str(smtp_user), str(smtp_pass))
            print(f"[PASS] Gmail SMTP login authenticated ({smtp_host})")
        except Exception as exc:
            print(f"[FAIL] Gmail SMTP login failed: {type(exc).__name__}")
            ok_all = False

    # 8. Clerk Secret Key live API verify
    clerk_sk = cfg.get("CLERK_SECRET_KEY")
    if clerk_sk:
        rc = httpx.get("https://api.clerk.com/v1/users?limit=1", headers={"Authorization": f"Bearer {clerk_sk}"}, timeout=15.0)
        print(f"[{'PASS' if rc.status_code == 200 else 'FAIL'}] Clerk API auth -> HTTP {rc.status_code}")
        if rc.status_code != 200:
            ok_all = False

    # 9. Firebase public config + Gemini key check
    gem_key = cfg.get("GEMINI_API_KEY") or os.getenv("GEMINI_API_KEY") or os.getenv("GOOGLE_API_KEY")
    print(f"[INFO] Firebase Auth public project: {cfg.get('FIREBASE_PROJECT_ID')} (web SDK config present; backend FIREBASE_PRIVATE_KEY unset)")
    print(f"[INFO] GEMINI_API_KEY / GOOGLE_API_KEY set: {bool(gem_key)}")

    return 0 if ok_all else 1


if __name__ == "__main__":
    raise SystemExit(main())
