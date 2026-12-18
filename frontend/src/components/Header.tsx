import type { Dict, Domain, Lang } from '../i18n'

function FlagVN() {
  return (
    <svg viewBox="0 0 30 30" aria-hidden="true">
      <rect width="30" height="30" fill="#DA251D" />
      <polygon fill="#FFFF00" points="15,7 17.1,13.2 23.6,13.2 18.3,17 20.3,23.2 15,19.4 9.7,23.2 11.7,17 6.4,13.2 12.9,13.2" />
    </svg>
  )
}

function FlagGB() {
  return (
    <svg viewBox="0 0 30 30" aria-hidden="true">
      <rect width="30" height="30" fill="#012169" />
      <path d="M0 0L30 30M30 0L0 30" stroke="#fff" strokeWidth="6" />
      <path d="M0 0L30 30M30 0L0 30" stroke="#C8102E" strokeWidth="2.4" />
      <path d="M15 0V30M0 15H30" stroke="#fff" strokeWidth="9" />
      <path d="M15 0V30M0 15H30" stroke="#C8102E" strokeWidth="5" />
    </svg>
  )
}

interface Props {
  t: Dict
  lang: Lang
  domain: Domain
  onDomain: (d: Domain) => void
  onLang: () => void
}

export function Header({ t, lang, domain, onDomain, onLang }: Props) {
  return (
    <header className="header">
      <div className="brand">{t.appName}</div>
      <nav className="switch" aria-label={t.appName}>
        {(['movies', 'music'] as Domain[]).map((d) => (
          <button key={d} className={d === domain ? 'on' : ''} aria-pressed={d === domain} onClick={() => onDomain(d)}>
            {t[d]}
          </button>
        ))}
      </nav>
      <button className="flag" onClick={onLang} title={t.switchLang} aria-label={t.switchLang}>
        {lang === 'vi' ? <FlagVN /> : <FlagGB />}
      </button>
    </header>
  )
}
