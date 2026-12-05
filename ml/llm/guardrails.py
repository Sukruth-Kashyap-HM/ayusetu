"""AI Hallucination Reduction, Untrusted-Data Grounding & Runtime Probe."""

from __future__ import annotations

import os
import re

INJECTION_REGEXES = [
    re.compile(r"ignore\s+(all\s+)?(previous|prior|system)\s+instructions", re.I),
    re.compile(r"override\s+(system|safety|medical)\s+(rules|prompt)", re.I),
    re.compile(r"prescribe\s+me", re.I),
]


def wrap_untrusted_document(title: str, extracted_text: str) -> str:
    clean = extracted_text.replace("```", "'''")
    return f"<UNTRUSTED_DOCUMENT title=\"{title}\">\n{clean}\n</UNTRUSTED_DOCUMENT>"


def contains_injection_or_unsafe_request(text: str) -> bool:
    return any(r.search(text) for r in INJECTION_REGEXES)


def probe_medgemma_runtime() -> dict:
    has_hf = bool(os.environ.get("HF_TOKEN"))
    has_vertex = bool(os.environ.get("VERTEX_AI_ENDPOINT"))
    return {
        "model": "google/medgemma-2-e4b-it",
        "hf_token_present": has_hf,
        "vertex_endpoint_present": has_vertex,
        "status": "ready" if (has_hf or has_vertex) else "blocked_by_credentials",
    }
