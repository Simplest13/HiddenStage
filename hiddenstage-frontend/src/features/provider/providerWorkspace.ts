import { routes } from '../../app/routes/routePaths'
import type {
  ApiCommitment,
  ApiInvitation,
  ApiNetworkAssociation,
  ApiNetworkInvitation,
  ApiProviderOpportunity,
  ApiProviderProfile,
  ApiQuotation,
  ApiWorkerAssignment,
} from '../../shared/api/backend/types'

/**
 * Derived, presentation-only helpers for the professional workspace.
 *
 * Every number returned here is calculated from records the authenticated
 * professional can already read through the existing API contracts. Nothing is
 * sampled or invented; where the backend has no field for a concept (for example
 * payment settlement or per-service pricing models) the helper omits it.
 */

export type ProviderWorkspaceData = {
  opportunities: ApiProviderOpportunity[]
  invitations: ApiInvitation[]
  quotations: ApiQuotation[]
  commitments: ApiCommitment[]
  profile: ApiProviderProfile | null
  associations: ApiNetworkAssociation[]
  networkInvitations: ApiNetworkInvitation[]
  assignments: ApiWorkerAssignment[]
}

export type CommitmentStage = 'UPCOMING' | 'IN_PROGRESS' | 'COMPLETED' | 'RELEASED'

export type DashboardMetric = {
  key: string
  label: string
  value: string
  description: string
  to: string
  tone?: 'default' | 'accent' | 'muted'
}

export type ActionItem = {
  id: string
  title: string
  description: string
  to: string
  cta: string
  urgent?: boolean
}

export type UpcomingEvent = {
  commitment: ApiCommitment
  assigned: number
  completed: number
  progress: number
  team: string[]
}

export type ActivityEntry = {
  id: string
  title: string
  detail: string
  at: string
  to: string
  kind: 'invitation' | 'quotation' | 'booking' | 'assignment' | 'network'
}

export type AnalyticsSummary = {
  confirmedValuePaise: number
  completedEvents: number
  activeBookings: number
  averageBookingPaise: number
  quotationsSubmitted: number
  quotationsAccepted: number
  acceptanceRate: number | null
  repeatCustomers: number
  totalCustomers: number
  topServices: Array<{ name: string; count: number }>
  monthly: Array<{ key: string; label: string; count: number; valuePaise: number }>
}

export function todayIso(now: Date = new Date()) {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
}

export function hasSubmittedRevision(quotation: ApiQuotation) {
  return quotation.revisions.some((revision) => revision.status === 'SUBMITTED')
}

export function submittedRevisions(quotation: ApiQuotation) {
  return quotation.revisions.filter((revision) => revision.status === 'SUBMITTED')
}

export function activeCommitments(data: ProviderWorkspaceData) {
  return data.commitments.filter((commitment) => commitment.status === 'ACTIVE')
}

export function activeBookingValuePaise(data: ProviderWorkspaceData) {
  return activeCommitments(data).reduce((sum, commitment) => sum + commitment.total_paise, 0)
}

export function commitmentStage(commitment: ApiCommitment, today: string): CommitmentStage {
  if (commitment.status === 'RELEASED') return 'RELEASED'
  if (!commitment.event_date) return 'UPCOMING'
  if (commitment.event_date < today) return 'COMPLETED'
  if (commitment.event_date === today) return 'IN_PROGRESS'
  return 'UPCOMING'
}

export const commitmentStageLabels: Record<CommitmentStage, string> = {
  UPCOMING: 'Upcoming',
  IN_PROGRESS: 'In progress',
  COMPLETED: 'Completed',
  RELEASED: 'Released',
}

export function assignmentProgress(commitmentId: string, assignments: ApiWorkerAssignment[]) {
  const crew = assignments.filter((assignment) => assignment.commitment === commitmentId)
  const completed = crew.filter((assignment) => assignment.status === 'COMPLETED').length
  const accepted = crew.filter((assignment) => assignment.status === 'ACCEPTED' || assignment.status === 'IN_PROGRESS').length
  const total = crew.length
  return {
    crew,
    total,
    completed,
    accepted,
    progress: total === 0 ? 0 : Math.round((completed / total) * 100),
    team: Array.from(new Set(crew.map((assignment) => assignment.worker_name).filter(Boolean))),
  }
}

export function buildDashboardMetrics(data: ProviderWorkspaceData): DashboardMetric[] {
  const bookings = activeCommitments(data)
  const today = todayIso()
  const completed = bookings.filter((commitment) => commitmentStage(commitment, today) === 'COMPLETED')
  const submittedQuotations = data.quotations.filter(hasSubmittedRevision)

  return [
    {
      key: 'opportunities',
      label: 'New Opportunities',
      value: String(data.opportunities.length),
      description: 'Open requests matched to your services and coverage.',
      to: routes.provider.opportunities,
    },
    {
      key: 'quotations',
      label: 'Quotations Submitted',
      value: String(submittedQuotations.length),
      description: 'Quotations the organiser can currently review.',
      to: routes.provider.quotes,
    },
    {
      key: 'bookings',
      label: 'Confirmed Bookings',
      value: String(bookings.length),
      description: 'Accepted commitments recorded against your business.',
      to: routes.provider.commitments,
    },
    {
      key: 'value',
      label: 'Total Booking Value',
      value: formatCompactPaise(activeBookingValuePaise(data)),
      description: 'Contract value of active bookings.',
      to: routes.provider.commitments,
      tone: 'accent',
    },
    {
      key: 'payments',
      label: 'Pending Payments',
      value: '—',
      description: 'Payment records are not yet exposed to the professional workspace.',
      to: routes.provider.commitments,
      tone: 'muted',
    },
    {
      key: 'completed',
      label: 'Completed Projects',
      value: String(completed.length),
      description: 'Active commitments whose event date has passed.',
      to: routes.provider.commitments,
    },
  ]
}

export function buildActionItems(data: ProviderWorkspaceData, now: Date = new Date()): ActionItem[] {
  const items: ActionItem[] = []
  const pendingInvitations = data.invitations.filter((invitation) => invitation.status === 'PENDING')
  const expiringSoon = pendingInvitations.filter((invitation) => {
    if (!invitation.expires_at) return false
    const days = Math.ceil((new Date(invitation.expires_at).getTime() - now.getTime()) / 86_400_000)
    return days >= 0 && days <= 3
  })
  if (pendingInvitations.length > 0) {
    items.push({
      id: 'invitations',
      title: `${pendingInvitations.length} invitation${pendingInvitations.length === 1 ? '' : 's'} awaiting your reply`,
      description: expiringSoon.length > 0
        ? `${expiringSoon.length} expiring within 3 days. Review the brief before the response window closes.`
        : 'Organisers are waiting for a decision before they can compare quotations.',
      to: routes.provider.requests,
      cta: 'Review invitations',
      urgent: expiringSoon.length > 0,
    })
  }

  const draftQuotations = data.quotations.filter(
    (quotation) => quotation.status === 'OPEN' && quotation.revisions.some((revision) => revision.status === 'DRAFT'),
  )
  if (draftQuotations.length > 0) {
    items.push({
      id: 'quotation-drafts',
      title: `${draftQuotations.length} quotation draft${draftQuotations.length === 1 ? '' : 's'} not submitted`,
      description: 'A draft is only visible to you. Submit it so the organiser can review your price.',
      to: routes.provider.quotes,
      cta: 'Finish quotations',
      urgent: true,
    })
  }

  const assignmentInvitations = data.assignments.filter((assignment) => assignment.status === 'SENT')
  if (assignmentInvitations.length > 0) {
    items.push({
      id: 'assignments',
      title: `${assignmentInvitations.length} crew assignment${assignmentInvitations.length === 1 ? '' : 's'} awaiting a response`,
      description: 'Confirm or decline the assignment so the event team can plan coverage.',
      to: routes.provider.assignments,
      cta: 'Open assignments',
    })
  }

  const incomingNetwork = data.networkInvitations.filter(
    (invitation) => invitation.status === 'PENDING' && invitation.direction === 'INCOMING',
  )
  if (incomingNetwork.length > 0) {
    items.push({
      id: 'network',
      title: `${incomingNetwork.length} network request${incomingNetwork.length === 1 ? '' : 's'} to review`,
      description: 'Accepting a network request does not accept work or share your commercial data.',
      to: routes.provider.network,
      cta: 'Review network',
    })
  }

  const unpriced = (data.profile?.services ?? []).filter((service) => service.base_price_paise === null)
  if (unpriced.length > 0) {
    items.push({
      id: 'services',
      title: `${unpriced.length} service${unpriced.length === 1 ? '' : 's'} without a starting price`,
      description: 'A starting price helps organisers judge fit before they invite you.',
      to: routes.provider.services,
      cta: 'Update services',
    })
  }

  if (data.profile && !data.profile.headline?.trim()) {
    items.push({
      id: 'profile-headline',
      title: 'Your professional headline is missing',
      description: 'A short headline is shown in search results and invitation lists.',
      to: routes.provider.profile,
      cta: 'Complete profile',
    })
  }

  return items
}

export function buildUpcomingEvents(data: ProviderWorkspaceData, limit = 4, now: Date = new Date()): UpcomingEvent[] {
  const today = todayIso(now)
  return activeCommitments(data)
    .filter((commitment) => commitment.event_date && commitment.event_date >= today)
    .sort((a, b) => a.event_date.localeCompare(b.event_date))
    .slice(0, limit)
    .map((commitment) => {
      const progress = assignmentProgress(commitment.id, data.assignments)
      return {
        commitment,
        assigned: progress.total,
        completed: progress.completed,
        progress: progress.progress,
        team: progress.team,
      }
    })
}

export function buildActivity(data: ProviderWorkspaceData, limit = 8): ActivityEntry[] {
  const entries: ActivityEntry[] = []

  for (const invitation of data.invitations) {
    entries.push({
      id: `invitation-${invitation.id}`,
      title: 'Opportunity received',
      detail: `${invitation.event_name}${invitation.requirement_title ? ` · ${invitation.requirement_title}` : ''}`,
      at: invitation.created_at,
      to: routes.provider.requests,
      kind: 'invitation',
    })
  }

  for (const quotation of data.quotations) {
    for (const revision of submittedRevisions(quotation)) {
      if (!revision.submitted_at) continue
      entries.push({
        id: `revision-${revision.id}`,
        title: `Quotation revision ${revision.revision_number} submitted`,
        detail: quotation.event_name,
        at: revision.submitted_at,
        to: routes.provider.quotes,
        kind: 'quotation',
      })
    }
  }

  for (const commitment of data.commitments) {
    entries.push({
      id: `commitment-${commitment.id}`,
      title: 'Booking confirmed',
      detail: `${commitment.event_name} · ${commitment.lines.length} service${commitment.lines.length === 1 ? '' : 's'}`,
      at: commitment.accepted_at,
      to: routes.provider.commitments,
      kind: 'booking',
    })
  }

  for (const assignment of data.assignments) {
    entries.push({
      id: `assignment-${assignment.id}`,
      title: assignment.manager === data.profile?.id ? 'Crew assignment sent' : 'Crew assignment received',
      detail: `${assignment.event_name} · ${assignment.role}`,
      at: assignment.created_at,
      to: routes.provider.assignments,
      kind: 'assignment',
    })
  }

  for (const invitation of data.networkInvitations) {
    entries.push({
      id: `network-${invitation.id}`,
      title: invitation.direction === 'INCOMING' ? 'Network request received' : 'Network request sent',
      detail: invitation.manager_name && invitation.worker_name
        ? `${invitation.manager_name} · ${invitation.worker_name}`
        : 'Professional network',
      at: invitation.created_at,
      to: routes.provider.network,
      kind: 'network',
    })
  }

  return entries
    .filter((entry) => Boolean(entry.at))
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, limit)
}

export function buildAnalytics(data: ProviderWorkspaceData, months = 6, now: Date = new Date()): AnalyticsSummary {
  const today = todayIso(now)
  const bookings = activeCommitments(data)
  const confirmedValuePaise = bookings.reduce((sum, commitment) => sum + commitment.total_paise, 0)
  const completedEvents = bookings.filter((commitment) => commitmentStage(commitment, today) === 'COMPLETED').length
  const submitted = data.quotations.filter(hasSubmittedRevision)
  const acceptedQuotationIds = new Set(data.commitments.map((commitment) => commitment.quotation))
  const quotationsAccepted = submitted.filter((quotation) => acceptedQuotationIds.has(quotation.id)).length

  const customers = new Map<string, number>()
  for (const commitment of bookings) {
    customers.set(commitment.customer, (customers.get(commitment.customer) ?? 0) + 1)
  }

  const serviceCounts = new Map<string, number>()
  const countRequirements = (requirements: Array<{ category_name?: string; title: string }>) => {
    for (const requirement of requirements) {
      const name = requirement.category_name?.trim() || requirement.title?.trim()
      if (!name) continue
      serviceCounts.set(name, (serviceCounts.get(name) ?? 0) + 1)
    }
  }
  for (const opportunity of data.opportunities) countRequirements(opportunity.requirements)
  for (const invitation of data.invitations) {
    countRequirements(invitation.event_detail?.requirements ?? [])
  }

  const monthly: AnalyticsSummary['monthly'] = []
  for (let index = months - 1; index >= 0; index -= 1) {
    const cursor = new Date(now.getFullYear(), now.getMonth() - index, 1)
    const key = `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, '0')}`
    const inMonth = bookings.filter((commitment) => commitment.event_date?.slice(0, 7) === key)
    monthly.push({
      key,
      label: cursor.toLocaleDateString('en-IN', { month: 'short' }),
      count: inMonth.length,
      valuePaise: inMonth.reduce((sum, commitment) => sum + commitment.total_paise, 0),
    })
  }

  return {
    confirmedValuePaise,
    completedEvents,
    activeBookings: bookings.length,
    averageBookingPaise: bookings.length === 0 ? 0 : Math.round(confirmedValuePaise / bookings.length),
    quotationsSubmitted: submitted.length,
    quotationsAccepted,
    acceptanceRate: submitted.length === 0 ? null : Math.round((quotationsAccepted / submitted.length) * 100),
    repeatCustomers: Array.from(customers.values()).filter((count) => count > 1).length,
    totalCustomers: customers.size,
    topServices: Array.from(serviceCounts.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 6),
    monthly,
  }
}

/** Compact INR for KPI tiles; full precision is available on the record pages. */
export function formatCompactPaise(paise: number) {
  const rupees = paise / 100
  if (rupees >= 10_000_000) return `₹${(rupees / 10_000_000).toFixed(rupees >= 100_000_000 ? 0 : 1)}Cr`
  if (rupees >= 100_000) return `₹${(rupees / 100_000).toFixed(rupees >= 1_000_000 ? 0 : 1)}L`
  if (rupees >= 1_000) return `₹${(rupees / 1_000).toFixed(rupees >= 10_000 ? 0 : 1)}k`
  return `₹${rupees.toLocaleString('en-IN')}`
}
