import { useCallback, useEffect, useMemo, useState } from 'react'
import { api } from './api'
import { TopNav } from './components/TopNav'
import { DICTS, type Domain, type Lang } from './i18n'
import { saveModel, savedModel, type Viewer } from './profile'
import { Auth } from './screens/Auth'
import { Compare, MyList } from './screens/Compare'
import { Landing } from './screens/Landing'
import { Movies } from './screens/Movies'
import { Music, MusicSearch } from './screens/Music'
import { PickArtists, PickMovies } from './screens/Pick'
import { useAccount } from './store'
import { AppCtx, Status, useLoad } from './ui'

function Redirect({ to }: { to: string }) {
  useEffect(() => { window.location.replace(to) }, [to])
  return null
}

function parseHash() {
  const raw = window.location.hash.replace(/^#/, '') || '/'
  const [path, query = ''] = raw.split('?')
  return { path, params: new URLSearchParams(query) }
}

export default function App() {
  const [lang, setLangState] = useState<Lang>(() => { try { return localStorage.getItem('lang') === 'en' ? 'en' : 'vi' } catch { return 'vi' } })
  const [route, setRoute] = useState(parseHash)
  const me = useAccount()
  const [mode, setMode] = useState<'me' | 'sample'>(me ? 'me' : 'sample')
  const [sampleIds, setSampleIds] = useState<Record<Domain, number | null>>({ movies: null, music: null })
  const [models, setModels] = useState<Record<Domain, string>>({ movies: savedModel('movies'), music: savedModel('music') })
  const [cmpDomain, setCmpDomain] = useState<Domain>('movies')
  const [musicQuery, setMusicQuery] = useState('')
  const t = DICTS[lang]

  const setLang = (l: Lang) => { setLangState(l); try { localStorage.setItem('lang', l) } catch { /* ignore */ } }
  const go = useCallback((r: string) => { window.location.hash = r }, [])
  useEffect(() => {
    const on = () => { setRoute(parseHash()); window.scrollTo(0, 0) }
    window.addEventListener('hashchange', on)
    return () => window.removeEventListener('hashchange', on)
  }, [])
  useEffect(() => { document.documentElement.lang = lang; document.title = 'ForYou' }, [lang])
  useEffect(() => { if (!me) setMode('sample'); else setMode('me') }, [me?.email])  // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { api.health().catch(() => {}) }, [])  // start waking the free server right away

  const { path, params } = route
  const domain: Domain = path === '/music' ? 'music' : path === '/compare' ? cmpDomain : 'movies'
  const needsViewer = ['/movies', '/music', '/compare', '/mylist'].includes(path)
  const meta = useLoad(needsViewer ? () => api.meta(domain) : null, [domain, needsViewer])
  const samples = meta.data?.sample_users ?? []
  const sampleId = sampleIds[domain] ?? samples[0]?.id ?? null

  const viewer: Viewer | null = useMemo(() => {
    if (mode === 'me' && me) return { kind: 'me', account: me }
    const s = samples.find((x) => x.id === sampleId)
    return s ? { kind: 'sample', id: s.id, taste: s.taste } : null
  }, [mode, me, samples, sampleId])

  const setModel = (d: Domain) => (m: string) => { setModels((x) => ({ ...x, [d]: m })); saveModel(d, m) }
  const vc = { mode, setMode, samples, sampleId, setSampleId: (id: number) => setSampleIds((x) => ({ ...x, [domain]: id })) }

  let page
  if (path === '/login' || path === '/signup') {
    page = <Auth key={path} mode={path === '/login' ? 'login' : 'signup'} email={params.get('email') ?? ''} />
  } else if (path === '/pick-movies' && me) {
    page = <PickMovies edit={params.get('edit') === '1'} />
  } else if (path === '/pick-artists' && me) {
    page = <PickArtists edit={params.get('edit') === '1'} />
  } else if (needsViewer) {
    const body = !viewer ? <Status waking={meta.waking} error={meta.error} retry={meta.retry} />
      : path === '/music' ? <Music viewer={viewer} model={models.music} setModel={setModel('music')} query={musicQuery} setQuery={setMusicQuery} />
      : path === '/compare' ? <Compare viewer={viewer} domain={cmpDomain} setDomain={setCmpDomain} />
      : path === '/mylist' ? <MyList viewer={viewer} />
      : <Movies viewer={viewer} model={models.movies} setModel={setModel('movies')} />
    page = (
      <div className={`app ${path === '/music' ? 'music-theme' : ''}`}>
        <TopNav active={`#${path}`} vc={vc} music={path === '/music'}
          center={path === '/music' ? <MusicSearch query={musicQuery} setQuery={setMusicQuery} /> : undefined} />
        {body}
      </div>
    )
  } else if (me && (path === '/' || path === '/pick-movies' || path === '/pick-artists')) {
    page = me.movies.length < 5 ? <PickMovies edit={false} /> : me.artists.length < 5 ? <PickArtists edit={false} />
      : <Redirect to="#/movies" />
  } else {
    page = <Landing />
  }

  return <AppCtx.Provider value={{ lang, t, setLang, go }}>{page}</AppCtx.Provider>
}
