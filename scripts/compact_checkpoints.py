"""Store Content-Based TF-IDF matrices sparse inside saved checkpoints (CB and Hybrid).

Recommendations are unchanged; memory use drops (music Content-Based: ~90 MB -> a few MB).
    python scripts/compact_checkpoints.py
"""
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

import joblib
import numpy as np

for folder in ["models/checkpoints", "models/checkpoints/music"]:
    for name in ["content_based", "hybrid"]:
        path = ROOT / folder / f"{name}.pkl"
        model = joblib.load(path)
        cb = model.cb_model if name == "hybrid" else model
        users = sorted(model.all_train_users)[:25]
        before = [model.recommend(u, top_n=10) for u in users]
        scores_before = [model.predict(u, i) for u, r in zip(users, before) for i in r[:3]]
        cb.compact()
        if hasattr(model, "movies_df"):  # Hybrid keeps its own copy of the metadata table
            from src.models.content_based import plain_strings
            model.movies_df = plain_strings(model.movies_df)
        after = [model.recommend(u, top_n=10) for u in users]
        scores_after = [model.predict(u, i) for u, r in zip(users, after) for i in r[:3]]
        assert before == after, f"{path}: recommendations changed"
        assert np.allclose(scores_before, scores_after, atol=1e-5), f"{path}: scores changed"
        joblib.dump(model, path, compress=3)
        print(f"{folder}/{name}.pkl compacted, same results for {len(users)} users")

# NeuMF: copy the trained PyTorch weights into the NumPy model so the server needs no PyTorch.
from src.models.neural_cf_numpy import NeuMFNumpy  # noqa: E402

for folder in ["models/checkpoints", "models/checkpoints/music"]:
    path = ROOT / folder / "neural_cf.pkl"
    model = joblib.load(path)
    if isinstance(model, NeuMFNumpy):
        print(f"{folder}/neural_cf.pkl already NumPy")
        continue
    fast = NeuMFNumpy.from_torch(model)
    users = sorted(model.all_train_users)[:50]
    for u in users:
        assert model.recommend(u, top_n=10) == fast.recommend(u, top_n=10), f"{path}: user {u} differs"
        for i in model.recommend(u, top_n=3):
            assert abs(model.predict(u, i) - fast.predict(u, i)) < 1e-5
    joblib.dump(fast, path, compress=3)
    print(f"{folder}/neural_cf.pkl converted to NumPy, same results for {len(users)} users")
