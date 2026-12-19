import { useEffect, useState, type FormEvent } from 'react'
import { api, paths, storedNow, type Trending, type TrendMovie, type TrendSong } from '../api'
import { hasAccount, validEmail } from '../store'
import { LangToggle, Logo, useApp } from '../ui'

function EmailForm({ id }: { id: string }) {
  const { t, go } = useApp()
  const [email, setEmail] = useState('')
  const [err, setErr] = useState(false)
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!validEmail(email)) { setErr(true); return }
    go(`${hasAccount(email) ? '#/login' : '#/signup'}?email=${encodeURIComponent(email.trim())}`)
  }
  return (
    <form className="email-form" onSubmit={submit} noValidate>
      <label htmlFor={id} className="sr-only">{t.emailPlaceholder}</label>
      <input id={id} type="email" autoComplete="email" placeholder={t.emailPlaceholder} value={email}
        onChange={(e) => { setEmail(e.target.value); setErr(false) }} aria-invalid={err} />
      <button className="btn red big" type="submit">{t.start} <span aria-hidden="true">›</span></button>
      {err && <p className="form-err" role="alert">{t.errEmail}</p>}
    </form>
  )
}

export function Landing() {
  const { t, go } = useApp()
  const [movies, setMovies] = useState<TrendMovie[]>(() => storedNow<Trending<TrendMovie>>(paths.trendMovies([]))?.items ?? [])
  const [songs, setSongs] = useState<TrendSong[]>(() => storedNow<Trending<TrendSong>>(paths.trendSongs([], 'vn'))?.items ?? [])
  const [tab, setTab] = useState<'movies' | 'music'>('movies')
  const [open, setOpen] = useState<number | null>(null)

  useEffect(() => {
    let alive = true
    const load = (n: number) => {
      api.trendMovies([]).then((r) => alive && setMovies(r.items))
        .catch(() => alive && n < 24 && setTimeout(() => load(n + 1), 5000))
      api.trendSongs([], 'vn').then((r) => alive && setSongs(r.items)).catch(() => {})
    }
    load(0)
    return () => { alive = false }
  }, [])

  const wall = movies.length ? Array.from({ length: 48 }, (_, i) => movies[i % movies.length]) : []
  const top = tab === 'movies'
    ? movies.slice(0, 10).map((m) => ({ key: m.id, title: m.title, img: m.poster }))
    : songs.slice(0, 10).map((s) => ({ key: s.id, title: `${s.title} · ${s.artist}`, img: s.art }))

  return (
    <div className="landing">
      <section className="hero-wall">
        <div className="wall" aria-hidden="true">
          {wall.map((m, i) => <img key={i} src={m.poster} alt="" loading={i < 24 ? 'eager' : 'lazy'} />)}
        </div>
        <div className="wall-shade" />
        <header className="land-top">
          <Logo />
          <div className="row gap">
            <LangToggle />
            <button className="btn ghost small" onClick={() => go('#/login')}>{t.signIn}</button>
            <button className="btn red small" onClick={() => go('#/signup')}>{t.signUp}</button>
          </div>
        </header>
        <div className="hero-copy">
          <h1>{t.heroTitle}</h1>
          <p className="lead">{t.heroSub}</p>
          <p>{t.emailPrompt}</p>
          <EmailForm id="email-top" />
          <button className="link sample-link" onClick={() => go('#/movies?sample=1')}>{t.trySample}</button>
        </div>
      </section>
      <div className="glow" aria-hidden="true" />

      <main className="land-body">
        <section aria-labelledby="trend-h">
          <div className="row gap wrap baseline">
            <h2 id="trend-h">{t.trendingNow}</h2>
            <div className="seg" role="tablist">
              <button role="tab" aria-selected={tab === 'movies'} onClick={() => setTab('movies')}>{t.movies}</button>
              <button role="tab" aria-selected={tab === 'music'} onClick={() => setTab('music')}>{t.music}</button>
            </div>
            <span className="muted small">{t.trendingNote}</span>
          </div>
          <ol className="top-row">
            {top.map((x, i) => (
              <li key={x.key}>
                <span className="big-num" aria-hidden="true">{i + 1}</span>
                <img className={tab === 'music' ? 'square' : ''} src={x.img} alt={x.title} loading="lazy" />
              </li>
            ))}
          </ol>
        </section>

        <section aria-labelledby="why-h">
          <h2 id="why-h">{t.whyTitle}</h2>
          <div className="reasons">
            {t.reasons.map(([h, p]) => <div key={h} className="reason"><h3>{h}</h3><p>{p}</p></div>)}
          </div>
        </section>

        <section aria-labelledby="faq-h">
          <h2 id="faq-h">{t.faqTitle}</h2>
          <ul className="faq">
            {t.faq.map(([qn, a], i) => (
              <li key={qn}>
                <button aria-expanded={open === i} onClick={() => setOpen(open === i ? null : i)}>
                  <span>{qn}</span><span aria-hidden="true" className="plus">{open === i ? '×' : '+'}</span>
                </button>
                {open === i && <p>{a}</p>}
              </li>
            ))}
          </ul>
        </section>

        <section className="center">
          <p>{t.ready}</p>
          <EmailForm id="email-bottom" />
        </section>
      </main>
      <footer className="land-foot">
        <p>{t.footer}</p>
        <p className="muted small">Data: MovieLens 100K, Million Song Dataset. Posters: Wikipedia, Apple. Previews: iTunes.
          {' '}<a href="https://github.com/HoangTuan1301/AI-Recommendation-System">GitHub</a></p>
      </footer>
    </div>
  )
}
