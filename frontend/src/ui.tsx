import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import type { Item } from './api'
import { DICTS, type Dict, type Lang } from './i18n'
import { useMedia } from './media'

export interface Ctx { lang: Lang; t: Dict; setLang: (l: Lang) => void; go: (route: string) => void }
export const AppCtx = createContext<Ctx>({ lang: 'vi', t: DICTS.vi, setLang: () => {}, go: () => {} })
export const useApp = () => useContext(AppCtx)

/** Wordmark set on a gentle arc. */
export function Logo({ music = false, onClick }: { music?: boolean; onClick?: () => void }) {
  const id = music ? 'arc-m' : 'arc-f'
  return (
    <button className="logo" onClick={onClick} aria-label="ForYou">
      <svg viewBox="0 0 200 60" aria-hidden="true">
        <path id={id} d="M6,30 Q100,58 194,30" fill="none" />
        <text fontWeight="900" fontSize="52" letterSpacing="-2" fill={music ? 'var(--aqua)' : 'var(--red)'}>
          <textPath href={`#${id}`} startOffset="50%" textAnchor="middle">ForYou</textPath>
        </text>
      </svg>
    </button>
  )
}

function Flag({ lang }: { lang: Lang }) {
  return lang === 'vi' ? (
    <svg viewBox="0 0 30 30" className="flag" aria-hidden="true">
      <circle cx="15" cy="15" r="15" fill="#DA251D" />
      <polygon fill="#FFDD00" points="15,6.5 17.1,12.6 23.4,12.6 18.3,16.4 20.2,22.6 15,18.8 9.8,22.6 11.7,16.4 6.6,12.6 12.9,12.6" />
    </svg>
  ) : (
    <svg viewBox="0 0 30 30" className="flag" aria-hidden="true">
      <defs><clipPath id="flag-uk"><circle cx="15" cy="15" r="15" /></clipPath></defs>
      <g clipPath="url(#flag-uk)">
        <rect width="30" height="30" fill="#012169" />
        <path d="M0,0 L30,30 M30,0 L0,30" stroke="#fff" strokeWidth="6" />
        <path d="M0,0 L30,30 M30,0 L0,30" stroke="#C8102E" strokeWidth="2.4" />
        <path d="M15,0 V30 M0,15 H30" stroke="#fff" strokeWidth="9" />
        <path d="M15,0 V30 M0,15 H30" stroke="#C8102E" strokeWidth="5" />
      </g>
    </svg>
  )
}

/** Round flag button that opens a small language list. */
export function LangToggle() {
  const { lang, setLang, t } = useApp()
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const close = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false) }
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('click', close)
    document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('click', close); document.removeEventListener('keydown', esc) }
  }, [open])
  const names: Record<Lang, string> = { vi: 'Tiếng Việt', en: 'English' }
  return (
    <div className="langmenu" ref={ref}>
      <button className="lang-btn" aria-haspopup="listbox" aria-expanded={open} aria-label={`${t.language}: ${names[lang]}`}
        onClick={() => setOpen(!open)}>
        <Flag lang={lang} />
        <svg viewBox="0 0 12 12" className={`chev ${open ? 'up' : ''}`} aria-hidden="true"><path d="M2 4.5 6 8l4-3.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
      </button>
      {open && (
        <ul className="lang-list" role="listbox" aria-label={t.language}>
          {(['vi', 'en'] as const).map((l) => (
            <li key={l}>
              <button role="option" aria-selected={lang === l} onClick={() => { setLang(l); setOpen(false) }}>
                <Flag lang={l} /><span>{names[l]}</span>
                {lang === l && <svg viewBox="0 0 16 16" className="tick" aria-hidden="true"><path d="M3 8.5 6.5 12 13 4.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

const TILE_COLORS = ['#8C3B2E', '#3D5A80', '#B5523B', '#1F6F5C', '#6B2D5C', '#4B3F72', '#2E3440', '#6B5B2D']
export const tileColor = (id: number | string) => TILE_COLORS[Math.abs(String(id).split('').reduce((a, c) => a * 31 + c.charCodeAt(0), 7)) % TILE_COLORS.length]

/** Poster from Wikipedia; a coloured tile with the title while it loads or when none is found. */
export function Poster({ item, className = '', wide = false }: { item: Item; className?: string; wide?: boolean }) {
  const media = useMedia('movies', item)
  const src = media?.image
  return (
    <div className={`poster ${wide ? 'wide' : ''} ${className}`} style={{ background: tileColor(item.id) }}>
      {src ? <img src={src} alt="" loading="lazy" /> : <span className="poster-title">{item.title}</span>}
    </div>
  )
}

export function SongArt({ item, size = 40 }: { item: Item; size?: number }) {
  const media = useMedia('music', item)
  return (
    <span className="art" style={{ width: size, height: size, background: tileColor(item.id) }}>
      {media?.image && <img src={media.image} alt="" loading="lazy" />}
    </span>
  )
}

/**
 * Loads data; while the free server wakes up (errors for up to ~2 minutes) it keeps retrying.
 */
export function useLoad<T>(fn: (() => Promise<T>) | null, deps: unknown[], maxTries = 24) {
  const [state, set] = useState<{ data: T | null; waking: boolean; error: boolean }>({ data: null, waking: false, error: false })
  const [tick, setTick] = useState(0)
  useEffect(() => {
    if (!fn) return
    let alive = true
    let tries = 0
    let timer: ReturnType<typeof setTimeout> | undefined
    set((s) => ({ ...s, error: false }))
    const run = () => fn().then((data) => { if (alive) set({ data, waking: false, error: false }) })
      .catch(() => {
        if (!alive) return
        tries += 1
        if (tries < maxTries) { set((s) => ({ ...s, waking: true })); timer = setTimeout(run, 5000) }
        else set((s) => ({ ...s, waking: false, error: true }))
      })
    run()
    return () => { alive = false; clearTimeout(timer) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick])
  return { ...state, retry: () => setTick((n) => n + 1) }
}

export function Status({ waking, error, retry, children }: { waking: boolean; error: boolean; retry: () => void; children?: ReactNode }) {
  const { t } = useApp()
  if (error) return <p className="status">{t.error} <button className="link" onClick={retry}>{t.retry}</button></p>
  if (waking) return <p className="status">{t.waking}</p>
  return <p className="status">{children ?? t.loading}</p>
}

/** "97% match" from the rank in a list of 10 (a readable stand-in for the model's score). */
export const matchPct = (rank: number) => Math.max(60, 98 - (rank - 1) * 3)
