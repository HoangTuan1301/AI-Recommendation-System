import { useEffect, useState } from 'react'
import type { Meta } from '../api'
import type { Dict, Domain } from '../i18n'

interface Props {
  t: Dict
  domain: Domain
  meta: Meta
  user: number
  model: string
  k: number
  onUser: (u: number) => void
  onModel: (m: string) => void
  onK: (k: number) => void
}

export function tagLabel(t: Dict, tag: string) {
  return t.tag[tag] ?? tag
}

function formatParams(p: Record<string, unknown>) {
  return Object.entries(p).map(([k, v]) => `${k} = ${Array.isArray(v) ? `[${v.join(', ')}]` : String(v)}`)
}

export function Sidebar({ t, domain, meta, user, model, k, onUser, onModel, onK }: Props) {
  const [typed, setTyped] = useState(String(user))
  useEffect(() => setTyped(user < 0 ? '' : String(user)), [user])
  const [lo, hi] = meta.user_id_range
  const ndcg = Object.fromEntries(meta.metrics.map((m) => [m.model_id, m.ndcg_at_10]))
  const best = Math.max(0.0001, ...Object.values(ndcg))

  const selected = meta.sample_users.find((u) => u.id === user)

  const submit = () => {
    const n = Number(typed)
    if (Number.isInteger(n) && n >= lo && n <= hi) onUser(n)
  }

  return (
    <aside className="side">
      <section>
        <h2>{t.user}</h2>
        <p className="hint">{t.sampleUsers}</p>
        <div className="chips">
          {meta.sample_users.map((u) => (
            <button key={u.id} className={u.id === user ? 'on' : ''} aria-pressed={u.id === user}
              title={u.taste.map((x) => tagLabel(t, x)).join(', ')} onClick={() => onUser(u.id)}>
              #{u.id}
            </button>
          ))}
          <button className={user < 0 ? 'on' : ''} aria-pressed={user < 0} onClick={() => onUser(-1)}>
            {t.newUser}
          </button>
        </div>
        {selected && (
          <p className="usel"><span>{selected.count} {t.items[domain]}</span></p>
        )}
        {user < 0 && <p className="usel">{t.newUserHint}</p>}
        <form className="idform" onSubmit={(e) => { e.preventDefault(); submit() }}>
          <label htmlFor="uid">{t.userId} ({lo}–{hi})</label>
          <div>
            <input id="uid" type="number" min={lo} max={hi} value={typed} onChange={(e) => setTyped(e.target.value)} />
            <button type="submit">OK</button>
          </div>
        </form>
      </section>

      <section>
        <h2>{t.model}</h2>
        <ul className="models" role="radiogroup" aria-label={t.model}>
          {meta.models.map((m) => {
            const on = m.id === model
            return (
              <li key={m.id}>
                <button role="radio" aria-checked={on} className={on ? 'on' : ''} onClick={() => onModel(m.id)}>
                  <span className="mname">{m.name}</span>
                  <span className="mfam">{t.family[m.family]}</span>
                  {ndcg[m.id] !== undefined && (
                    <span className="bar" title={`NDCG@10 = ${ndcg[m.id].toFixed(4)}`}>
                      <i style={{ width: `${(ndcg[m.id] / best) * 100}%` }} />
                    </span>
                  )}
                </button>
                {on && (
                  <div className="mdetail">
                    <p>{t.desc[m.id]}</p>
                    {Object.keys(m.params).length > 0 && (
                      <p className="params"><span>{t.params}:</span> {formatParams(m.params).join('; ')}</p>
                    )}
                  </div>
                )}
              </li>
            )
          })}
        </ul>
        <p className="hint">{t.barLegend}</p>
      </section>

      <section className="ksel">
        <h2>{t.listSize}</h2>
        <div className="seg">
          {[5, 10, 20].map((n) => (
            <button key={n} className={n === k ? 'on' : ''} aria-pressed={n === k} onClick={() => onK(n)}>{n}</button>
          ))}
        </div>
      </section>
    </aside>
  )
}
