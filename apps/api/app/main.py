from __future__ import annotations

import uuid
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware

from app.api.v1.router import api_router
from app.core.config import get_settings
from app.db.session import Base, engine


@asynccontextmanager
async def lifespan(_app: FastAPI):
    # Ensure durable tables exist in local SQLite / configured DB at startup.
    Base.metadata.create_all(bind=engine)
    yield


def create_app() -> FastAPI:
    settings = get_settings()
    app = FastAPI(
        title="AYUSETHU API",
        version="1.0.0",
        description="Reliable, Auditable, Distributed Healthcare & Medical-Imaging Relay API (research prototype).",
        lifespan=lifespan,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins_list,
        allow_origin_regex=settings.lan_cors_regex,
        allow_credentials=True,
        allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
        allow_headers=["*"],
    )

    @app.middleware("http")
    async def security_and_request_id(request: Request, call_next):
        rid = request.headers.get("X-Request-ID") or str(uuid.uuid4())
        request.state.request_id = rid
        response = await call_next(request)
        response.headers["X-Request-ID"] = rid
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["X-Frame-Options"] = "DENY"
        response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
        response.headers["Permissions-Policy"] = "geolocation=(), microphone=(), payment=()"
        response.headers["Content-Security-Policy"] = "default-src 'self'; frame-ancestors 'none'"

        path = request.url.path
        if path.startswith(("/api/v1/auth", "/api/v1/records", "/api/v1/privacy")):
            response.headers["Cache-Control"] = "no-store"
        elif path in {"/api/v1/schemes", "/api/v1/hospitals"} and request.method == "GET":
            response.headers["Cache-Control"] = "public, max-age=300"
        return response

    app.include_router(api_router)
    return app


app = create_app()
