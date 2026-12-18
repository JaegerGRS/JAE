from __future__ import annotations

import json
from collections.abc import AsyncGenerator

import httpx

from backend.core.config import InferenceConfig
from backend.inference.schemas import GenerateRequest, GenerateResult, InferenceProvider, ProviderHealth


class OllamaProvider(InferenceProvider):
    name = "ollama"

    def __init__(self, cfg: InferenceConfig) -> None:
        self.cfg = cfg
        self._base_url = cfg.openai_base_url.removesuffix("/v1").rstrip("/")
        self._client = httpx.AsyncClient(timeout=cfg.request_timeout_seconds)

    async def start(self) -> None:
        return None

    async def stop(self) -> None:
        await self._client.aclose()

    async def health(self) -> ProviderHealth:
        try:
            response = await self._client.get(f"{self._base_url}/api/tags")
            if response.is_success:
                return ProviderHealth(ok=True, name=self.name, message="online")
            return ProviderHealth(ok=False, name=self.name, message=f"status={response.status_code}")
        except httpx.HTTPError as exc:
            return ProviderHealth(ok=False, name=self.name, message=str(exc))

    async def list_models(self) -> list[str]:
        response = await self._client.get(f"{self._base_url}/api/tags")
        response.raise_for_status()
        return [item.get("name", "unknown") for item in response.json().get("models", [])]

    async def generate(self, request: GenerateRequest) -> GenerateResult:
        response = await self._client.post(
            f"{self._base_url}/api/chat",
            json={"model": request.model, "messages": [m.model_dump() for m in request.messages], "stream": False},
        )
        response.raise_for_status()
        return GenerateResult(model=request.model, text=response.json()["message"]["content"])

    async def stream_generate(self, request: GenerateRequest) -> AsyncGenerator[str, None]:
        async with self._client.stream(
            "POST",
            f"{self._base_url}/api/chat",
            json={"model": request.model, "messages": [m.model_dump() for m in request.messages], "stream": True},
        ) as response:
            response.raise_for_status()
            async for line in response.aiter_lines():
                if not line:
                    continue
                payload = json.loads(line)
                content = payload.get("message", {}).get("content", "")
                if content:
                    yield json.dumps({"choices": [{"delta": {"content": content}}]})

    async def embed(self, texts: list[str], model: str) -> list[list[float]]:
        response = await self._client.post(f"{self._base_url}/api/embed", json={"model": model, "input": texts})
        response.raise_for_status()
        return response.json().get("embeddings", [])