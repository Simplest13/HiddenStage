import { routes } from '../app/routes/routePaths'
import type { ProviderKind } from '../shared/api/backend/types'
import type { IconName } from '../shared/ui/Icon'

export type WorkspaceAudience = 'customer' | 'provider' | 'business' | 'admin'

export type NavBadgeKey = 'invitations' | 'assignments' | 'networkRequests'

export type NavCapability = 'secure_customer_manager_connections' | 'customer_manager_connections' | 'restricted_messaging' | 'execution_management' | 'associated_provider_networks' | 'worker_marketplace'
export type NavItem = { href: string; label: string; icon: IconName; badgeKey?: NavBadgeKey; capability?: NavCapability }
export type NavGroup = { id: string; label: string; items: NavItem[] }
export type WorkspaceSettings = { title: string; eyebrow: string; home: string; groups: NavGroup[]; items: NavItem[] }

const singleGroup = (id: string, label: string, items: NavItem[]): NavGroup[] => [{ id, label, items }]

const customerItems: NavItem[] = [
  { href: routes.customer.home, label: 'Overview', icon: 'layoutDashboard' },
  { href: routes.customer.bookings, label: 'My Bookings', icon: 'calendarDays' },
  { href: routes.customer.requests, label: 'Event requests', icon: 'clipboardCheck' },
  { href: routes.customer.network, label: 'My Network', icon: 'users', capability: 'secure_customer_manager_connections' },
  { href: routes.customer.payments, label: 'My Payments', icon: 'creditCard' },
  { href: routes.customer.quotes, label: 'Quotes', icon: 'fileText' },
  { href: routes.customer.commitments, label: 'Commitments', icon: 'calendarCheck' },
  { href: routes.app.settings, label: 'Account settings', icon: 'settings' },
]

const adminItems: NavItem[] = [
  { href: routes.admin.home, label: 'Overview', icon: 'layoutDashboard' },
  { href: routes.admin.businesses, label: 'Business review', icon: 'building' },
  { href: routes.admin.customers, label: 'Corporate CRM', icon: 'users' },
  { href: routes.admin.reviews, label: 'Moderation', icon: 'shield' },
  { href: routes.admin.triage, label: 'Support triage', icon: 'circleAlert' },
  { href: routes.admin.audit, label: 'Audit trail', icon: 'listChecks' },
  { href: routes.admin.reports, label: 'Trust & safety', icon: 'message' },
  { href: routes.admin.releaseStatus, label: 'Release status', icon: 'settings' },
]

export const workspaceConfig: Record<WorkspaceAudience, WorkspaceSettings> = {
  customer: {
    title: 'Your workspace',
    eyebrow: 'CUSTOMER',
    home: routes.customer.home,
    groups: singleGroup('workspace', 'Workspace', customerItems),
    items: customerItems,
  },
  provider: {
    title: 'Your workspace',
    eyebrow: 'PROFESSIONAL',
    home: routes.provider.home,
    groups: [],
    items: [],
  },
  business: {
    title: 'Business workspace',
    eyebrow: 'BUSINESS',
    home: routes.business.home,
    groups: singleGroup('workspace', 'Workspace', [
      { href: routes.business.home, label: 'Overview', icon: 'layoutDashboard' },
      { href: routes.business.profile, label: 'Business profile', icon: 'building' },
      { href: routes.business.representatives, label: 'Representatives', icon: 'users' },
      { href: routes.business.verification, label: 'Verification', icon: 'shieldCheck' },
    ]),
    items: [],
  },
  admin: {
    title: 'Admin workspace',
    eyebrow: 'ADMINISTRATION',
    home: routes.admin.home,
    groups: singleGroup('workspace', 'Workspace', adminItems),
    items: adminItems,
  },
}

// keep the business list consistent with its groups
workspaceConfig.business.items = workspaceConfig.business.groups.flatMap((group) => group.items)

const roleTitles: Record<ProviderKind, { title: string; eyebrow: string }> = {
  MANAGER: { title: 'Manager workspace', eyebrow: 'EVENT BUSINESS' },
  WORKER: { title: 'Worker workspace', eyebrow: 'OPERATIONAL CREW' },
  TALENT: { title: 'Talent workspace', eyebrow: 'TALENT & ARTIST' },
  ASSOCIATED_SERVICE_PROVIDER: { title: 'Associate workspace', eyebrow: 'ASSOCIATE SPECIALIST' },
  INDIVIDUAL_SERVICE_PROVIDER: { title: 'Provider workspace', eyebrow: 'SERVICE PROVIDER' },
}

function providerGroups(kind?: ProviderKind | null): NavGroup[] {
  const isManager = kind === 'MANAGER'
  const isWorker = kind === 'WORKER'
  const hasOperationalTeam = isManager || isWorker

  const workspace: NavItem[] = [
    { href: routes.provider.home, label: 'Overview', icon: 'layoutDashboard' },
    { href: routes.provider.analytics, label: 'Business Analytics', icon: 'listChecks' },
  ]

  const businessDevelopment: NavItem[] = [
    { href: routes.provider.opportunities, label: 'Discover Opportunities', icon: 'search' },
    ...(isManager ? [{ href: routes.provider.cityRequests, label: 'Explore City Requests', icon: 'mapPin' as IconName }] : []),
    { href: routes.provider.requests, label: 'Invitations', icon: 'mail', badgeKey: 'invitations' },
    { href: routes.provider.quotes, label: 'Quotations', icon: 'fileText' },
    { href: routes.provider.customerNetwork, label: 'Customer Network', icon: 'message', capability: 'secure_customer_manager_connections' },
  ]

  const eventOperations: NavItem[] = [
    { href: routes.provider.commitments, label: 'Commitments & Bookings', icon: 'calendarCheck' },
  ]
  if (hasOperationalTeam) {
    eventOperations.push({ href: routes.provider.assignments, label: 'Assignments', icon: 'briefcase', badgeKey: 'assignments', capability: 'execution_management' })
    eventOperations.push({ href: routes.provider.execution, label: 'Execution Tracking', icon: 'clipboardCheck', capability: 'execution_management' })
  }

  const team: NavItem[] = []
  if (hasOperationalTeam) {
    team.push({ href: routes.provider.network, label: 'My Network', icon: 'network', badgeKey: 'networkRequests' })
    if (isManager) team.push({ href: routes.provider.networkDiscover, label: 'Discover Workers', icon: 'users', capability: 'worker_marketplace' })
  }
  team.push({ href: routes.provider.services, label: 'Services & Pricing', icon: 'briefcase' })

  return [
    { id: 'workspace', label: 'Workspace', items: workspace },
    { id: 'business-development', label: 'Business development', items: businessDevelopment },
    { id: 'event-operations', label: 'Event operations', items: eventOperations },
    { id: 'team-resources', label: 'Team & resources', items: team },
    {
      id: 'business-settings',
      label: 'Business settings',
      items: [
        { href: routes.provider.profile, label: 'Business Profile', icon: 'building' },
        { href: routes.provider.settings, label: 'Account Settings', icon: 'settings' },
      ],
    },
  ]
}

export function getWorkspaceConfig(audience: WorkspaceAudience, providerKind?: ProviderKind | null): WorkspaceSettings {
  if (audience !== 'provider') return workspaceConfig[audience]

  const groups = providerGroups(providerKind)
  return {
    ...workspaceConfig.provider,
    ...(providerKind ? roleTitles[providerKind] : {}),
    groups,
    items: groups.flatMap((group) => group.items),
  }
}

/** Flattened navigation, used by breadcrumbs, the topbar and tests. */
export function navItems(settings: WorkspaceSettings) {
  return settings.groups.flatMap((group) => group.items)
}

export function filterWorkspaceConfig(settings: WorkspaceSettings, features: Record<string, boolean> | undefined): WorkspaceSettings {
  // Capability navigation fails closed until authoritative release metadata arrives.
  const isEnabled = (item: NavItem) => !item.capability || features?.[item.capability] === true
  const groups = settings.groups
    .map((group) => ({ ...group, items: group.items.filter(isEnabled) }))
    .filter((group) => group.items.length > 0)
  return { ...settings, groups, items: groups.flatMap((group) => group.items) }
}
