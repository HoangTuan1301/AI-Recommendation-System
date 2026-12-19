/**
 * Pictures and audio previews, looked up from the browser and cached in localStorage.
 *  - Movie posters: Wikipedia page image of "<title> <year> film".
 *  - Songs: iTunes Search API (album art + 30-second preview).
 * Both APIs are free, need no key and allow cross-origin requests.
 */
import { useEffect, useState } from 'react'
import type { Item } from './api'

export interface Media { image?: string; preview?: string }

const PREFIX = 'media:v3:'
const memory = new Map<string, Promise<Media>>()

function readStore(key: string): Media | null {
  try {
    const raw = localStorage.getItem(PREFIX + key)
    return raw ? (JSON.parse(raw) as Media) : null
  } catch {
    return null
  }
}

function writeStore(key: string, m: Media) {
  try { localStorage.setItem(PREFIX + key, JSON.stringify(m)) } catch { /* storage full or blocked */ }
}

// Small queue: at most 4 lookups at a time, to be polite to both APIs.
let running = 0
const waiting: (() => void)[] = []
async function limited<T>(fn: () => Promise<T>): Promise<T> {
  if (running >= 4) await new Promise<void>((r) => waiting.push(r))
  running++
  try { return await fn() } finally { running--; waiting.shift()?.() }
}

export function normalize(s: string): string {
  return s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/\(.*?\)|\[.*?\]/g, '').replace(/[^a-z0-9]+/g, ' ').trim()
}

interface WikiPage { title: string; index: number; thumbnail?: { source: string } }

async function moviePoster(item: Item): Promise<Media> {
  const url = 'https://en.wikipedia.org/w/api.php?action=query&format=json&origin=*' +
    '&generator=search&gsrlimit=3&prop=pageimages&piprop=thumbnail&pilicense=any&pithumbsize=500' +
    `&gsrsearch=${encodeURIComponent(`${item.title} ${item.year ?? ''} film`)}`
  const data = await (await fetch(url)).json()
  const pages = Object.values((data?.query?.pages ?? {}) as Record<string, WikiPage>).sort((a, b) => a.index - b.index)
  // Accept the article only if its title starts with the movie title, or the top hit is
  // explicitly a film from that year, e.g. "Seven (1995 film)". A wrong poster is worse than none.
  const want = normalize(item.title)
  const page = pages.find((p) => p.thumbnail && normalize(p.title).startsWith(want))
    ?? pages.find((p, i) => i === 0 && p.thumbnail && (p.title.endsWith(`(${item.year} film)`) || p.title.endsWith('(film)')))
  return { image: page?.thumbnail?.source }
}

interface ITunesTrack { artistName: string; trackName: string; previewUrl?: string; artworkUrl100?: string }

async function songMedia(item: Item): Promise<Media> {
  const title = item.title.replace(/\(.*?\)/g, '').trim()
  const url = `https://itunes.apple.com/search?entity=song&limit=5&term=${encodeURIComponent(`${item.artist} ${title}`)}`
  const data = await (await fetch(url)).json() as { results: ITunesTrack[] }
  const artist = normalize(item.artist ?? '')
  const name = normalize(title)
  // Accept only the same artist AND the same song name, so we never play the wrong song.
  if (!artist || !name) return {}
  const hit = data.results.find((r) => {
    const a = normalize(r.artistName)
    const n = normalize(r.trackName)
    return (a.includes(artist) || artist.includes(a)) && (n.includes(name) || name.includes(n))
  })
  if (!hit) return {}
  return { image: hit.artworkUrl100?.replace('100x100bb', '300x300bb'), preview: hit.previewUrl }
}

export function lookupMedia(kind: 'movies' | 'music', item: Item): Promise<Media> {
  const key = `${kind}:${item.id}`
  const stored = readStore(key)
  if (stored) return Promise.resolve(stored)
  if (!memory.has(key)) {
    const p = limited(() => (kind === 'movies' ? moviePoster(item) : songMedia(item)))
      .then((m) => { writeStore(key, m); return m })
      .catch(() => ({}) as Media) // network error: try again next time
    memory.set(key, p)
  }
  return memory.get(key)!
}

export function useMedia(kind: 'movies' | 'music', item: Item | null): Media | null {
  const [media, setMedia] = useState<Media | null>(() => (item ? readStore(`${kind}:${item.id}`) : null))
  useEffect(() => {
    if (!item) { setMedia(null); return }
    let alive = true
    setMedia(readStore(`${kind}:${item.id}`))
    lookupMedia(kind, item).then((m) => { if (alive) setMedia(m) })
    return () => { alive = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind, item?.id])
  return media
}
