from __future__ import annotations

import hmac
import json
import logging
import os
import re
from pathlib import Path
from datetime import datetime, timezone
from typing import Any
from urllib.parse import urlparse

import requests
from fastapi import FastAPI, Header, HTTPException, Query, Response
from pydantic import BaseModel, Field
from ddgs import DDGS
from fastapi.middleware.cors import CORSMiddleware

app = FastAPI(
    title="Chuka Comrades Python API",
    description="Python services for Chuka Comrades.",
    version="0.3.0",
)

_default_origins = [
    "https://chuka-comrades-app.vercel.app",
    "https://chuka-comrades-app-bluetmobcompany-5733.vercel.app",
    "https://bluetmobcompany-glitch.github.io",
    "http://localhost:5173",
]
_allowed_origins = [
    origin.strip()
    for origin in os.getenv("CHUKA_FRONTEND_ORIGINS", ",".join(_default_origins)).split(",")
    if origin.strip()
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=_allowed_origins,
    allow_origin_regex=os.getenv(
        "CHUKA_FRONTEND_ORIGIN_REGEX",
        r"^https://chuka-comrades-app(?:-[a-z0-9-]+)?-bluetmobcompany-5733\.vercel\.app$",
    ),
    allow_credentials=False,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "Cache-Control", "Pragma", "X-Library-Ingestion-Key"],
)

_CATALOGUE_PATH = Path(__file__).parent / "data" / "programmes.json"


def _normalise(value: str | None) -> str:
    return re.sub(r"[^a-z0-9]+", " ", (value or "").lower().replace("&", "and")).strip()


def _load_programme_catalogue() -> dict[str, Any]:
    try:
        with _CATALOGUE_PATH.open("r", encoding="utf-8") as catalogue_file:
            payload = json.load(catalogue_file)
    except (OSError, json.JSONDecodeError) as exc:
        raise HTTPException(status_code=503, detail="The academic programme catalogue is temporarily unavailable.") from exc
    if not isinstance(payload, dict) or not isinstance(payload.get("programmes"), list):
        raise HTTPException(status_code=503, detail="The academic programme catalogue is not configured correctly.")
    return payload


@app.get("/")
async def root() -> dict[str, str]:
    return {"service": "chuka-comrades-python-api", "status": "ok", "docs": "/docs"}


@app.get("/health")
@app.get("/api/v1/health")
async def health() -> dict[str, str]:
    return {"status": "healthy", "service": "chuka-comrades-python-api", "version": app.version}


@app.get("/api/v1/info")
async def info() -> dict[str, str]:
    return {"name": app.title, "version": app.version, "runtime": "python", "framework": "fastapi"}


@app.get("/api/v1/academic/programmes")
async def list_academic_programmes(
    q: str | None = Query(default=None, max_length=160, description="Search programme name, aliases, level, faculty or campus."),
    level: str | None = Query(default=None, max_length=80),
    faculty: str | None = Query(default=None, max_length=120),
    campus: str | None = Query(default=None, max_length=120),
    limit: int = Query(default=1000, ge=1, le=1000),
    offset: int = Query(default=0, ge=0),
) -> dict[str, Any]:
    """Search the university-wide programme catalogue, independently of uploaded resources."""
    catalogue = _load_programme_catalogue()
    programmes = catalogue["programmes"]
    search_term, level_filter = _normalise(q), _normalise(level)
    faculty_filter, campus_filter = _normalise(faculty), _normalise(campus)
    matches = []
    for programme in programmes:
        aliases = programme.get("aliases") or []
        searchable = _normalise(" ".join([
            programme.get("name", ""), programme.get("level", ""),
            programme.get("faculty", ""), programme.get("campus", ""), *aliases,
        ]))
        if search_term and search_term not in searchable:
            continue
        if level_filter and level_filter not in _normalise(programme.get("level", "")):
            continue
        if faculty_filter and faculty_filter not in _normalise(programme.get("faculty", "")):
            continue
        if campus_filter and campus_filter not in _normalise(programme.get("campus", "")):
            continue
        matches.append(programme)
    return {
        "items": matches[offset:offset + limit], "count": len(matches), "total": len(matches),
        "limit": limit, "offset": offset,
        "source": catalogue.get("source", "Chuka University programme catalogue"),
        "updated_at": catalogue.get("updated_at"),
    }


@app.get("/api/v1/academic/programmes/{programme_name}")
async def get_academic_programme(programme_name: str) -> dict[str, Any]:
    """Return one programme by its exact name or an alias."""
    catalogue = _load_programme_catalogue()
    requested = _normalise(programme_name)
    for programme in catalogue["programmes"]:
        if any(_normalise(candidate) == requested for candidate in [programme.get("name", ""), *(programme.get("aliases") or [])]):
            return programme
    raise HTTPException(status_code=404, detail="Programme not found in the current catalogue.")


class WebSearchRequest(BaseModel):
    query: str = Field(min_length=2, max_length=240)
    max_results: int = Field(default=8, ge=1, le=10)


@app.post("/api/v1/discovery/web-search")
def search_public_web(payload: WebSearchRequest) -> dict[str, Any]:
    """Search the public web for discovery; results are unverified references, not Library documents."""
    query = " ".join(payload.query.split())
    try:
        results = list(DDGS().text(query, max_results=payload.max_results))
    except Exception as exc:
        raise HTTPException(status_code=502, detail="Public web search is temporarily unavailable. Please retry shortly.") from exc
    items = []
    for result in results:
        if not isinstance(result, dict):
            continue
        href = result.get("href") or result.get("url")
        title = str(result.get("title") or "").strip()
        if href and title:
            items.append({
                "title": title[:500], "url": str(href)[:2000],
                "snippet": str(result.get("body") or result.get("snippet") or "")[:2000],
                "source": "ddgs", "verified": False,
            })
    return {
        "query": query, "provider": "ddgs", "count": len(items), "items": items,
        "notice": "Search results are discovery references. Verify source quality, relevance and reuse permissions before adding material to the Library.",
    }


from discovery_connectors import discover_units, search_library_pages, search_past_papers, search_research, search_repository


class ChukaSourceSearchRequest(BaseModel):
    query: str = Field(default="", max_length=180)
    limit: int = Field(default=20, ge=1, le=50)


@app.post("/api/v1/discovery/chuka-library/pages")
def discover_chuka_library_pages(payload: ChukaSourceSearchRequest) -> dict[str, Any]:
    items = search_library_pages(payload.query.strip(), payload.limit)
    return {"provider": "chuka_library_wordpress", "query": payload.query.strip(), "count": len(items), "items": items}


@app.post("/api/v1/discovery/chuka-repository/papers")
def discover_chuka_past_papers(payload: ChukaSourceSearchRequest) -> dict[str, Any]:
    items = search_past_papers(payload.query.strip(), payload.limit)
    return {"provider": "chuka_university_dspace", "query": payload.query.strip(), "count": len(items), "items": items}


@app.post("/api/v1/discovery/chuka-repository/research")
def discover_chuka_research(payload: ChukaSourceSearchRequest) -> dict[str, Any]:
    if len(payload.query.strip()) < 2:
        raise HTTPException(status_code=422, detail="Enter at least two characters for a research topic.")
    items = search_research(payload.query.strip(), payload.limit)
    return {"provider": "chuka_university_dspace", "query": payload.query.strip(), "count": len(items), "items": items}


@app.post("/api/v1/discovery/chuka-repository/units")
def discover_chuka_units(payload: ChukaSourceSearchRequest) -> dict[str, Any]:
    items = discover_units(payload.query.strip(), payload.limit)
    return {"provider": "chuka_university_dspace", "query": payload.query.strip(), "count": len(items), "items": items}


@app.get("/api/v1/repository/search")
def search_public_repository(
    response: Response,
    q: str = Query(default="", max_length=200, description="Search all public repository records."),
    page: int = Query(default=1, ge=1),
    size: int = Query(default=20, ge=1, le=100),
    record_type: str = Query(default="all", pattern=r"^(all|past_papers|research_articles|masters_theses|phd_theses)$"),
) -> dict[str, Any]:
    """Live metadata-only search of the complete public Chuka University DSpace repository."""
    response.headers["Cache-Control"] = "no-store, no-cache, must-revalidate, max-age=0"
    response.headers["Pragma"] = "no-cache"
    response.headers["Expires"] = "0"
    return search_repository(q, page, size, record_type)


class LibraryIngestionRequest(BaseModel):
    provider: str = Field(pattern=r"^(chuka_library_wordpress|chuka_university_dspace|ddgs_public_web)$")
    query: str = Field(default="", max_length=240)
    items: list[dict[str, Any]] = Field(min_length=1, max_length=50)


@app.post("/api/v1/library/ingest-discovery")
def ingest_library_discovery(
    payload: LibraryIngestionRequest,
    ingestion_key: str | None = Header(default=None, alias="X-Library-Ingestion-Key"),
) -> dict[str, Any]:
    """Persist discovery metadata for review; this endpoint never downloads or publishes files."""
    expected_key = os.getenv("LIBRARY_INGESTION_API_KEY", "")
    supabase_url = os.getenv("SUPABASE_URL", "").rstrip("/")
    service_key = os.getenv("SUPABASE_SERVICE_ROLE_KEY", "")
    if not expected_key or not supabase_url or not service_key:
        raise HTTPException(status_code=503, detail="Library ingestion is not configured on this API.")
    if not ingestion_key or not hmac.compare_digest(ingestion_key, expected_key):
        raise HTTPException(status_code=401, detail="Invalid ingestion credentials.")

    safe_items: list[dict[str, Any]] = []
    for item in payload.items:
        title = str(item.get("title") or "").strip()[:500]
        url = str(item.get("url") or "").strip()[:2000]
        parsed = urlparse(url)
        if not title or parsed.scheme != "https" or not parsed.hostname:
            continue
        if payload.provider == "chuka_library_wordpress" and parsed.hostname.lower() != "library.chuka.ac.ke":
            continue
        if payload.provider == "chuka_university_dspace" and parsed.hostname.lower() != "repository.chuka.ac.ke":
            continue
        safe_items.append({
            **item,
            "title": title,
            "url": url,
            "snippet": str(item.get("snippet") or item.get("abstract") or "")[:2000],
        })
    if not safe_items:
        raise HTTPException(status_code=422, detail="No valid HTTPS discovery results were supplied.")

    try:
        response = requests.post(
            f"{supabase_url}/rest/v1/rpc/library_ingest_discovery_results",
            headers={
                "apikey": service_key,
                "Authorization": f"Bearer {service_key}",
                "Content-Type": "application/json",
                "Accept": "application/json",
            },
            json={"p_source_key": payload.provider, "p_query": payload.query, "p_items": safe_items},
            timeout=(5, 20),
        )
        if not response.ok:
            # Log only the destination hostname, HTTP status and bounded response body.
            # Never log request headers or credentials.
            supabase_host = urlparse(supabase_url).hostname or "invalid-host"
            logging.getLogger(__name__).error(
                "Library RPC failed: host=%s status=%s response=%s",
                supabase_host,
                response.status_code,
                response.text[:2000],
            )
            raise HTTPException(status_code=502, detail="The Library database could not save these discovery results.")
        result = response.json()
    except requests.RequestException as exc:
        supabase_host = urlparse(supabase_url).hostname or "invalid-host"
        logging.getLogger(__name__).exception(
            "Library RPC request failed: host=%s error_type=%s",
            supabase_host,
            type(exc).__name__,
        )
        raise HTTPException(status_code=502, detail="The Library database is temporarily unavailable.") from exc
    except ValueError as exc:
        raise HTTPException(status_code=502, detail="The Library database returned an unreadable response.") from exc

    return {"status": "saved_for_review", "result": result, "downloaded": 0, "published": 0}


# Firebase ID tokens are verified against Google's published signing keys.
# The allowlisted administrator email is configured server-side in Vercel.
_FIREBASE_PROJECT_ID = os.getenv("FIREBASE_PROJECT_ID", "chuka-comrades-app")
_FIREBASE_ADMIN_EMAIL = os.getenv("LIBRARY_ADMIN_EMAIL", "bluetmobcompany@gmail.com").strip().lower()


def _verify_library_admin(authorization: str | None) -> str:
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="A Firebase sign-in token is required.")
    token = authorization[7:].strip()
    if not token:
        raise HTTPException(status_code=401, detail="A Firebase sign-in token is required.")
    try:
        import jwt
        from jwt import PyJWKClient
        jwks = PyJWKClient(
            "https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com",
            cache_keys=True,
        )
        signing_key = jwks.get_signing_key_from_jwt(token)
        claims = jwt.decode(
            token,
            signing_key.key,
            algorithms=["RS256"],
            audience=_FIREBASE_PROJECT_ID,
            issuer=f"https://securetoken.google.com/{_FIREBASE_PROJECT_ID}",
            options={"require": ["exp", "iat", "sub", "aud", "iss"]},
            leeway=30,
        )
    except Exception as exc:
        logging.getLogger(__name__).warning("Library admin token verification failed: %s", type(exc).__name__)
        raise HTTPException(status_code=401, detail="Your sign-in session is invalid or expired.") from exc

    email = str(claims.get("email") or "").strip().lower()
    if not email or email != _FIREBASE_ADMIN_EMAIL or claims.get("email_verified") is not True:
        raise HTTPException(status_code=403, detail="This account is not authorised to manage the Academic Library.")
    return email


def _library_admin_rpc(function_name: str, payload: dict[str, Any]) -> Any:
    supabase_url = os.getenv("SUPABASE_URL", "").rstrip("/")
    service_key = os.getenv("SUPABASE_SERVICE_ROLE_KEY", "")
    if not supabase_url or not service_key:
        raise HTTPException(status_code=503, detail="The Library admin service is not configured.")
    try:
        response = requests.post(
            f"{supabase_url}/rest/v1/rpc/{function_name}",
            headers={
                "apikey": service_key,
                "Authorization": f"Bearer {service_key}",
                "Content-Type": "application/json",
                "Accept": "application/json",
            },
            json=payload,
            timeout=(5, 20),
        )
    except requests.RequestException as exc:
        raise HTTPException(status_code=502, detail="The Library database is temporarily unavailable.") from exc
    if not response.ok:
        logging.getLogger(__name__).error(
            "Library admin RPC failed: function=%s status=%s response=%s",
            function_name, response.status_code, response.text[:1000],
        )
        if response.status_code == 404:
            raise HTTPException(status_code=503, detail="The Library admin database migration has not been applied yet.")
        raise HTTPException(status_code=502, detail="The Library database could not complete the admin request.")
    try:
        return response.json()
    except ValueError as exc:
        raise HTTPException(status_code=502, detail="The Library database returned an unreadable response.") from exc


class LibraryReviewUpdate(BaseModel):
    review_status: str = Field(pattern=r"^(in_review|approved|rejected|changes_requested)$")
    reviewer_notes: str = Field(default="", max_length=4000)


@app.get("/api/v1/admin/library/reviews")
def list_library_reviews(
    authorization: str | None = Header(default=None),
    status: str = Query(default="pending", pattern=r"^(pending|in_review|approved|rejected|changes_requested|all)$"),
    limit: int = Query(default=50, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
) -> dict[str, Any]:
    """Return the private review queue to the single allowlisted, verified Firebase admin."""
    _verify_library_admin(authorization)
    result = _library_admin_rpc(
        "library_admin_list_reviews",
        {"p_status": status, "p_limit": limit, "p_offset": offset},
    )
    return result


@app.patch("/api/v1/admin/library/reviews/{review_id}")
def update_library_review(
    review_id: str,
    payload: LibraryReviewUpdate,
    authorization: str | None = Header(default=None),
) -> dict[str, Any]:
    """Update one review decision. This endpoint does not publish or expose document files."""
    admin_email = _verify_library_admin(authorization)
    if not re.fullmatch(r"[0-9a-fA-F-]{36}", review_id):
        raise HTTPException(status_code=422, detail="Invalid review identifier.")
    updated = _library_admin_rpc(
        "library_admin_update_review",
        {
            "p_review_id": review_id,
            "p_review_status": payload.review_status,
            "p_reviewer_notes": payload.reviewer_notes.strip(),
            "p_reviewed_by": admin_email,
        },
    )
    return {"status": "updated", "item": updated, "published": False}
