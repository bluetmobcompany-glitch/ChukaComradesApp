from __future__ import annotations

import json
import os
import re
from pathlib import Path
from typing import Any

from fastapi import FastAPI, HTTPException, Query
from pydantic import BaseModel, Field
from ddgs import DDGS
from fastapi.middleware.cors import CORSMiddleware

app = FastAPI(
    title="Chuka Comrades Python API",
    description="Python services for Chuka Comrades.",
    version="0.2.0",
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
    allow_headers=["Authorization", "Content-Type"],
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
    return {
        "service": "chuka-comrades-python-api",
        "status": "ok",
        "docs": "/docs",
    }


@app.get("/health")
@app.get("/api/v1/health")
async def health() -> dict[str, str]:
    return {
        "status": "healthy",
        "service": "chuka-comrades-python-api",
        "version": app.version,
    }


@app.get("/api/v1/info")
async def info() -> dict[str, str]:
    return {
        "name": app.title,
        "version": app.version,
        "runtime": "python",
        "framework": "fastapi",
    }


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
    search_term = _normalise(q)
    level_filter = _normalise(level)
    faculty_filter = _normalise(faculty)
    campus_filter = _normalise(campus)

    matches = []
    for programme in programmes:
        aliases = programme.get("aliases") or []
        searchable = _normalise(" ".join([
            programme.get("name", ""),
            programme.get("level", ""),
            programme.get("faculty", ""),
            programme.get("campus", ""),
            *aliases,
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
        "items": matches[offset:offset + limit],
        "count": len(matches),
        "total": len(matches),
        "limit": limit,
        "offset": offset,
        "source": catalogue.get("source", "Chuka University programme catalogue"),
        "updated_at": catalogue.get("updated_at"),
    }


@app.get("/api/v1/academic/programmes/{programme_name}")
async def get_academic_programme(programme_name: str) -> dict[str, Any]:
    """Return one programme by its exact name or an alias."""
    catalogue = _load_programme_catalogue()
    requested = _normalise(programme_name)
    for programme in catalogue["programmes"]:
        candidates = [programme.get("name", ""), *(programme.get("aliases") or [])]
        if any(_normalise(candidate) == requested for candidate in candidates):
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
        # Avoid returning provider internals or credentials to public clients.
        raise HTTPException(
            status_code=502,
            detail="Public web search is temporarily unavailable. Please retry shortly.",
        ) from exc

    items = []
    for result in results:
        if not isinstance(result, dict):
            continue
        href = result.get("href") or result.get("url")
        title = str(result.get("title") or "").strip()
        if not href or not title:
            continue
        items.append({
            "title": title[:500],
            "url": str(href)[:2000],
            "snippet": str(result.get("body") or result.get("snippet") or "")[:2000],
            "source": "ddgs",
            "verified": False,
        })

    return {
        "query": query,
        "provider": "ddgs",
        "count": len(items),
        "items": items,
        "notice": "Search results are discovery references. Verify source quality, relevance and reuse permissions before adding material to the Library.",
    }


from discovery_connectors import (
    discover_units,
    search_library_pages,
    search_past_papers,
    search_research,
)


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
