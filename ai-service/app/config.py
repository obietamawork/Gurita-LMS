from pydantic_settings import BaseSettings, SettingsConfigDict
from typing import List

class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", case_sensitive=True)

    # App
    APP_NAME: str = "LMS AI Service"
    DEBUG: bool = False
    
    # OpenRouter
    OPENROUTER_API_KEY: str = ""
    OPENROUTER_BASE_URL: str = "https://openrouter.ai/api/v1"
    DEFAULT_MODEL: str = "xiaomi/mimo-v2.5-pro"
    FALLBACK_MODEL: str = "deepseek/deepseek-v4-flash-0731"
    
    # Redis
    REDIS_HOST: str = "redis"
    REDIS_PORT: int = 6379
    REDIS_PASSWORD: str
    
    # Rate Limiting
    RATE_LIMIT_PER_MINUTE: int = 10
    RATE_LIMIT_PER_DAY: int = 100
    
    # Cache
    CACHE_TTL: int = 3600
    
    # Security
    ALLOWED_ORIGINS: List[str] = ["http://localhost:5173", "http://lms.local"]
    TRUST_PROXY_HEADERS: bool = False
    IDS_RESEARCH_MODE: bool = False
    
    # Content Moderation
    MAX_PROMPT_LENGTH: int = 4000
    BLOCKED_KEYWORDS: List[str] = [
        "hack", "cheat", "bypass", "crack", "exploit", "jawaban ujian",
        "kerjakan tugas", "buat essay", "solve this exam"
    ]
    
    # Backend
    BACKEND_URL: str = "http://backend-nginx"

settings = Settings()
