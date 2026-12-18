"""Train and evaluate the SAME 10 models used for movies on the music dataset.

Music data (Million Song Dataset Taste Profile) only has play counts (implicit
feedback). To reuse the 10 movie models unchanged, every play count is turned
into a pseudo-rating on the 1-5 scale:

    r = 1 + 4 * min(1, log(1 + play_count) / log(1 + C)),   C = 20

    play_count = 1 -> 1.91,  2 -> 2.44,  5 -> 3.35,  10 -> 4.15,  >= 20 -> 5.0

Every held-out (validation/test) song a user listened to counts as relevant.

Implicit data has no "dislike" signal: a user only has songs they played. Models that
learn to predict a rating (User-CF, Item-CF, KNNBaseline, SVD, SVD++, NMF) would then
only learn rating *levels* among listened songs and rank badly. Following the usual
practice for implicit feedback (the same idea NeuMF uses), for these six models we add
`neg_ratio` randomly sampled unplayed songs per played song with rating 0
(negative sampling). The algorithms themselves are unchanged. Content-Based,
Popularity and NeuMF are trained on the played songs only (NeuMF samples its own
negatives).

Usage:
    python scripts/train_music_models.py tune   # grid search on the validation set
    python scripts/train_music_models.py final  # fit on train, evaluate on test, save checkpoints
"""

from pathlib import Path
import json
import sys
import time

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

import joblib
import numpy as np
import pandas as pd

from src.evaluation.evaluator import TopNEvaluator
from src.models.content_based import ContentBasedRecommender
from src.models.hybrid import HybridRecommender
from src.models.item_cf import ItemBasedCF
from src.models.knn_baseline import KNNBaseline
from src.models.neural_cf import NeuralCFRecommender
from src.models.nmf import NMFRecommender
from src.models.popularity import PopularityRecommender
from src.models.svd import SVDRecommender
from src.models.svdpp import SVDppRecommender
from src.models.user_cf import UserBasedCF

DATA = ROOT / "data" / "music" / "processed"
CKPT = ROOT / "models" / "checkpoints" / "music"
RESULTS = ROOT / "results" / "music"
PLAY_CAP = 20
NEG_SAMPLED = {"user_cf", "item_cf", "knn_baseline", "svd", "svdpp", "nmf"}


def add_negatives(train: pd.DataFrame, n_items: int, ratio: int, seed: int = 42) -> pd.DataFrame:
    """Append `ratio` unplayed songs per played song, with rating 0."""
    rng = np.random.default_rng(seed)
    seen = set(zip(train["user_id"], train["movie_id"]))
    rows = []
    for u, n in train.groupby("user_id").size().items():
        got = 0
        while got < n * ratio:
            i = int(rng.integers(n_items))
            if (u, i) not in seen:
                rows.append((u, i, 0.0))
                seen.add((u, i))
                got += 1
    neg = pd.DataFrame(rows, columns=["user_id", "movie_id", "rating"])
    return pd.concat([train, neg], ignore_index=True)


def fit_model(mid: str, model, train: pd.DataFrame, n_items: int, ratio: int):
    if mid in NEG_SAMPLED:
        model.fit(add_negatives(train, n_items, ratio))
        model._store_train_metadata(train)  # only real plays count as "already heard"
    else:
        model.fit(train)
    return model


def play_count_to_rating(pc: pd.Series) -> pd.Series:
    return 1.0 + 4.0 * np.minimum(1.0, np.log1p(pc) / np.log1p(PLAY_CAP))


def load_split(name: str, users: dict, songs: dict) -> pd.DataFrame:
    df = pd.read_csv(DATA / f"{name}.csv")
    out = pd.DataFrame({
        "user_id": df["user_id"].map(users).astype(int),
        "movie_id": df["song_id"].map(songs).astype(int),  # models call every item "movie_id"
        "rating": play_count_to_rating(df["play_count"]),
    })
    return out


def load_all():
    users = dict(pd.read_csv(DATA / "user_mapping.csv").values)
    songs = dict(pd.read_csv(DATA / "song_mapping.csv").values)
    meta = pd.read_csv(DATA / "songs.csv")
    items = pd.DataFrame({
        "movie_id": meta["song_id"].map(songs).astype(int),
        "title": meta["title"].fillna(""),
        # Content-Based uses "genres_str" as the main descriptor; for songs that is the artist
        "genres_str": meta["artist_name"].fillna("").str.replace("|", " ", regex=False),
    })
    return (load_split("train", users, songs), load_split("validation", users, songs),
            load_split("test", users, songs), items)


def make_model(mid: str, p: dict, items: pd.DataFrame, cache: dict):
    p = {k: v for k, v in p.items() if k != "neg_ratio"}
    if mid == "popularity":
        return PopularityRecommender(name="Popularity", **p)
    if mid == "content_based":
        return ContentBasedRecommender(movies_df=items, name="Content-Based")
    if mid == "user_cf":
        return UserBasedCF(name="User-Based CF", **p)
    if mid == "item_cf":
        return ItemBasedCF(name="Item-Based CF", **p)
    if mid == "knn_baseline":
        return KNNBaseline(name="KNNBaseline", **p)
    if mid == "svd":
        return SVDRecommender(name="SVD", early_stopping=False, random_state=42, **p)
    if mid == "svdpp":
        return SVDppRecommender(name="SVD++", early_stopping=False, random_state=42, **p)
    if mid == "nmf":
        return NMFRecommender(name="NMF", early_stopping=False, random_state=42, **p)
    if mid == "neural_cf":
        return NeuralCFRecommender(name="Neural CF", relevance_threshold=0.0, random_state=42, **p)
    if mid == "hybrid":
        return HybridRecommender(cf_model=cache["item_cf"], cb_model=cache["content_based"],
                                 name="Hybrid", **p)
    raise ValueError(mid)


# Candidate hyper-parameters searched on the validation set (first entry = movie default).
GRID = {
    "popularity": [{"method": "rating_count"}, {"method": "weighted_rating"}],
    "content_based": [{}],
    "user_cf": [{"k_neighbors": 40, "neg_ratio": 4}, {"k_neighbors": 20, "neg_ratio": 4},
                {"k_neighbors": 80, "neg_ratio": 4}, {"k_neighbors": 40, "neg_ratio": 8}],
    "item_cf": [{"k_neighbors": 30, "neg_ratio": 4}, {"k_neighbors": 50, "neg_ratio": 4},
                {"k_neighbors": 100, "neg_ratio": 4}, {"k_neighbors": 50, "neg_ratio": 8}],
    "knn_baseline": [{"k_neighbors": 30, "neg_ratio": 4}, {"k_neighbors": 50, "neg_ratio": 4},
                     {"k_neighbors": 50, "neg_ratio": 8}],
    "svd": [{"n_factors": 20, "learning_rate": 0.01, "regularization": 0.05, "n_epochs": 30, "neg_ratio": 4},
            {"n_factors": 50, "learning_rate": 0.01, "regularization": 0.05, "n_epochs": 30, "neg_ratio": 4},
            {"n_factors": 50, "learning_rate": 0.01, "regularization": 0.05, "n_epochs": 30, "neg_ratio": 8}],
    "svdpp": [{"n_factors": 20, "learning_rate": 0.01, "regularization": 0.05, "n_epochs": 20, "neg_ratio": 4}],
    "nmf": [{"n_factors": 20, "learning_rate": 0.005, "regularization": 0.02, "n_epochs": 30, "neg_ratio": 4},
            {"n_factors": 50, "learning_rate": 0.005, "regularization": 0.02, "n_epochs": 30, "neg_ratio": 4}],
    "neural_cf": [{"n_factors_gmf": 32, "n_factors_mlp": 64, "layers": [128, 64, 32], "n_epochs": 10},
                  {"n_factors_gmf": 32, "n_factors_mlp": 64, "layers": [128, 64, 32], "n_epochs": 20}],
    # Hybrid = alpha * Item-CF + (1 - alpha) * Content-Based
    "hybrid": [{"alpha": 0.8}, {"alpha": 0.6}, {"alpha": 0.9}],
}
ORDER = list(GRID)


def evaluate(model, ev) -> dict:
    m = ev.evaluate_model(model, model_name=model.name)
    return {k: round(float(m[k]), 4) for k in
            ["precision_at_10", "recall_at_10", "f1_at_10", "ndcg_at_10", "hit_rate_at_10"]}


def tune():
    train, val, _, items = load_all()
    n_items = int(items["movie_id"].max()) + 1
    ev = TopNEvaluator(train, val, all_item_ids=items["movie_id"].unique(), relevance_threshold=0.0, k=10)
    rows, best, cache = [], {}, {}
    for mid in ORDER:
        best_score = -1
        for p in GRID[mid]:
            model = make_model(mid, p, items, cache)
            t = time.time(); fit_model(mid, model, train, n_items, p.get("neg_ratio", 4)); fit_s = time.time() - t
            m = evaluate(model, ev)
            rows.append({"model_id": mid, "params": json.dumps(p), **m, "fit_seconds": round(fit_s, 2)})
            print(mid, p, m, flush=True)
            if m["ndcg_at_10"] > best_score:
                best_score, best[mid], cache[mid] = m["ndcg_at_10"], p, model
    RESULTS.mkdir(parents=True, exist_ok=True)
    pd.DataFrame(rows).to_csv(RESULTS / "tuning_validation.csv", index=False)
    (RESULTS / "best_params.json").write_text(json.dumps(best, indent=2))
    print("best:", json.dumps(best, indent=2))


def final():
    train, _, test, items = load_all()
    n_items = int(items["movie_id"].max()) + 1
    best = json.loads((RESULTS / "best_params.json").read_text())
    ev = TopNEvaluator(train, test, all_item_ids=items["movie_id"].unique(), relevance_threshold=0.0, k=10)
    CKPT.mkdir(parents=True, exist_ok=True)
    rows, cache = [], {}
    for mid in ORDER:
        model = make_model(mid, best[mid], items, cache)
        t = time.time(); fit_model(mid, model, train, n_items, best[mid].get("neg_ratio", 4)); fit_s = time.time() - t
        t = time.time(); m = evaluate(model, ev); eval_s = time.time() - t
        cache[mid] = model
        if mid == "content_based":
            model.compact()  # sparse TF-IDF matrices: same results, far less memory
        joblib.dump(model, CKPT / f"{mid}.pkl", compress=3)
        rows.append({"model_id": mid, "model": model.name, **m,
                     "evaluation_users": len(ev.evaluation_users),
                     "fit_time_seconds": round(fit_s, 2), "evaluate_time_seconds": round(eval_s, 2),
                     "params": json.dumps(best[mid])})
        print(rows[-1], flush=True)
    pd.DataFrame(rows).to_csv(RESULTS / "test_metrics_10_models.csv", index=False)


if __name__ == "__main__":
    {"tune": tune, "final": final}[sys.argv[1]]()
