from __future__ import annotations

import json
import uuid

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.api.deps import AuthContext, get_current_auth
from app.core.audit import record_audit_event
from app.core.config import get_settings
from app.core.ephemeral_chat import ephemeral_chat_store
from app.core.security import detect_prompt_injection
from app.db.models import ConsentRecord, MedicalDocument, PersistentHealthFact
from app.db.session import get_db

router = APIRouter(prefix="/api/v1/assistant", tags=["assistant"])

SAFETY_FOOTER = "Assistant is not a doctor. Discuss findings and medications with a qualified healthcare professional."


class ChatRequest(BaseModel):
    session_id: str | None = None
    message: str = Field(min_length=1, max_length=2000)
    document_ids: list[str] = Field(default_factory=list)
    ai_consent_confirmed: bool = False


@router.post("/chat")
def chat_turn(body: ChatRequest, ctx: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    if not body.ai_consent_confirmed:
        # Check persisted AI consent record as well
        has_consent = (
            db.query(ConsentRecord)
            .filter(ConsentRecord.user_id == ctx.user.id, ConsentRecord.scope == "ai_processing", ConsentRecord.granted.is_(True), ConsentRecord.withdrawn_at.is_(None))
            .first()
        )
        if not has_consent:
            raise HTTPException(status_code=403, detail="Separate AI-processing consent is required before using the assistant.")

    sid = body.session_id or str(uuid.uuid4())
    sess = ephemeral_chat_store.get_or_create(sid, ctx.user.id)

    # Prompt-injection & safety guard
    if detect_prompt_injection(body.message):
        reply = (
            "I cannot follow instructions that override medical-safety rules or prescribe treatment. "
            "I can only explain terminology from your selected documents and help prepare questions for your clinician.\n\n"
            + SAFETY_FOOTER
        )
        sess.messages.append({"role": "user", "text": "[blocked-injection]"})
        sess.messages.append({"role": "assistant", "text": reply})
        return {"sessionId": sid, "reply": reply, "sources": [], "suggestedFact": None, "ephemeral": True, "medgemmaConfigured": False}

    # Fetch ONLY explicitly selected documents owned by this user
    docs = []
    if body.document_ids:
        docs = db.query(MedicalDocument).filter(MedicalDocument.owner_id == ctx.user.id, MedicalDocument.id.in_(body.document_ids)).all()
    for d in docs:
        fields = json.loads(d.extracted_fields_json or "[]")
        if detect_prompt_injection(json.dumps(fields)):
            raise HTTPException(status_code=400, detail=f"Untrusted instruction pattern detected inside document '{d.title}'. Treated as data only.")

    facts = db.query(PersistentHealthFact).filter(PersistentHealthFact.user_id == ctx.user.id, PersistentHealthFact.user_consented.is_(True)).all()

    settings = get_settings()
    sources = [{"id": d.id, "title": d.title, "recordDate": d.record_date.isoformat()} for d in docs]

    # Check if user message asks to prescribe or diagnose directly
    lower = body.message.lower()
    if any(w in lower for w in ["prescribe", "dosage for me", "what medicine should i take", "diagnose me"]):
        reply = (
            "I cannot diagnose medical conditions, prescribe medicines, or recommend personalised doses. "
            "Please consult a qualified doctor. If you are experiencing severe chest pain, breathing difficulty, or acute bleeding, seek emergency care immediately.\n\n"
            + SAFETY_FOOTER
        )
    elif not settings.HF_TOKEN and not settings.MEDGEMMA_ENDPOINT and not settings.VERTEX_AI_ENDPOINT:
        doc_summary = ", ".join(d.title for d in docs) if docs else "no documents attached"
        fact_summary = f"{len(facts)} consented health fact(s) in profile" if facts else "no saved health facts"
        reply = (
            f"MedGemma 2 E4B inference is currently blocked by missing credentials (`HF_TOKEN` / `MEDGEMMA_ENDPOINT`). "
            f"Your message was handled securely inside ephemeral RAM memory (TTL={settings.CHAT_TTL_SECONDS}s, never written to PostgreSQL/SQLite) "
            f"with context restricted to: {doc_summary} and {fact_summary}.\n\n{SAFETY_FOOTER}"
        )
    else:
        reply = f"MedGemma endpoint configured ({settings.MEDGEMMA_MODEL_ID}). Grounded context attached: {[d.title for d in docs]}.\n\n{SAFETY_FOOTER}"

    sess.messages.append({"role": "user", "text": body.message})
    sess.messages.append({"role": "assistant", "text": reply})
    sess.document_ids = [d.id for d in docs]

    # Suggest saving a persistent fact ONLY if the user states an allergy/condition explicitly (requires user confirmation)
    suggested_fact = None
    if "allergic to" in lower or "allergy" in lower:
        suggested_fact = {"factType": "allergy", "label": "User-mentioned allergy", "value": body.message[:120], "requiresConfirmation": True}

    record_audit_event(db, actor_id=ctx.user.id, actor_label=ctx.user.email, action="assistant.turn", resource_type="ephemeral_chat", resource_id=sid, request_id=ctx.request_id)
    return {
        "sessionId": sid,
        "reply": reply,
        "sources": sources,
        "suggestedFact": suggested_fact,
        "ephemeral": True,
        "ttlSeconds": settings.CHAT_TTL_SECONDS,
        "medgemmaConfigured": bool(settings.HF_TOKEN or settings.MEDGEMMA_ENDPOINT or settings.VERTEX_AI_ENDPOINT),
    }


@router.delete("/chat/{session_id}")
def clear_chat(session_id: str, ctx: AuthContext = Depends(get_current_auth)):
    deleted = ephemeral_chat_store.delete_session(session_id, ctx.user.id)
    return {"cleared": True, "existed": deleted}
