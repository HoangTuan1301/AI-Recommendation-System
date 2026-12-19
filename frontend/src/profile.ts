import type { Domain } from './i18n'
import type { Account } from './store'

/** Who the recommendations are for: the signed-in user's picks, or a real user from the dataset. */
export type Viewer =
  | { kind: 'me'; account: Account }
  | { kind: 'sample'; id: number; taste: string[] }

export const MODEL_ORDER = ['popularity', 'content_based', 'user_cf', 'item_cf', 'knn_baseline',
  'svd', 'svdpp', 'nmf', 'neural_cf', 'hybrid']
export const SHORT: Record<string, string> = {
  popularity: 'Popularity', content_based: 'Content-Based', user_cf: 'User-CF', item_cf: 'Item-CF',
  knn_baseline: 'KNNBaseline', svd: 'SVD', svdpp: 'SVD++', nmf: 'NMF', neural_cf: 'NeuMF', hybrid: 'Hybrid',
}
export const DEFAULT_MODEL: Record<Domain, string> = { movies: 'neural_cf', music: 'item_cf' }

export function viewerKey(v: Viewer | null): string {
  if (!v) return 'none'
  if (v.kind === 'sample') return `s${v.id}`
  const a = v.account
  return `me:${a.movies.join('.')}:${a.likedMovies.join('.')}:${a.artists.join('.')}:${a.likedSongs.join('.')}`
}

export function savedModel(d: Domain): string {
  try { const m = localStorage.getItem('model:' + d); if (m && MODEL_ORDER.includes(m)) return m } catch { /* ignore */ }
  return DEFAULT_MODEL[d]
}
export function saveModel(d: Domain, m: string) { try { localStorage.setItem('model:' + d, m) } catch { /* ignore */ } }
