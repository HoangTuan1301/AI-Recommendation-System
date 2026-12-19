import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { api, type Item, type TrendSong } from '../api'
import { lookupMedia, useMedia } from '../media'
import { MODEL_ORDER, SHORT, type Viewer } from '../profile'
import { toggle, update } from '../store'
import { matchPct, Status, tileColor, useApp, useLoad } from '../ui'

interface Track { key: string; title: string; artist: string; image?: string; preview?: string | null; item?: Item; why?: string }
type View = { kind: 'home' } | { kind: 'mix' } | { kind: 'liked' } | { kind: 'artist'; name: string } | { kind: 'chart'; region: 'vn' | 'us' }

/** Album covers for the artists people can pick (saved with the site). */
function useArtistArt() {
  const [map, setMap] = useState<Record<string, string | null>>({})
  useEffect(() => {
    import('../data/artists.json').then((m) => setMap(Object.fromEntries(
      (m.default as { name: string; art: string | null }[]).map((a) => [a.name.toLowerCase(), a.art]))))
  }, [])
  return (name: string) => map[name.toLowerCase()] ?? null
}

const HEART = <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.5s-7.5-4.5-7.5-10A4.1 4.1 0 0 1 12 7.4a4.1 4.1 0 0 1 7.5 3.1c0 5.5-7.5 10-7.5 10z" fill="currentColor" /></svg>
const CHART = <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 19V11M10 19V6M15 19v-5M20 19V9" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" /></svg>

function Cover({ track, size, round = false }: { track?: Track; size: number; round?: boolean }) {
  const media = useMedia('music', track?.image ? null : track?.item ?? null)
  const src = track?.image ?? media?.image
  return (
    <span className={`art ${round ? 'round' : ''}`} style={{ width: size, height: size, background: tileColor(track?.key ?? 'x') }}>
      {src && <img src={src} alt="" loading="lazy" />}
    </span>
  )
}

/** 2×2 collage of the first four covers, like an auto-made playlist. */
function Collage({ tracks, size }: { tracks: Track[]; size: number }) {
  return (
    <span className="collage" style={{ width: size, height: size }}>
      {[0, 1, 2, 3].map((i) => <Cover key={i} track={tracks[i]} size={size / 2} />)}
    </span>
  )
}

function ArtistDot({ name, src, size, square = false }: { name: string; src: string | null; size: number; square?: boolean }) {
  const [broken, setBroken] = useState(false)
  return (
    <span className={`art ${square ? '' : 'round'}`} style={{ width: size, height: size, background: tileColor(name) }}>
      {src && !broken ? <img src={src} alt="" loading="lazy" onError={() => setBroken(true)} />
        : <span className="dot-letter" style={{ fontSize: size / 2.6 }}>{name[0]}</span>}
    </span>
  )
}

function ModelPills({ model, setModel }: { model: string; setModel: (m: string) => void }) {
  const { t } = useApp()
  return (
    <div className="pills" role="radiogroup" aria-label={t.modelLabel}>
      {MODEL_ORDER.map((m) => <button key={m} role="radio" aria-checked={m === model} className="pill" onClick={() => setModel(m)}>{SHORT[m]}</button>)}
    </div>
  )
}

function CardShelf({ tracks, now, playing, onPlay }: { tracks: Track[]; now: Track | null; playing: boolean; onPlay: (t: Track) => void }) {
  return (
    <ul className="card-shelf">
      {tracks.map((tr) => {
        const on = now?.key === tr.key
        return (
          <li key={tr.key}>
            <button className={`m-card ${on ? 'on' : ''}`} onClick={() => onPlay(tr)}>
              <span className="m-card-art"><Cover track={tr} size={150} /><span className="m-play" aria-hidden="true">{on && playing ? '❚❚' : '▶'}</span></span>
              <b>{tr.title}</b><small>{tr.artist}</small>
            </button>
          </li>
        )
      })}
    </ul>
  )
}

function TrackTable({ tracks, now, playing, onPlay, showWhy }: { tracks: Track[]; now: Track | null; playing: boolean; onPlay: (t: Track) => void; showWhy: boolean }) {
  const { t } = useApp()
  return (
    <table className="tracks">
      <thead><tr><th className="num">#</th><th>{t.colTitle}</th>{showWhy && <th>{t.colWhy}</th>}{showWhy && <th className="num">{t.colMatch}</th>}</tr></thead>
      <tbody>
        {tracks.map((tr, i) => (
          <tr key={tr.key} className={now?.key === tr.key ? 'on' : ''} onClick={() => onPlay(tr)}>
            <td className="num">{now?.key === tr.key && playing ? '♪' : i + 1}</td>
            <td><span className="track"><Cover track={tr} size={40} /><span><b>{tr.title}</b><small>{tr.artist}</small></span></span></td>
            {showWhy && <td className="soft">{tr.why}</td>}
            {showWhy && <td className="num soft">{matchPct(i + 1)}%</td>}
          </tr>
        ))}
      </tbody>
    </table>
  )
}

/** The home button and search box shown in the top bar on the music page. */
export function MusicSearch({ query, setQuery }: { query: string; setQuery: (q: string) => void }) {
  const { t } = useApp()
  return (
    <div className="msearch">
      <a className="home-btn" href="#/music" aria-label={t.home} onClick={() => { setQuery(''); window.dispatchEvent(new Event('music-home')) }}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 10.5 12 4l8 6.5V20a1 1 0 0 1-1 1h-4.5v-6h-5v6H5a1 1 0 0 1-1-1z" fill="currentColor" /></svg>
      </a>
      <label className="search-box">
        <svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="9" cy="9" r="6" fill="none" stroke="currentColor" strokeWidth="1.8" /><path d="m13.5 13.5 3.8 3.8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>
        <input type="search" placeholder={t.searchMusic} aria-label={t.searchMusic} value={query} onChange={(e) => setQuery(e.target.value)} />
        {query && <button type="button" aria-label={t.clearSearch} onClick={() => setQuery('')}>×</button>}
      </label>
    </div>
  )
}

export function Music({ viewer, model, setModel, query, setQuery }: {
  viewer: Viewer; model: string; setModel: (m: string) => void; query: string; setQuery: (q: string) => void
}) {
  const { t, go } = useApp()
  const art = useArtistArt()
  const me = viewer.kind === 'me' ? viewer.account : null
  const artists = me ? me.artists : viewer.kind === 'sample' ? viewer.taste : []
  const key = me ? `${me.artists.join('.')}:${me.likedSongs.join('.')}` : `s${viewer.kind === 'sample' ? viewer.id : ''}`
  const name = me ? me.name : `${t.sampleUser} #${(viewer as { id: number }).id}`
  const [view, setView] = useState<View>({ kind: 'home' })
  const [chip, setChip] = useState<'all' | 'foryou' | 'trending' | 'artists'>('all')
  const [region, setRegion] = useState<'vn' | 'us'>('vn')
  const [libTab, setLibTab] = useState<'all' | 'playlists' | 'artists'>('all')
  const [libQ, setLibQ] = useState<string | null>(null)
  useEffect(() => {
    const home = () => setView({ kind: 'home' })
    window.addEventListener('music-home', home)
    return () => window.removeEventListener('music-home', home)
  }, [])

  const recs = useLoad(() => me ? api.recommendFor('music', me.likedSongs, me.artists, model, 10)
    : api.recommend('music', (viewer as { id: number }).id, model, 10), [key, model])
  const trendVn = useLoad(() => api.trendSongs(artists, 'vn'), [artists.join(',')], 3)
  const trendUs = useLoad(() => api.trendSongs(artists, 'us'), [artists.join(',')], 3)
  const liked = useLoad(me && me.likedSongs.length ? () => api.items('music', me.likedSongs) : null, [me?.likedSongs.join('.')])
  const artistName = view.kind === 'artist' ? view.name : ''
  const artistSongs = useLoad(artistName ? () => api.artistSongs(artistName) : null, [artistName])
  const [debounced, setDebounced] = useState(query.trim())
  useEffect(() => { const h = setTimeout(() => setDebounced(query.trim()), 250); return () => clearTimeout(h) }, [query])
  const found = useLoad(debounced ? () => api.search('music', debounced) : null, [debounced], 3)

  const why = (it: Item) => it.because
    ? t.whyBecauseSong(it.because.artist ? `${it.because.title} (${it.because.artist})` : it.because.title)
    : artists.some((a) => a.toLowerCase() === (it.artist ?? '').toLowerCase()) ? t.whySameArtist : t.whySimilarSong
  const fromItems = (items: Item[], prefix: string, withWhy = false): Track[] =>
    items.map((it) => ({ key: `${prefix}${it.id}`, title: it.title, artist: it.artist ?? '', item: it, why: withWhy ? why(it) : undefined }))
  const fromChart = (items: TrendSong[] | undefined, prefix: string): Track[] => (items ?? []).map((s) => ({
    key: `${prefix}${s.id}`, title: s.title, artist: s.artist, image: s.art, preview: s.preview,
    why: s.same_artist ? t.whySameArtist : s.match_genre ? t.whyGenre(s.match_genre) : t.whyChart(s.chart_rank),
  }))
  const recTracks = fromItems(recs.data?.items ?? [], 'r', true)
  const vnTracks = fromChart(trendVn.data?.items, 'v')
  const usTracks = fromChart(trendUs.data?.items, 'u')
  const likedTracks = fromItems(liked.data?.items ?? [], 'l')
  const artistTracks = fromItems(artistSongs.data?.items ?? [], 'a')
  const foundTracks = fromItems(found.data?.items ?? [], 's')

  // ----- player -----
  const audio = useRef<HTMLAudioElement>(null)
  const [now, setNow] = useState<Track | null>(null)
  const [queue, setQueue] = useState<Track[]>([])
  const [playing, setPlaying] = useState(false)
  const [missing, setMissing] = useState(false)
  const [progress, setProgress] = useState(0)
  const play = async (tr: Track, list: Track[]) => {
    const el = audio.current
    if (!el) return
    if (now?.key === tr.key) { if (el.paused) el.play().catch(() => {}); else el.pause(); return }
    setNow(tr); setQueue(list); setMissing(false); setProgress(0)
    let src = tr.preview, image = tr.image
    if (!src && tr.item) { const m = await lookupMedia('music', tr.item); src = m.preview; image = m.image ?? undefined }
    setNow({ ...tr, image, preview: src })
    if (!src) { el.pause(); setMissing(true); return }
    el.src = src
    el.play().catch(() => setPlaying(false))
  }
  const step = (d: number) => {
    if (!now || !queue.length) return
    const i = queue.findIndex((x) => x.key === now.key)
    play(queue[(i + d + queue.length) % queue.length], queue)
  }
  useEffect(() => { const el = audio.current; return () => el?.pause() }, [])
  const likedNow = !!(me && now?.item && me.likedSongs.includes(now.item.id))
  const playingIn = (list: Track[]) => playing && !!now && list.some((x) => x.key === now.key)

  // ----- library -----
  const recKeys = recTracks.map((x) => x.key).join()
  const libItems = useMemo(() => {
    const rows: { id: string; kind: 'playlist' | 'artist'; title: string; sub: string; tile: ReactNode; open: View }[] = []
    if (me) rows.push({ id: 'liked', kind: 'playlist', title: t.likedSongs, sub: `${t.playlists} • ${t.songsCount(me.likedSongs.length)}`,
      tile: <span className="lib-tile liked">{HEART}</span>, open: { kind: 'liked' } })
    rows.push({ id: 'mix', kind: 'playlist', title: t.mixFor(name), sub: t.playlistFor(name),
      tile: <Collage tracks={recTracks} size={48} />, open: { kind: 'mix' } })
    rows.push({ id: 'vn', kind: 'playlist', title: t.chartVn, sub: t.playlistApple, tile: <span className="lib-tile chart vn">{CHART}</span>, open: { kind: 'chart', region: 'vn' } })
    rows.push({ id: 'us', kind: 'playlist', title: t.chartGlobal, sub: t.playlistApple, tile: <span className="lib-tile chart us">{CHART}</span>, open: { kind: 'chart', region: 'us' } })
    artists.forEach((a) => rows.push({ id: `a:${a}`, kind: 'artist', title: a, sub: t.artistLabel,
      tile: <ArtistDot name={a} src={art(a)} size={48} />, open: { kind: 'artist', name: a } }))
    return rows
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [me, name, artists.join('|'), recKeys, t, art])
  const viewId = view.kind === 'artist' ? `a:${view.name}` : view.kind === 'chart' ? view.region : view.kind
  const shownLib = libItems.filter((r) => (libTab === 'all' || (libTab === 'playlists') === (r.kind === 'playlist'))
    && (!libQ || r.title.toLowerCase().includes(libQ.toLowerCase())))
  const open = (v: View) => { setView(v); setQuery(''); window.scrollTo(0, 0) }

  // ----- main views -----
  let main: ReactNode
  if (query.trim()) {
    main = (
      <div className="m-pad">
        <h1 className="m-h1">{t.searchResults(query.trim())}</h1>
        {!found.data ? <Status waking={found.waking} error={found.error} retry={found.retry} />
          : foundTracks.length ? <TrackTable tracks={foundTracks} now={now} playing={playing} onPlay={(tr) => play(tr, foundTracks)} showWhy={false} />
          : <p className="muted">{t.noResults}</p>}
      </div>
    )
  } else if (view.kind === 'home') {
    const tiles: { title: string; tile: ReactNode; open: View }[] = [
      { title: t.mixFor(name), tile: <Collage tracks={recTracks} size={64} />, open: { kind: 'mix' } as View },
      ...(me ? [{ title: t.likedSongs, tile: <span className="lib-tile liked big">{HEART}</span>, open: { kind: 'liked' } as View }] : []),
      { title: t.chartVn, tile: <span className="lib-tile chart vn big">{CHART}</span>, open: { kind: 'chart', region: 'vn' } as View },
      { title: t.chartGlobal, tile: <span className="lib-tile chart us big">{CHART}</span>, open: { kind: 'chart', region: 'us' } as View },
      ...artists.map((a) => ({ title: a, tile: <ArtistDot name={a} src={art(a)} size={64} square />, open: { kind: 'artist', name: a } as View })),
    ].slice(0, 8)
    const show = (c: typeof chip) => chip === 'all' || chip === c
    const trend = region === 'vn' ? trendVn : trendUs
    const trendTracks = region === 'vn' ? vnTracks : usTracks
    main = (
      <div className="m-pad home-grad">
        <div className="chips-row" role="tablist">
          {([['all', t.chipAll], ['foryou', t.chipForYou], ['trending', t.chipTrending], ['artists', t.chipArtists]] as const).map(([c, label]) => (
            <button key={c} role="tab" aria-selected={chip === c} className="mchip" onClick={() => setChip(c)}>{label}</button>
          ))}
        </div>
        {chip === 'all' && (
          <ul className="quick">
            {tiles.map((q) => <li key={q.title}><button onClick={() => open(q.open)}>{q.tile}<b>{q.title}</b></button></li>)}
          </ul>
        )}
        {show('foryou') && (
          <section className="m-sec">
            <div className="sec-head">
              <div><h2>{t.recsFor(name)}</h2><p className="muted small">{t.recsForNote(SHORT[recs.data?.model ?? model])}</p></div>
              <button className="link-plain" onClick={() => open({ kind: 'mix' })}>{t.showAll}</button>
            </div>
            <ModelPills model={model} setModel={setModel} />
            {recs.data ? <CardShelf tracks={recTracks} now={now} playing={playing} onPlay={(tr) => play(tr, recTracks)} />
              : <Status waking={recs.waking} error={recs.error} retry={recs.retry} />}
          </section>
        )}
        {show('trending') && (
          <section className="m-sec">
            <div className="sec-head">
              <div className="row gap wrap">
                <h2>{t.trendingWeek}</h2>
                <div className="seg">
                  <button aria-pressed={region === 'vn'} onClick={() => setRegion('vn')}>{t.vietnam}</button>
                  <button aria-pressed={region === 'us'} onClick={() => setRegion('us')}>{t.global}</button>
                </div>
              </div>
              <button className="link-plain" onClick={() => open({ kind: 'chart', region })}>{t.showAll}</button>
            </div>
            <p className="muted small">{t.chartNote}</p>
            {trend.data ? <CardShelf tracks={trendTracks} now={now} playing={playing} onPlay={(tr) => play(tr, trendTracks)} />
              : trend.error ? <p className="muted">{t.trendingDown}</p> : <p className="status">{t.loading}</p>}
          </section>
        )}
        {show('artists') && artists.length > 0 && (
          <section className="m-sec">
            <div className="sec-head"><h2>{t.yourArtists}</h2></div>
            <ul className="card-shelf">
              {artists.map((a) => (
                <li key={a}><button className="m-card" onClick={() => open({ kind: 'artist', name: a })}>
                  <ArtistDot name={a} src={art(a)} size={150} /><b>{a}</b><small>{t.artistLabel}</small>
                </button></li>
              ))}
            </ul>
          </section>
        )}
      </div>
    )
  } else {
    const conf = view.kind === 'mix' ? {
      tracks: recTracks, label: t.madeByAi, title: t.mixFor(name), cover: <Collage tracks={recTracks} size={210} />, grad: '#1E5E5A',
      meta: `${SHORT[recs.data?.model ?? model]} • ${t.songsCount(recTracks.length)}`, load: recs, why: true,
    } : view.kind === 'liked' ? {
      tracks: likedTracks, label: t.playlists, title: t.likedSongs, cover: <span className="lib-tile liked huge">{HEART}</span>, grad: '#4B3F9E',
      meta: t.songsCount(likedTracks.length), load: liked, why: false,
    } : view.kind === 'artist' ? {
      tracks: artistTracks, label: t.artistLabel, title: view.name, cover: <ArtistDot name={view.name} src={art(view.name)} size={210} />, grad: '#5B3A2E',
      meta: t.artistSongsNote, load: artistSongs, why: false,
    } : {
      tracks: view.region === 'vn' ? vnTracks : usTracks, label: t.playlistApple, title: view.region === 'vn' ? t.chartVn : t.chartGlobal,
      cover: <Collage tracks={view.region === 'vn' ? vnTracks : usTracks} size={210} />, grad: view.region === 'vn' ? '#7A2E2A' : '#2E4A7A',
      meta: t.chartNote, load: view.region === 'vn' ? trendVn : trendUs, why: true,
    }
    main = (
      <>
        <div className="pl-head" style={{ background: `linear-gradient(180deg, ${conf.grad} 0%, #121212 100%)` }}>
          {conf.cover}
          <div className="pl-text">
            <p className="small strong">{conf.label}</p>
            <h1>{conf.title}</h1>
            <p className="pl-meta">
              <span className="mini-av">{(name.trim()[0] ?? '#').toUpperCase()}</span>
              <b>{name}</b><span aria-hidden="true">•</span><span>{conf.meta}</span>
            </p>
          </div>
        </div>
        <div className="music-ctrl">
          <button className="play-big" aria-label={playingIn(conf.tracks) ? t.pause : t.play}
            onClick={() => conf.tracks.length && (now && conf.tracks.some((x) => x.key === now.key) ? play(now, conf.tracks) : play(conf.tracks[0], conf.tracks))}>
            {playingIn(conf.tracks) ? '❚❚' : '▶'}
          </button>
          {view.kind === 'mix' && <ModelPills model={model} setModel={setModel} />}
        </div>
        <div className="m-pad top0">
          {view.kind === 'liked' && !me?.likedSongs.length ? <p className="muted">{t.noLikedSongs}</p>
            : !conf.load.data ? <Status waking={conf.load.waking} error={conf.load.error} retry={conf.load.retry} />
            : <TrackTable tracks={conf.tracks} now={now} playing={playing} onPlay={(tr) => play(tr, conf.tracks)} showWhy={conf.why} />}
        </div>
      </>
    )
  }

  return (
    <div className="music">
      <aside className="library" aria-label={t.libraryTitle}>
        <div className="lib-top">
          <h2>{t.libraryTitle}</h2>
          {me && <button className="lib-add" onClick={() => go('#/pick-artists?edit=1')}><span aria-hidden="true">＋</span> {t.addArtists}</button>}
        </div>
        <div className="lib-chips">
          <button className="mchip" aria-pressed={libTab === 'playlists'} onClick={() => setLibTab(libTab === 'playlists' ? 'all' : 'playlists')}>{t.playlists}</button>
          <button className="mchip" aria-pressed={libTab === 'artists'} onClick={() => setLibTab(libTab === 'artists' ? 'all' : 'artists')}>{t.artistsChip}</button>
        </div>
        <div className="lib-tools">
          {libQ === null
            ? <button className="icon-btn" aria-label={t.filterLibrary} onClick={() => setLibQ('')}>
                <svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="9" cy="9" r="5.5" fill="none" stroke="currentColor" strokeWidth="1.8" /><path d="m13.2 13.2 3.6 3.6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>
              </button>
            : <input autoFocus className="lib-search" placeholder={t.filterLibrary} aria-label={t.filterLibrary} value={libQ}
                onChange={(e) => setLibQ(e.target.value)} onBlur={() => !libQ && setLibQ(null)} />}
          <span className="muted small">{t.recent}</span>
        </div>
        <ul className="lib-list">
          {shownLib.map((r) => (
            <li key={r.id}>
              <button className={viewId === r.id && !query ? 'on' : ''} onClick={() => open(r.open)}>
                {r.tile}
                <span className="lib-text"><b>{r.title}</b><small>{r.sub}</small></span>
              </button>
            </li>
          ))}
        </ul>
      </aside>

      <main className="music-main">{main}</main>

      <footer className="player" aria-label={t.play}>
        <div className="np">
          {now ? <>
            <Cover track={now} size={52} />
            <span className="np-text"><b>{now.title}</b><small>{missing ? t.noPreview : now.artist}</small></span>
            {me && now.item && (
              <button className={`heart ${likedNow ? 'on' : ''}`} aria-pressed={likedNow} aria-label={likedNow ? t.likedSong : t.likeSong}
                title={likedNow ? t.likedSong : t.likeSong} onClick={() => update({ likedSongs: toggle(me.likedSongs, now.item!.id) })}>{HEART}</button>
            )}
          </> : <span className="muted small">{t.previewFrom}</span>}
        </div>
        <div className="transport">
          <div className="row gap">
            <button aria-label={t.prev} onClick={() => step(-1)}>⏮</button>
            <button className="pp" aria-label={playing ? t.pause : t.play} onClick={() => now && play(now, queue)}>{playing ? '❚❚' : '▶'}</button>
            <button aria-label={t.nextTrack} onClick={() => step(1)}>⏭</button>
          </div>
          <div className="bar"><span style={{ width: `${progress * 100}%` }} /></div>
        </div>
        <div className="np-right"><span className="muted small">{now ? t.previewFrom : ''}</span></div>
        <audio ref={audio} onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onEnded={() => step(1)}
          onTimeUpdate={(e) => { const a = e.currentTarget; setProgress(a.duration ? a.currentTime / a.duration : 0) }} />
      </footer>
    </div>
  )
}
