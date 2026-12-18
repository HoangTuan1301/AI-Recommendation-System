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
}

export interface ModelInfo {
  id: string
  name: string
  family: string
  params: Record<string, unknown>
}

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
  user_id_range: [number, number]
  models: ModelInfo[]
  metrics: MetricRow[]
  sample_users: SampleUser[]
}

export interface Recs {
  user_id: number
  model: string
  fallback: boolean
  inference_ms: number
  items: Item[]
}

export interface History { user_id: number; total: number; taste: string[]; items: Item[] }

async function get<T>(path: string, signal?: AbortSignal): Promise<T> {
  const res = await fetch(`${BASE}/api${path}`, { signal })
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

export const api = {
  meta: (d: Domain) => cached<Meta>(`/${d}/meta`),
  recommend: (d: Domain, user: number, model: string, k: number) =>
    cached<Recs>(`/${d}/recommend?user_id=${user}&model=${model}&k=${k}`),
  history: (d: Domain, user: number) => cached<History>(`/${d}/users/${user}/history?limit=24`),
}
