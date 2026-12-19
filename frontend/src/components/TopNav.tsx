import { useEffect, useRef, useState, type ReactNode } from 'react'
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

/** Open/close state for a popover that closes on outside click and Escape. */
function usePopover() {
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
  return { open, setOpen, ref }
}

const Icon = {
  movies: <svg viewBox="0 0 20 20" aria-hidden="true"><rect x="2.5" y="4" width="15" height="12" rx="2.5" fill="none" stroke="currentColor" strokeWidth="1.7" /><path d="M8.3 7.6v4.8l4-2.4z" fill="currentColor" /></svg>,
  music: <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M7.5 14.5V5.2l8-1.7v9.2" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" /><circle cx="5.5" cy="14.5" r="2.1" fill="none" stroke="currentColor" strokeWidth="1.7" /><circle cx="13.5" cy="12.7" r="2.1" fill="none" stroke="currentColor" strokeWidth="1.7" /></svg>,
  liked: <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 16.5s-6.2-3.7-6.2-8.2A3.4 3.4 0 0 1 10 6.1a3.4 3.4 0 0 1 6.2 2.2c0 4.5-6.2 8.2-6.2 8.2z" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" /></svg>,
  compare: <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 15V9M8 15V5M12 15v-4M16 15V7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>,
  chev: <svg viewBox="0 0 12 12" className="chev" aria-hidden="true"><path d="M2 4.5 6 8l4-3.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>,
  spark: <svg viewBox="0 0 20 20"><path d="M10 2.5l1.7 4.9 4.8 1.6-4.8 1.7L10 15.6l-1.7-4.9-4.8-1.7 4.8-1.6z" fill="currentColor" /><path d="M15.5 13.5l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7z" fill="currentColor" /></svg>,
  users: <svg viewBox="0 0 20 20"><circle cx="7.5" cy="7" r="2.8" fill="none" stroke="currentColor" strokeWidth="1.6" /><path d="M2.5 16c.6-2.8 2.6-4.3 5-4.3s4.4 1.5 5 4.3" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /><circle cx="14" cy="7.8" r="2.2" fill="none" stroke="currentColor" strokeWidth="1.5" /><path d="M13.6 11.8c1.9.1 3.4 1.4 3.9 3.6" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /></svg>,
  tick: <svg viewBox="0 0 16 16" className="tick" aria-hidden="true"><path d="M3 8.5 6.5 12 13 4.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>,
}

function ViewerMenu({ vc }: { vc: ViewerControls }) {
  const { t } = useApp()
  const me = useAccount()
  const pop = usePopover()
  const current = vc.samples.find((s) => s.id === vc.sampleId)
  const describe = (s: SampleUser) => s.taste.slice(0, 2).map((g) => tagName(t, g)).join(', ')
  const isMe = vc.mode === 'me' && !!me
  const label = isMe ? t.myTaste : `${t.sampleUser} #${current?.id ?? ''}`

  return (
    <div className="viewer" ref={pop.ref}>
      <button className="viewer-btn" aria-haspopup="menu" aria-expanded={pop.open} onClick={() => pop.setOpen(!pop.open)}
        title={`${t.viewingFor}: ${label}`} aria-label={`${t.viewingFor}: ${label}`}>
        <span className={`viewer-ico ${isMe ? 'me' : ''}`} aria-hidden="true">{isMe ? Icon.spark : Icon.users}</span>
        <span className="viewer-text"><small>{t.viewingFor}</small><b>{label}</b></span>
        {Icon.chev}
      </button>
      {pop.open && (
        <div className="menu viewer-menu" role="menu">
          {me && <>
            <p className="menu-label">{t.yourAccount}</p>
            <button role="menuitemradio" aria-checked={isMe} onClick={() => { vc.setMode('me'); pop.setOpen(false) }}>
              <span className="viewer-ico me" aria-hidden="true">{Icon.spark}</span>
              <span className="grow"><b>{t.myTaste}</b><small>{t.myTasteSub(me.movies.length, me.artists.length)}</small></span>
              {isMe && Icon.tick}
            </button>
            <div className="menu-sep" />
          </>}
          <p className="menu-label">{t.samplesTitle}</p>
          <div className="viewer-list">
            {vc.samples.map((s) => {
              const on = !isMe && s.id === vc.sampleId
              return (
                <button key={s.id} role="menuitemradio" aria-checked={on}
                  onClick={() => { vc.setSampleId(s.id); vc.setMode('sample'); pop.setOpen(false) }}>
                  <span className="viewer-ico" aria-hidden="true">{Icon.users}</span>
                  <span className="grow"><b>{t.sampleUser} #{s.id}</b><small>{describe(s)}</small></span>
                  {on && Icon.tick}
                </button>
              )
            })}
          </div>
          <p className="menu-foot">{t.samplesHint}</p>
        </div>
      )}
    </div>
  )
}

function AccountMenu() {
  const { t, go } = useApp()
  const me = useAccount()!
  const pop = usePopover()
  const initial = (me.name.trim()[0] ?? '?').toUpperCase()
  return (
    <div className="menu-wrap" ref={pop.ref}>
      <button className={`avatar ${pop.open ? 'open' : ''}`} aria-haspopup="menu" aria-expanded={pop.open}
        onClick={() => pop.setOpen(!pop.open)} aria-label={`${t.account}: ${me.name}`}>
        <span>{initial}</span>{Icon.chev}
      </button>
      {pop.open && (
        <div className="menu" role="menu">
          <div className="menu-head">
            <span className="avatar-lg">{initial}</span>
            <span className="menu-who"><b>{me.name}</b><small>{me.email}</small></span>
          </div>
          <div className="menu-sep" />
          <button role="menuitem" onClick={() => go('#/pick-movies?edit=1')}>{Icon.movies}{t.editTaste}: {t.movies}</button>
          <button role="menuitem" onClick={() => go('#/pick-artists?edit=1')}>{Icon.music}{t.editTaste}: {t.music}</button>
          <button role="menuitem" onClick={() => go('#/mylist')}>{Icon.liked}{t.myList}</button>
          <div className="menu-sep" />
          <button role="menuitem" className="danger" onClick={() => { signOut(); go('#/') }}>
            <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M8 4H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3M12 6.5 15.5 10 12 13.5M15.5 10H8" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
            {t.signOut}
          </button>
        </div>
      )}
    </div>
  )
}

export function TopNav({ active, vc, music = false, center }: { active: string; vc: ViewerControls; music?: boolean; center?: ReactNode }) {
  const { t, go } = useApp()
  const me = useAccount()
  const [solid, setSolid] = useState(false)
  useEffect(() => {
    const onScroll = () => setSolid(window.scrollY > 40)
    onScroll()
    window.addEventListener('scroll', onScroll)
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  const links: [string, string, ReactNode][] = [['#/movies', t.movies, Icon.movies], ['#/music', t.music, Icon.music]]
  if (me) links.push(['#/mylist', t.navLiked, Icon.liked])
  links.push(['#/compare', t.compare, Icon.compare])

  return (
    <header className={`topnav ${solid || music ? 'solid' : ''} ${music ? 'music-theme' : ''}`}>
      <Logo music={music} onClick={() => go(me ? '#/movies' : '#/')} />
      <nav className="navtabs" aria-label="ForYou">
        {links.map(([href, label, icon]) => (
          <a key={href} href={href} aria-current={active === href ? 'page' : undefined}>{icon}<span>{label}</span></a>
        ))}
      </nav>
      {center && <div className="nav-center">{center}</div>}
      <div className="nav-right">
        {vc.samples.length > 0 && <ViewerMenu vc={vc} />}
        <LangToggle />
        {me ? <AccountMenu /> : (
          <>
            <button className="btn ghost small" onClick={() => go('#/login')}>{t.signIn}</button>
            <button className="btn red small" onClick={() => go('#/signup')}>{t.signUp}</button>
          </>
        )}
      </div>
    </header>
  )
}
