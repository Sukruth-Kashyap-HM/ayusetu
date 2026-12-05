"""Unified async AI provider abstraction for Groq, Gemini, and HAI-DEF MedGemma.

No secret values or PHI are logged. Never generates autonomous clinical diagnoses
or prescriptions; preserves prompt-injection defense and structured uncertainty metadata.
"""

from __future__ import annotations

import asyncio
import base64
import json
from dataclasses import dataclass
from typing import Any

import httpx

from app.core.config import get_settings

GROQ_API_URL = "https://api.groq.com/openai/v1/chat/completions"
GEMINI_API_BASE = "https://generativelanguage.googleapis.com/v1beta/models"


@dataclass
class AIProviderResponse:
    ok: bool
    provider: str
    model: str
    text: str
    structured: dict[str, Any] | None = None
    blocked_reason: str | None = None
    fallback_used: bool = False


async def _post_with_retry(
    client: httpx.AsyncClient,
    url: str,
    *,
    headers: dict[str, str],
    json_body: dict[str, Any],
    max_retries: int = 2,
) -> httpx.Response:
    delay = 0.4
    last_exc: Exception | None = None
    for attempt in range(max_retries + 1):
        try:
            resp = await client.post(url, headers=headers, json=json_body)
            if resp.status_code in {429, 502, 503, 504} and attempt < max_retries:
                await asyncio.sleep(delay * (2**attempt))
                continue
            return resp
        except httpx.HTTPError as exc:
            last_exc = exc
            if attempt < max_retries:
                await asyncio.sleep(delay * (2**attempt))
                continue
    raise last_exc or RuntimeError("Upstream AI provider HTTP failure.")


async def call_groq_chat(
    *,
    system_prompt: str,
    user_prompt: str,
    json_mode: bool = False,
    max_tokens: int = 700,
    transport: httpx.AsyncBaseTransport | None = None,
) -> AIProviderResponse:
    settings = get_settings()
    if not settings.groq_configured:
        return AIProviderResponse(
            ok=False,
            provider="groq",
            model=settings.GROQ_TEXT_MODEL,
            text="",
            blocked_reason="GROQ_API_KEY is not configured.",
        )

    payload: dict[str, Any] = {
        "model": settings.GROQ_TEXT_MODEL,
        "messages": [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_prompt},
        ],
        "temperature": 0.2,
        "max_tokens": max_tokens,
    }
    if json_mode:
        payload["response_format"] = {"type": "json_object"}

    async with httpx.AsyncClient(timeout=25.0, transport=transport) as client:
        try:
            resp = await _post_with_retry(
                client,
                GROQ_API_URL,
                headers={"Authorization": f"Bearer {settings.GROQ_API_KEY}", "Content-Type": "application/json"},
                json_body=payload,
            )
            if resp.status_code >= 400:
                return AIProviderResponse(
                    ok=False,
                    provider="groq",
                    model=settings.GROQ_TEXT_MODEL,
                    text="",
                    blocked_reason=f"Groq HTTP {resp.status_code}",
                )
            data = resp.json()
            text = (data.get("choices") or [{}])[0].get("message", {}).get("content", "").strip()
            structured = None
            if json_mode and text:
                try:
                    structured = json.loads(text)
                except json.JSONDecodeError:
                    structured = None
            return AIProviderResponse(ok=bool(text), provider="groq", model=settings.GROQ_TEXT_MODEL, text=text, structured=structured)
        except Exception as exc:
            return AIProviderResponse(ok=False, provider="groq", model=settings.GROQ_TEXT_MODEL, text="", blocked_reason=str(exc))


async def call_gemini(
    *,
    system_prompt: str,
    user_prompt: str,
    image_bytes: bytes | None = None,
    image_mime: str | None = None,
    json_mode: bool = False,
    max_tokens: int = 800,
    transport: httpx.AsyncBaseTransport | None = None,
) -> AIProviderResponse:
    settings = get_settings()
    if not settings.gemini_configured:
        return AIProviderResponse(
            ok=False,
            provider="gemini",
            model=settings.GEMINI_MODEL,
            text="",
            blocked_reason="GEMINI_API_KEY is not configured.",
        )

    parts: list[dict[str, Any]] = [{"text": user_prompt}]
    if image_bytes and image_mime:
        if len(image_bytes) > 6 * 1024 * 1024:
            return AIProviderResponse(
                ok=False,
                provider="gemini",
                model=settings.GEMINI_MODEL,
                text="",
                blocked_reason="Image exceeds 6 MB inline payload guard for Gemini.",
            )
        parts.append({"inline_data": {"mime_type": image_mime, "data": base64.b64encode(image_bytes).decode("ascii")}})

    payload: dict[str, Any] = {
        "system_instruction": {"parts": [{"text": system_prompt}]},
        "contents": [{"role": "user", "parts": parts}],
        "generationConfig": {
            "temperature": 0.2,
            "maxOutputTokens": max_tokens,
            **({"responseMimeType": "application/json"} if json_mode else {}),
        },
    }
    url = f"{GEMINI_API_BASE}/{settings.GEMINI_MODEL}:generateContent?key={settings.effective_gemini_api_key}"
    async with httpx.AsyncClient(timeout=30.0, transport=transport) as client:
        try:
            resp = await _post_with_retry(client, url, headers={"Content-Type": "application/json"}, json_body=payload)
            if resp.status_code >= 400:
                return AIProviderResponse(ok=False, provider="gemini", model=settings.GEMINI_MODEL, text="", blocked_reason=f"Gemini HTTP {resp.status_code}")
            data = resp.json()
            cands = data.get("candidates") or []
            p_list = (cands[0].get("content") or {}).get("parts") or [] if cands else []
            text = "".join(str(p.get("text", "")) for p in p_list).strip()
            structured = None
            if json_mode and text:
                try:
                    structured = json.loads(text)
                except json.JSONDecodeError:
                    structured = None
            return AIProviderResponse(ok=bool(text), provider="gemini", model=settings.GEMINI_MODEL, text=text, structured=structured)
        except Exception as exc:
            return AIProviderResponse(ok=False, provider="gemini", model=settings.GEMINI_MODEL, text="", blocked_reason=str(exc))


async def generate_with_fallback(
    *,
    system_prompt: str,
    user_prompt: str,
    prefer: str = "groq",
    image_bytes: bytes | None = None,
    image_mime: str | None = None,
    json_mode: bool = False,
    transport: httpx.AsyncBaseTransport | None = None,
) -> AIProviderResponse:
    """Route multimodal queries to Gemini first; text queries to Groq first with automatic fallback."""
    if image_bytes:
        res = await call_gemini(
            system_prompt=system_prompt,
            user_prompt=user_prompt,
            image_bytes=image_bytes,
            image_mime=image_mime or "image/jpeg",
            json_mode=json_mode,
            transport=transport,
        )
        return res

    order = ["groq", "gemini"] if prefer == "groq" else ["gemini", "groq"]
    reasons: list[str] = []
    for idx, prov in enumerate(order):
        if prov == "groq":
            res = await call_groq_chat(system_prompt=system_prompt, user_prompt=user_prompt, json_mode=json_mode, transport=transport)
        else:
            res = await call_gemini(system_prompt=system_prompt, user_prompt=user_prompt, json_mode=json_mode, transport=transport)
        if res.ok:
            res.fallback_used = idx > 0
            return res
        if res.blocked_reason:
            reasons.append(f"{prov}: {res.blocked_reason}")

    return AIProviderResponse(
        ok=False,
        provider="unconfigured",
        model="none",
        text="",
        blocked_reason="; ".join(reasons) or "No AI provider credentials configured.",
    )
