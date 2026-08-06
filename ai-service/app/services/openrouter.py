import httpx
from typing import List, Dict, Optional
import json

from app.config import settings


class OpenRouterConfigurationError(Exception):
    """Raised when OpenRouter cannot be called because configuration is incomplete."""


class OpenRouterAPIError(Exception):
    """Raised when OpenRouter returns an error or cannot be reached."""


# Primary model is fast but unproven under load; fallback trades latency for
# reliability, so it gets a longer budget than a single primary attempt.
PRIMARY_MODEL_TIMEOUT_SECONDS = 35.0
FALLBACK_MODEL_TIMEOUT_SECONDS = 90.0


class OpenRouterService:
    """Service for interacting with OpenRouter API"""

    def __init__(self):
        self.base_url = settings.OPENROUTER_BASE_URL
        self.api_key = settings.OPENROUTER_API_KEY
        self.default_model = settings.DEFAULT_MODEL
        self.fallback_model = settings.FALLBACK_MODEL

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
        Send chat completion request to OpenRouter. Tries the requested/default
        model first; if that fails (error, empty response, or timeout), retries
        once against the configured fallback model before giving up.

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

        primary_model = model or self.default_model
        attempts = [(primary_model, PRIMARY_MODEL_TIMEOUT_SECONDS)]
        if self.fallback_model and self.fallback_model != primary_model:
            attempts.append((self.fallback_model, FALLBACK_MODEL_TIMEOUT_SECONDS))

        last_error: Optional[OpenRouterAPIError] = None
        for attempt_model, timeout_seconds in attempts:
            try:
                return await self._request_completion(
                    attempt_model, messages, json_mode, max_tokens, temperature, timeout_seconds
                )
            except OpenRouterAPIError as exc:
                last_error = exc
                continue

        raise last_error

    async def _request_completion(
        self,
        model: str,
        messages: List[Dict[str, str]],
        json_mode: bool,
        max_tokens: int,
        temperature: float,
        timeout_seconds: float,
    ) -> str:
        headers = {
            "Authorization": f"Bearer {self.api_key}",
            "Content-Type": "application/json",
            "HTTP-Referer": "https://lms.local",
            "X-Title": "LMS AI Service"
        }

        payload = {
            "model": model,
            "messages": messages,
            "max_tokens": max_tokens,
            "temperature": temperature,
        }

        if json_mode:
            payload["response_format"] = {"type": "json_object"}

        try:
            async with httpx.AsyncClient() as client:
                response = await client.post(
                    f"{self.base_url}/chat/completions",
                    headers=headers,
                    json=payload,
                    timeout=timeout_seconds
                )
        except httpx.HTTPError as exc:
            raise OpenRouterAPIError(f"OpenRouter request failed ({model})") from exc

        if response.status_code != 200:
            error_detail = response.json() if response.content else "Unknown error"
            raise OpenRouterAPIError(
                f"OpenRouter API error ({model}): {response.status_code} - {error_detail}"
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
            raise OpenRouterAPIError(f"OpenRouter returned an unexpected response shape ({model})") from exc

        if not isinstance(content, str) or not content.strip():
            raise OpenRouterAPIError(f"OpenRouter returned an empty response ({model})")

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
