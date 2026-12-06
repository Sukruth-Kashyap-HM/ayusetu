"""Lightweight thread-safe in-memory TTL cache for static catalogues & SHA-256 inference responses."""

from __future__ import annotations

import threading
import time
from collections import OrderedDict
from typing import Any


class TTLCache:
    def __init__(self, max_items: int = 256, default_ttl: int = 300) -> None:
        self._max_items = max_items
        self._default_ttl = default_ttl
        self._lock = threading.Lock()
        self._data: OrderedDict[str, tuple[float, Any]] = OrderedDict()
        self.hits = 0
        self.misses = 0
        self.evictions = 0

    def get(self, key: str) -> Any | None:
        now = time.monotonic()
        with self._lock:
            item = self._data.get(key)
            if item is None:
                self.misses += 1
                return None
            exp, val = item
            if exp < now:
                del self._data[key]
                self.misses += 1
                self.evictions += 1
                return None
            self._data.move_to_end(key)
            self.hits += 1
            return val

    def set(self, key: str, value: Any, ttl_seconds: int | None = None) -> None:
        ttl = self._default_ttl if ttl_seconds is None else ttl_seconds
        exp = time.monotonic() + max(1, ttl)
        with self._lock:
            self._data[key] = (exp, value)
            self._data.move_to_end(key)
            while len(self._data) > self._max_items:
                self._data.popitem(last=False)
                self.evictions += 1

    def stats(self) -> dict[str, int]:
        with self._lock:
            total = self.hits + self.misses
            return {
                "items": len(self._data),
                "maxItems": self._max_items,
                "hits": self.hits,
                "misses": self.misses,
                "evictions": self.evictions,
                "hitRatePercent": round((self.hits / total) * 100.0, 1) if total else 0,
            }

    def clear(self) -> None:
        with self._lock:
            self._data.clear()


app_cache = TTLCache(max_items=256, default_ttl=300)
