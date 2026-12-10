import { useState } from 'react'
import { Link, NavLink, Outlet } from 'react-router-dom'
import { routes } from '../app/routes/routePaths'
import { ButtonLink } from '../shared/ui/primitives'
import { ThemeToggle } from '../shared/ui/ThemeToggle'
import { AccountControls } from '../shared/ui/AccountControls'
import { Icon } from '../shared/ui/Icon'
import { useAuth, useTheme } from '../app/auth/useAuth'
import './layouts.css'

const COPYRIGHT_YEAR = new Date().getFullYear()

export function Brand({ inverse = false, to }: { inverse?: boolean; to?: string }) {
  const theme = useTheme()
  const logoSrc = theme === 'dark'
    ? '/logo-dark.png'
    : inverse ? '/logo-inverse.png' : '/logo.png'

  return (
    <Link to={to ?? routes.home} className={`brand ${inverse ? 'brand--inverse' : ''}`} aria-label="HiddenStage home">
      <img
        src={logoSrc}
        alt="HiddenStage"
        className="brand__logo"
      />
    </Link>
  )
}

export function PublicLayout() {
  const [menuOpen, setMenuOpen] = useState(false)
  const auth = useAuth()
  const isLoading = auth.status === 'loading'
  const isAuthenticated = auth.status === 'authenticated'
  const workspacePath = isAuthenticated
    ? auth.user.isStaff
      ? routes.admin.home
      : auth.user.accountType === 'PROVIDER'
      ? routes.provider.home
      : routes.customer.home
    : routes.customer.home

  return <div className="public-site">
    <a className="skip-link" href="#main-content">Skip to content</a>
    <div className="topbar">
      <div className="wrap topbar__inner">
        <span className="topbar__note">Bengaluru corporate event procurement pilot</span>
        <div className="topbar__links">
          <Link to={routes.help}>Help</Link>
          <Link to={routes.contact}>Contact</Link>
        </div>
      </div>
    </div>
    <header className="site-header">
      <div className="site-header__inner wrap">
        <Brand />
        <button className="mobile-menu-button" type="button" aria-expanded={menuOpen} aria-controls="public-nav" onClick={() => setMenuOpen((open) => !open)}>
          <span className="sr-only">{menuOpen ? 'Close menu' : 'Open menu'}</span>
          <Icon name={menuOpen ? 'close' : 'menu'} />
        </button>
        <nav id="public-nav" className={`site-nav ${menuOpen ? 'site-nav--open' : ''}`} aria-label="Main navigation">
          <NavLink to={`${routes.home}#experiences`} onClick={() => setMenuOpen(false)}>Corporate experiences</NavLink>
          <NavLink to={routes.services} onClick={() => setMenuOpen(false)}>Services</NavLink>
          <NavLink to={routes.howItWorks} onClick={() => setMenuOpen(false)}>How it works</NavLink>
          <NavLink to={`${routes.howItWorks}#companies`} onClick={() => setMenuOpen(false)}>For companies</NavLink>
          <NavLink to={routes.forProfessionals} onClick={() => setMenuOpen(false)}>For partners</NavLink>
          <div className="site-nav__actions">
            {isLoading ? null : isAuthenticated ? (
              <AccountControls variant="public" />
            ) : (
              <>
                <ThemeToggle />
                <Link className="site-nav__login" to={routes.auth.login}>Sign in</Link>
                <ButtonLink to={routes.forProfessionals} variant="secondary" size="sm">Become a partner</ButtonLink>
                <ButtonLink to={routes.customer.newRequest} size="sm">Plan an event</ButtonLink>
              </>
            )}
          </div>
        </nav>
      </div>
    </header>
    <main id="main-content"><Outlet /></main>
    <footer className="site-footer">
      <div className="wrap site-footer__main">
        <div className="site-footer__brand">
          <Brand inverse />
          <p>HiddenStage helps corporate teams discover event partners, compare proposals and make better event decisions.</p>
          <span className="badge">Corporate pilot preview</span>
        </div>
        <div className="site-footer__links">
          <div>
            <span className="eyebrow">Discover</span>
            <Link to={routes.experiences}>Corporate experiences</Link>
            <Link to={routes.services}>All services</Link>
            <Link to={routes.providers}>Event professionals</Link>
            <Link to={routes.howItWorks}>How it works</Link>
          </div>
          <div>
            <span className="eyebrow">Organisers</span>
            <Link to={routes.customer.newRequest}>Request quotes</Link>
            {!isLoading && (
              isAuthenticated ? (
                <Link to={workspacePath}>My workspace</Link>
              ) : (
                <Link to={routes.auth.login}>Log in</Link>
              )
            )}
            <Link to={routes.help}>Help &amp; support</Link>
          </div>
          <div>
            <span className="eyebrow">Professionals</span>
            <Link to={routes.forProfessionals}>Supply a service</Link>
            {!isLoading && (
              isAuthenticated && auth.user.accountType === 'PROVIDER' ? (
                <Link to={routes.provider.home}>Provider workspace</Link>
              ) : (
                <Link to={routes.auth.register}>Create an account</Link>
              )
            )}
            <Link to={routes.contact}>Contact us</Link>
          </div>
          <div>
            <span className="eyebrow">HiddenStage</span>
            <Link to={routes.about}>About</Link>
            <Link to={routes.privacy}>Privacy (draft)</Link>
            <Link to={routes.terms}>Terms (draft)</Link>
          </div>
        </div>
      </div>
      <div className="wrap site-footer__bottom">
        <span>© {COPYRIGHT_YEAR} HiddenStage. Corporate pilot preview.</span>
        <span>Sample content is illustrative and not a live marketplace claim.</span>
      </div>
    </footer>
  </div>
}
