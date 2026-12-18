"""One service class used for both domains (movies and music).

Both domains use the same 10 models, saved as `<model_id>.pkl` checkpoints. A model is
loaded the first time it is asked for and kept in a small shared LRU cache.
"""

import json
import re
import sys
import threading
import time
from collections import OrderedDict
from pathlib import Path

import joblib
import numpy as np
import pandas as pd

from backend.app import config

if str(config.ROOT) not in sys.path:
    sys.path.insert(0, str(config.ROOT))

# id, display name, family (translated by the frontend)
MODELS = [
    ("popularity", "Popularity", "baseline"),
    ("content_based", "Content-Based", "content"),
    ("user_cf", "User-Based CF", "neighborhood"),
    ("item_cf", "Item-Based CF", "neighborhood"),
    ("knn_baseline", "KNNBaseline", "neighborhood"),
    ("svd", "SVD", "factorization"),
    ("svdpp", "SVD++", "factorization"),
    ("nmf", "NMF", "factorization"),
    ("neural_cf", "NeuMF", "deep"),
    ("hybrid", "Hybrid", "hybrid"),
]
MODEL_IDS = [m[0] for m in MODELS]

# Hyper-parameters of the movie checkpoints (src/evaluation/benchmark_phase4c.py).
MOVIE_PARAMS = {
    "popularity": {"method": "weighted_rating"},
    "content_based": {"features": "TF-IDF (genres x3 + title)"},
    "user_cf": {"k_neighbors": 40, "similarity": "Pearson, shrinkage 5"},
    "item_cf": {"k_neighbors": 30, "similarity": "adjusted cosine"},
    "knn_baseline": {"k_neighbors": 30, "lambda_user": 10, "lambda_item": 25},
    "svd": {"n_factors": 20, "learning_rate": 0.01, "regularization": 0.05, "n_epochs": 30},
    "svdpp": {"n_factors": 20, "learning_rate": 0.01, "regularization": 0.05, "n_epochs": 20},
    "nmf": {"n_factors": 50, "learning_rate": 0.005, "regularization": 0.02, "n_epochs": 30},
    "neural_cf": {"n_factors_gmf": 32, "n_factors_mlp": 64, "layers": [128, 64, 32], "n_epochs": 15, "neg_ratio": 4},
    "hybrid": {"alpha": 0.8, "parts": "0.8 User-CF + 0.2 Content-Based"},
}
METRIC_COLS = ["precision_at_10", "recall_at_10", "f1_at_10", "ndcg_at_10", "hit_rate_at_10"]


class _ModelCache:
    def __init__(self, size: int):
        self.size, self.items, self.lock = size, OrderedDict(), threading.Lock()

    def get(self, path: Path):
        with self.lock:
            if path in self.items:
                self.items.move_to_end(path)
                return self.items[path]
            model = joblib.load(path)
            self.items[path] = model
            while len(self.items) > self.size:
                self.items.popitem(last=False)
            return model


CACHE = _ModelCache(config.MAX_CACHED_MODELS)


def _clean_movie_title(title: str) -> str:
    """'Godfather, The (1972)' -> 'The Godfather'; 'Convent, The (Convento, O) (1995)' -> 'The Convent'."""
    t = str(title).strip()
    while re.search(r"\s*\([^()]*\)$", t):  # drop "(1972)" and alternate titles "(Convento, O)"
        t = re.sub(r"\s*\([^()]*\)$", "", t).strip()
    m = re.match(r"^(.*), (The|A|An|Le|La|Les|Il|Das|Die|El)$", t)
    return f"{m.group(2)} {m.group(1)}" if m else t


class Domain:
    def __init__(self, key: str):
        self.key = key
        if key == "movies":
            self._load_movies()
        else:
            self._load_music()
        self.seen = self.train.groupby("user_id")["item_id"].apply(set).to_dict()
        self.all_items = np.array(sorted(self.items), dtype=int)
        self.sample_users = self._pick_sample_users()

    # ---------- data ----------
    def _load_movies(self):
        df = pd.read_csv(config.DATA_MOVIES / "movies_clean.csv")
        self.items = {
            int(r.movie_id): {
                "id": int(r.movie_id),
                "title": _clean_movie_title(r.title),
                "year": int(r.year) if pd.notna(r.year) else None,
                "tags": [g for g in str(r.genres_str).split("|") if g and g != "unknown"],
            }
            for r in df.itertuples()
        }
        tr = pd.read_csv(config.DATA_MOVIES / "train.csv")
        self.train = pd.DataFrame({"user_id": tr.user_id, "item_id": tr.movie_id, "value": tr.rating})
        self.ckpt_dir = config.CKPT_MOVIES
        self.params = MOVIE_PARAMS
        self.metrics_df = self._read_metrics(config.RESULTS / "phase4c_metrics.csv")

    def _load_music(self):
        songs_map = dict(pd.read_csv(config.DATA_MUSIC / "song_mapping.csv").values)
        users_map = dict(pd.read_csv(config.DATA_MUSIC / "user_mapping.csv").values)
        df = pd.read_csv(config.DATA_MUSIC / "songs.csv")
        self.items = {
            int(songs_map[r.song_id]): {
                "id": int(songs_map[r.song_id]),
                "title": str(r.title),
                "artist": str(r.artist_name),
                "tags": [],
            }
            for r in df.itertuples()
        }
        tr = pd.read_csv(config.DATA_MUSIC / "train.csv")
        self.train = pd.DataFrame({
            "user_id": tr.user_id.map(users_map).astype(int),
            "item_id": tr.song_id.map(songs_map).astype(int),
            "value": tr.play_count,
        })
        self.ckpt_dir = config.CKPT_MUSIC
        p = config.RESULTS / "music" / "best_params.json"
        self.params = json.loads(p.read_text()) if p.exists() else {}
        self.params["content_based"] = {"features": "TF-IDF (artist x3 + title)"}
        if "hybrid" in self.params:
            a = float(self.params["hybrid"].get("alpha", 0.8))
            self.params["hybrid"]["parts"] = f"{a:g} Item-CF + {1 - a:g} Content-Based"
        self.metrics_df = self._read_metrics(config.RESULTS / "music" / "test_metrics_10_models.csv")

    @staticmethod
    def _read_metrics(path: Path) -> list:
        if not path.exists():
            return []
        df = pd.read_csv(path)
        if "model_id" not in df.columns:  # movie benchmark file only has display names
            names = {"Popularity": "popularity", "Content-Based": "content_based",
                     "User-Based CF": "user_cf", "Item-Based CF": "item_cf",
                     "KNNBaseline": "knn_baseline", "SVD": "svd", "SVD++": "svdpp",
                     "NMF": "nmf", "Neural CF": "neural_cf", "Hybrid": "hybrid"}
            df["model_id"] = df["model"].map(names)
        return [{"model_id": r["model_id"], **{c: round(float(r[c]), 4) for c in METRIC_COLS}}
                for _, r in df.iterrows()]

    def _taste(self, uid: int, n: int = 3) -> list:
        rows = self.train[self.train.user_id == uid]
        if self.key == "movies":
            liked = rows[rows.value >= 4]
            counts = pd.Series([g for i in liked.item_id for g in self.items[i]["tags"]]).value_counts()
        else:
            counts = pd.Series([self.items[i]["artist"] for i in rows.item_id]).value_counts()
        return list(counts.index[:n])

    def _pick_sample_users(self) -> list:
        """A few real users with clearly different tastes, labelled from their own history."""
        sizes = self.train.groupby("user_id").size()
        pool = sizes[(sizes >= 20) & (sizes <= 120)].index
        picked, used = [], set()
        for uid in sorted(pool):
            taste = self._taste(int(uid), 1)
            if taste and taste[0] not in used:
                used.add(taste[0])
                picked.append(int(uid))
            if len(picked) == 5:
                break
        return [{"id": u, "count": int(sizes[u]), "taste": self._taste(u)} for u in picked]

    # ---------- API helpers ----------
    def meta(self) -> dict:
        return {
            "domain": self.key,
            "n_users": int(self.train.user_id.nunique()),
            "n_items": len(self.items),
            "user_id_range": [int(self.train.user_id.min()), int(self.train.user_id.max())],
            "models": [{"id": i, "name": n, "family": f, "params": self.params.get(i, {})}
                       for i, n, f in MODELS],
            "metrics": self.metrics_df,
            "sample_users": self.sample_users,
        }

    def history(self, uid: int, limit: int = 20) -> dict:
        rows = self.train[self.train.user_id == uid].sort_values("value", ascending=False).head(limit)
        return {
            "user_id": uid,
            "total": len(self.seen.get(uid, ())),
            "taste": self._taste(uid) if uid in self.seen else [],
            "items": [{**self.items[int(r.item_id)], "value": float(r.value)} for r in rows.itertuples()],
        }

    def recommend(self, uid: int, model_id: str, k: int = 10) -> dict:
        if model_id not in MODEL_IDS:
            raise KeyError(model_id)
        fallback = uid not in self.seen
        used = "popularity" if fallback else model_id
        t0 = time.perf_counter()
        model = CACHE.get(self.ckpt_dir / f"{used}.pkl")
        load_ms = (time.perf_counter() - t0) * 1000

        t1 = time.perf_counter()
        seen = self.seen.get(uid, set())
        candidates = [int(i) for i in self.all_items if int(i) not in seen]
        ids = model.recommend(user_id=uid, top_n=k, candidate_items=candidates)
        out = []
        for rank, i in enumerate(ids, start=1):
            try:
                score = float(model.predict(uid, int(i)))
            except Exception:
                score = None
            out.append({**self.items[int(i)], "rank": rank,
                        "score": None if score is None or not np.isfinite(score) else round(score, 4)})
        return {
            "user_id": uid, "model": used, "requested_model": model_id, "fallback": fallback,
            "inference_ms": round((time.perf_counter() - t1) * 1000, 1),
            "load_ms": round(load_ms, 1), "items": out,
        }


DOMAINS = {}


def get_domain(key: str) -> Domain:
    if key not in ("movies", "music"):
        raise KeyError(key)
    if key not in DOMAINS:
        DOMAINS[key] = Domain(key)
    return DOMAINS[key]
