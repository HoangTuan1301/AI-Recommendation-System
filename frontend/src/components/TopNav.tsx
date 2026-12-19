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
    document.addEventListener('click', close)
    return () => document.removeEventListener('click', close)
  }, [menu])

  const links: [string, string][] = [['#/movies', t.movies], ['#/music', t.music]]
  if (me) links.push(['#/mylist', t.myList])
  links.push(['#/compare', t.compare])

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
            <button className="avatar" aria-haspopup="menu" aria-expanded={menu} onClick={() => setMenu(!menu)}
              aria-label={me.name}>{me.name.slice(0, 1).toUpperCase()}</button>
            {menu && (
              <div className="menu" role="menu">
                <p className="muted small">{me.name}<br />{me.email}</p>
                <button role="menuitem" onClick={() => go('#/pick-movies?edit=1')}>{t.editTaste}: {t.movies}</button>
                <button role="menuitem" onClick={() => go('#/pick-artists?edit=1')}>{t.editTaste}: {t.music}</button>
                <button role="menuitem" onClick={() => { signOut(); go('#/') }}>{t.signOut}</button>
              </div>
            )}
          </div>
        ) : (
          <button className="btn red small" onClick={() => go('#/login')}>{t.signIn}</button>
        )}
      </div>
    </header>
  )
}
