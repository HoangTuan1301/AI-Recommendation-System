"""Make sure the data files and the 20 checkpoints (10 models x 2 domains) exist.

Data and music checkpoints are not stored in Git. On Render they are downloaded once
from ARTIFACTS_DOWNLOAD_URL (a .tar.gz attached to a GitHub release).
Optional: ARTIFACTS_SHA256 to verify the download.

    python scripts/ensure_artifacts.py          # check, download if something is missing
    python scripts/ensure_artifacts.py --pack   # build production_artifacts.tar.gz
"""

import hashlib
import os
import sys
import tarfile
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
MODELS = ["popularity", "content_based", "user_cf", "item_cf", "knn_baseline",
          "svd", "svdpp", "nmf", "neural_cf", "hybrid"]

DATA = [
    "data/processed/movies_clean.csv", "data/processed/train.csv",
    "data/music/processed/songs.csv", "data/music/processed/train.csv",
    "data/music/processed/song_mapping.csv", "data/music/processed/user_mapping.csv",
]
# Not needed to serve the API, but packed so anyone can re-run training/evaluation
EXTRA = [
    "data/processed/val.csv", "data/processed/test.csv",
    "data/music/processed/validation.csv", "data/music/processed/test.csv",
    "data/music/processed/dataset_manifest.json",
]
REQUIRED = DATA + [f"models/checkpoints/{m}.pkl" for m in MODELS] + \
    [f"models/checkpoints/music/{m}.pkl" for m in MODELS]


def missing() -> list:
    return [p for p in REQUIRED if not (ROOT / p).is_file() or (ROOT / p).stat().st_size == 0]


def download(url: str) -> None:
    dest = ROOT / "production_artifacts.tar.gz"
    print(f"[artifacts] downloading {url}")
    urllib.request.urlretrieve(url, dest)
    expected = os.getenv("ARTIFACTS_SHA256")
    if expected:
        digest = hashlib.sha256(dest.read_bytes()).hexdigest()
        if digest != expected:
            sys.exit(f"[artifacts] checksum mismatch: {digest}")
    with tarfile.open(dest) as tar:
        for m in tar.getmembers():
            target = (ROOT / m.name).resolve()
            if m.issym() or m.islnk() or ROOT.resolve() not in target.parents:
                sys.exit(f"[artifacts] unsafe path in archive: {m.name}")
        tar.extractall(ROOT)
    dest.unlink()


def pack() -> None:
    out = ROOT / "production_artifacts.tar.gz"
    with tarfile.open(out, "w:gz") as tar:
        for p in DATA + EXTRA + [f"models/checkpoints/music/{m}.pkl" for m in MODELS]:
            if (ROOT / p).exists():
                tar.add(ROOT / p, arcname=p)
    print(out, hashlib.sha256(out.read_bytes()).hexdigest())


def main() -> None:
    if "--pack" in sys.argv:
        return pack()
    lost = missing()
    if lost:
        url = os.getenv("ARTIFACTS_DOWNLOAD_URL")
        if not url:
            sys.exit("[artifacts] missing files and ARTIFACTS_DOWNLOAD_URL is not set:\n  " + "\n  ".join(lost))
        download(url)
        lost = missing()
        if lost:
            sys.exit("[artifacts] still missing after download:\n  " + "\n  ".join(lost))
    print(f"[artifacts] all {len(REQUIRED)} files present")


if __name__ == "__main__":
    main()
