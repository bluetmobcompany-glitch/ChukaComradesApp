from __future__ import annotations

import os

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

app = FastAPI(
    title="Chuka Comrades Python API",
    description="Python services for Chuka Comrades.",
    version="0.1.0",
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
    allow_credentials=False,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type"],
)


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
