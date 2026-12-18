"""REST API: the same endpoints serve /api/movies/... and /api/music/..."""

import os

os.environ.setdefault("OPENBLAS_NUM_THREADS", "1")

import threading
from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware

from backend.app import config
from backend.app.recommender import CACHE, get_domain

@asynccontextmanager
async def lifespan(_app):
    """Load data and the default model of each domain in the background,
    so the first visitor does not wait for it."""
    def work():
        for name, model in (("movies", "neural_cf"), ("music", "item_cf")):
            d = get_domain(name)
            CACHE.get(d.ckpt_dir / f"{model}.pkl")
    threading.Thread(target=work, daemon=True).start()
    yield


app = FastAPI(title="Movie & Music Recommender API", version="2.0.0", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=config.CORS_ORIGINS,
    allow_origin_regex=r"https://.*\.vercel\.app",
    allow_methods=["GET"],
    allow_headers=["*"],
)
app.add_middleware(GZipMiddleware, minimum_size=1000)


def _domain(name: str):
    try:
        return get_domain(name)
    except KeyError:
        raise HTTPException(404, "Domain must be 'movies' or 'music'")


@app.get("/api/health")
def health():
    return {"status": "ok"}


@app.get("/api/{domain}/meta")
def meta(domain: str):
    return _domain(domain).meta()


@app.get("/api/{domain}/users/{user_id}/history")
def history(domain: str, user_id: int, limit: int = Query(20, ge=1, le=100)):
    return _domain(domain).history(user_id, limit)


@app.get("/api/{domain}/recommend")
def recommend(domain: str, user_id: int, model: str = "neural_cf", k: int = Query(10, ge=1, le=50)):
    try:
        return _domain(domain).recommend(user_id, model, k)
    except KeyError:
        raise HTTPException(404, f"Unknown model '{model}'")
