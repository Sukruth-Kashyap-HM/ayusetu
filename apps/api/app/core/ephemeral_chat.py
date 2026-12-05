from __future__ import annotations

import time
from dataclasses import dataclass, field

from app.core.config import get_settings


@dataclass
class EphemeralChatSession:
    session_id: str
    user_id: str
    messages: list[dict] = field(default_factory=list)
    document_ids: list[str] = field(default_factory=list)
    expires_at: float = 0.0


class EphemeralChatStore:
    """In-memory TTL store for temporary assistant chats.

    Never writes raw conversations to PostgreSQL/SQLite. If CHAT_REDIS_URL is
    configured with persistence disabled, a Redis adapter can swap in behind
    this same interface.
    """

    def __init__(self) -> None:
        self._sessions: dict[str, EphemeralChatSession] = {}

    def _purge_expired(self) -> None:
        now = time.monotonic()
        expired = [k for k, v in self._sessions.items() if v.expires_at <= now]
        for k in expired:
            del self._sessions[k]

    def get_or_create(self, session_id: str, user_id: str) -> EphemeralChatSession:
        self._purge_expired()
        ttl = get_settings().CHAT_TTL_SECONDS
        sess = self._sessions.get(session_id)
        if sess and sess.user_id == user_id:
            sess.expires_at = time.monotonic() + ttl
            return sess
        sess = EphemeralChatSession(session_id=session_id, user_id=user_id, expires_at=time.monotonic() + ttl)
        self._sessions[session_id] = sess
        return sess

    def get(self, session_id: str, user_id: str) -> EphemeralChatSession | None:
        self._purge_expired()
        sess = self._sessions.get(session_id)
        if sess and sess.user_id == user_id:
            return sess
        return None

    def delete_session(self, session_id: str, user_id: str) -> bool:
        sess = self._sessions.get(session_id)
        if sess and sess.user_id == user_id:
            del self._sessions[session_id]
            return True
        return False

    def wipe_user(self, user_id: str) -> int:
        keys = [k for k, v in self._sessions.items() if v.user_id == user_id]
        for k in keys:
            del self._sessions[k]
        return len(keys)


ephemeral_chat_store = EphemeralChatStore()
