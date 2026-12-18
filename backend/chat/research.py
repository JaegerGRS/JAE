from __future__ import annotations

from html.parser import HTMLParser
from urllib.parse import parse_qs, unquote, urlparse

import httpx


class _SearchResultParser(HTMLParser):
    def __init__(self) -> None:
        super().__init__()
        self.results: list[dict[str, str]] = []
        self._href = ""
        self._text: list[str] = []
        self._collecting = False

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        attributes = dict(attrs)
        if tag == "a" and "result__a" in (attributes.get("class") or ""):
            self._href = attributes.get("href") or ""
            self._text = []
            self._collecting = True

    def handle_data(self, data: str) -> None:
        if self._collecting:
            self._text.append(data)

    def handle_endtag(self, tag: str) -> None:
        if tag == "a" and self._collecting:
            title = " ".join(part.strip() for part in self._text if part.strip())
            url = _extract_result_url(self._href)
            if title and url:
                self.results.append({"title": title, "url": url})
            self._collecting = False


def _extract_result_url(value: str) -> str:
    parsed = urlparse(value)
    if parsed.netloc.endswith("duckduckgo.com") and parsed.path.startswith("/l/"):
        value = unquote(parse_qs(parsed.query).get("uddg", [""])[0])
        parsed = urlparse(value)
    if parsed.scheme in {"http", "https"} and parsed.netloc:
        return value
    return ""


class WebResearchService:
    async def search(self, query: str, limit: int = 5) -> list[dict[str, str]]:
        async with httpx.AsyncClient(timeout=12, follow_redirects=True) as client:
            response = await client.get(
                "https://html.duckduckgo.com/html/",
                params={"q": query},
                headers={"User-Agent": "JAE local research"},
            )
        response.raise_for_status()
        parser = _SearchResultParser()
        parser.feed(response.text)
        return parser.results[:limit]