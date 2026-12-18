import type { Item } from '../api'
import type { Dict } from '../i18n'
import { useMedia } from '../media'
import { tagLabel } from './Sidebar'

function initials(title: string) {
  return title.split(/\s+/).filter((w) => /^[A-Za-z0-9]/.test(w)).slice(0, 2).map((w) => w[0]).join('').toUpperCase()
}

export function MovieCard({ t, item, note }: { t: Dict; item: Item; note?: string }) {
  const media = useMedia('movies', item)
  return (
    <li className="movie">
      <div className="poster">
        {media?.image
          ? <img src={media.image} alt="" loading="lazy" />
          : <span className="ph" aria-hidden="true">{initials(item.title)}</span>}
        {item.rank && <span className="rank">{item.rank}</span>}
      </div>
      <div className="mtitle">{item.title}</div>
      <div className="msub">
        {item.year && <span>{item.year}</span>}
        <span>{item.tags.slice(0, 2).map((g) => tagLabel(t, g)).join(', ')}</span>
      </div>
      {note && <div className="note">{note}</div>}
    </li>
  )
}

interface TrackProps {
  t: Dict
  item: Item
  note?: string
  playing: boolean
  onPlay: (item: Item, preview: string, image?: string) => void
}

export function TrackRow({ t, item, note, playing, onPlay }: TrackProps) {
  const media = useMedia('music', item)
  const preview = media?.preview
  return (
    <li className={`track${playing ? ' playing' : ''}`}>
      {item.rank && <span className="trank">{item.rank}</span>}
      <div className="art">
        {media?.image ? <img src={media.image} alt="" loading="lazy" /> : <span className="ph" aria-hidden="true">{initials(item.artist ?? item.title)}</span>}
      </div>
      <div className="tinfo">
        <div className="ttitle">{item.title}</div>
        <div className="tartist">{item.artist}</div>
      </div>
      {note && <div className="note">{note}</div>}
      <button
        className="playbtn"
        disabled={!preview}
        onClick={() => preview && onPlay(item, preview, media?.image)}
        aria-label={preview ? (playing ? t.pause : t.play) : t.noPreview}
        title={preview ? (playing ? t.pause : t.play) : t.noPreview}
      >
        {playing
          ? <svg viewBox="0 0 24 24"><rect x="6" y="5" width="4" height="14" /><rect x="14" y="5" width="4" height="14" /></svg>
          : <svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z" /></svg>}
      </button>
    </li>
  )
}

interface PlayerProps {
  t: Dict
  item: Item | null
  image?: string
  playing: boolean
  onToggle: () => void
}

export function Player({ t, item, image, playing, onToggle }: PlayerProps) {
  if (!item) return null
  return (
    <div className="player" role="region" aria-label={t.previewFrom}>
      <div className="art">{image && <img src={image} alt="" />}</div>
      <div className="tinfo">
        <div className="ttitle">{item.title}</div>
        <div className="tartist">{item.artist}</div>
      </div>
      <span className="src">{t.previewFrom}</span>
      <button className="playbtn" onClick={onToggle} aria-label={playing ? t.pause : t.play}>
        {playing
          ? <svg viewBox="0 0 24 24"><rect x="6" y="5" width="4" height="14" /><rect x="14" y="5" width="4" height="14" /></svg>
          : <svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z" /></svg>}
      </button>
    </div>
  )
}
