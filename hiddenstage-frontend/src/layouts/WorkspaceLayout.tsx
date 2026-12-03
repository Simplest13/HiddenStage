import { useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { routes } from '../app/routes/routePaths'
import { Breadcrumb } from '../shared/ui/navigation'
import { Button } from '../shared/ui/primitives'
import { AccountControls } from '../shared/ui/AccountControls'
import { Icon } from '../shared/ui/Icon'
import { profilesApi } from '../shared/api/backend/profiles'
import { marketplaceApi } from '../shared/api/backend/marketplace'
import { networkApi } from '../shared/api/backend/network'
import { useApiData } from '../shared/api/backend/useApiData'
import { getWorkspaceConfig, type NavBadgeKey, type WorkspaceAudience } from './workspaceConfig'
import { Brand } from './PublicLayout'
import { useAuth, useAuthActions } from '../app/auth/useAuth'
import './layouts.css'

const COLLAPSED_GROUPS_KEY = 'hs:workspace:collapsed-groups'

function initials(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('')
}

function readCollapsedGroups(): Record<string, boolean> {
  try {
    const raw = window.localStorage.getItem(COLLAPSED_GROUPS_KEY)
    return raw ? (JSON.parse(raw) as Record<string, boolean>) : {}
  } catch {
    return {}
  }
}

export function WorkspaceLayout({ audience }: { audience: WorkspaceAudience }) {
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>(readCollapsedGroups)
  const location = useLocation()
  const navigate = useNavigate()
  const auth = useAuth()
  const authActions = useAuthActions()
  const providerProfile = useApiData(
    () => audience === 'provider' ? profilesApi.getProviderProfile() : Promise.resolve(null),
    [audience],
  )
  const navCounts = useApiData(async () => {
    const [invitations, networkInvitations, assignments] = await Promise.all([
      marketplaceApi.listProviderInvitations().catch(() => []),
      networkApi.listInvitations().catch(() => []),
      networkApi.listAssignments().catch(() => []),
    ])
    return {
      invitations: invitations.filter((invitation) => invitation.status === 'PENDING').length,
      networkRequests: networkInvitations.filter(
        (invitation) => invitation.status === 'PENDING' && invitation.direction === 'INCOMING',
      ).length,
      assignments: assignments.filter((assignment) => assignment.status === 'SENT').length,
    } satisfies Record<NavBadgeKey, number>
  }, [audience], { key: 'workspace-nav-counts', ttlMs: 30_000, enabled: audience === 'provider' })

  useEffect(() => {
    try {
      window.localStorage.setItem(COLLAPSED_GROUPS_KEY, JSON.stringify(collapsedGroups))
    } catch {
      // private mode or storage disabled: collapse state simply resets
    }
  }, [collapsedGroups])

  const config = getWorkspaceConfig(audience, providerProfile.data?.kind)
  const current = config.items.find((item) => location.pathname === item.href || (item.href !== config.home && location.pathname.startsWith(`${item.href}/`)))
  const pageTitle = current?.label ?? config.title
  const counts = navCounts.data
  const isGrouped = config.groups.length > 1

  function toggleGroup(groupId: string) {
    setCollapsedGroups((current) => ({ ...current, [groupId]: !current[groupId] }))
  }

  return <div className={`workspace workspace--${audience}`}>
    <a className="skip-link" href="#workspace-content">Skip to content</a>
    {sidebarOpen && <button className="sidebar-scrim" aria-label="Close navigation" onClick={() => setSidebarOpen(false)} />}
    <aside className={`workspace-sidebar ${sidebarOpen ? 'workspace-sidebar--open' : ''}`}>
      <div className="workspace-sidebar__brand"><Brand to={routes.home} /><Button className="sidebar-close" variant="quiet" aria-label="Close navigation" onClick={() => setSidebarOpen(false)}><Icon name="close" /></Button></div>
      {auth.status === 'authenticated' && auth.user ? (
        <div className="workspace-sidebar__identity">
          <span className="workspace-sidebar__avatar" aria-hidden="true">{initials(auth.user.fullName)}</span>
          <span className="workspace-sidebar__who">
            <strong>{auth.user.fullName}</strong>
            <small>{config.eyebrow}</small>
          </span>
        </div>
      ) : null}
      <div className="workspace-sidebar__label">{config.title}</div>
      <nav aria-label={`${config.title} navigation`} className="workspace-nav">
        {config.groups.map((group) => {
          const collapsed = isGrouped && Boolean(collapsedGroups[group.id])
          const groupBadge = group.items.reduce((sum, item) => sum + (item.badgeKey ? counts?.[item.badgeKey] ?? 0 : 0), 0)
          return <div className={`workspace-nav__group ${collapsed ? 'workspace-nav__group--collapsed' : ''}`} key={group.id}>
            {isGrouped
              ? <button
                type="button"
                className="workspace-nav__group-toggle"
                aria-expanded={!collapsed}
                aria-controls={`nav-group-${group.id}`}
                onClick={() => toggleGroup(group.id)}
              >
                <span>{group.label}</span>
                {collapsed && groupBadge > 0 && <span className="workspace-nav__group-count">{groupBadge}</span>}
                <span className="workspace-nav__group-chevron" aria-hidden="true"><Icon name="chevronDown" size={13} /></span>
              </button>
              : null}
            <div className="workspace-nav__items" id={`nav-group-${group.id}`} hidden={collapsed}>
              {group.items.map((item) => <NavLink key={item.href} to={item.href} end={item.href === config.home} onClick={() => setSidebarOpen(false)}>
                <span className="workspace-nav__icon"><Icon name={item.icon} size={16} /></span>
                <span className="workspace-nav__text">{item.label}</span>
                {item.badgeKey && (counts?.[item.badgeKey] ?? 0) > 0 && (
                  <span className="workspace-nav__badge" aria-label={`${counts?.[item.badgeKey]} awaiting action`}>{counts?.[item.badgeKey]}</span>
                )}
              </NavLink>)}
            </div>
          </div>
        })}
      </nav>
      {audience === 'provider' && providerProfile.error && (
        <div role="alert">
          <p>Could not load professional-specific navigation: {providerProfile.error}</p>
          <Button variant="quiet" size="sm" onClick={providerProfile.reload}>Retry</Button>
        </div>
      )}
      <div className="workspace-sidebar__bottom">
        {auth.status === 'authenticated' && auth.user?.isStaff && audience !== 'admin' && (
          <Link to={routes.admin.home} className="workspace-nav__admin-switch" style={{ display: 'block', marginBottom: '0.5rem', fontWeight: 600, color: 'var(--color-orange)' }}>
            <Icon name="settings" size={16} /> Go to Admin workspace
          </Link>
        )}
        {auth.status === 'authenticated' && auth.user?.isStaff && audience === 'admin' && (
          <Link to={routes.customer.home} className="workspace-nav__admin-switch" style={{ display: 'block', marginBottom: '0.5rem', fontWeight: 600, color: 'var(--color-muted)' }}>
            <Icon name="arrowLeft" size={16} /> Customer workspace
          </Link>
        )}
        <span className="workspace-sidebar__note">HiddenStage</span>
        <button
          type="button"
          className="workspace-sidebar__signout"
          onClick={() => void authActions.logout().then(() => navigate(routes.home))}
        >
          <Icon name="logOut" size={16} /> Sign out
        </button>
        <Link to={routes.home} className="workspace-sidebar__return">
          <Icon name="arrowLeft" size={16} /> Return to HiddenStage
        </Link>
      </div>
    </aside>
    <div className="workspace-main">
      <header className="workspace-topbar">
        <Button variant="quiet" className="sidebar-toggle" aria-label="Open navigation" onClick={() => setSidebarOpen(true)}><Icon name="menu" /></Button>
        <div className="workspace-topbar__context"><span className="eyebrow">{config.eyebrow}</span><strong>{pageTitle}</strong></div>
        <div className="workspace-topbar__actions">
          <AccountControls variant="workspace" audience={audience} />
        </div>
      </header>
      <main className="workspace-content" id="workspace-content">
        <Breadcrumb items={[{ label: 'Workspace', href: config.home }, { label: pageTitle }]} />
        <Outlet context={providerProfile.data} />
      </main>
    </div>
  </div>
}
