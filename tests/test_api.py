"""API tests: both domains serve the same 10 models."""

import pytest
from fastapi.testclient import TestClient

from backend.app.main import app
from backend.app.recommender import MODEL_IDS
from scripts.ensure_artifacts import missing

pytestmark = pytest.mark.skipif(bool(missing()), reason="data/checkpoints not downloaded")
client = TestClient(app)


@pytest.mark.parametrize("domain", ["movies", "music"])
def test_meta_lists_the_same_10_models(domain):
    r = client.get(f"/api/{domain}/meta")
    assert r.status_code == 200
    data = r.json()
    assert [m["id"] for m in data["models"]] == MODEL_IDS
    assert {m["model_id"] for m in data["metrics"]} == set(MODEL_IDS)
    assert len(data["sample_users"]) >= 3


@pytest.mark.parametrize("domain", ["movies", "music"])
@pytest.mark.parametrize("model", MODEL_IDS)
def test_recommend_excludes_seen_items(domain, model):
    user = client.get(f"/api/{domain}/meta").json()["sample_users"][0]["id"]
    r = client.get(f"/api/{domain}/recommend", params={"user_id": user, "model": model, "k": 10})
    assert r.status_code == 200
    data = r.json()
    ids = [i["id"] for i in data["items"]]
    assert len(ids) == 10 and len(set(ids)) == 10
    seen = {i["id"] for i in client.get(f"/api/{domain}/users/{user}/history?limit=100").json()["items"]}
    assert not seen & set(ids)
    assert data["fallback"] is False


def test_new_user_falls_back_to_popularity():
    data = client.get("/api/music/recommend", params={"user_id": -1, "model": "svd"}).json()
    assert data["fallback"] is True and data["model"] == "popularity"


def test_unknown_model_and_domain():
    assert client.get("/api/movies/recommend", params={"user_id": 1, "model": "nope"}).status_code == 404
    assert client.get("/api/books/meta").status_code == 404
