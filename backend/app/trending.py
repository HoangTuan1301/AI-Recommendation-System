"""'Trending this week' rows from Apple's public charts (no API key needed).

The 10 models are trained on MovieLens 100K / Million Song Dataset, so they cannot know
titles released this week (the item cold-start problem). For those we take the live chart
and re-rank it with a content-based score: how well each title's genre (movies) or
artist/genre (music) matches the user's profile, blended with its chart position.
"""

import json
import math
import threading
import time
import urllib.parse
import urllib.request

TTL = 6 * 3600
_cache: dict = {}
_lock = threading.Lock()

MOVIE_FEED = "https://itunes.apple.com/{cc}/rss/topmovies/limit=50/json"
SONG_FEED = "https://rss.marketingtools.apple.com/api/v2/{cc}/music/most-played/50/songs.json"
LOOKUP = "https://itunes.apple.com/lookup?id={ids}&country={cc}"
SEARCH = "https://itunes.apple.com/search?term={q}&entity=musicArtist&limit=1"

# Apple movie genre -> MovieLens genres used by the models
APPLE_TO_ML = {
    "Action & Adventure": ["Action", "Adventure"], "Comedy": ["Comedy"], "Drama": ["Drama"],
    "Horror": ["Horror"], "Kids & Family": ["Children's", "Animation"], "Anime": ["Animation"],
    "Sci-Fi & Fantasy": ["Sci-Fi", "Fantasy"], "Thriller": ["Thriller"], "Romance": ["Romance"],
    "Documentary": ["Documentary"], "Musicals": ["Musical"], "Music": ["Musical"],
    "Western": ["Western"], "Independent": ["Drama"], "Mystery & Suspense": ["Mystery", "Thriller"],
    "Crime": ["Crime"], "War": ["War"], "Film Noir": ["Film-Noir"],
}


def _get_json(url: str, timeout: float = 8.0):
    req = urllib.request.Request(url, headers={"User-Agent": "ForYou/1.0"})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return json.loads(r.read().decode("utf-8"))


def _cached(key: str, fn, ttl: int = TTL):
    now = time.time()
    with _lock:
        hit = _cache.get(key)
        if hit and now - hit[0] < ttl:
            return hit[1]
    try:
        value = fn()
    except Exception:
        if hit:  # serve stale data rather than nothing
            return hit[1]
        raise
    with _lock:
        _cache[key] = (now, value)
    return value


def _movies_chart(cc: str = "us") -> list:
    def load():
        feed = _get_json(MOVIE_FEED.format(cc=cc))["feed"].get("entry", [])
        out = []
        for rank, e in enumerate(feed, start=1):
            img = e["im:image"][-1]["label"]
            genre = e.get("category", {}).get("attributes", {}).get("label", "")
            trailer = next((l["attributes"]["href"] for l in e.get("link", [])
                            if isinstance(l, dict) and l.get("attributes", {}).get("rel") == "enclosure"), None)
            out.append({
                "id": e["id"]["attributes"]["im:id"],
                "title": e["im:name"]["label"],
                "director": e.get("im:artist", {}).get("label"),
                "year": int(e.get("im:releaseDate", {}).get("label", "0")[:4] or 0) or None,
                "genre": genre,
                "tags": APPLE_TO_ML.get(genre, []),
                "summary": e.get("summary", {}).get("label", ""),
                "poster": img.rsplit("/", 1)[0] + "/400x600bb.jpg",
                "backdrop": img.rsplit("/", 1)[0] + "/1200x1800bb.jpg",
                "trailer": trailer,
                "url": e["id"]["label"],
                "chart_rank": rank,
            })
        return out
    return _cached(f"movies:{cc}", load)


def _songs_chart(cc: str) -> list:
    def load():
        res = _get_json(SONG_FEED.format(cc=cc))["feed"].get("results", [])
        previews = {}
        ids = [r["id"] for r in res]
        for i in range(0, len(ids), 25):  # attach 30-second previews
            try:
                look = _get_json(LOOKUP.format(ids=",".join(ids[i:i + 25]), cc=cc))
                for t in look.get("results", []):
                    previews[str(t.get("trackId"))] = t.get("previewUrl")
            except Exception:
                pass
        return [{
            "id": r["id"],
            "title": r["name"],
            "artist": r["artistName"],
            "genre": next((g["name"] for g in r.get("genres", []) if g["name"] != "Music"), ""),
            "art": r["artworkUrl100"].replace("100x100bb", "400x400bb"),
            "preview": previews.get(r["id"]),
            "url": r.get("url"),
            "year": int(r.get("releaseDate", "0")[:4] or 0) or None,
            "chart_rank": rank,
        } for rank, r in enumerate(res, start=1)]
    return _cached(f"songs:{cc}", load)


def _artist_genre(name: str):
    def load():
        res = _get_json(SEARCH.format(q=urllib.parse.quote(name))).get("results", [])
        return res[0].get("primaryGenreName") if res else None
    try:
        return _cached(f"artist:{name.lower()}", load, ttl=30 * 24 * 3600)
    except Exception:
        return None


def _chart_score(rank: int) -> float:
    return 1.0 / math.log2(rank + 1)  # 1.0 for #1, ~0.5 for #3, ~0.18 for #50


def trending_movies(genres: list, k: int = 12) -> dict:
    """genres: the user's MovieLens genres, strongest first."""
    weights = {g: 1.0 / (i + 1) for i, g in enumerate(genres)}
    items = []
    for m in _movies_chart():
        match = [g for g in m["tags"] if g in weights]
        taste = max((weights[g] for g in match), default=0.0)
        score = 0.65 * taste + 0.35 * _chart_score(m["chart_rank"]) if weights else _chart_score(m["chart_rank"])
        items.append({**m, "match_tags": match, "score": round(score, 4)})
    items.sort(key=lambda x: -x["score"])
    return {"source": "Apple TV / iTunes top movies (US)", "personalized": bool(weights),
            "items": items[:k]}


def trending_songs(artists: list, region: str = "vn", k: int = 12) -> dict:
    region = region if region in ("vn", "us") else "vn"
    liked = {a.lower() for a in artists}
    genres = {}
    for a in artists[:6]:
        g = _artist_genre(a)
        if g:
            genres[g] = genres.get(g, 0) + 1
    top = max(genres.values(), default=0)
    items = []
    for s in _songs_chart(region):
        same_artist = any(a in s["artist"].lower() for a in liked)
        g_score = genres.get(s["genre"], 0) / top if top else 0.0
        taste = 1.0 if same_artist else g_score
        score = 0.6 * taste + 0.4 * _chart_score(s["chart_rank"]) if (liked or genres) else _chart_score(s["chart_rank"])
        items.append({**s, "same_artist": same_artist,
                      "match_genre": s["genre"] if g_score > 0 else None, "score": round(score, 4)})
    items.sort(key=lambda x: -x["score"])
    return {"source": f"Apple Music most played ({region.upper()})", "personalized": bool(liked),
            "your_genres": sorted(genres, key=lambda g: -genres[g]), "items": items[:k]}
