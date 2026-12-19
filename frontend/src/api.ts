import type { Domain } from './i18n'

const BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '')

export interface Item {
  id: number
  title: string
  year?: number | null
  artist?: string
  tags: string[]
  rank?: number
  score?: number | null
  value?: number
  because?: { id: number; title: string; artist?: string } | null
}

export interface ModelInfo { id: string; name: string; family: string; params: Record<string, unknown> }

export interface MetricRow {
  model_id: string
  precision_at_10: number
  recall_at_10: number
  f1_at_10: number
  ndcg_at_10: number
  hit_rate_at_10: number
}

export interface SampleUser { id: number; count: number; taste: string[] }

export interface Meta {
  domain: Domain
  n_users: number
  n_items: number
  models: ModelInfo[]
  metrics: MetricRow[]
  sample_users: SampleUser[]
}

export interface Recs {
  model: string
  fallback: boolean
  inference_ms: number
  items: Item[]
  similar_users?: { id: number; overlap: number }[]
}

export interface TrendMovie {
  id: string; title: string; director?: string; year?: number | null; genre: string; tags: string[]
  summary: string; poster: string; backdrop: string; trailer?: string | null; url: string
  chart_rank: number; match_tags: string[]; score: number
}

export interface TrendSong {
  id: string; title: string; artist: string; genre: string; art: string; preview?: string | null
  url?: string; chart_rank: number; same_artist: boolean; match_genre?: string | null; score: number
}

export interface Trending<T> { source: string; personalized: boolean; items: T[] }

async function get<T>(path: string): Promise<T> {
  const res = await fetch(`${BASE}/api${path}`)
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  return res.json() as Promise<T>
}

const cache = new Map<string, Promise<unknown>>()

/** GET with an in-memory cache, so switching back to a model or user is instant. */
function cached<T>(path: string): Promise<T> {
  if (!cache.has(path)) {
    const p = get<T>(path).catch((e) => { cache.delete(path); throw e })
    cache.set(path, p)
  }
  return cache.get(path) as Promise<T>
}

/** Cached in localStorage too, so the landing page shows posters before the server wakes. */
function stored<T>(path: string): Promise<T> {
  const key = 'api:' + path
  return cached<T>(path).then((v) => {
    try { localStorage.setItem(key, JSON.stringify({ at: Date.now(), v })) } catch { /* ignore */ }
    return v
  })
}

export function storedNow<T>(path: string, maxAgeMs = 3 * 24 * 3600e3): T | null {
  try {
    const raw = localStorage.getItem('api:' + path)
    if (!raw) return null
    const { at, v } = JSON.parse(raw)
    return Date.now() - at < maxAgeMs ? (v as T) : null
  } catch { return null }
}

const q = (xs: (string | number)[]) => encodeURIComponent(xs.join(','))

export const paths = {
  search: (d: Domain, query: string) => cached<{ items: Item[] }>(`/${d}/search?k=30&q=${encodeURIComponent(query)}`),
  artistSongs: (name: string) => cached<{ artist: string; items: Item[] }>(`/music/artist?k=20&name=${encodeURIComponent(name)}`),
  items: (d: Domain, ids: number[]) => cached<{ items: Item[] }>(`/${d}/items?ids=${q(ids)}`),
  trendMovies: (genres: string[]) => `/movies/trending?k=24&genres=${q(genres)}`,
  trendSongs: (artists: string[], region: string) => `/music/trending?k=18&region=${region}&artists=${q(artists)}`,
}

export const api = {
  health: () => get<{ status: string }>('/health'),
  meta: (d: Domain) => cached<Meta>(`/${d}/meta`),
  pickMovies: () => cached<{ items: Item[] }>('/movies/pick?n=60'),
  pickArtists: () => cached<{ artists: { name: string; listeners: number }[] }>('/music/pick?n=60'),
  recommend: (d: Domain, user: number, model: string, k = 10) =>
    cached<Recs>(`/${d}/recommend?user_id=${user}&model=${model}&k=${k}`),
  recommendFor: (d: Domain, items: number[], artists: string[], model: string, k = 10) =>
    cached<Recs>(`/${d}/recommend_for?model=${model}&k=${k}&items=${q(items)}&artists=${q(artists)}`),
  history: (d: Domain, user: number) => cached<{ items: Item[]; taste: string[] }>(`/${d}/users/${user}/history?limit=30`),
  similar: (d: Domain, id: number, exclude: number[] = []) =>
    cached<{ item: Item; items: Item[] }>(`/${d}/similar/${id}?k=12&exclude=${q(exclude)}`),
  search: (d: Domain, query: string) => cached<{ items: Item[] }>(`/${d}/search?k=30&q=${encodeURIComponent(query)}`),
  artistSongs: (name: string) => cached<{ artist: string; items: Item[] }>(`/music/artist?k=20&name=${encodeURIComponent(name)}`),
  items: (d: Domain, ids: number[]) => cached<{ items: Item[] }>(`/${d}/items?ids=${q(ids)}`),
  trendMovies: (genres: string[]) => stored<Trending<TrendMovie>>(paths.trendMovies(genres)),
  trendSongs: (artists: string[], region: string) => stored<Trending<TrendSong>>(paths.trendSongs(artists, region)),
}
