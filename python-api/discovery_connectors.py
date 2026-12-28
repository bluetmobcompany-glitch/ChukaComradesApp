from __future__ import annotations

import re
import time
from html import unescape
from typing import Any
from urllib.parse import urlparse

import requests
from fastapi import HTTPException

CHUKA_LIBRARY_API = "https://library.chuka.ac.ke/wp-json/wp/v2/pages"
CHUKA_REPOSITORY = "https://repository.chuka.ac.ke"
CHUKA_DSPACE_API = f"{CHUKA_REPOSITORY}/server/api"
UNIT_CODE = re.compile(r"\b([A-Z]{3,5})[ _-]?(\d{3,5})\b")
USER_AGENT = "ChukaComradesAcademicLibrary/1.0 (+https://chuka-comrades-app.vercel.app)"


def _client() -> requests.Session:
    session = requests.Session()
    session.headers.update({"User-Agent": USER_AGENT, "Accept": "application/json"})
    return session


def _get_json(session: requests.Session, url: str, *, params: dict[str, Any] | None = None) -> tuple[Any, requests.Response]:
    try:
        response = session.get(url, params=params, timeout=(5, 25))
        response.raise_for_status()
        return response.json(), response
    except requests.RequestException as exc:
        raise HTTPException(
            status_code=502,
            detail="The Chuka University public repository is temporarily unavailable.",
        ) from exc
    except ValueError as exc:
        raise HTTPException(
            status_code=502,
            detail="The Chuka University source returned an unreadable response.",
        ) from exc


def search_library_pages(query: str = "", limit: int = 20) -> list[dict[str, Any]]:
    """Discover public Chuka Library WordPress pages; never downloads page attachments."""
    session = _client()
    output: list[dict[str, Any]] = []
    page = 1
    try:
        while page <= 3 and len(output) < limit:
            payload, response = _get_json(
                session,
                CHUKA_LIBRARY_API,
                params={
                    "per_page": min(100, limit - len(output)),
                    "page": page,
                    "_fields": "id,title,link,modified,excerpt",
                    **({"search": query} if query else {}),
                },
            )
            if not isinstance(payload, list):
                break
            for item in payload:
                title = unescape(str((item.get("title") or {}).get("rendered") or "")).strip()
                url = str(item.get("link") or "").strip()
                parsed = urlparse(url)
                if not title or parsed.scheme != "https" or parsed.hostname != "library.chuka.ac.ke":
                    continue
                excerpt = unescape(re.sub(r"<[^>]+>", " ", str((item.get("excerpt") or {}).get("rendered") or "")))
                output.append({
                    "title": title[:500],
                    "url": url,
                    "snippet": " ".join(excerpt.split())[:1200],
                    "modified_at": item.get("modified"),
                    "source": "chuka_library_wordpress",
                    "source_verified": True,
                    "content_verified": False,
                })
                if len(output) >= limit:
                    break
            total_pages = int(response.headers.get("X-WP-TotalPages", "1") or 1)
            if page >= total_pages or not payload:
                break
            page += 1
            time.sleep(0.2)
    finally:
        session.close()
    return output


def _repository_items(query: str, *, exams: bool, limit: int) -> list[dict[str, Any]]:
    """Search DSpace metadata only. Bitstreams are not fetched by discovery endpoints."""
    session = _client()
    output: list[dict[str, Any]] = []
    page = 0
    max_pages = 3
    try:
        while page < max_pages and len(output) < limit:
            params: dict[str, Any] = {"dsoType": "item", "page": page, "size": min(50, limit)}
            if query:
                params["query"] = f'"{query}"' if exams else query
            payload, _ = _get_json(session, f"{CHUKA_DSPACE_API}/discover/search/objects", params=params)
            try:
                result = payload["_embedded"]["searchResult"]
                objects = result.get("_embedded", {}).get("objects", [])
                total_pages = int(result.get("page", {}).get("totalPages", 1))
            except (KeyError, TypeError, ValueError):
                break
            for wrapper in objects:
                item = (wrapper.get("_embedded") or {}).get("indexableObject") or {}
                title = str(item.get("name") or "").strip()
                uuid = str(item.get("uuid") or "").strip()
                if not title or not uuid or not re.fullmatch(r"[0-9a-fA-F-]{16,64}", uuid):
                    continue
                is_exam = bool(UNIT_CODE.match(title.upper()))
                if is_exam != exams:
                    continue
                metadata = item.get("metadata") or {}

                def values(key: str) -> str:
                    return "; ".join(
                        str(value.get("value") or "").strip()
                        for value in metadata.get(key, [])
                        if isinstance(value, dict) and value.get("value")
                    )

                codes = list(dict.fromkeys(
                    f"{letters} {number}" for letters, number in UNIT_CODE.findall(title.upper())
                ))
                output.append({
                    "title": title[:500],
                    "url": f"{CHUKA_REPOSITORY}/items/{uuid}",
                    "uuid": uuid,
                    "unit_codes": codes,
                    "date": values("dc.date.issued")[:80],
                    "authors": (values("dc.contributor.author") or values("dc.creator"))[:500],
                    "document_type": values("dc.type")[:200],
                    "abstract": values("dc.description.abstract")[:1600],
                    "source": "chuka_university_dspace",
                    "source_verified": True,
                    "content_verified": False,
                })
                if len(output) >= limit:
                    break
            if page + 1 >= total_pages or not objects:
                break
            page += 1
            time.sleep(0.3)
    finally:
        session.close()
    return output


def search_past_papers(query: str = "", limit: int = 20) -> list[dict[str, Any]]:
    return _repository_items(query, exams=True, limit=limit)


def search_research(query: str, limit: int = 20) -> list[dict[str, Any]]:
    return _repository_items(query, exams=False, limit=limit)


def discover_units(prefix: str = "", limit: int = 100) -> list[dict[str, Any]]:
    """Infer candidate unit codes and title variants from repository item titles."""
    rows = _repository_items(prefix, exams=True, limit=min(limit * 3, 150))
    counts: dict[str, dict[str, Any]] = {}
    for row in rows:
        for code in row.get("unit_codes", []):
            normalized = re.sub(r"\s+", "", code).upper()
            if prefix and not normalized.startswith(re.sub(r"\s+", "", prefix).upper()):
                continue
            entry = counts.setdefault(normalized, {
                "unit_code": code,
                "title_examples": {},
                "paper_count": 0,
                "source": "chuka_university_dspace",
                "verified": False,
            })
            entry["paper_count"] += 1
            entry["title_examples"][row["title"]] = True
    return [
        {**item, "title_examples": list(item["title_examples"])[:5]}
        for item in sorted(counts.values(), key=lambda value: value["unit_code"])[:limit]
    ]
