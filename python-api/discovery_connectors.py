from __future__ import annotations

import logging
import re
import time
from html import unescape
from typing import Any
from urllib.parse import urlparse

import requests
from ddgs import DDGS
from fastapi import HTTPException

CHUKA_LIBRARY_API = "https://library.chuka.ac.ke/wp-json/wp/v2/pages"
CHUKA_LIBRARY_HOST = "library.chuka.ac.ke"
CHUKA_REPOSITORY = "https://repository.chuka.ac.ke"
CHUKA_REPOSITORY_HOST = "repository.chuka.ac.ke"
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
            detail="The Chuka University source is temporarily unavailable.",
        ) from exc
    except ValueError as exc:
        raise HTTPException(
            status_code=502,
            detail="The Chuka University source returned an unreadable response.",
        ) from exc


def _indexed_chuka_search(query: str, *, source: str, limit: int) -> list[dict[str, Any]]:
    """Search indexed official Chuka pages with several progressively broader queries."""
    if limit <= 0:
        return []

    if source == "chuka_library_wordpress":
        host = CHUKA_LIBRARY_HOST
        base = query.strip() or "Chuka University library digital library past papers"
        queries = [
            f'site:{host} "{base}"',
            f"site:{host} {base}",
            f"site:{host} Chuka University library e-resources",
        ]
    elif source == "chuka_past_papers":
        host = CHUKA_REPOSITORY_HOST
        base = query.strip() or "past examination papers"
        # Avoid Boolean-operator-heavy queries: several metasearch backends
        # return empty results for these even when the exact item is indexed.
        queries = [
            f'site:{host} "{base}"',
            f"site:{host} {base}",
            f'site:{host}/items "{base}"',
            f'site:{host}/handle "{base}"',
            f'site:{host} "Past Examination Papers" {base}',
        ]
    else:
        host = CHUKA_REPOSITORY_HOST
        base = query.strip() or "research thesis dissertation"
        queries = [
            f'site:{host} "{base}"',
            f"site:{host} {base}",
            f'site:{host}/items "{base}"',
            f'site:{host} "Research Articles" {base}',
            f'site:{host} "Masters Projects and Theses" {base}',
            f'site:{host} "Doctor of Philosophy Theses" {base}',
        ]

    items: list[dict[str, Any]] = []
    seen: set[str] = set()
    for search_query in queries:
        try:
            results = list(DDGS().text(
                search_query,
                region="wt-wt",
                safesearch="off",
                max_results=min(max(limit, 10), 20),
                backend="yahoo",
            ))
        except Exception as exc:
            print(
                f"Chuka indexed discovery query failed: source={source} "
                f"error_type={type(exc).__name__}",
                flush=True,
            )
            continue

        for result in results:
            if not isinstance(result, dict):
                continue
            url = str(result.get("href") or result.get("url") or "").strip()
            title = str(result.get("title") or "").strip()
            parsed = urlparse(url)
            if not title or parsed.scheme != "https" or (parsed.hostname or "").lower() != host:
                continue
            canonical_url = url.split("#", 1)[0]
            if canonical_url in seen:
                continue
            seen.add(canonical_url)
            snippet = str(result.get("body") or result.get("snippet") or "").strip()
            combined = f"{title} {snippet}".upper()
            codes = list(dict.fromkeys(
                f"{letters} {number}" for letters, number in UNIT_CODE.findall(combined)
            ))

            # When the student enters a unit code, prefer records that actually
            # mention it; retain other official Chuka hits for broader topic searches.
            requested_code = UNIT_CODE.search(base.upper())
            if source == "chuka_past_papers" and requested_code:
                requested = f"{requested_code.group(1)} {requested_code.group(2)}"
                compact_requested = requested.replace(" ", "")
                compact_text = re.sub(r"[^A-Z0-9]", "", combined)
                if compact_requested not in compact_text:
                    continue

            items.append({
                "title": title[:500],
                "url": canonical_url,
                "snippet": snippet[:1600],
                "unit_codes": codes,
                "source": "chuka_library_indexed_search" if source == "chuka_library_wordpress" else "chuka_repository_indexed_search",
                "source_verified": False,
                "content_verified": False,
                "discovery_method": "search_engine_index",
                "notice": "Indexed Chuka University search reference. The original page has not been checked by Chuka Comrades; open it to confirm availability and relevance.",
            })
            if len(items) >= limit:
                return items
    return items


def search_library_pages(query: str = "", limit: int = 20) -> list[dict[str, Any]]:
    """Discover public Chuka Library pages, falling back to indexed pages if needed."""
    session = _client()
    output: list[dict[str, Any]] = []
    page = 1
    try:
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
                    if not title or parsed.scheme != "https" or parsed.hostname != CHUKA_LIBRARY_HOST:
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
        except HTTPException:
            output = []
    finally:
        session.close()
    if output:
        return output[:limit]
    return _indexed_chuka_search(query, source="chuka_library_wordpress", limit=limit)


def _repository_items(query: str, *, exams: bool, limit: int) -> list[dict[str, Any]]:
    """Search DSpace metadata only, with an indexed-search fallback. Never fetches bitstreams."""
    session = _client()
    output: list[dict[str, Any]] = []
    page = 0
    max_pages = 3
    try:
        try:
            while page < max_pages and len(output) < limit:
                params: dict[str, Any] = {"dsoType": "item", "page": page, "size": min(50, limit)}
                if query:
                    # DSpace discovery uses tokenized queries; quoting a unit code can suppress valid matches.
                    params["query"] = query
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
                    is_exam = bool(UNIT_CODE.search(title.upper()))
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
        except HTTPException as exc:
            print(f"Chuka DSpace discovery request failed: exams={exams} detail={exc.detail}", flush=True)
            output = []
    finally:
        session.close()

    if output:
        return output[:limit]
    print(f"Chuka DSpace discovery returned no matching items: exams={exams} query={query!r}", flush=True)
    fallback_source = "chuka_past_papers" if exams else "chuka_research"
    return _indexed_chuka_search(query, source=fallback_source, limit=limit)


def search_past_papers(query: str = "", limit: int = 20) -> list[dict[str, Any]]:
    return _repository_items(query, exams=True, limit=limit)


def search_research(query: str, limit: int = 20) -> list[dict[str, Any]]:
    return _repository_items(query, exams=False, limit=limit)


def discover_units(prefix: str = "", limit: int = 100) -> list[dict[str, Any]]:
    """Infer candidate unit codes from DSpace results or indexed repository titles."""
    rows = _repository_items(prefix, exams=True, limit=min(limit * 3, 150))
    counts: dict[str, dict[str, Any]] = {}
    normalized_prefix = re.sub(r"\s+", "", prefix).upper()
    for row in rows:
        codes = row.get("unit_codes") or [
            f"{letters} {number}"
            for letters, number in UNIT_CODE.findall(str(row.get("title") or "").upper())
        ]
        for code in codes:
            normalized = re.sub(r"\s+", "", code).upper()
            if normalized_prefix and not normalized.startswith(normalized_prefix):
                continue
            entry = counts.setdefault(normalized, {
                "unit_code": code,
                "title_examples": {},
                "paper_count": 0,
                "source": row.get("source", "chuka_university_dspace"),
                "verified": bool(row.get("source_verified")),
                "discovery_method": row.get("discovery_method", "repository_api"),
            })
            entry["paper_count"] += 1
            entry["title_examples"][row.get("title", "")] = True
    return [
        {**item, "title_examples": list(item["title_examples"])[:5]}
        for item in sorted(counts.values(), key=lambda value: value["unit_code"])[:limit]
    ]
