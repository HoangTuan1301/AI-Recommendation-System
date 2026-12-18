"""Paths and settings shared by the backend."""

import os
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]

DATA_MOVIES = ROOT / "data" / "processed"
DATA_MUSIC = ROOT / "data" / "music" / "processed"
CKPT_MOVIES = ROOT / "models" / "checkpoints"
CKPT_MUSIC = ROOT / "models" / "checkpoints" / "music"
RESULTS = ROOT / "results"

# How many fitted models to keep in memory at once (Render free tier has 512 MB RAM).
MAX_CACHED_MODELS = int(os.getenv("MAX_CACHED_MODELS", "3"))

CORS_ORIGINS = [o.strip() for o in os.getenv(
    "CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173").split(",") if o.strip()]
