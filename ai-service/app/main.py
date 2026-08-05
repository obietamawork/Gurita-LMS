from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from contextlib import asynccontextmanager
import redis.asyncio as redis

from app.config import settings
from app.routers import ai, health
from app.middleware.rate_limiter import RateLimiterMiddleware
from app.middleware.security import SecurityMiddleware

@asynccontextmanager
async def lifespan(app: FastAPI):
    # Startup
    app.state.redis = redis.Redis(
        host=settings.REDIS_HOST,
        port=settings.REDIS_PORT,
        password=settings.REDIS_PASSWORD,
        db=0,
        encoding="utf-8",
        decode_responses=True
    )
    await app.state.redis.ping()
    yield
    # Shutdown
    await app.state.redis.aclose()

app = FastAPI(
    title="LMS AI Service",
    description="AI Microservice for LMS with strict content moderation",
    version="1.0.0",
    lifespan=lifespan
)

# CORS middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.ALLOWED_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Custom middleware
app.add_middleware(SecurityMiddleware)
app.add_middleware(RateLimiterMiddleware)

# Include routers
app.include_router(health.router, prefix="/health", tags=["Health"])
app.include_router(ai.router, prefix="/api/v1/ai", tags=["AI"])

@app.get("/")
async def root():
    return {
        "service": "LMS AI Service",
        "version": "1.0.0",
        "status": "running"
    }
