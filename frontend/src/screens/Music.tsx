import { useEffect, useRef, useState } from 'react'
import { api, type Item, type TrendSong } from '../api'
import { lookupMedia } from '../media'
import { MODEL_ORDER, SHORT, type Viewer } from '../profile'
import { toggle, update } from '../store'
import { matchPct, SongArt, Status, tileColor, useApp, useLoad } from '../ui'

interface Track { key: string; title: string; artist: string; image?: string; preview?: string | null; item?: Item }

export function Music({ viewer, model, setModel }: { viewer: Viewer; model: string; setModel: (m: string) => void }) {
  const { t, go } = useApp()
  const me = viewer.kind === 'me' ? viewer.account : null
  const artists = me ? me.artists : viewer.kind === 'sample' ? viewer.taste : []
  const key = me ? `${me.artists.join('.')}:${me.likedSongs.join('.')}` : `s${viewer.kind === 'sample' ? viewer.id : ''}`
  const [region, setRegion] = useState<'vn' | 'us'>('vn')

  const recs = useLoad(() => me ? api.recommendFor('music', me.likedSongs, me.artists, model, 10)
    : api.recommend('music', (viewer as { id: number }).id, model, 10), [key, model])
  const trend = useLoad(() => api.trendSongs(artists, region), [artists.join(','), region], 3)

  const audio = useRef<HTMLAudioElement>(null)
  const [now, setNow] = useState<Track | null>(null)
  const [queue, setQueue] = useState<Track[]>([])
  const [playing, setPlaying] = useState(false)
  const [missing, setMissing] = useState(false)
  const [progress, setProgress] = useState(0)

  const recTracks: Track[] = (recs.data?.items ?? []).map((it) => ({ key: `r${it.id}`, title: it.title, artist: it.artist ?? '', item: it }))
  const trendTracks: Track[] = (trend.data?.items ?? []).map((s: TrendSong) => ({ key: `t${s.id}`, title: s.title, artist: s.artist, image: s.art, preview: s.preview }))

  const play = async (tr: Track, list: Track[]) => {
    const el = audio.current
    if (!el) return
    if (now?.key === tr.key) { if (el.paused) { el.play().catch(() => {}) } else el.pause(); return }
    setNow(tr); setQueue(list); setMissing(false); setProgress(0)
    let src = tr.preview, image = tr.image
    if (!src && tr.item) { const m = await lookupMedia('music', tr.item); src = m.preview; image = m.image }
    setNow({ ...tr, image, preview: src })
    if (!src) { el.pause(); setMissing(true); return }
    el.src = src
    el.play().catch(() => setPlaying(false))
  }
  const step = (d: number) => {
    if (!now || !queue.length) return
    const i = queue.findIndex((x) => x.key === now.key)
    const nxt = queue[(i + d + queue.length) % queue.length]
    play(nxt, queue)
  }
  useEffect(() => { const el = audio.current; return () => el?.pause() }, [])

  const name = me ? me.name : `${t.sampleUser} #${(viewer as { id: number }).id}`
  const isRec = (tr: Track | null) => !!tr?.item
  const likedNow = !!(me && now?.item && me.likedSongs.includes(now.item.id))
  const why = (it: Item) => it.because
    ? t.whyBecauseSong(it.because.artist ? `${it.because.title} (${it.because.artist})` : it.because.title)
    : artists.some((a) => a.toLowerCase() === (it.artist ?? '').toLowerCase()) ? t.whySameArtist : t.whySimilar

  return (
    <div className="music">
      <aside className="music-side">
        <nav className="side-box">
          <a href="#/music" aria-current="page">⌂ {t.home}</a>
          <button onClick={() => go('#/movies')}>▶ {t.toMovies}</button>
        </nav>
        <section className="side-box grow">
          <h2>{t.library(name)}</h2>
          <ul className="lib">
            <li className="on"><span className="lib-art" style={{ background: 'var(--aqua)' }} /><span><b>{t.mixFor(name)}</b><small>{t.aiPlaylist}</small></span></li>
            {artists.map((a) => (
              <li key={a}><span className="lib-art round" style={{ background: tileColor(a) }}>{a[0]}</span><span><b>{a}</b><small>{t.artistsYouPicked}</small></span></li>
            ))}
          </ul>
        </section>
      </aside>

      <main className="music-main">
        <div className="music-head">
          <div className="cover"><span>{t.forName(name)}</span></div>
          <div>
            <p className="small strong">{t.madeByAi}</p>
            <h1>{t.mixFor(name)}</h1>
            <p className="soft">{t.mixSub(SHORT[recs.data?.model ?? model], artists.slice(0, 3).join(', '))}</p>
          </div>
        </div>
        <div className="music-ctrl">
          <button className="play-big" aria-label={playing && isRec(now) ? t.pause : t.play}
            onClick={() => recTracks.length && (isRec(now) && now ? play(now, recTracks) : play(recTracks[0], recTracks))}>
            {playing && isRec(now) ? '❚❚' : '▶'}
          </button>
          <span className="muted strong">{t.modelLabel}:</span>
          <div className="pills" role="radiogroup" aria-label={t.modelLabel}>
            {MODEL_ORDER.map((m) => <button key={m} role="radio" aria-checked={m === model} className="pill" onClick={() => setModel(m)}>{SHORT[m]}</button>)}
          </div>
        </div>

        <section className="trend-songs">
          <div className="row gap wrap baseline">
            <h2>{t.trendingWeek}</h2>
            <div className="seg">
              <button aria-pressed={region === 'vn'} onClick={() => setRegion('vn')}>{t.vietnam}</button>
              <button aria-pressed={region === 'us'} onClick={() => setRegion('us')}>{t.global}</button>
            </div>
          </div>
          <p className="muted small">{t.trendingSongNote}</p>
          {trend.data ? (
            <ul className="song-shelf">
              {trendTracks.map((tr) => (
                <li key={tr.key}>
                  <button className={now?.key === tr.key ? 'on' : ''} onClick={() => play(tr, trendTracks)}>
                    <img src={tr.image} alt="" loading="lazy" />
                    <b>{tr.title}</b><span>{tr.artist}</span>
                  </button>
                </li>
              ))}
            </ul>
          ) : trend.error ? <p className="muted">{t.trendingDown}</p> : <Status waking={trend.waking} error={false} retry={trend.retry} />}
        </section>

        {!recs.data ? <Status waking={recs.waking} error={recs.error} retry={recs.retry} /> : (
          <table className="tracks">
            <thead><tr><th className="num">#</th><th>{t.colTitle}</th><th>{t.colWhy}</th><th className="num">{t.colMatch}</th></tr></thead>
            <tbody>
              {recTracks.map((tr, i) => (
                <tr key={tr.key} className={now?.key === tr.key ? 'on' : ''} onClick={() => play(tr, recTracks)}>
                  <td className="num">{now?.key === tr.key && playing ? '♪' : i + 1}</td>
                  <td><span className="track"><SongArt item={tr.item!} /><span><b>{tr.title}</b><small>{tr.artist}</small></span></span></td>
                  <td className="soft">{why(tr.item!)}</td>
                  <td className="num soft">{matchPct(i + 1)}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </main>

      <footer className="player" aria-label={t.play}>
        <div className="np">
          {now ? <>
            <span className="art" style={{ width: 52, height: 52, background: tileColor(now.key) }}>{now.image && <img src={now.image} alt="" />}</span>
            <span><b>{now.title}</b><small>{missing ? t.noPreview : now.artist}</small></span>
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
        <div className="np-right">
          {me && now?.item && (
            <button className="btn outline small" aria-pressed={likedNow}
              onClick={() => update({ likedSongs: toggle(me.likedSongs, now.item!.id) })}>{likedNow ? `✓ ${t.likedSong}` : t.likeSong}</button>
          )}
        </div>
        <audio ref={audio} onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onEnded={() => step(1)}
          onTimeUpdate={(e) => { const a = e.currentTarget; setProgress(a.duration ? a.currentTime / a.duration : 0) }} />
      </footer>
    </div>
  )
}
