# Gợi ý phim & nhạc bằng 10 mô hình AI

Bài tập lớn học phần **Trí tuệ nhân tạo** (Đại học Công nghiệp Hà Nội, nhóm 13).
Đề tài: *Xây dựng chương trình gợi ý phim / bài hát theo sở thích ứng dụng Trí tuệ nhân tạo.*

- Web: https://ai-recommendation-system-seven.vercel.app
- API: https://cineai-musicai-backend.onrender.com/docs

Hệ thống dùng **cùng 10 mô hình** cho cả hai miền dữ liệu và so sánh chúng bằng **5 độ đo** xếp hạng
(Precision@10, Recall@10, F1@10, NDCG@10, Hit Rate@10).

| Miền | Dữ liệu | Phản hồi |
|---|---|---|
| Phim | MovieLens 100K: 943 người dùng, 1.682 phim, 100.000 lượt chấm 1–5 sao | Tường minh (số sao) |
| Nhạc | Million Song Dataset, Taste Profile: 2.520 người dùng, 2.706 bài hát, 46.682 tương tác | Ẩn (số lượt nghe) |

## 10 mô hình

| # | Mô hình | Nhóm | Mã nguồn |
|---|---|---|---|
| 1 | Popularity | Cơ sở | `src/models/popularity.py` |
| 2 | Content-Based (TF-IDF + cosine) | Dựa trên nội dung | `src/models/content_based.py` |
| 3 | User-Based CF | Lọc cộng tác láng giềng | `src/models/user_cf.py` |
| 4 | Item-Based CF | Lọc cộng tác láng giềng | `src/models/item_cf.py` |
| 5 | KNNBaseline | Lọc cộng tác láng giềng | `src/models/knn_baseline.py` |
| 6 | SVD (Funk SVD) | Phân rã ma trận | `src/models/svd.py` |
| 7 | SVD++ | Phân rã ma trận | `src/models/svdpp.py` |
| 8 | NMF | Phân rã ma trận | `src/models/nmf.py` |
| 9 | NeuMF (GMF + MLP) | Học sâu | `src/models/neural_cf.py` |
| 10 | Hybrid (CF + Content-Based) | Kết hợp | `src/models/hybrid.py` |

**Phần nhạc** dùng lại nguyên các lớp mô hình trên. Vì chỉ có số lượt nghe, mỗi lượt nghe được đổi thành
điểm 1–5: `r = 1 + 4 · min(1, log(1 + lượt_nghe) / log(21))`. Dữ liệu ẩn không có "không thích", nên với
6 mô hình học điểm số (User-CF, Item-CF, KNNBaseline, SVD, SVD++, NMF) ta thêm các bài chưa nghe lấy mẫu
ngẫu nhiên với điểm 0 (*negative sampling*, tỷ lệ `neg_ratio` bài chưa nghe cho mỗi bài đã nghe);
NeuMF tự lấy mẫu âm như ở phần phim. Tham số được chọn trên tập validation
(`results/music/tuning_validation.csv`, `results/music/best_params.json`).

## Kết quả trên tập test (K = 10)

Kết quả đầy đủ: `results/phase4c_metrics.csv` (phim) và `results/music/test_metrics_10_models.csv` (nhạc).
Web cũng hiển thị bảng này ở thẻ *So sánh 10 mô hình*.

**Phim (MovieLens 100K, 935 người dùng test, phù hợp = chấm từ 4 sao)**

| Mô hình | Precision@10 | Recall@10 | F1@10 | NDCG@10 | Hit Rate@10 |
|---|---|---|---|---|---|
| NeuMF | **0.2251** | **0.2391** | **0.1898** | **0.3083** | **0.8203** |
| User-Based CF | 0.1467 | 0.1352 | 0.1160 | 0.1948 | 0.6524 |
| Hybrid | 0.1475 | 0.1327 | 0.1164 | 0.1943 | 0.6578 |
| Item-Based CF | 0.1247 | 0.1146 | 0.0979 | 0.1611 | 0.5904 |
| KNNBaseline | 0.1059 | 0.0816 | 0.0778 | 0.1316 | 0.5027 |
| SVD++ | 0.0896 | 0.0701 | 0.0671 | 0.1089 | 0.4759 |
| Popularity | 0.0653 | 0.0497 | 0.0473 | 0.0764 | 0.3914 |
| SVD | 0.0711 | 0.0508 | 0.0508 | 0.0715 | 0.4032 |
| NMF | 0.0542 | 0.0380 | 0.0387 | 0.0525 | 0.3316 |
| Content-Based | 0.0236 | 0.0199 | 0.0174 | 0.0296 | 0.1872 |

**Nhạc (Million Song Dataset, 2.520 người dùng test, phù hợp = mọi bài đã nghe)**

| Mô hình | Precision@10 | Recall@10 | F1@10 | NDCG@10 | Hit Rate@10 |
|---|---|---|---|---|---|
| Item-Based CF | **0.0331** | **0.1664** | **0.0522** | **0.1159** | **0.2587** |
| Hybrid | 0.0323 | 0.1639 | 0.0511 | 0.1147 | 0.2563 |
| User-Based CF | 0.0298 | 0.1549 | 0.0473 | 0.1041 | 0.2393 |
| SVD | 0.0183 | 0.0883 | 0.0283 | 0.0602 | 0.1508 |
| SVD++ | 0.0167 | 0.0815 | 0.0260 | 0.0531 | 0.1421 |
| NeuMF | 0.0161 | 0.0780 | 0.0250 | 0.0475 | 0.1393 |
| Content-Based | 0.0125 | 0.0705 | 0.0203 | 0.0468 | 0.1091 |
| KNNBaseline | 0.0141 | 0.0673 | 0.0218 | 0.0421 | 0.1159 |
| NMF | 0.0127 | 0.0629 | 0.0197 | 0.0390 | 0.1083 |
| Popularity | 0.0120 | 0.0591 | 0.0187 | 0.0367 | 0.1004 |

## Cấu trúc thư mục

```text
backend/app/        FastAPI: main.py (đường dẫn API), recommender.py (nạp mô hình, gợi ý), config.py
frontend/src/       React + TypeScript: App.tsx, components/, i18n.ts (Việt/Anh), media.ts (poster, nhạc nghe thử)
src/models/         10 mô hình
src/evaluation/     5 độ đo (metrics.py), bộ đánh giá Top-K (evaluator.py), benchmark phần phim
scripts/            train_music_models.py (huấn luyện + đánh giá phần nhạc), ensure_artifacts.py
models/checkpoints/ checkpoint phần phim (.pkl); phần nhạc nằm trong music/ (tải từ nhánh `artifacts`)
results/            kết quả thực nghiệm (.csv)
```

## API

| Phương thức | Đường dẫn | Mô tả |
|---|---|---|
| GET | `/api/{movies\|music}/meta` | 10 mô hình (kèm tham số), bảng 5 độ đo, người dùng mẫu |
| GET | `/api/{movies\|music}/recommend?user_id=&model=&k=` | Top-K gợi ý (bỏ các mục người dùng đã xem/nghe) |
| GET | `/api/{movies\|music}/users/{id}/history` | Lịch sử của người dùng trong tập huấn luyện |
| GET | `/api/health` | Kiểm tra máy chủ |

Người dùng không có trong dữ liệu (ví dụ `user_id=-1`) được gợi ý bằng Popularity (khởi đầu lạnh).
Poster phim lấy từ Wikipedia, ảnh bìa và đoạn nghe thử 30 giây lấy từ iTunes Search API, ngay trên trình duyệt (không cần API key).

## Chạy trên máy

```bash
python -m venv .venv && source .venv/bin/activate     # Windows: .venv\Scripts\activate
pip install -r backend/requirements.txt
# tải dữ liệu + checkpoint nhạc (chỉ lần đầu)
ARTIFACTS_DOWNLOAD_URL=https://github.com/HoangTuan1301/AI-Recommendation-System/raw/artifacts/production_artifacts.tar.gz python scripts/ensure_artifacts.py
python -m uvicorn backend.app.main:app --port 8000

cd frontend && npm install && npm run dev                # http://localhost:5173
```

Huấn luyện lại phần nhạc: `python scripts/train_music_models.py tune` rồi `python scripts/train_music_models.py final`,
sau đó `python scripts/compact_checkpoints.py` (lưu TF-IDF dạng thưa và chuyển NeuMF sang NumPy để máy chủ
không cần PyTorch; kết quả gợi ý giữ nguyên, bộ nhớ máy chủ giảm từ ~935 MB xuống ~315 MB).
Phần phim: `python src/evaluation/benchmark_phase4c.py`.

Kiểm thử: `pytest tests` và `cd frontend && npm test`.

## Triển khai

- **Render** (backend, Docker, `Dockerfile.backend`): biến môi trường
  `ARTIFACTS_DOWNLOAD_URL=https://github.com/HoangTuan1301/AI-Recommendation-System/raw/<commit của nhánh artifacts>/production_artifacts.tar.gz`
  (dùng mã commit thay vì tên nhánh, vì bộ nhớ đệm của GitHub có thể trả về bản cũ trong vài phút),
  `ARTIFACTS_SHA256` (ghi trong README của nhánh `artifacts`), `CORS_ORIGINS`, `MAX_CACHED_MODELS=3`.
  File dữ liệu nằm ở nhánh riêng `artifacts`; tạo lại bằng `python scripts/ensure_artifacts.py --pack`.
- **Vercel** (frontend, thư mục `frontend`): biến môi trường `VITE_API_BASE_URL=https://cineai-musicai-backend.onrender.com`.

Gói miễn phí của Render tắt máy chủ sau 15 phút không dùng; lần mở đầu tiên mất khoảng 30–60 giây và web sẽ báo điều đó.
