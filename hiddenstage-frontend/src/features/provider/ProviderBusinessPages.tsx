import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { routes } from '../../app/routes/routePaths'
import { useAuth } from '../../app/auth/useAuth'
import { Badge, Button, ButtonLink, Card, CardLink, EmptyState, ErrorState, Select, Spinner } from '../../shared/ui'
import { Icon } from '../../shared/ui/Icon'
import { marketplaceApi } from '../../shared/api/backend/marketplace'
import { networkApi } from '../../shared/api/backend/network'
import { profilesApi } from '../../shared/api/backend/profiles'
import { useApiData } from '../../shared/api/backend/useApiData'
import { formatPaise, formatShortDate, verificationStatusLabels } from '../../shared/api/backend/format'
import type { ApiCommitment, ApiProviderProfile } from '../../shared/api/backend/types'
import { PageHeading } from './providerUi'
import {
  assignmentProgress,
  buildActionItems,
  buildActivity,
  buildAnalytics,
  buildDashboardMetrics,
  buildUpcomingEvents,
  commitmentStage,
  commitmentStageLabels,
  formatCompactPaise,
  todayIso,
  type ActivityEntry,
  type ProviderWorkspaceData,
} from './providerWorkspace'

function useProviderWorkspace(key: string, includePortfolio = false) {
  return useApiData(async () => {
    const [opportunities, invitations, quotations, commitments, profile, network, networkInvitations, assignments, portfolio] = await Promise.all([
      marketplaceApi.listProviderOpportunities(),
      marketplaceApi.listProviderInvitations(),
      marketplaceApi.listProviderQuotations(),
      marketplaceApi.listProviderCommitments(),
      profilesApi.getProviderProfile(),
      networkApi.listAssociations().catch(() => []),
      networkApi.listInvitations().catch(() => []),
      networkApi.listAssignments().catch(() => []),
      includePortfolio ? profilesApi.listPortfolioItems().catch(() => []) : Promise.resolve([]),
    ])
    return { opportunities, invitations, quotations, commitments, profile, associations: network, networkInvitations, assignments, portfolio }
  }, [key], { key })
}

export function ProviderDashboardPage({ workspaceProfile }: { workspaceProfile?: ApiProviderProfile | null }) {
  const auth = useAuth()
  const state = useProviderWorkspace('provider-overview-v2', true)
  const data = state.data
  const profile = data?.profile ?? workspaceProfile ?? null
  const user = auth.status === 'authenticated' ? auth.user : undefined
  const firstName = (user?.fullName || profile?.display_name || '').trim().split(/\s+/)[0]

  const workspace: ProviderWorkspaceData | null = data ? {
    opportunities: data.opportunities,
    invitations: data.invitations,
    quotations: data.quotations,
    commitments: data.commitments,
    profile: data.profile,
    associations: data.associations,
    networkInvitations: data.networkInvitations,
    assignments: data.assignments,
  } : null

  const metrics = workspace ? buildDashboardMetrics(workspace) : []
  const actions = workspace ? buildActionItems(workspace) : []
  const upcoming = workspace ? buildUpcomingEvents(workspace) : []
  const activity = workspace ? buildActivity(workspace) : []
  const readiness = profile ? profileReadiness(profile, data?.portfolio.length ?? 0) : null
  const completedRequests = workspace
    ? workspace.commitments.filter((commitment) => commitmentStage(commitment, todayIso()) === 'COMPLETED' || commitment.status === 'RELEASED')
    : []

  return <section className="customer-page provider-dashboard">
    <div className="provider-hero">
      <div className="provider-hero__body">
        <span className="eyebrow eyebrow--accent">BUSINESS OPERATIONS{firstName ? ` · ${firstName.toUpperCase()}` : ''}</span>
        <h1>Your business. Your opportunities. Your operations.</h1>
        <p>Manage incoming event requests, quotations, confirmed bookings and service delivery from one workspace.</p>
        <div className="provider-hero__actions">
          <ButtonLink to={routes.provider.opportunities} className="button--saffron-hero">Discover Opportunities <Icon name="arrowRight" size={14} /></ButtonLink>
          <ButtonLink to={routes.provider.quotes} variant="secondary">View Quotations</ButtonLink>
          <ButtonLink to={routes.provider.commitments} variant="secondary">Manage Bookings</ButtonLink>
        </div>
      </div>
      {profile && <div className="provider-hero__verification">
        <span className="eyebrow">VERIFICATION</span>
        <Badge tone={profile.verification_status === 'VERIFIED' ? 'success' : profile.verification_status === 'REJECTED' ? 'warning' : 'neutral'}>
          {verificationStatusLabels[profile.verification_status]}
        </Badge>
        <p>{profile.completed_at ? 'Profile published to matching organisers.' : 'Complete your profile to be matched.'}</p>
        <Link className="text-link" to={routes.provider.profile}>Manage business profile</Link>
      </div>}
    </div>

    {state.error && <ErrorState description={state.error} onRetry={state.reload} />}
    {state.loading && <><Spinner label="Loading business performance" /><div className="provider-skeleton-grid" aria-hidden="true">{Array.from({ length: 6 }).map((_, index) => <div className="skeleton provider-skeleton" key={index} />)}</div></>}

    {workspace && <>
      {profile?.kind === 'MANAGER' && <Card className="provider-panel" style={{ marginBottom: '1.5rem' }}>
        <div className="provider-panel__head">
          <div><span className="eyebrow eyebrow--accent">CORPORATE PROCUREMENT</span><h2>Prepare your next event proposal</h2><p>Review eligible requests, invitation scopes and your private provider network. Opening a workspace does not create a quotation or commitment.</p></div>
          <Badge tone="neutral">Manager workspace</Badge>
        </div>
        <div className="provider-hero__actions">
          <ButtonLink to={routes.provider.cityRequests}>Explore opportunities</ButtonLink>
          <ButtonLink to={routes.provider.requests} variant="secondary">Review invitations</ButtonLink>
          <ButtonLink to={routes.provider.network} variant="secondary">Private provider network</ButtonLink>
          <ButtonLink to={routes.provider.profile} variant="quiet">Business profile</ButtonLink>
        </div>
      </Card>}

      <section className="provider-section" aria-labelledby="performance-heading">
        <div className="provider-section__head">
          <div><h2 id="performance-heading">Business performance</h2><p>Calculated from your live workspace records. Values update as work moves through the pipeline.</p></div>
          <Link className="text-link" to={routes.provider.analytics}>Open analytics</Link>
        </div>
        <div className="provider-kpi-grid">
          {metrics.map((metric) => <CardLink className={`provider-kpi ${metric.tone === 'muted' ? 'provider-kpi--muted' : ''}`} key={metric.key} to={metric.to}>
            <span className="provider-kpi__label">{metric.label}</span>
            <strong className={metric.tone === 'accent' ? 'provider-kpi__value provider-kpi__value--accent' : 'provider-kpi__value'}>{metric.value}</strong>
            <span className="provider-kpi__note">{metric.description}</span>
          </CardLink>)}
        </div>
      </section>

      <div className="provider-overview-grid provider-dashboard-summary">
        <Card className="provider-panel provider-payments-summary">
          <div className="provider-panel__head">
            <div><h2>Pending payments</h2><p>Payment records currently available to this workspace.</p></div>
            <Badge tone="neutral">Not available</Badge>
          </div>
          <p className="provider-empty-inline">Payment settlement data is not exposed by the current professional APIs. No payment amount or status is assumed here.</p>
        </Card>

        <Card className="provider-panel provider-completed-summary">
          <div className="provider-panel__head">
            <div><h2>Completed requests</h2><p>Commitments with completed or released event status.</p></div>
            <Badge tone={completedRequests.length > 0 ? 'success' : 'neutral'}>{completedRequests.length}</Badge>
          </div>
          {completedRequests.length === 0
            ? <p className="provider-empty-inline">No completed or released requests are recorded yet.</p>
            : <ul className="provider-completed-list">
              {completedRequests.slice(0, 4).map((commitment) => <li key={commitment.id}>
                <Link to={routes.provider.commitments}>
                  <strong>{commitment.event_name}</strong>
                  <small>{formatShortDate(commitment.event_date)} · {formatPaise(commitment.total_paise)}</small>
                </Link>
              </li>)}
            </ul>}
        </Card>
      </div>

      <div className="provider-overview-grid">
        <Card className="provider-panel">
          <div className="provider-panel__head">
            <div><h2>Action required</h2><p>Work that is waiting on you, ordered by urgency.</p></div>
            <Badge tone={actions.length > 0 ? 'warning' : 'success'}>{actions.length > 0 ? `${actions.length} open` : 'All clear'}</Badge>
          </div>
          {actions.length === 0
            ? <p className="provider-empty-inline">Nothing needs your attention. New invitations, drafts and crew responses appear here automatically.</p>
            : <ul className="action-list">
              {actions.map((item) => <li className={`action-item ${item.urgent ? 'action-item--urgent' : ''}`} key={item.id}>
                <span className="action-item__icon" aria-hidden="true"><Icon name={item.urgent ? 'circleAlert' : 'listChecks'} size={16} /></span>
                <div className="action-item__body">
                  <strong>{item.title}</strong>
                  <p>{item.description}</p>
                </div>
                <Link className="action-item__cta" to={item.to}>{item.cta} <Icon name="arrowRight" size={13} /></Link>
              </li>)}
            </ul>}
        </Card>

        <Card className="provider-panel">
          <div className="provider-panel__head">
            <div><h2>Upcoming events</h2><p>Confirmed bookings with an event date ahead.</p></div>
            <Link className="text-link" to={routes.provider.execution}>Execution tracking</Link>
          </div>
          {upcoming.length === 0
            ? <p className="provider-empty-inline">No confirmed bookings are scheduled yet. Accepted quotations appear here as soon as an organiser confirms.</p>
            : <ul className="event-list">
              {upcoming.map(({ commitment, assigned, completed, progress, team }) => <li className="event-row" key={commitment.id}>
                <div className="event-row__date"><span>{formatShortDate(commitment.event_date).split(' ')[0]}</span><small>{formatShortDate(commitment.event_date).split(' ').slice(1).join(' ')}</small></div>
                <div className="event-row__body">
                  <div className="event-row__title">
                    <strong>{commitment.event_name}</strong>
                    <Badge tone="success">{commitmentStageLabels.UPCOMING}</Badge>
                  </div>
                  <p>{commitment.lines.length} service{commitment.lines.length === 1 ? '' : 's'} · {formatPaise(commitment.total_paise)}</p>
                  <div className="event-row__progress">
                    <div className="progress" role="progressbar" aria-label={`Execution progress for ${commitment.event_name}`} aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100}>
                      <span className="progress__bar" style={{ width: `${progress}%` }} />
                    </div>
                    <small>{assigned === 0 ? 'No crew assigned' : `${completed} of ${assigned} crew tasks complete`}{team.length > 0 ? ` · ${team.slice(0, 2).join(', ')}${team.length > 2 ? ` +${team.length - 2}` : ''}` : ''}</small>
                  </div>
                </div>
                <Link className="text-link event-row__link" to={`${routes.provider.execution}?commitment=${commitment.id}`}>Open</Link>
              </li>)}
            </ul>}
        </Card>
      </div>

      <div className="provider-overview-grid">
        <Card className="provider-panel">
          <div className="provider-panel__head"><div><h2>Recent activity</h2><p>The latest commercial events across your workspace.</p></div></div>
          {activity.length === 0
            ? <p className="provider-empty-inline">Activity appears as invitations, quotations, bookings and crew assignments are recorded.</p>
            : <ol className="timeline">
              {activity.map((entry) => <li className="timeline__item" key={entry.id}>
                <span className={`timeline__dot timeline__dot--${entry.kind}`} aria-hidden="true"><Icon name={activityIcon(entry)} size={13} /></span>
                <div>
                  <strong>{entry.title}</strong>
                  <p>{entry.detail}</p>
                  <small>{formatShortDate(entry.at)}</small>
                </div>
                <Link className="timeline__link" to={entry.to} aria-label={entry.title}><Icon name="arrowRight" size={14} /></Link>
              </li>)}
            </ol>}
        </Card>

        <Card className="provider-panel provider-readiness">
          <div className="provider-panel__head"><div><h2>Business profile</h2><p>How organisers see and evaluate your business.</p></div><Link className="text-link" to={routes.provider.profile}>Edit</Link></div>
          {profile && readiness
            ? <>
              <div className="provider-readiness__identity">
                <div><strong>{profile.display_name}</strong><p>{profile.headline || 'Add a professional headline so organisers understand your focus.'}</p></div>
                <span className="provider-readiness__score">{readiness.score}%</span>
              </div>
              <div className="progress" role="progressbar" aria-label="Profile completeness" aria-valuenow={readiness.score} aria-valuemin={0} aria-valuemax={100}>
                <span className="progress__bar" style={{ width: `${readiness.score}%` }} />
              </div>
              <div className="provider-readiness__status">
                <span><Icon name="shieldCheck" size={15} /> {verificationStatusLabels[profile.verification_status]}</span>
                <span><Icon name="globe" size={15} /> {profile.is_public === false ? 'Not publicly listed' : 'Publicly listed'}</span>
              </div>
              {readiness.missing.length > 0
                ? <p className="provider-readiness__next">Next: {readiness.missing.slice(0, 2).join(', ')}. <Link className="text-link" to={routes.provider.profile}>Complete profile</Link></p>
                : <p className="provider-readiness__next">Your core business details are complete.</p>}
              <div className="provider-readiness__links">
                <Link to={`${routes.provider.profile}?tab=services`}>Services &amp; pricing</Link>
                <Link to={`${routes.provider.profile}?tab=coverage`}>Service coverage</Link>
                <Link to={`${routes.provider.profile}?tab=portfolio`}>Portfolio</Link>
              </div>
            </>
            : <p className="provider-empty-inline">Business profile details are unavailable right now.</p>}
        </Card>
      </div>
    </>}
  </section>
}

function activityIcon(entry: ActivityEntry) {
  if (entry.kind === 'booking') return 'calendarCheck' as const
  if (entry.kind === 'quotation') return 'fileText' as const
  if (entry.kind === 'assignment') return 'briefcase' as const
  if (entry.kind === 'network') return 'network' as const
  return 'mail' as const
}

function profileReadiness(profile: ApiProviderProfile, portfolioCount: number) {
  const items = [
    { label: 'business profile photo', done: Boolean(profile.logo?.trim()) },
    { label: 'professional headline', done: Boolean(profile.headline?.trim()) },
    { label: 'detailed description', done: Boolean(profile.description?.trim() && profile.description.trim().length >= 20) },
    { label: 'service categories', done: Boolean(profile.categories?.length) },
    { label: 'coverage locations', done: Boolean(profile.coverage?.length) },
    { label: 'contact information', done: Boolean(profile.contact?.trim()) },
    { label: 'portfolio items', done: portfolioCount > 0 },
  ]
  const complete = items.filter((item) => item.done).length
  return {
    score: Math.round((complete / items.length) * 100),
    missing: items.filter((item) => !item.done).map((item) => item.label),
  }
}

export function ProviderAnalyticsPage() {
  const state = useProviderWorkspace('provider-analytics-v1')
  const [months, setMonths] = useState(6)
  const data = state.data
  const workspace: ProviderWorkspaceData | null = data ? {
    opportunities: data.opportunities,
    invitations: data.invitations,
    quotations: data.quotations,
    commitments: data.commitments,
    profile: data.profile,
    associations: data.associations,
    networkInvitations: data.networkInvitations,
    assignments: data.assignments,
  } : null
  const analytics = useMemo(() => workspace ? buildAnalytics(workspace, months) : null, [workspace, months])
  const peakMonth = analytics ? Math.max(1, ...analytics.monthly.map((month) => month.valuePaise)) : 1
  const maxService = analytics ? Math.max(1, ...analytics.topServices.map((service) => service.count)) : 1

  return <section className="customer-page">
    <PageHeading
      eyebrow="BUSINESS ANALYTICS"
      title="Business analytics"
      intro="Performance derived from your confirmed bookings, quotations and matched requests. Quotation value, confirmed booking value and money received are different measures and are never combined here."
      action={<div style={{ display: 'flex', gap: '0.5rem', alignItems: 'end', flexWrap: 'wrap' }}><Select label="Period" name="analyticsPeriod" value={String(months)} onChange={(event) => setMonths(Number(event.target.value))}><option value="3">Last 3 months</option><option value="6">Last 6 months</option><option value="12">Last 12 months</option></Select><Button variant="secondary" onClick={() => { window.location.href = '/api/v1/provider/reports/commitments.csv' }}>Export commitments (CSV)</Button></div>}
    />
    {state.error && <ErrorState description={state.error} onRetry={state.reload} />}
    {state.loading && <Spinner label="Calculating analytics" />}
    {analytics && <>
      <div className="provider-kpi-grid provider-kpi-grid--five">
        <Card className="provider-kpi"><span className="provider-kpi__label">Confirmed booking value</span><strong className="provider-kpi__value provider-kpi__value--accent">{formatPaise(analytics.confirmedValuePaise)}</strong><span className="provider-kpi__note">Contract value of active commitments.</span></Card>
        <Card className="provider-kpi"><span className="provider-kpi__label">Completed events</span><strong className="provider-kpi__value">{analytics.completedEvents}</strong><span className="provider-kpi__note">Active bookings whose event date has passed.</span></Card>
        <Card className="provider-kpi"><span className="provider-kpi__label">Average booking value</span><strong className="provider-kpi__value">{formatPaise(analytics.averageBookingPaise)}</strong><span className="provider-kpi__note">Across {analytics.activeBookings} active booking{analytics.activeBookings === 1 ? '' : 's'}.</span></Card>
        <Card className="provider-kpi"><span className="provider-kpi__label">Quotations submitted</span><strong className="provider-kpi__value">{analytics.quotationsSubmitted}</strong><span className="provider-kpi__note">{analytics.quotationsAccepted} linked to a confirmed booking.</span></Card>
        <Card className="provider-kpi"><span className="provider-kpi__label">Quotation acceptance rate</span><strong className="provider-kpi__value">{analytics.acceptanceRate === null ? '—' : `${analytics.acceptanceRate}%`}</strong><span className="provider-kpi__note">{analytics.acceptanceRate === null ? 'No submitted quotations yet.' : `${analytics.quotationsAccepted} of ${analytics.quotationsSubmitted} submitted quotations were accepted.`}</span></Card>
      </div>

      <div className="provider-overview-grid">
        <Card className="provider-panel">
          <div className="provider-panel__head"><div><h2>Booking value by event month</h2><p>Confirmed commitments grouped by the month the event takes place.</p></div></div>
          {analytics.monthly.every((month) => month.valuePaise === 0)
            ? <p className="provider-empty-inline">No confirmed booking value falls in this period yet. Analytics will populate as organisers accept quotations.</p>
            : <>
              <div className="chart" role="img" aria-label="Bar chart of confirmed booking value by month">
                {analytics.monthly.map((month) => <div className="chart__column" key={month.key}>
                  <span className="chart__value">{month.valuePaise > 0 ? formatCompactPaise(month.valuePaise) : ''}</span>
                  <div className="chart__track"><span className="chart__bar" style={{ height: `${Math.max(2, Math.round((month.valuePaise / peakMonth) * 100))}%` }} /></div>
                  <span className="chart__label">{month.label}</span>
                </div>)}
              </div>
              <p className="provider-footnote">Money received and outstanding receivables are not exposed to the professional workspace in this release, so only confirmed contract value is shown.</p>
            </>}
        </Card>

        <Card className="provider-panel">
          <div className="provider-panel__head"><div><h2>Most requested services</h2><p>Categories requested across your matched opportunities and invitations.</p></div></div>
          {analytics.topServices.length === 0
            ? <p className="provider-empty-inline">No requested services are available yet.</p>
            : <ul className="service-bars">
              {analytics.topServices.map((service) => <li key={service.name}>
                <div><span>{service.name}</span><strong>{service.count}</strong></div>
                <div className="service-bars__track"><span style={{ width: `${Math.round((service.count / maxService) * 100)}%` }} /></div>
              </li>)}
            </ul>}
        </Card>
      </div>

      <Card className="provider-panel">
        <div className="provider-panel__head"><div><h2>Customer relationships</h2><p>Repeat business across confirmed commitments.</p></div></div>
        <div className="provider-inline-stats">
          <div><span>Customers booked</span><strong>{analytics.totalCustomers}</strong></div>
          <div><span>Returning customers</span><strong>{analytics.repeatCustomers}</strong></div>
          <div><span>Confirmed bookings</span><strong>{analytics.activeBookings}</strong></div>
        </div>
        <p className="provider-footnote">A returning customer has more than one active commitment in this workspace. Customer identities stay private until the existing workflow shares them.</p>
      </Card>
    </>}
  </section>
}

export function ProviderExecutionPage() {
  const [searchParams] = useSearchParams()
  const focusId = searchParams.get('commitment')
  const state = useApiData(async () => {
    const [profile, commitments, assignments] = await Promise.all([
      profilesApi.getProviderProfile(),
      marketplaceApi.listProviderCommitments(),
      networkApi.listAssignments().catch(() => []),
    ])
    return { profile, commitments, assignments }
  }, [])
  const [stage, setStage] = useState<'ACTIVE' | 'ALL'>('ACTIVE')
  const today = todayIso()
  const commitments = (state.data?.commitments ?? [])
    .filter((commitment) => stage === 'ALL' || commitment.status === 'ACTIVE')
    .filter((commitment) => !focusId || commitment.id === focusId)
    .sort((a, b) => a.event_date.localeCompare(b.event_date))
  const isManager = state.data?.profile?.kind === 'MANAGER'

  return <section className="customer-page">
    <PageHeading
      eyebrow="EVENT OPERATIONS"
      title="Execution tracking"
      intro="A single view of contracted deliverables and crew progress for each confirmed booking. Progress is derived from real crew assignment records — milestones are never marked complete automatically."
      action={!focusId ? <div className="provider-filter-inline">
        <button type="button" className={stage === 'ACTIVE' ? 'chip chip--active' : 'chip'} onClick={() => setStage('ACTIVE')}>Active bookings</button>
        <button type="button" className={stage === 'ALL' ? 'chip chip--active' : 'chip'} onClick={() => setStage('ALL')}>Include released</button>
      </div> : <ButtonLink to={routes.provider.execution} variant="secondary">All events</ButtonLink>}
    />
    {state.error && <ErrorState description={state.error} onRetry={state.reload} />}
    {state.loading && <Spinner label="Loading execution records" />}
    {!state.loading && commitments.length === 0 && <EmptyState
      title={focusId ? 'This booking is not available' : 'No confirmed bookings to track'}
      description={focusId ? 'The booking may have been released or does not belong to this workspace.' : 'Execution tracking starts when an organiser confirms your quotation.'}
      action={<ButtonLink to={focusId ? routes.provider.execution : routes.provider.commitments}>{focusId ? 'Back to execution tracking' : 'View commitments'}</ButtonLink>}
    />}
    <div className="execution-list">
      {commitments.map((commitment) => <ExecutionCard key={commitment.id} commitment={commitment} assignments={state.data?.assignments ?? []} isManager={isManager} today={today} expanded={Boolean(focusId)} />)}
    </div>
  </section>
}

function ExecutionCard({ commitment, assignments, isManager, today, expanded }: {
  commitment: ApiCommitment
  assignments: Parameters<typeof assignmentProgress>[1]
  isManager: boolean
  today: string
  expanded: boolean
}) {
  const progress = assignmentProgress(commitment.id, assignments)
  const stage = commitmentStage(commitment, today)
  return <Card className={`execution-card ${expanded ? 'execution-card--focused' : ''}`} as="article">
    <div className="execution-card__head">
      <div>
        <span className="eyebrow">EVENT · {commitmentStageLabels[stage].toUpperCase()}</span>
        <h2>{commitment.event_name}</h2>
        <p>{formatShortDate(commitment.event_date)} · {formatPaise(commitment.total_paise)} · accepted {formatShortDate(commitment.accepted_at)}</p>
      </div>
      <Badge tone={stage === 'COMPLETED' ? 'success' : stage === 'RELEASED' ? 'neutral' : 'accent'}>{commitmentStageLabels[stage]}</Badge>
    </div>

    <div className="execution-card__columns">
      <div>
        <h3>Contracted deliverables</h3>
        <ul className="commitment-lines">{commitment.lines.map((line) => <li key={line.id}>
          <span>{line.title}<small>{line.package_key ? `Package · ${line.package_key}` : line.requirement_title}</small></span>
          <strong>{formatPaise(line.amount_paise)}</strong>
        </li>)}</ul>
      </div>
      <div>
        <h3>Crew progress</h3>
        <div className="progress progress--large" role="progressbar" aria-label={`Crew progress for ${commitment.event_name}`} aria-valuenow={progress.progress} aria-valuemin={0} aria-valuemax={100}>
          <span className="progress__bar" style={{ width: `${progress.progress}%` }} />
        </div>
        <p className="provider-footnote">{progress.total === 0 ? 'No crew assignments recorded.' : `${progress.completed} of ${progress.total} assignments complete · ${progress.accepted} in progress or accepted.`}</p>
        {progress.crew.length > 0
          ? <ul className="crew-list">{progress.crew.map((assignment) => <li key={assignment.id}>
            <div><strong>{assignment.worker_name}</strong><small>{assignment.role}</small></div>
            <Badge tone={assignment.status === 'COMPLETED' ? 'success' : assignment.status === 'DECLINED' || assignment.status === 'CANCELLED' ? 'warning' : 'neutral'}>{assignment.status.replaceAll('_', ' ').toLowerCase()}</Badge>
          </li>)}</ul>
          : <p className="provider-empty-inline">{isManager ? 'Assign crew from the Assignments page to start tracking on-site progress.' : 'Crew assignments will appear when the event team allocates them.'}</p>}
        {isManager && <div className="execution-card__actions"><Link className="text-link" to={`${routes.provider.assignments}?commitment=${commitment.id}`}>Manage assignments</Link></div>}
      </div>
    </div>
    <p className="provider-footnote">Preparation milestones, equipment readiness and customer approvals are not part of the current execution data model, so they are not shown.</p>
  </Card>
}

