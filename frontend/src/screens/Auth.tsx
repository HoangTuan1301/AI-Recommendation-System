import { useState, type FormEvent } from 'react'
import { paths, storedNow, type Trending, type TrendMovie } from '../api'
import { register, signIn, validEmail } from '../store'
import { LangToggle, Logo, useApp } from '../ui'

export function Auth({ mode, email: initialEmail }: { mode: 'login' | 'signup'; email: string }) {
  const { t, go } = useApp()
  const [name, setName] = useState('')
  const [email, setEmail] = useState(initialEmail)
  const [password, setPassword] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const posters = storedNow<Trending<TrendMovie>>(paths.trendMovies([]))?.items ?? []

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (mode === 'signup' && !name.trim()) return setErr(t.errName)
    if (!validEmail(email)) return setErr(t.errEmail)
    if (password.length < 6) return setErr(t.errPassword)
    setBusy(true)
    if (mode === 'signup') {
      if (await register(name, email, password)) go('#/pick-movies')
      else setErr(t.errExists)
    } else {
      if (await signIn(email, password)) go('#/movies')
      else setErr(t.errLogin)
    }
    setBusy(false)
  }

  return (
    <div className="auth">
      <div className="wall dim" aria-hidden="true">
        {Array.from({ length: posters.length ? 48 : 0 }, (_, i) => <img key={i} src={posters[i % posters.length].poster} alt="" />)}
      </div>
      <div className="wall-shade" />
      <header className="land-top"><Logo onClick={() => go('#/')} /><LangToggle /></header>
      <form className="auth-card" onSubmit={submit} noValidate>
        <h1>{mode === 'login' ? t.signIn : t.createAccount}</h1>
        {mode === 'signup' && (
          <label>{t.name}<input value={name} onChange={(e) => setName(e.target.value)} autoComplete="nickname" /></label>
        )}
        <label>{t.email}<input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" /></label>
        <label>{t.password}
          <input type="password" value={password} placeholder={t.passwordHint} onChange={(e) => setPassword(e.target.value)}
            autoComplete={mode === 'login' ? 'current-password' : 'new-password'} />
        </label>
        {err && <p className="form-err" role="alert">{err}</p>}
        <button className="btn red block" disabled={busy}>{mode === 'login' ? t.signIn : t.createAccount}</button>
        <div className="divider"><span>{t.or}</span></div>
        <button type="button" className="btn grey block" onClick={() => go('#/movies?sample=1')}>{t.sampleBtn}</button>
        <p className="muted">
          {mode === 'login' ? t.newHere : t.haveAccount}{' '}
          <button type="button" className="link strong" onClick={() => go(mode === 'login' ? `#/signup?email=${encodeURIComponent(email)}` : `#/login?email=${encodeURIComponent(email)}`)}>
            {mode === 'login' ? t.signUpNow : t.signIn}
          </button>
        </p>
        <p className="muted small">{t.localNote}</p>
      </form>
    </div>
  )
}
