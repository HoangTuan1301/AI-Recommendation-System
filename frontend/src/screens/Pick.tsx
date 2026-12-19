import { useEffect, useMemo, useState } from 'react'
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
        <button className="btn red" disabled={sel.length < 5} onClick={done}>{edit ? t.done : t.next}</button>
      </div>
    </div>
  )
}

interface Artist { name: string; listeners: number; country: string | null; person: boolean; art: string | null; genre: string }

const COUNTRY_CHIPS = ['United States', 'United Kingdom', 'Canada', 'France']
const GENRES: [string, string[]][] = [
  ['Rock', ['Rock', 'Pop/Rock', 'Hard Rock', 'Metal', 'Punk']], ['Alternative', ['Alternative', 'Indie Rock', 'Indie Pop']],
  ['Pop', ['Pop', 'Teen Pop', 'K-Pop']], ['Hip-Hop/Rap', ['Hip-Hop/Rap', 'Hip-Hop', 'Rap']],
  ['Electronic', ['Electronic', 'Dance', 'House', 'Techno']], ['R&B/Soul', ['R&B/Soul', 'Soul', 'R&B']],
]
const genreGroup = (g: string) => GENRES.find(([, xs]) => xs.includes(g))?.[0] ?? 'other'

export function PickArtists({ edit }: { edit: boolean }) {
  const { t, go } = useApp()
  const me = useAccount()
  const [sel, setSel] = useState<string[]>(me?.artists ?? [])
  const [q, setQ] = useState('')
  const [country, setCountry] = useState<string | null>(null)
  const [genre, setGenre] = useState<string | null>(null)
  const [kind, setKind] = useState<'singer' | 'band' | null>(null)
  const [list, setList] = useState<Artist[] | null>(null)
  useEffect(() => { import('../data/artists.json').then((m) => setList(m.default as Artist[])) }, [])

  const shown = (list ?? []).filter((a) =>
    a.name.toLowerCase().includes(q.trim().toLowerCase())
    && (!country || (country === 'other' ? !COUNTRY_CHIPS.includes(a.country ?? '') : a.country === country))
    && (!genre || genreGroup(a.genre) === genre)
    && (!kind || (kind === 'singer') === a.person))
  const genresPresent = GENRES.map(([g]) => g).filter((g) => (list ?? []).some((a) => genreGroup(a.genre) === g))
  const done = () => { update({ artists: sel }); go(edit ? '#/music' : '#/movies') }
  const cname = (c: string | null) => (c && t.countries[c]) || c || ''

  return (
    <div className="pick music-theme">
      <header className="pick-top"><Logo music /><span className="muted">{edit ? '' : t.step(2, 2)}</span></header>
      <h1>{t.pickArtists}</h1>
      <p className="muted center">{t.pickArtistsSub}</p>
      <div className="center-row">
        <input className="search" type="search" placeholder={t.searchArtist} aria-label={t.searchArtist}
          value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      <div className="filters">
        <div className="filter-row" role="group" aria-label={t.country}>
          <span className="muted small">{t.country}</span>
          <button className="chip" aria-pressed={!country} onClick={() => setCountry(null)}>{t.all}</button>
          {COUNTRY_CHIPS.map((c) => <button key={c} className="chip" aria-pressed={country === c} onClick={() => setCountry(c)}>{cname(c)}</button>)}
          <button className="chip" aria-pressed={country === 'other'} onClick={() => setCountry('other')}>{t.other}</button>
        </div>
        <div className="filter-row" role="group" aria-label={t.genre}>
          <span className="muted small">{t.genre}</span>
          <button className="chip" aria-pressed={!genre} onClick={() => setGenre(null)}>{t.all}</button>
          {genresPresent.map((g) => <button key={g} className="chip" aria-pressed={genre === g} onClick={() => setGenre(g)}>{g}</button>)}
        </div>
        <div className="filter-row" role="group" aria-label={t.kind}>
          <span className="muted small">{t.kind}</span>
          <button className="chip" aria-pressed={!kind} onClick={() => setKind(null)}>{t.all}</button>
          <button className="chip" aria-pressed={kind === 'singer'} onClick={() => setKind('singer')}>{t.singer}</button>
          <button className="chip" aria-pressed={kind === 'band'} onClick={() => setKind('band')}>{t.band}</button>
        </div>
      </div>
      {!list ? <p className="status">{t.loading}</p> : (
        <ul className="artist-grid">
          {shown.map((a) => {
            const on = sel.includes(a.name)
            return (
              <li key={a.name}>
                <button className={`artist ${on ? 'on' : ''}`} aria-pressed={on}
                  onClick={() => setSel(on ? sel.filter((x) => x !== a.name) : [...sel, a.name])}>
                  <span className="artist-pic" style={{ background: tileColor(a.name) }}>
                    {a.art ? <img src={a.art} alt="" loading="lazy" /> : <span>{a.name[0]}</span>}
                  </span>
                  {on && <span className="check" aria-hidden="true">✓</span>}
                  <span className="artist-name">{a.name}</span>
                  <span className="artist-sub">{[cname(a.country), a.genre].filter(Boolean).join(' · ')}</span>
                </button>
              </li>
            )
          })}
        </ul>
      )}
      <p className="muted small center">{t.coverNote}</p>
      <div className="pick-bar">
        <span>{t.picked(sel.length, t.artistWord)}</span>
        <button className="btn aqua" disabled={sel.length < 5} onClick={done}>{t.done}</button>
      </div>
    </div>
  )
}
