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
    logger = logging.getLogger(__name__)
    started = time.monotonic()
    try:
        response = session.get(url, params=params, timeout=(8, 30))
        elapsed_ms = round((time.monotonic() - started) * 1000)
        if not response.ok:
            # Keep the diagnostic excerpt short and avoid returning upstream HTML to clients.
            excerpt = " ".join(response.text[:300].split())
            logger.error(
                "Chuka upstream HTTP failure: host=%s path=%s status=%s elapsed_ms=%s content_type=%s body_excerpt=%r",
                urlparse(url).hostname, urlparse(url).path, response.status_code,
                elapsed_ms, response.headers.get("Content-Type", ""), excerpt,
            )
            response.raise_for_status()
        try:
            payload = response.json()
        except ValueError:
            logger.error(
                "Chuka upstream invalid JSON: host=%s path=%s status=%s elapsed_ms=%s content_type=%s",
                urlparse(url).hostname, urlparse(url).path, response.status_code,
                elapsed_ms, response.headers.get("Content-Type", ""),
            )
            raise
        logger.info(
            "Chuka upstream request succeeded: host=%s path=%s status=%s elapsed_ms=%s",
            urlparse(url).hostname, urlparse(url).path, response.status_code, elapsed_ms,
        )
        return payload, response
    except requests.Timeout as exc:
        logger.exception(
            "Chuka upstream timeout: host=%s path=%s error_type=%s elapsed_ms=%s",
            urlparse(url).hostname, urlparse(url).path, type(exc).__name__,
            round((time.monotonic() - started) * 1000),
        )
        raise HTTPException(
            status_code=502,
            detail="The Chuka University source timed out. Please retry.",
        ) from exc
    except requests.HTTPError as exc:
        raise HTTPException(
            status_code=502,
            detail="The Chuka University source returned an HTTP error.",
        ) from exc
    except requests.RequestException as exc:
        logger.exception(
            "Chuka upstream connection failure: host=%s path=%s error_type=%s elapsed_ms=%s",
            urlparse(url).hostname, urlparse(url).path, type(exc).__name__,
            round((time.monotonic() - started) * 1000),
        )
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


# Stable DSpace collection UUIDs from Chuka University's public repository.
PAST_PAPERS_COLLECTION = "a02549fc-d38e-44ed-8cc4-10c1d2c50819"
RESEARCH_COLLECTIONS = [
    ("c68e7a71-e4d3-4f6e-bc0d-11b3a6aaeabf", "Research Articles"),
    ("7581e140-493e-411c-8082-2d9fdc4c1a96", "Masters Projects and Theses"),
    ("52a04093-2a19-4582-af5c-c8eb502bf60f", "Doctor of Philosophy Theses and Dissertations"),
]


def _repository_items(query: str, *, exams: bool, limit: int) -> list[dict[str, Any]]:
    """Search only the relevant official DSpace collections; never fetch bitstreams."""
    session = _client()
    output: list[dict[str, Any]] = []
    seen: set[str] = set()
    collections = (
        [(PAST_PAPERS_COLLECTION, "Past Examination Papers")]
        if exams else RESEARCH_COLLECTIONS
    )
    # Split the result budget across research collections so one collection
    # cannot crowd out theses or research articles.
    per_collection_limit = max(1, (limit + len(collections) - 1) // len(collections))
    try:
        for collection_id, collection_name in collections:
            page = 0
            collection_count = 0
            while page < 3 and collection_count < per_collection_limit and len(output) < limit:
                params: dict[str, Any] = {
                    "dsoType": "item",
                    "scope": collection_id,
                    "page": page,
                    "size": min(50, per_collection_limit - collection_count),
                }
                if query:
                    # DSpace discovery tokenizes plain text; do not quote unit codes.
                    params["query"] = query
                try:
                    payload, _ = _get_json(
                        session, f"{CHUKA_DSPACE_API}/discover/search/objects", params=params
                    )
                except HTTPException as exc:
                    logging.getLogger(__name__).warning(
                        "Chuka DSpace collection search failed: collection=%s detail=%s",
                        collection_name, exc.detail,
                    )
                    break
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
                    if uuid in seen:
                        continue
                    seen.add(uuid)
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
                        "collection": collection_name,
                        "source": "chuka_university_dspace",
                        "source_verified": True,
                        "content_verified": False,
                    })
                    collection_count += 1
                    if collection_count >= per_collection_limit or len(output) >= limit:
                        break
                if page + 1 >= total_pages or not objects or collection_count >= per_collection_limit:
                    break
                page += 1
                time.sleep(0.2)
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


# Public, live search across the complete Chuka University DSpace repository.
# These collection scopes are optional record-type filters; "all" deliberately
# omits scope so DSpace searches every public item.
REPOSITORY_RECORD_SCOPES = {
    "past_papers": ("a02549fc-d38e-44ed-8cc4-10c1d2c50819", "Past Examination Papers"),
    "research_articles": ("c68e7a71-e4d3-4f6e-bc0d-11b3a6aaeabf", "Research Articles"),
    "masters_theses": ("7581e140-493e-411c-8082-2d9fdc4c1a96", "Masters Projects and Theses"),
    "phd_theses": ("52a04093-2a19-4582-af5c-c8eb502bf60f", "Doctor of Philosophy Theses and Dissertations"),
}


def search_repository(query: str = "", page: int = 1, size: int = 20, record_type: str = "all") -> dict[str, Any]:
    """Search live public DSpace item metadata. Never falls back, stores, or fetches bitstreams."""
    selected_type = (record_type or "all").strip().lower()
    if selected_type not in {"all", *REPOSITORY_RECORD_SCOPES.keys()}:
        raise HTTPException(status_code=422, detail="Unsupported repository record type.")
    session = _client()
    params: dict[str, Any] = {"dsoType": "item", "page": page - 1, "size": size}
    clean_query = " ".join((query or "").split())
    if clean_query:
        params["query"] = clean_query
    if selected_type != "all":
        params["scope"] = REPOSITORY_RECORD_SCOPES[selected_type][0]
    try:
        payload, _ = _get_json(
            session, f"{CHUKA_DSPACE_API}/discover/search/objects", params=params
        )
    finally:
        session.close()

    try:
        result = payload["_embedded"]["searchResult"]
        wrappers = result.get("_embedded", {}).get("objects", [])
        page_info = result.get("page", {})
        total = int(page_info.get("totalElements", 0))
        total_pages = int(page_info.get("totalPages", 0))
    except (KeyError, TypeError, ValueError) as exc:
        raise HTTPException(status_code=502, detail="The Chuka University repository returned an unexpected search response.") from exc

    items: list[dict[str, Any]] = []
    for wrapper in wrappers:
        item = (wrapper.get("_embedded") or {}).get("indexableObject") or {}
        if str(item.get("type") or wrapper.get("type") or "").lower() != "item":
            continue
        title = str(item.get("name") or "").strip()
        uuid = str(item.get("uuid") or "").strip()
        if not title or not re.fullmatch(r"[0-9a-fA-F-]{16,64}", uuid):
            continue
        metadata = item.get("metadata") or {}

        def metadata_values(*keys: str) -> str:
            for key in keys:
                values = metadata.get(key, [])
                if isinstance(values, list):
                    text = "; ".join(
                        str(value.get("value") or "").strip()
                        for value in values
                        if isinstance(value, dict) and value.get("value")
                    )
                    if text:
                        return text
            return ""

        authors = metadata_values("dc.contributor.author", "dc.creator")
        date = metadata_values("dc.date.issued", "dc.date.accessioned", "dc.date.created")
        doc_type = metadata_values("dc.type")
        collection = REPOSITORY_RECORD_SCOPES.get(selected_type, (None, ""))[1] if selected_type != "all" else ""
        items.append({
            "title": title[:500],
            "authors": authors[:500],
            "date": date[:100],
            "document_type": doc_type[:200],
            "collection": collection,
            "link": f"{CHUKA_REPOSITORY}/items/{uuid}",
            "uuid": uuid,
        })

    return {
        "query": clean_query,
        "record_type": selected_type,
        "items": items,
        "total": total,
        "page": page,
        "size": size,
        "total_pages": total_pages,
        "has_more": page < total_pages,
        "source": "Chuka University Repository",
    }
