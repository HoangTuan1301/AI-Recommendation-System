import { useState } from 'react'
import { api, type Item, type MetricRow } from '../api'
import type { Domain } from '../i18n'
import { MODEL_ORDER, SHORT, type Viewer } from '../profile'
import { Poster, SongArt, Status, useApp, useLoad } from '../ui'

const METRICS: [keyof MetricRow, string][] = [
  ['precision_at_10', 'Precision@10'], ['recall_at_10', 'Recall@10'], ['f1_at_10', 'F1@10'],
  ['ndcg_at_10', 'NDCG@10'], ['hit_rate_at_10', 'HitRate@10'],
]

function load(d: Domain, viewer: Viewer, model: string) {
  if (viewer.kind === 'sample') return api.recommend(d, viewer.id, model, 10)
  const a = viewer.account
  return d === 'movies' ? api.recommendFor(d, [...a.movies, ...a.likedMovies], [], model, 10)
    : api.recommendFor(d, a.likedSongs, a.artists, model, 10)
}

export function Compare({ viewer, domain, setDomain }: { viewer: Viewer; domain: Domain; setDomain: (d: Domain) => void }) {
  const { t } = useApp()
  const [a, setA] = useState(domain === 'movies' ? 'neural_cf' : 'item_cf')
  const [b, setB] = useState('content_based')
  const key = viewer.kind === 'sample' ? `s${viewer.id}` : 'me'
  const ra = useLoad(() => load(domain, viewer, a), [domain, key, a])
  const rb = useLoad(() => load(domain, viewer, b), [domain, key, b])
  const meta = useLoad(() => api.meta(domain), [domain])
  const inB = new Set((rb.data?.items ?? []).map((x) => x.id))
  const inA = new Set((ra.data?.items ?? []).map((x) => x.id))

  const rows = meta.data?.metrics ?? []
  const best = Object.fromEntries(METRICS.map(([k]) => [k, Math.max(...rows.map((r) => r[k] as number))]))
  const order = [...rows].sort((x, y) => MODEL_ORDER.indexOf(x.model_id) - MODEL_ORDER.indexOf(y.model_id))
  const params = (id: string) => meta.data?.models.find((m) => m.id === id)?.params ?? {}

  const column = (label: string, model: string, set: (m: string) => void, res: typeof ra, other: Set<number>) => (
    <div className="cmp-col">
      <label className="muted small">{label}
        <select value={model} onChange={(e) => set(e.target.value)}>
          {MODEL_ORDER.map((m) => <option key={m} value={m}>{SHORT[m]} · {t.family[meta.data?.models.find((x) => x.id === m)?.family ?? ''] ?? ''}</option>)}
        </select>
      </label>
      <p className="muted small">{t.desc[model]}</p>
      {!res.data ? <Status waking={res.waking} error={res.error} retry={res.retry} /> : (
        <ol className="cmp-list">
          {res.data.items.map((it: Item, i) => (
            <li key={it.id} className={other.has(it.id) ? 'both' : ''}>
              <span className="num">{i + 1}</span>
              {domain === 'movies' ? <Poster item={it} className="tiny" /> : <SongArt item={it} size={36} />}
              <span className="grow"><b>{it.title}</b><small>{domain === 'movies' ? it.year : it.artist}</small></span>
              {other.has(it.id) && <span className="both-tag">{t.both}</span>}
            </li>
          ))}
        </ol>
      )}
    </div>
  )

  return (
    <main className="compare">
      <div className="row gap wrap baseline">
        <h1>{t.compareTitle}</h1>
        <div className="seg">
          <button aria-pressed={domain === 'movies'} onClick={() => setDomain('movies')}>{t.movies}</button>
          <button aria-pressed={domain === 'music'} onClick={() => setDomain('music')}>{t.music}</button>
        </div>
      </div>
      <p className="muted">{t.compareSub}</p>
      <div className="cmp-grid">
        {column(t.modelA, a, setA, ra, inB)}
        {column(t.modelB, b, setB, rb, inA)}
      </div>

      <h2>{t.resultsTitle}</h2>
      <p className="muted small">{t.compareNote[domain]}</p>
      <div className="table-wrap">
        <table className="metrics">
          <thead><tr><th>{t.metricsCol}</th>{METRICS.map(([k, n]) => <th key={k} title={t.metricHelp[k]} className="num">{n}</th>)}<th>{t.params}</th></tr></thead>
          <tbody>
            {order.map((r) => (
              <tr key={r.model_id} className={r.model_id === a || r.model_id === b ? 'sel' : ''}>
                <th scope="row">{SHORT[r.model_id]}</th>
                {METRICS.map(([k]) => <td key={k} className={`num ${r[k] === best[k] ? 'best' : ''}`}>{(r[k] as number).toFixed(4)}</td>)}
                <td className="params">{Object.entries(params(r.model_id)).map(([k, v]) => `${k}=${Array.isArray(v) ? v.join('-') : v}`).join(', ')}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ul className="metric-help">
        {METRICS.map(([k, n]) => <li key={k}><b>{n}</b>: {t.metricHelp[k]}</li>)}
      </ul>
    </main>
  )
}

export function MyList({ viewer }: { viewer: Viewer }) {
  const { t, go } = useApp()
  const picks = useLoad(() => api.pickMovies(), [])
  if (viewer.kind !== 'me') return <main className="compare"><p className="muted">{t.sampleNote}</p></main>
  const byId = new Map((picks.data?.items ?? []).map((m) => [m.id, m]))
  const a = viewer.account
  const list = (ids: number[]) => ids.map((id) => byId.get(id) ?? { id, title: `#${id}`, tags: [] } as Item)
  return (
    <main className="compare">
      <div className="row gap baseline"><h1>{t.myList}</h1><button className="link" onClick={() => go('#/pick-movies?edit=1')}>{t.editTaste}</button></div>
      <h2>{t.yourPicks}</h2>
      <ul className="poster-grid">{list(a.movies).map((m) => <li key={m.id}><Poster item={m} /><b>{m.title}</b></li>)}</ul>
      <h2>{t.yourLikes}</h2>
      {a.likedMovies.length ? <LikedGrid ids={a.likedMovies} /> : <p className="muted">{t.noLiked}</p>}
    </main>
  )
}

function LikedGrid({ ids }: { ids: number[] }) {
  // Liked movies may not be in the pick list, so fetch their details through the history-free "similar" call.
  const res = useLoad(() => Promise.all(ids.map((id) => api.similar('movies', id).then((r) => r.item))), [ids.join('.')])
  if (!res.data) return <Status waking={res.waking} error={res.error} retry={res.retry} />
  return <ul className="poster-grid">{res.data.filter(Boolean).map((m) => <li key={m.id}><Poster item={m} /><b>{m.title}</b></li>)}</ul>
}
