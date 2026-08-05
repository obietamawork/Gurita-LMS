from fastapi import APIRouter, Request
from fastapi.responses import JSONResponse

from app.config import settings

router = APIRouter()

@router.get("")
async def health_check():
    return {
        "status": "healthy",
        "service": "LMS AI Service"
    }

@router.get("/ready")
async def readiness_check(request: Request):
    try:
        await request.app.state.redis.ping()
    except Exception:
        return JSONResponse(
            status_code=503,
            content={
                "status": "not_ready",
                "checks": {
                    "redis": "unavailable",
                    "openrouter": "configured" if settings.OPENROUTER_API_KEY else "disabled",
                },
            },
        )

    return {
        "status": "ready",
        "checks": {
            "redis": "connected",
            "openrouter": "configured" if settings.OPENROUTER_API_KEY else "disabled",
        },
    }
