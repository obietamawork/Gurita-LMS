import httpx
from tenacity import retry, retry_if_exception_type, stop_after_attempt, wait_exponential
from typing import List, Dict, Optional
import json

from app.config import settings


class OpenRouterConfigurationError(Exception):
    """Raised when OpenRouter cannot be called because configuration is incomplete."""


class OpenRouterAPIError(Exception):
    """Raised when OpenRouter returns an error or cannot be reached."""


class OpenRouterService:
    """Service for interacting with OpenRouter API"""
    
    def __init__(self):
        self.base_url = settings.OPENROUTER_BASE_URL
        self.api_key = settings.OPENROUTER_API_KEY
        self.default_model = settings.DEFAULT_MODEL
        
    @retry(
        retry=retry_if_exception_type(OpenRouterAPIError),
        stop=stop_after_attempt(2),
        wait=wait_exponential(multiplier=1, min=1, max=2),
        reraise=True,
    )
    async def chat_completion(
        self,
        messages: List[Dict[str, str]],
        model: Optional[str] = None,
        context: Optional[str] = None,
        json_mode: bool = False,
        max_tokens: int = 2000,
        temperature: float = 0.7
    ) -> str:
        """
        Send chat completion request to OpenRouter
        
        Args:
            messages: List of message dicts with 'role' and 'content'
            model: Model to use (defaults to configured model)
            context: Additional context to prepend
            json_mode: Whether to request JSON response
            max_tokens: Maximum tokens in response
            temperature: Temperature for generation
        
        Returns:
            Generated response text
        """
        if not self.api_key:
            raise OpenRouterConfigurationError("OPENROUTER_API_KEY is not configured")

        # Prepend context if provided
        if context:
            messages = [{"role": "system", "content": f"Context:\n{context}"}] + messages
        
        headers = {
            "Authorization": f"Bearer {self.api_key}",
            "Content-Type": "application/json",
            "HTTP-Referer": "https://lms.local",
            "X-Title": "LMS AI Service"
        }
        
        payload = {
            "model": model or self.default_model,
            "messages": messages,
            "max_tokens": max_tokens,
            "temperature": temperature,
            "reasoning": {
                "effort": "none",
                "exclude": True,
            },
        }
        
        if json_mode:
            payload["response_format"] = {"type": "json_object"}
        
        try:
            async with httpx.AsyncClient() as client:
                response = await client.post(
                    f"{self.base_url}/chat/completions",
                    headers=headers,
                    json=payload,
                    timeout=25.0
                )
        except httpx.HTTPError as exc:
            raise OpenRouterAPIError("OpenRouter request failed") from exc

        if response.status_code != 200:
            error_detail = response.json() if response.content else "Unknown error"
            raise OpenRouterAPIError(
                f"OpenRouter API error: {response.status_code} - {error_detail}"
            )

        data = response.json()
        try:
            message = data["choices"][0]["message"]
            content = message.get("content")

            if isinstance(content, list):
                content = "\n".join(
                    part.get("text", "")
                    for part in content
                    if isinstance(part, dict) and part.get("text")
                )

            content = content or message.get("refusal")
        except (KeyError, IndexError, TypeError) as exc:
            raise OpenRouterAPIError("OpenRouter returned an unexpected response shape") from exc

        if not isinstance(content, str) or not content.strip():
            raise OpenRouterAPIError("OpenRouter returned an empty response")

        return content.strip()
    
    async def check_connection(self) -> bool:
        """Check if OpenRouter is accessible"""
        try:
            async with httpx.AsyncClient() as client:
                response = await client.get(
                    f"{self.base_url}/models",
                    headers={"Authorization": f"Bearer {self.api_key}"},
                    timeout=10.0
                )
                return response.status_code == 200
        except Exception:
            return False
    
    async def get_available_models(self) -> List[Dict]:
        """Get list of available models from OpenRouter"""
        async with httpx.AsyncClient() as client:
            response = await client.get(
                f"{self.base_url}/models",
                headers={"Authorization": f"Bearer {self.api_key}"},
                timeout=10.0
            )
            
            if response.status_code != 200:
                return []
            
            data = response.json()
            return data.get("data", [])
