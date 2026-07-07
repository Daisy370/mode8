"""LLM service wrapper for OpenAI-compatible API."""
from openai import AsyncOpenAI

from config import LLM_API_KEY, LLM_BASE_URL, LLM_MODEL

_client = None


def _get_client():
    """Lazy-init the OpenAI client so the server can start without an API key."""
    global _client
    if _client is None:
        if not LLM_API_KEY:
            raise RuntimeError(
                "LLM_API_KEY is not set. "
                "Set the environment variable: $env:LLM_API_KEY='your-key' (PowerShell) "
                "or export LLM_API_KEY='your-key' (Bash)"
            )
        _client = AsyncOpenAI(api_key=LLM_API_KEY, base_url=LLM_BASE_URL)
    return _client


async def chat(messages: list[dict[str, str]], model: str | None = None, temperature: float = 0.3) -> str:
    """Send a chat completion request and return the response text."""
    response = await _get_client().chat.completions.create(
        model=model or LLM_MODEL,
        messages=messages,
        temperature=temperature,
    )
    return response.choices[0].message.content or ""


async def chat_json(messages: list[dict[str, str]], model: str | None = None) -> str:
    """Chat completion with JSON mode."""
    response = await _get_client().chat.completions.create(
        model=model or LLM_MODEL,
        messages=messages,
        temperature=0.1,
        response_format={"type": "json_object"},
    )
    return response.choices[0].message.content or "{}"
