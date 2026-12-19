import { useEffect, useRef, useState } from 'react'
import type { SampleUser } from '../api'
import { tagName } from '../i18n'
import { signOut, useAccount } from '../store'
import { LangToggle, Logo, useApp } from '../ui'

export interface ViewerControls {
  mode: 'me' | 'sample'
  setMode: (m: 'me' | 'sample') => void
  samples: SampleUser[]
  sampleId: number | null
  setSampleId: (id: number) => void
}

export function TopNav({ active, vc, music = false }: { active: string; vc: ViewerControls; music?: boolean }) {
  const { t, go } = useApp()
  const me = useAccount()
  const [menu, setMenu] = useState(false)
  const [solid, setSolid] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const onScroll = () => setSolid(window.scrollY > 40)
    onScroll()
    window.addEventListener('scroll', onScroll)
    return () => window.removeEventListener('scroll', onScroll)
  }, [])
  useEffect(() => {
    if (!menu) return
    const close = (e: MouseEvent) => { if (!menuRef.current?.contains(e.target as Node)) setMenu(false) }
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setMenu(false)
    document.addEventListener('click', close)
    document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('click', close); document.removeEventListener('keydown', esc) }
  }, [menu])

  const links: [string, string][] = [['#/movies', t.movies], ['#/music', t.music]]
  if (me) links.push(['#/mylist', t.myList])
  links.push(['#/compare', t.compare])

  const initial = me ? (me.name.trim()[0] ?? '?').toUpperCase() : ''
  const describe = (s: SampleUser) => s.taste.slice(0, 2).map((g) => tagName(t, g)).join(', ')

  return (
    <header className={`topnav ${solid ? 'solid' : ''} ${music ? 'music-theme' : ''}`}>
      <Logo music={music} onClick={() => go(me ? '#/movies' : '#/')} />
      <nav aria-label="ForYou">
        {links.map(([href, label]) => (
          <a key={href} href={href} aria-current={active === href ? 'page' : undefined}>{label}</a>
        ))}
      </nav>
      <div className="nav-right">
        {me && (
          <div className="seg" role="group">
            <button aria-pressed={vc.mode === 'me'} onClick={() => vc.setMode('me')}>{t.myTaste}</button>
            <button aria-pressed={vc.mode === 'sample'} onClick={() => vc.setMode('sample')}>{t.sampleUser}</button>
          </div>
        )}
        {vc.mode === 'sample' && vc.samples.length > 0 && (
          <select className="sample-select" aria-label={t.sampleUser} value={vc.sampleId ?? ''}
            onChange={(e) => vc.setSampleId(Number(e.target.value))}>
            {vc.samples.map((s) => <option key={s.id} value={s.id}>#{s.id} · {describe(s)}</option>)}
          </select>
        )}
        <LangToggle />
        {me ? (
          <div className="menu-wrap" ref={menuRef}>
            <button className={`avatar ${menu ? 'open' : ''}`} aria-haspopup="menu" aria-expanded={menu} onClick={() => setMenu(!menu)}
              aria-label={`${t.account}: ${me.name}`}>
              <span>{initial}</span>
              <svg viewBox="0 0 12 12" className={`chev ${menu ? 'up' : ''}`} aria-hidden="true"><path d="M2 4.5 6 8l4-3.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
            </button>
            {menu && (
              <div className="menu" role="menu">
                <div className="menu-head">
                  <span className="avatar-lg">{initial}</span>
                  <span className="menu-who"><b>{me.name}</b><small>{me.email}</small></span>
                </div>
                <div className="menu-sep" />
                <button role="menuitem" onClick={() => go('#/pick-movies?edit=1')}>
                  <svg viewBox="0 0 20 20" aria-hidden="true"><rect x="3" y="4" width="14" height="12" rx="2" fill="none" stroke="currentColor" strokeWidth="1.6" /><path d="M8 8v4l3.5-2z" fill="currentColor" /></svg>
                  {t.editTaste}: {t.movies}
                </button>
                <button role="menuitem" onClick={() => go('#/pick-artists?edit=1')}>
                  <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M8 14.5V5l8-1.5v9" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" /><circle cx="6" cy="14.5" r="2" fill="none" stroke="currentColor" strokeWidth="1.6" /><circle cx="14" cy="12.5" r="2" fill="none" stroke="currentColor" strokeWidth="1.6" /></svg>
                  {t.editTaste}: {t.music}
                </button>
                <button role="menuitem" onClick={() => go('#/mylist')}>
                  <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 16.5s-6-3.6-6-8A3.3 3.3 0 0 1 10 6a3.3 3.3 0 0 1 6 2.5c0 4.4-6 8-6 8z" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" /></svg>
                  {t.myList}
                </button>
                <div className="menu-sep" />
                <button role="menuitem" className="danger" onClick={() => { signOut(); go('#/') }}>
                  <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M8 4H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3M12 6.5 15.5 10 12 13.5M15.5 10H8" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
                  {t.signOut}
                </button>
              </div>
            )}
          </div>
        ) : (
          <>
            <button className="btn ghost small" onClick={() => go('#/login')}>{t.signIn}</button>
            <button className="btn red small" onClick={() => go('#/signup')}>{t.signUp}</button>
          </>
        )}
      </div>
    </header>
  )
}
