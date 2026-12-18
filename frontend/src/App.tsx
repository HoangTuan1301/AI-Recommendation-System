import { useEffect, useMemo, useRef, useState } from 'react'
import { api, type History, type Item, type Meta, type Recs } from './api'
import { DICTS, type Domain, type Lang } from './i18n'
import { Header } from './components/Header'
import { Sidebar, tagLabel } from './components/Sidebar'
import { MovieCard, Player, TrackRow } from './components/Items'
import { MetricsTable } from './components/MetricsTable'

type Tab = 'recs' | 'history' | 'compare'
const DEFAULT_MODEL: Record<Domain, string> = { movies: 'neural_cf', music: 'item_cf' }

function stored<T extends string>(key: string, fallback: T, allowed: readonly T[]): T {
  try {
    const v = localStorage.getItem(key) as T | null
    return v && allowed.includes(v) ? v : fallback
  } catch { return fallback }
}
function save(key: string, v: string) { try { localStorage.setItem(key, v) } catch { /* ignore */ } }

export default function App() {
  const [lang, setLang] = useState<Lang>(() => stored('lang', 'vi', ['vi', 'en'] as const))
  const [domain, setDomain] = useState<Domain>(() => stored('domain', 'movies', ['movies', 'music'] as const))
  const t = DICTS[lang]

  const [meta, setMeta] = useState<Record<Domain, Meta | null>>({ movies: null, music: null })
  const [metaError, setMetaError] = useState(false)
  const [slow, setSlow] = useState(false)
  const [users, setUsers] = useState<Record<Domain, number | null>>({ movies: null, music: null })
  const [models, setModels] = useState<Record<Domain, string>>(DEFAULT_MODEL)
  const [k, setK] = useState(10)
  const [tab, setTab] = useState<Tab>('recs')

  const [recs, setRecs] = useState<Recs | null>(null)
  const [recsLoading, setRecsLoading] = useState(false)
  const [recsError, setRecsError] = useState(false)
  const [history, setHistory] = useState<History | null>(null)
  const [retry, setRetry] = useState(0)

  const audio = useRef<HTMLAudioElement | null>(null)
  const [nowPlaying, setNowPlaying] = useState<{ item: Item; image?: string } | null>(null)
  const [isPlaying, setIsPlaying] = useState(false)

  useEffect(() => { document.documentElement.lang = lang; save('lang', lang) }, [lang])
  useEffect(() => { save('domain', domain); document.title = t.appName }, [domain, t])

  // Domain data (models, metrics, sample users). The free server sleeps after 15 minutes
  // and answers with errors while it wakes up, so keep trying for about 2 minutes.
  const m = meta[domain]
  const attempts = useRef(0)
  useEffect(() => {
    if (m) return
    let alive = true
    let retryTimer: ReturnType<typeof setTimeout> | undefined
    setMetaError(false)
    const slowTimer = setTimeout(() => alive && setSlow(true), 3000)
    api.meta(domain)
      .then((data) => {
        if (!alive) return
        attempts.current = 0
        setSlow(false)
        setMeta((prev) => ({ ...prev, [domain]: data }))
        setUsers((prev) => ({ ...prev, [domain]: prev[domain] ?? data.sample_users[0]?.id ?? data.user_id_range[0] }))
      })
      .catch(() => {
        if (!alive) return
        attempts.current += 1
        if (attempts.current < 24) {
          setSlow(true)
          retryTimer = setTimeout(() => alive && setRetry((n) => n + 1), 5000)
        } else {
          attempts.current = 0
          setMetaError(true)
        }
      })
      .finally(() => clearTimeout(slowTimer))
    return () => { alive = false; clearTimeout(slowTimer); clearTimeout(retryTimer) }
  }, [domain, m, retry])

  const user = users[domain]
  const model = models[domain]

  // Recommendations update as soon as the user, model or list size changes.
  useEffect(() => {
    if (!m || user === null) return
    let alive = true
    setRecsLoading(true)
    setRecsError(false)
    const tryLoad = (left: number): Promise<void> =>
      api.recommend(domain, user, model, k)
        .then((r) => { if (alive) setRecs(r) })
        .catch(() => (left > 0 && alive
          ? new Promise<void>((r) => setTimeout(r, 4000)).then(() => tryLoad(left - 1))
          : Promise.reject(new Error('failed'))))
    tryLoad(5)
      .catch(() => alive && setRecsError(true))
      .finally(() => alive && setRecsLoading(false))
    return () => { alive = false }
  }, [domain, m, user, model, k, retry])

  useEffect(() => {
    if (!m || user === null) return
    let alive = true
    setHistory(null)
    if (user < 0) return
    api.history(domain, user).then((h) => alive && setHistory(h)).catch(() => {})
    return () => { alive = false }
  }, [domain, m, user])

  // Stop the preview when leaving the music page.
  useEffect(() => { if (domain !== 'music') audio.current?.pause() }, [domain])

  const play = (item: Item, preview: string, image?: string) => {
    if (!audio.current) {
      audio.current = new Audio()
      audio.current.onplay = () => setIsPlaying(true)
      audio.current.onpause = () => setIsPlaying(false)
      audio.current.onended = () => setIsPlaying(false)
    }
    const a = audio.current
    if (nowPlaying?.item.id === item.id) {
      if (a.paused) a.play(); else a.pause()
      return
    }
    a.src = preview
    a.play()
    setNowPlaying({ item, image })
  }

  const modelName = useMemo(() => Object.fromEntries((m?.models ?? []).map((x) => [x.id, x.name])), [m])
  const shown = recs && recs.user_id === user ? recs : null

  const renderItems = (items: Item[], noteFor?: (it: Item) => string | undefined) =>
    domain === 'movies'
      ? <ul className="grid">{items.map((it) => <MovieCard key={it.id} t={t} item={it} note={noteFor?.(it)} />)}</ul>
      : (
        <ul className="tracks">
          {items.map((it) => (
            <TrackRow key={it.id} t={t} item={it} note={noteFor?.(it)}
              playing={isPlaying && nowPlaying?.item.id === it.id} onPlay={play} />
          ))}
        </ul>
      )

  return (
    <div className={`app ${domain}`}>
      <Header t={t} lang={lang} domain={domain} onDomain={setDomain} onLang={() => setLang(lang === 'vi' ? 'en' : 'vi')} />

      {!m ? (
        <main className="status">
          {metaError
            ? <p>{t.error} <button className="link" onClick={() => setRetry((n) => n + 1)}>{t.retry}</button></p>
            : <p>{slow ? t.waking : t.loading}</p>}
        </main>
      ) : (
        <div className="layout">
          <Sidebar t={t} domain={domain} meta={m} user={user ?? 0} model={model} k={k}
            onUser={(u) => { setUsers((p) => ({ ...p, [domain]: u })); if (tab === 'compare') setTab('recs') }}
            onModel={(id) => { setModels((p) => ({ ...p, [domain]: id })); setTab('recs') }}
            onK={setK} />

          <main className="main">
            <div className="tabs" role="tablist">
              {(['recs', 'history', 'compare'] as Tab[]).map((x) => (
                <button key={x} role="tab" aria-selected={tab === x} className={tab === x ? 'on' : ''} onClick={() => setTab(x)}>
                  {t.tabs[x]}
                </button>
              ))}
            </div>

            {tab === 'recs' && (
              <section aria-live="polite" aria-busy={recsLoading}>
                <div className="resulthead">
                  <h1>{t.recsFor(k, t.userLabel(user ?? 0), modelName[shown?.model ?? model] ?? model)}</h1>
                  {shown && !recsLoading && <span className="time">{t.ms(shown.inference_ms)}</span>}
                  {recsLoading && <span className="time busy">{t.loading}</span>}
                </div>
                {history && history.taste.length > 0 && (
                  <p className="tastes">{t.likes}: {history.taste.map((x) => tagLabel(t, x)).join(', ')}</p>
                )}
                {shown?.fallback && <p className="notice">{t.fallback}</p>}
                {recsError && <p className="notice">{t.error} <button className="link" onClick={() => setRetry((n) => n + 1)}>{t.retry}</button></p>}
                <div className={recsLoading ? 'dim' : ''}>
                  {shown && renderItems(shown.items)}
                </div>
              </section>
            )}

            {tab === 'history' && (
              <section>
                <div className="resulthead"><h1>{t.historyTitle[domain]}</h1></div>
                {user !== null && user < 0 && <p className="notice">{t.historyEmpty}</p>}
                {history && (
                  <>
                    <p className="tastes">{t.of(history.items.length, history.total)} {t.items[domain]}</p>
                    {renderItems(history.items, (it) =>
                      domain === 'movies' ? t.stars(it.value ?? 0) : t.plays(it.value ?? 0))}
                  </>
                )}
              </section>
            )}

            {tab === 'compare' && (
              <MetricsTable t={t} domain={domain} meta={m} model={model}
                onModel={(id) => { setModels((p) => ({ ...p, [domain]: id })); setTab('recs') }} />
            )}
          </main>
        </div>
      )}

      {domain === 'music' && (
        <Player t={t} item={nowPlaying?.item ?? null} image={nowPlaying?.image} playing={isPlaying}
          onToggle={() => { const a = audio.current; if (a) { if (a.paused) a.play(); else a.pause() } }} />
      )}
    </div>
  )
}
