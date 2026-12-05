from __future__ import annotations

from fastapi import APIRouter

from app.api.v1 import ai, assistant, auth, camera, connected, documents, health, studies, system, transfers

api_router = APIRouter()
api_router.include_router(system.router)
api_router.include_router(auth.router)
api_router.include_router(health.router)
api_router.include_router(documents.router)
api_router.include_router(studies.router)
api_router.include_router(transfers.router)
api_router.include_router(camera.router)
api_router.include_router(ai.router)
api_router.include_router(assistant.router)
api_router.include_router(connected.router)
