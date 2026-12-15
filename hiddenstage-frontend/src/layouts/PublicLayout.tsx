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
  const showCustomerLinks = !isLoading && (!isAuthenticated || auth.user.accountType === 'CUSTOMER')
  const showProviderRegistration = !isLoading && !isAuthenticated
  const showProviderWorkspace = isAuthenticated && auth.user.accountType === 'PROVIDER'
  const showBecomePartner = !isLoading && (!isAuthenticated || auth.user.accountType === 'CUSTOMER')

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
    <footer className="site-footer" aria-label="HiddenStage footer">
      <div className="wrap site-footer__main">
        <div className="site-footer__brand">
          <Brand inverse />
          <p className="site-footer__tagline">Behind every exceptional event.</p>
          <p className="site-footer__description">HiddenStage helps corporate teams discover event partners, compare proposals and simplify corporate event procurement through one structured workspace.</p>
          <p className="site-footer__location"><Icon name="mapPin" size={16} />Bengaluru, India</p>
          <span className="badge">Bengaluru-first corporate platform</span>
        </div>
        <nav className="site-footer__links" aria-label="Footer navigation">
          <div>
            <span className="eyebrow">Explore</span>
            <Link to={routes.experiences}>Corporate Experiences</Link>
            <Link to={routes.services}>Event Services</Link>
            <Link to={routes.providers}>Event Professionals</Link>
            <Link to={routes.howItWorks}>How It Works</Link>
          </div>
          <div>
            <span className="eyebrow">For Companies</span>
            {showCustomerLinks && (
              <>
                <Link to={routes.customer.newRequest}>Plan an Event</Link>
                <Link to={routes.customer.requests}>Request Proposals</Link>
              </>
            )}
            {isAuthenticated && <Link to={workspacePath}>My Workspace</Link>}
            <Link to={routes.help}>Help &amp; Support</Link>
          </div>
          <div>
            <span className="eyebrow">For Event Partners</span>
            {showBecomePartner && <Link to={routes.forProfessionals}>Become a Partner</Link>}
            {showProviderRegistration && <Link to={routes.auth.register}>List Your Services</Link>}
            {showProviderWorkspace && (
              <>
                <Link to={routes.provider.services}>List Your Services</Link>
                <Link to={routes.provider.home}>Partner Workspace</Link>
              </>
            )}
            <Link to={routes.help}>Partner Support</Link>
          </div>
          <div>
            <span className="eyebrow">HiddenStage</span>
            <Link to={routes.about}>About Us</Link>
            <Link to={routes.contact}>Contact Us</Link>
            <Link to={routes.privacy}>Privacy Policy</Link>
            <Link to={routes.terms}>Terms &amp; Conditions</Link>
          </div>
        </nav>
      </div>
      <div className="wrap site-footer__bottom">
        <span>© {COPYRIGHT_YEAR} HiddenStage. All rights reserved.</span>
        <span className="site-footer__bottom-tagline">Made for the business of events.</span>
      </div>
    </footer>
  </div>
}
