import { useMemo, useState } from 'react'
import { api } from '../api'
import { tagName } from '../i18n'
import { update, useAccount } from '../store'
import { Logo, Poster, Status, tileColor, useApp, useLoad } from '../ui'

export function PickMovies({ edit }: { edit: boolean }) {
  const { t, go } = useApp()
  const me = useAccount()
  const [sel, setSel] = useState<number[]>(me?.movies ?? [])
  const [genre, setGenre] = useState<string | null>(null)
  const { data, waking, error, retry } = useLoad(() => api.pickMovies(), [])
  const genres = useMemo(() => {
    const c: Record<string, number> = {}
    data?.items.forEach((m) => m.tags.forEach((g) => { c[g] = (c[g] ?? 0) + 1 }))
    return Object.keys(c).filter((g) => c[g] >= 4).sort((a, b) => c[b] - c[a]).slice(0, 9)
  }, [data])
  const shown = (data?.items ?? []).filter((m) => !genre || m.tags.includes(genre))

  const done = () => { update({ movies: sel }); go(edit ? '#/movies' : '#/pick-artists') }

  return (
    <div className="pick">
      <header className="pick-top"><Logo /><span className="muted">{edit ? '' : t.step(1, 2)}</span></header>
      <h1>{t.pickMovies}</h1>
      <p className="muted center">{t.pickMoviesSub}</p>
      <div className="chips center-row">
        <button className="chip" aria-pressed={!genre} onClick={() => setGenre(null)}>{t.all}</button>
        {genres.map((g) => <button key={g} className="chip" aria-pressed={genre === g} onClick={() => setGenre(g)}>{tagName(t, g)}</button>)}
      </div>
      {!data ? <Status waking={waking} error={error} retry={retry} /> : (
        <ul className="pick-grid">
          {shown.map((m) => {
            const on = sel.includes(m.id)
            return (
              <li key={m.id}>
                <button className={`pick-card ${on ? 'on' : ''}`} aria-pressed={on}
                  onClick={() => setSel(on ? sel.filter((x) => x !== m.id) : [...sel, m.id])}>
                  <Poster item={m} />
                  {on && <span className="check" aria-hidden="true">✓</span>}
                </button>
                <div className="pick-meta"><b>{m.title}</b><span>{m.year}</span></div>
              </li>
            )
          })}
        </ul>
      )}
      <div className="pick-bar">
        <span>{t.picked(sel.length, t.movieWord)}</span>
        <button className="btn red" disabled={sel.length < 3} onClick={done}>{edit ? t.done : t.next}</button>
      </div>
    </div>
  )
}

export function PickArtists({ edit }: { edit: boolean }) {
  const { t, go } = useApp()
  const me = useAccount()
  const [sel, setSel] = useState<string[]>(me?.artists ?? [])
  const [q, setQ] = useState('')
  const { data, waking, error, retry } = useLoad(() => api.pickArtists(), [])
  const shown = (data?.artists ?? []).filter((a) => a.name.toLowerCase().includes(q.trim().toLowerCase()))
  const done = () => { update({ artists: sel }); go(edit ? '#/music' : '#/movies') }

  return (
    <div className="pick music-theme">
      <header className="pick-top"><Logo music /><span className="muted">{edit ? '' : t.step(2, 2)}</span></header>
      <h1>{t.pickArtists}</h1>
      <p className="muted center">{t.pickArtistsSub}</p>
      <div className="center-row">
        <input className="search" type="search" placeholder={t.searchArtist} aria-label={t.searchArtist}
          value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      {!data ? <Status waking={waking} error={error} retry={retry} /> : (
        <ul className="artist-grid">
          {shown.map((a) => {
            const on = sel.includes(a.name)
            return (
              <li key={a.name}>
                <button className={`artist ${on ? 'on' : ''}`} aria-pressed={on}
                  onClick={() => setSel(on ? sel.filter((x) => x !== a.name) : [...sel, a.name])}>
                  <span className="artist-dot" style={{ background: tileColor(a.name) }}>{a.name[0]}</span>
                  {on && <span className="check" aria-hidden="true">✓</span>}
                  <span className="artist-name">{a.name}</span>
                </button>
              </li>
            )
          })}
        </ul>
      )}
      <div className="pick-bar">
        <span>{t.picked(sel.length, t.artistWord)}</span>
        <button className="btn aqua" disabled={sel.length < 3} onClick={done}>{t.done}</button>
      </div>
    </div>
  )
}
