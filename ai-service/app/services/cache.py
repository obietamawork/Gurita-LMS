import json
from typing import Optional, Any
import redis.asyncio as redis

class CacheService:
    """Redis-based caching service for AI responses"""
    
    def __init__(self, redis_client: redis.Redis):
        self.redis = redis_client
        self.prefix = "lms_ai:"
    
    async def get(self, key: str) -> Optional[str]:
        """Get value from cache"""
        try:
            value = await self.redis.get(f"{self.prefix}{key}")
            return value
        except Exception:
            return None
    
    async def set(self, key: str, value: str, ttl: int = 3600) -> bool:
        """Set value in cache with TTL"""
        try:
            await self.redis.setex(f"{self.prefix}{key}", ttl, value)
            return True
        except Exception:
            return False
    
    async def delete(self, key: str) -> bool:
        """Delete value from cache"""
        try:
            await self.redis.delete(f"{self.prefix}{key}")
            return True
        except Exception:
            return False
    
    async def exists(self, key: str) -> bool:
        """Check if key exists in cache"""
        try:
            return await self.redis.exists(f"{self.prefix}{key}") > 0
        except Exception:
            return False
    
    async def get_json(self, key: str) -> Optional[Any]:
        """Get JSON value from cache"""
        value = await self.get(key)
        if value:
            try:
                return json.loads(value)
            except json.JSONDecodeError:
                return None
        return None
    
    async def set_json(self, key: str, value: Any, ttl: int = 3600) -> bool:
        """Set JSON value in cache"""
        try:
            json_str = json.dumps(value)
            return await self.set(key, json_str, ttl)
        except (TypeError, json.JSONDecodeError):
            return False
    
    async def increment_rate_limit(self, key: str, window: int = 60) -> int:
        """Increment rate limit counter"""
        full_key = f"{self.prefix}ratelimit:{key}"
        try:
            pipe = self.redis.pipeline()
            pipe.incr(full_key)
            pipe.expire(full_key, window)
            results = await pipe.execute()
            return results[0]
        except Exception:
            return 0
    
    async def get_rate_limit_count(self, key: str) -> int:
        """Get current rate limit count"""
        try:
            count = await self.redis.get(f"{self.prefix}ratelimit:{key}")
            return int(count) if count else 0
        except Exception:
            return 0
