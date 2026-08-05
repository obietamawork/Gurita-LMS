from starlette.middleware.base import BaseHTTPMiddleware
from starlette.requests import Request
from starlette.responses import JSONResponse
import time
import hashlib

from app.config import settings

class RateLimiterMiddleware(BaseHTTPMiddleware):
    """
    Rate limiting middleware for AI endpoints.
    Uses sliding window with Redis backend.
    """
    
    async def dispatch(self, request: Request, call_next):
        # Skip rate limiting for health checks
        if request.url.path.startswith("/health"):
            return await call_next(request)
        
        # Get client identifier
        client_id = self._get_client_id(request)
        
        try:
            is_allowed, remaining, reset_time = await self._check_rate_limit(
                request,
                client_id
            )
        except RuntimeError:
            return JSONResponse(
                status_code=503,
                content={
                    "error": "Security service unavailable",
                    "message": "Rate-limit enforcement is temporarily unavailable."
                },
                headers={"Retry-After": "30"}
            )
        
        if not is_allowed:
            return JSONResponse(
                status_code=429,
                content={
                    "error": "Rate limit exceeded",
                    "message": "Anda telah melebihi batas penggunaan AI. Silakan coba lagi nanti.",
                    "retry_after": reset_time
                },
                headers={
                    "X-RateLimit-Limit": str(settings.RATE_LIMIT_PER_MINUTE),
                    "X-RateLimit-Remaining": "0",
                    "X-RateLimit-Reset": str(reset_time),
                    "Retry-After": str(reset_time)
                }
            )
        
        # Process request
        response = await call_next(request)
        
        # Add rate limit headers
        response.headers["X-RateLimit-Limit"] = str(settings.RATE_LIMIT_PER_MINUTE)
        response.headers["X-RateLimit-Remaining"] = str(remaining)
        response.headers["X-RateLimit-Reset"] = str(reset_time)
        
        return response
    
    def _get_client_id(self, request: Request) -> str:
        """Get unique client identifier from request"""
        forwarded = request.headers.get("X-Forwarded-For")
        if settings.TRUST_PROXY_HEADERS and forwarded:
            client_ip = forwarded.split(",")[0].strip()
        else:
            client_ip = request.client.host if request.client else "unknown"
        
        return f"ip:{client_ip}"
    
    async def _check_rate_limit(
        self, 
        request: Request, 
        client_id: str
    ) -> tuple[bool, int, int]:
        """
        Check if request is within rate limits.
        
        Returns:
            (is_allowed, remaining_requests, seconds_until_reset)
        """
        current_time = time.time()
        window_size = 60  # 1 minute window
        
        try:
            # Try Redis first
            redis_client = request.app.state.redis
            key = f"ratelimit:{client_id}"
            
            # Use sorted set for sliding window
            pipe = redis_client.pipeline()
            
            # Remove old entries
            pipe.zremrangebyscore(key, 0, current_time - window_size)
            
            # Count current entries
            pipe.zcard(key)
            
            # Add new entry
            request_id = hashlib.sha256(
                f"{current_time}:{client_id}".encode()
            ).hexdigest()
            pipe.zadd(key, {request_id: current_time})
            
            # Set expiry
            pipe.expire(key, window_size)
            
            results = await pipe.execute()
            current_count = results[1]
            
            remaining = max(0, settings.RATE_LIMIT_PER_MINUTE - current_count - 1)
            reset_time = int(window_size)
            
            if current_count >= settings.RATE_LIMIT_PER_MINUTE:
                return False, 0, reset_time
            
            return True, remaining, reset_time
            
        except Exception as exc:
            # Security enforcement fails closed instead of silently switching to
            # a per-process store that can be bypassed across replicas/restarts.
            raise RuntimeError("rate-limit backend unavailable") from exc
