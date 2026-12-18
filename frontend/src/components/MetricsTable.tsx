import { useState } from 'react'
import type { Meta, MetricRow } from '../api'
import type { Dict, Domain } from '../i18n'

const COLS: { key: keyof MetricRow; label: string }[] = [
  { key: 'precision_at_10', label: 'Precision@10' },
  { key: 'recall_at_10', label: 'Recall@10' },
  { key: 'f1_at_10', label: 'F1@10' },
  { key: 'ndcg_at_10', label: 'NDCG@10' },
  { key: 'hit_rate_at_10', label: 'Hit Rate@10' },
]

interface Props { t: Dict; domain: Domain; meta: Meta; model: string; onModel: (m: string) => void }

export function MetricsTable({ t, domain, meta, model, onModel }: Props) {
  const [sortBy, setSortBy] = useState<keyof MetricRow>('ndcg_at_10')
  const names = Object.fromEntries(meta.models.map((m) => [m.id, m.name]))
  const rows = [...meta.metrics].sort((a, b) => (b[sortBy] as number) - (a[sortBy] as number))
  const best = Object.fromEntries(COLS.map((c) => [c.key, Math.max(...meta.metrics.map((r) => r[c.key] as number))]))

  return (
    <div className="compare">
      <p className="hint">{t.compareNote[domain]}</p>
      <div className="tablewrap">
        <table>
          <thead>
            <tr>
              <th scope="col">{t.model}</th>
              {COLS.map((c) => (
                <th key={c.key} scope="col" aria-sort={sortBy === c.key ? 'descending' : 'none'}>
                  <button onClick={() => setSortBy(c.key)} title={t.metricHelp[c.key]}>
                    {c.label}{sortBy === c.key ? ' ▾' : ''}
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.model_id} className={r.model_id === model ? 'current' : ''} onClick={() => onModel(r.model_id)}>
                <th scope="row">{names[r.model_id] ?? r.model_id}</th>
                {COLS.map((c) => (
                  <td key={c.key} className={r[c.key] === best[c.key] ? 'best' : ''}>{(r[c.key] as number).toFixed(4)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <dl className="legend">
        {COLS.map((c) => (
          <div key={c.key}><dt>{c.label}</dt><dd>{t.metricHelp[c.key]}</dd></div>
        ))}
      </dl>
    </div>
  )
}
