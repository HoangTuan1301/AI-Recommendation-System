import { useEffect, useMemo, useState } from 'react'
import { api, type Item, type TrendMovie } from '../api'
import { tagName } from '../i18n'
import { MODEL_ORDER, SHORT, type Viewer } from '../profile'
import { toggle, update } from '../store'
import { matchPct, Poster, Status, tileColor, useApp, useLoad } from '../ui'
import { useMedia } from '../media'

type Detail = { kind: 'rec'; item: Item } | { kind: 'trend'; item: TrendMovie }

export function Movies({ viewer, model, setModel }: { viewer: Viewer; model: string; setModel: (m: string) => void }) {
  const { t } = useApp()
  const [detail, setDetail] = useState<Detail | null>(null)
  const me = viewer.kind === 'me' ? viewer.account : null
  const mine = me ? [...new Set([...me.movies, ...me.likedMovies])] : []
  const key = me ? mine.join('.') : `s${viewer.kind === 'sample' ? viewer.id : ''}`

  const recs = useLoad(() => me ? api.recommendFor('movies', mine, [], model, 10)
    : api.recommend('movies', (viewer as { id: number }).id, model, 10), [key, model])
  const picks = useLoad(() => api.pickMovies(), [])
  const hist = useLoad(viewer.kind === 'sample' ? () => api.history('movies', viewer.id) : null, [key])

  // Profile genres (strongest first) and the titles used for "Because you liked" rows.
  const { genres, seeds } = useMemo(() => {
    if (viewer.kind === 'sample') return { genres: hist.data?.taste ?? [], seeds: (hist.data?.items ?? []).slice(0, 2) }
    const byId = new Map((picks.data?.items ?? []).map((m) => [m.id, m]))
    const chosen = mine.map((id) => byId.get(id)).filter(Boolean) as Item[]
    const c: Record<string, number> = {}
    chosen.forEach((m) => m.tags.forEach((g) => { c[g] = (c[g] ?? 0) + 1 }))
    return { genres: Object.keys(c).sort((a, b) => c[b] - c[a]).slice(0, 4), seeds: chosen.slice(0, 2) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewer.kind, hist.data, picks.data, key])

  const trend = useLoad(genres.length || viewer.kind === 'me' ? () => api.trendMovies(genres) : null, [genres.join(',')], 3)
  const items = recs.data?.items ?? []
  const hero = items[0]
  const who = me ? me.name : `${t.sampleUser} #${(viewer as { id: number }).id}`
  const liked = (id: number) => !!me && me.likedMovies.includes(id)
  const like = (id: number) => me && update({ likedMovies: toggle(me.likedMovies, id) })
  const why = (it: Item) => it.because ? t.whyBecause(it.because.title) : t.whySimilar

  return (
    <div className="movies">
      {hero ? <Hero item={hero} who={who} model={SHORT[recs.data!.model]} why={why(hero)}
        liked={liked(hero.id)} onLike={me ? () => like(hero.id) : undefined} onWhy={() => setDetail({ kind: 'rec', item: hero })}
        next={items.slice(1, 4)} onOpen={(it) => setDetail({ kind: 'rec', item: it })} />
        : <div className="hero-empty"><Status waking={recs.waking} error={recs.error} retry={recs.retry} /></div>}

      <div className="model-row" role="radiogroup" aria-label={t.modelPick}>
        <span className="muted">{t.modelPick}</span>
        {MODEL_ORDER.map((m) => (
          <button key={m} role="radio" aria-checked={m === model} className="pill" onClick={() => setModel(m)}>{SHORT[m]}</button>
        ))}
      </div>
      {recs.data?.fallback && <p className="note">{t.fallback}</p>}
      {viewer.kind === 'sample' && <p className="note">{t.sampleNote}</p>}

      {items.length > 0 && (
        <section className="shelf">
          <h2>{t.top10}</h2>
          <ol className="top10">
            {items.map((it, i) => (
              <li key={it.id}>
                <span className="big-num" aria-hidden="true">{i + 1}</span>
                <button onClick={() => setDetail({ kind: 'rec', item: it })} aria-label={it.title}><Poster item={it} /></button>
              </li>
            ))}
          </ol>
        </section>
      )}

      <section className="shelf">
        <h2>{t.trendingWeek}</h2>
        <p className="muted">{t.trendingMovieNote}</p>
        {trend.data ? (
          <ul className="row-scroll">
            {trend.data.items.map((m) => (
              <li key={m.id} className="wide-card">
                <button onClick={() => setDetail({ kind: 'trend', item: m })} aria-label={m.title}>
                  <span className="wide-img"><img src={m.poster} alt="" loading="lazy" /><span className="badge-new">{t.newBadge}</span></span>
                </button>
                <div className="card-meta"><b className="green">{t.match(Math.round(60 + m.score * 38))}</b>
                  <span>{m.match_tags[0] ? tagName(t, m.match_tags[0]) : m.genre}</span></div>
                <div className="card-title">{m.title}</div>
              </li>
            ))}
          </ul>
        ) : trend.error ? <p className="muted">{t.trendingDown}</p> : <Status waking={trend.waking} error={false} retry={trend.retry} />}
      </section>

      {seeds.map((s) => <BecauseRow key={s.id} seed={s} exclude={mine} onOpen={(it) => setDetail({ kind: 'rec', item: it })} />)}

      {detail && <DetailModal detail={detail} onClose={() => setDetail(null)} why={detail.kind === 'rec' ? why(detail.item) : ''}
        liked={detail.kind === 'rec' && liked(detail.item.id)} onLike={me && detail.kind === 'rec' ? () => like(detail.item.id) : undefined}
        genres={genres} exclude={mine} onOpen={(it) => setDetail({ kind: 'rec', item: it })} />}
    </div>
  )
}

function Hero({ item, who, model, why, liked, onLike, onWhy, next, onOpen }: {
  item: Item; who: string; model: string; why: string; liked: boolean; onLike?: () => void; onWhy: () => void
  next: Item[]; onOpen: (it: Item) => void
}) {
  const { t } = useApp()
  const media = useMedia('movies', item)
  return (
    <section className="hero">
      <div className="hero-ambient" style={{ background: `radial-gradient(70% 90% at 75% 40%, ${tileColor(item.id)} 0%, transparent 70%)` }}>
        {media?.image && <img src={media.image} alt="" />}
      </div>
      <div className="hero-shade" />
      <div className="hero-grid">
        <div className="hero-text">
          <p className="kicker"><span className="tag-red">{t.number1}</span> {t.forYou(who)} {t.by(model)}</p>
          <h1>{item.title}</h1>
          <p className="meta"><b className="green">{t.match(matchPct(1))}</b> {item.year} {item.tags.slice(0, 3).map((g) => <span key={g} className="boxed">{tagName(t, g)}</span>)}</p>
          <p className="why">{why}</p>
          <div className="row gap">
            {onLike && <button className="btn white" aria-pressed={liked} onClick={onLike}>{liked ? `✓ ${t.liked}` : `+ ${t.like}`}</button>}
            <button className="btn glass" onClick={onWhy}>ⓘ {t.whyRec}</button>
          </div>
          {next.length > 0 && (
            <div className="next-up">
              <p className="muted small">{t.nextUp}</p>
              <ul>
                {next.map((n, i) => (
                  <li key={n.id}><button onClick={() => onOpen(n)} aria-label={n.title}>
                    <Poster item={n} /><span className="next-num">{i + 2}</span>
                  </button></li>
                ))}
              </ul>
            </div>
          )}
        </div>
        <button className="hero-poster" onClick={onWhy} aria-label={item.title}><Poster item={item} /></button>
      </div>
    </section>
  )
}

function BecauseRow({ seed, exclude, onOpen }: { seed: Item; exclude: number[]; onOpen: (it: Item) => void }) {
  const { t } = useApp()
  const sim = useLoad(() => api.similar('movies', seed.id, exclude), [seed.id, exclude.join('.')])
  if (!sim.data?.items.length) return null
  return (
    <section className="shelf">
      <h2>{t.becauseYouLiked(seed.title)}</h2>
      <p className="muted">{t.becauseNote(seed.title)}</p>
      <ul className="row-scroll">
        {sim.data.items.map((it, i) => (
          <li key={it.id} className="wide-card">
            <button onClick={() => onOpen({ ...it, because: { id: seed.id, title: seed.title } })} aria-label={it.title}>
              <Poster item={it} wide />
            </button>
            <div className="card-meta"><b className="green">{t.match(matchPct(i + 2))}</b><span>{it.year}</span></div>
            <div className="card-title">{it.title}</div>
          </li>
        ))}
      </ul>
    </section>
  )
}

function DetailModal({ detail, onClose, why, liked, onLike, genres, exclude, onOpen }: {
  detail: Detail; onClose: () => void; why: string; liked: boolean; onLike?: () => void
  genres: string[]; exclude: number[]; onOpen: (it: Item) => void
}) {
  const { t } = useApp()
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', k)
    return () => document.removeEventListener('keydown', k)
  }, [onClose])
  const it = detail.item
  const sim = useLoad(detail.kind === 'rec' ? () => api.similar('movies', (it as Item).id, exclude) : null, [detail.kind, it.id])

  return (
    <div className="modal-back" onClick={onClose}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={it.title} onClick={(e) => e.stopPropagation()}>
        <button className="modal-x" onClick={onClose} aria-label={t.close}>×</button>
        {detail.kind === 'trend' ? (
          <>
            {detail.item.trailer
              ? <video className="trailer" src={detail.item.trailer} poster={detail.item.backdrop} controls preload="none" />
              : <img className="trailer" src={detail.item.backdrop} alt="" />}
            <div className="modal-body">
              <h2>{it.title}</h2>
              <p className="meta"><span className="badge-new static">{t.newBadge}</span> {detail.item.year} <span className="boxed">{detail.item.genre}</span> {detail.item.director}</p>
              <p>{detail.item.summary}</p>
              <ul className="why-list">
                {detail.item.match_tags.length > 0 && <li>{t.whyGenre(detail.item.match_tags.map((g) => tagName(t, g)).join(', '))}</li>}
                <li>{t.whyChart(detail.item.chart_rank)}</li>
              </ul>
              {genres.length > 0 && <p className="muted small">Content-Based · {genres.map((g) => tagName(t, g)).join(', ')}</p>}
            </div>
          </>
        ) : (
          <div className="modal-split">
            <Poster item={it as Item} />
            <div className="modal-body">
              <h2>{it.title}</h2>
              <p className="meta">{it.year} {(it as Item).tags.map((g) => <span key={g} className="boxed">{tagName(t, g)}</span>)}</p>
              <h3>{t.whyRec}</h3>
              <p>{why}</p>
              {onLike && <button className="btn white" aria-pressed={liked} onClick={onLike}>{liked ? `✓ ${t.liked}` : `+ ${t.like}`}</button>}
              {sim.data && sim.data.items.length > 0 && <>
                <h3>{t.similarTitles}</h3>
                <ul className="mini-grid">
                  {sim.data.items.slice(0, 6).map((s) => (
                    <li key={s.id}><button onClick={() => onOpen({ ...s, because: { id: it.id as number, title: it.title } })} aria-label={s.title}><Poster item={s} /></button><b>{s.title}</b></li>
                  ))}
                </ul>
              </>}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
