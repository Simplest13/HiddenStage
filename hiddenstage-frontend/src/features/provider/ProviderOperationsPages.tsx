import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import { routes, providerQuotePath } from '../../app/routes/routePaths'
import { Badge, Button, ButtonLink, Card, EmptyState, ErrorState, Input, Modal, Select, Spinner, Textarea, useToast } from '../../shared/ui'
import { Icon } from '../../shared/ui/Icon'
import { marketplaceApi } from '../../shared/api/backend/marketplace'
import { networkApi } from '../../shared/api/backend/network'
import { profilesApi } from '../../shared/api/backend/profiles'
import { clearApiDataCache, useApiData } from '../../shared/api/backend/useApiData'
import {
  formatDate,
  formatPaise,
  formatShortDate,
  formatTimeRange,
  parseRupeesToPaise,
  revisionStatusLabels,
} from '../../shared/api/backend/format'
import type {
  ApiCommitment,
  ApiInvitation,
  ApiProviderOpportunity,
  ApiProviderService,
  ApiQuotation,
  ApiQuoteRevision,
} from '../../shared/api/backend/types'
import { isApiError } from '../../shared/api/client'
import { CommitmentStatusBadge, InvitationStatusBadge, QuoteBreakdown, RevisionStatusBadge } from '../marketplace/MarketplaceUI'
import { latestRevision } from '../../shared/api/backend/quoteSelection'
import { PageHeading, useCategories } from './providerUi'
import { assignmentProgress, commitmentStage, commitmentStageLabels, todayIso } from './providerWorkspace'

export function ManagerProcurementWorkspacePage() {
  const { eventId = '' } = useParams<{ eventId: string }>()
  const state = useApiData(() => marketplaceApi.getManagerEventWorkspace(eventId), [eventId])
  const invitations = state.data ?? []
  const invitation = invitations.find((item) => !item.historical) ?? invitations[0]
  const event = invitation?.event_detail

  if (state.loading) return <section className="customer-page"><Spinner label="Loading procurement workspace" /></section>
  if (state.error) return <section className="customer-page"><PageHeading eyebrow="PROCUREMENT WORKSPACE" title="Workspace unavailable" intro="This event workspace could not be loaded." /><ErrorState description={state.error} onRetry={state.reload} /></section>
  if (!invitation || !event) return <section className="customer-page"><PageHeading eyebrow="PROCUREMENT WORKSPACE" title="Workspace unavailable" intro="You do not have an invitation-scoped workspace for this event." /><EmptyState title="No authorized workspace" description="Only an invitation addressed to your Manager account can open this procurement workspace." action={<ButtonLink to={routes.provider.requests}>Review invitations</ButtonLink>} /></section>
  return <section className="customer-page">
    <PageHeading
      eyebrow="MANAGER PROCUREMENT WORKSPACE"
      title={event.name}
      intro="Review the authorized event brief and invitation scope. Acceptance is participation in procurement, not an award or commitment."
      action={<ButtonLink to={routes.provider.requests} variant="secondary">Back to invitations</ButtonLink>}
    />
    <div className="provider-overview-grid">
      <Card className="provider-panel">
        <div className="provider-panel__head"><div><h2>Event overview</h2><p>{event.event_type} · {event.city}, {event.state}</p></div><Badge tone={invitation.status === 'ACCEPTED' ? 'success' : 'warning'}>{invitation.status}</Badge></div>
        <p>{event.description || 'No additional event description was provided.'}</p>
        <p className="provider-footnote">{formatDate(event.event_date)} · {formatTimeRange(event.start_time, event.end_time)} · {event.guest_count} guests · {event.locality}</p>
        <p className="provider-footnote">Customer contact details and exact venue address are intentionally withheld.</p>
      </Card>
      <Card className="provider-panel"><div className="provider-panel__head"><div><h2>Participation history</h2><p>{invitations.length} invitation scope{invitations.length === 1 ? '' : 's'} returned by the server.</p></div></div><p>Each invitation is shown independently; historical records never expand the active scope.</p></Card>
    </div>
    {invitations.map((scope) => {
      const scopeEvent = scope.event_detail
      if (!scopeEvent) return null
      const requirements = scope.requirement
        ? (scopeEvent.requirements ?? []).filter((requirement) => requirement.id === scope.requirement)
        : (scopeEvent.requirements ?? [])
      return <Card className="provider-panel" key={scope.id}>
        <div className="provider-panel__head"><div><h2>Invitation scope</h2><p>Invitation ID: {scope.id}</p></div><Badge tone={scope.historical ? 'neutral' : scope.status === 'ACCEPTED' ? 'success' : 'warning'}>{scope.status}</Badge></div>
        {scope.historical ? <p>Historical participation is read-only. Requirements and commercial actions are unavailable.</p> : <>
          <p>{scope.message || 'No additional invitation message.'}</p>
          {scope.status === 'ACCEPTED' && <ButtonLink to={providerQuotePath(scopeEvent.id)}>Prepare quotation</ButtonLink>}
          <div className="opportunity-list">{requirements.map((requirement) => <article className="opportunity-card" key={`${scope.id}-${requirement.id}`}>
            <div className="opportunity-card__head"><div><span className="eyebrow">{requirement.category_name || requirement.category}</span><h3>{requirement.title}</h3><p>{requirement.description || 'No description provided.'}</p></div><Badge tone={requirement.status === 'OPEN' ? 'neutral' : 'warning'}>{requirement.status}</Badge></div>
            <p className="provider-footnote">Requirement ID: {requirement.id}</p>
            {requirement.budget_paise !== null && <p className="provider-footnote">Approved budget: {formatPaise(requirement.budget_paise)}</p>}
            {requirement.instructions && <p className="provider-footnote">Instructions: {requirement.instructions}</p>}
          </article>)}</div>
        </>}
      </Card>
    })}
    <Card className="provider-panel">
      <div className="provider-panel__head"><div><h2>Private provider network</h2><p>Use your existing manager-controlled network for internal preparation.</p></div><ButtonLink to={routes.provider.network} variant="secondary">Open provider network</ButtonLink></div>
      <p className="provider-empty-inline">No provider is assigned by opening this workspace. Quotations, commitments, payments and event execution remain separate workflows.</p>
    </Card>
  </section>
}

const statusFilterLabels = {
  ALL: 'All opportunities',
  UNQUOTED: 'Not quoted',
  DRAFTED: 'Quotation started',
  INVITED: 'Invited',
  ACCEPTED: 'Invitation accepted',
} as const

type OpportunityStatusFilter = keyof typeof statusFilterLabels

function requirementBudgetRange(opportunity: ApiProviderOpportunity) {
  const budgets = opportunity.requirements.map((requirement) => requirement.budget_paise).filter((value): value is number => value !== null)
  if (budgets.length === 0) return null
  const min = Math.min(...budgets)
  const max = Math.max(...budgets)
  return min === max ? formatPaise(min) : `${formatPaise(min)} – ${formatPaise(max)}`
}

function locationMapUrl(locality: string, city: string, state: string, pinCode?: string | null) {
  const query = [locality, city, state, pinCode].map((part) => part?.trim()).filter(Boolean).join(', ')
  return query ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}` : null
}

export function OpportunitiesPage() {
  const data = useApiData(() => marketplaceApi.listProviderOpportunities(), [])
  const opportunities: ApiProviderOpportunity[] = data.data ?? []
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('ALL')
  const [eventType, setEventType] = useState('ALL')
  const [city, setCity] = useState('ALL')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [budgetMin, setBudgetMin] = useState('')
  const [budgetMax, setBudgetMax] = useState('')
  const [status, setStatus] = useState<OpportunityStatusFilter>('ALL')
  const [sort, setSort] = useState<'DATE_ASC' | 'DATE_DESC' | 'BUDGET_DESC' | 'GUESTS_DESC' | 'NAME'>('DATE_ASC')

  const categories = useMemo(() => Array.from(new Set(opportunities.flatMap((opportunity) => opportunity.requirements.map((requirement) => requirement.category_name).filter(Boolean)))).sort(), [opportunities])
  const eventTypes = useMemo(() => Array.from(new Set(opportunities.map((opportunity) => opportunity.event_type).filter(Boolean))).sort(), [opportunities])
  const cities = useMemo(() => Array.from(new Set(opportunities.map((opportunity) => opportunity.city).filter(Boolean))).sort(), [opportunities])

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase()
    const minPaise = parseRupeesToPaise(budgetMin)
    const maxPaise = parseRupeesToPaise(budgetMax)
    return opportunities
      .filter((opportunity) => {
        if (query && !`${opportunity.name} ${opportunity.city} ${opportunity.locality} ${opportunity.event_type}`.toLowerCase().includes(query)) return false
        if (category !== 'ALL' && !opportunity.requirements.some((requirement) => requirement.category_name === category)) return false
        if (eventType !== 'ALL' && opportunity.event_type !== eventType) return false
        if (city !== 'ALL' && opportunity.city !== city) return false
        if (dateFrom && opportunity.event_date < dateFrom) return false
        if (dateTo && opportunity.event_date > dateTo) return false
        if (status === 'INVITED' && opportunity.invitation_status !== 'PENDING') return false
        if (status === 'ACCEPTED' && opportunity.invitation_status !== 'ACCEPTED') return false
        if (status === 'DRAFTED' && !opportunity.already_quoted) return false
        if (status === 'UNQUOTED' && opportunity.already_quoted) return false
        if (minPaise !== null || maxPaise !== null) {
          const budgets = opportunity.requirements.map((requirement) => requirement.budget_paise).filter((value): value is number => value !== null)
          if (budgets.length === 0) return false
          const floor = Math.min(...budgets)
          if (minPaise !== null && floor < minPaise) return false
          if (maxPaise !== null && floor > maxPaise) return false
        }
        return true
      })
      .sort((a, b) => {
        if (sort === 'DATE_DESC') return b.event_date.localeCompare(a.event_date)
        if (sort === 'BUDGET_DESC') {
          const budgetA = Math.max(0, ...a.requirements.map((requirement) => requirement.budget_paise ?? 0))
          const budgetB = Math.max(0, ...b.requirements.map((requirement) => requirement.budget_paise ?? 0))
          return budgetB - budgetA
        }
        if (sort === 'GUESTS_DESC') return b.guest_count - a.guest_count
        if (sort === 'NAME') return a.name.localeCompare(b.name)
        return a.event_date.localeCompare(b.event_date)
      })
  }, [opportunities, search, category, eventType, city, dateFrom, dateTo, budgetMin, budgetMax, status, sort])

  const hasFilters = Boolean(search || dateFrom || dateTo || budgetMin || budgetMax) || category !== 'ALL' || eventType !== 'ALL' || city !== 'ALL' || status !== 'ALL'
  function resetFilters() {
    setSearch(''); setCategory('ALL'); setEventType('ALL'); setCity('ALL')
    setDateFrom(''); setDateTo(''); setBudgetMin(''); setBudgetMax(''); setStatus('ALL')
  }

  return <section className="customer-page">
    <PageHeading
      eyebrow="BUSINESS DEVELOPMENT"
      title="Discover opportunities"
      intro="Open event requests matched to your declared services and coverage. Customer contact details and the exact venue stay private until the organiser chooses your quotation."
      action={<ButtonLink to={routes.provider.requests} variant="secondary">Invitations</ButtonLink>}
    />
    {data.loading && <Spinner label="Loading matched requests" />}
    {data.error && <ErrorState description={data.error} onRetry={data.reload} />}
    {!data.loading && !data.error && opportunities.length === 0 && <EmptyState
      title="No matched requests yet"
      description="Add the services you deliver and the PIN codes you cover. New public requests that match both will appear here."
      action={<ButtonLink to={routes.provider.services}>Review services &amp; pricing</ButtonLink>}
    />}

    {opportunities.length > 0 && <>
      <Card className="filter-panel">
        <div className="filter-panel__head">
          <div><strong>{filtered.length}</strong> of {opportunities.length} opportunities</div>
          {hasFilters && <Button type="button" size="sm" variant="quiet" onClick={resetFilters}>Clear filters</Button>}
        </div>
        <div className="filter-grid">
          <Input label="Search" name="opportunitySearch" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Event, city or type" />
          <Select label="Service category" name="opportunityCategory" value={category} onChange={(event) => setCategory(event.target.value)}>
            <option value="ALL">All categories</option>
            {categories.map((name) => <option key={name} value={name}>{name}</option>)}
          </Select>
          <Select label="Event type" name="opportunityType" value={eventType} onChange={(event) => setEventType(event.target.value)}>
            <option value="ALL">All event types</option>
            {eventTypes.map((name) => <option key={name} value={name}>{name}</option>)}
          </Select>
          <Select label="Location" name="opportunityCity" value={city} onChange={(event) => setCity(event.target.value)}>
            <option value="ALL">All cities</option>
            {cities.map((name) => <option key={name} value={name}>{name}</option>)}
          </Select>
          <Input label="Event date from" name="opportunityFrom" type="date" value={dateFrom} onChange={(event) => setDateFrom(event.target.value)} />
          <Input label="Event date to" name="opportunityTo" type="date" value={dateTo} onChange={(event) => setDateTo(event.target.value)} />
          <Input label="Budget from (₹)" name="budgetMin" inputMode="numeric" value={budgetMin} onChange={(event) => setBudgetMin(event.target.value.replace(/[^0-9]/g, ''))} />
          <Input label="Budget up to (₹)" name="budgetMax" inputMode="numeric" value={budgetMax} onChange={(event) => setBudgetMax(event.target.value.replace(/[^0-9]/g, ''))} />
          <Select label="Status" name="opportunityStatus" value={status} onChange={(event) => setStatus(event.target.value as OpportunityStatusFilter)}>
            {Object.entries(statusFilterLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </Select>
          <Select label="Sort by" name="opportunitySort" value={sort} onChange={(event) => setSort(event.target.value as typeof sort)}>
            <option value="DATE_ASC">Event date · soonest</option>
            <option value="DATE_DESC">Event date · latest</option>
            <option value="BUDGET_DESC">Highest budget</option>
            <option value="GUESTS_DESC">Largest event</option>
            <option value="NAME">Event name A–Z</option>
          </Select>
        </div>
        <p className="provider-footnote">Requests carry no posting date in the current data model, so results are ordered by event date by default only when that is requested. Budget filters compare the lowest budget in the request.</p>
      </Card>

      {filtered.length === 0
        ? <EmptyState title="No opportunities match these filters" description="Widen the date or budget range, or clear the filters to see every matched request." action={<Button type="button" variant="secondary" onClick={resetFilters}>Clear filters</Button>} />
        : <div className="opportunity-list">{filtered.map((opportunity) => <Card as="article" className="opportunity-card" key={opportunity.id}>
          <div className="opportunity-card__head">
            <div>
              <span className="eyebrow">{opportunity.event_type.toUpperCase()}</span>
              <h2>{opportunity.name}</h2>
              <p>{formatDate(opportunity.event_date)} · {formatTimeRange(opportunity.start_time, opportunity.end_time)} · {opportunity.guest_count} guests</p>
              {locationMapUrl(opportunity.locality, opportunity.city, opportunity.state, opportunity.pin_code)
                ? <a
                    className="opportunity-card__location"
                    href={locationMapUrl(opportunity.locality, opportunity.city, opportunity.state, opportunity.pin_code)!}
                    target="_blank"
                    rel="noreferrer noopener"
                    aria-label={`View ${opportunity.name} location on a map`}
                  >
                    <Icon name="mapPin" size={13} /> {opportunity.locality || 'Location'}, {opportunity.city}{opportunity.state ? `, ${opportunity.state}` : ''}
                  </a>
                : <p><Icon name="mapPin" size={13} /> Location not provided</p>}
            </div>
            <div className="opportunity-card__status">
              {opportunity.invitation_status === 'ACCEPTED' && <Badge tone="success">Invitation accepted</Badge>}
              {opportunity.invitation_status === 'PENDING' && <Badge tone="warning">Invited</Badge>}
              {opportunity.already_quoted && <Badge tone="neutral">{opportunity.latest_revision_status ? revisionStatusLabels[opportunity.latest_revision_status] : 'Quotation started'}</Badge>}
            </div>
          </div>
          <dl className="opportunity-card__facts">
            <div><dt>Budget</dt><dd>{requirementBudgetRange(opportunity) ?? 'Not disclosed'}</dd></div>
            <div><dt>Requested services</dt><dd>{opportunity.requirements.length}</dd></div>
            <div><dt>Guests</dt><dd>{opportunity.guest_count}</dd></div>
          </dl>
          <details className="opportunity-card__details">
            <summary>View request details</summary>
            <div className="opportunity-card__requirements">
              {opportunity.requirements.map((requirement) => <div key={requirement.id}>
                <strong>{requirement.title}</strong>
                <span>{requirement.category_name} · {requirement.budget_paise === null ? 'No budget given' : `Budget ${formatPaise(requirement.budget_paise)}`}</span>
                {requirement.description && <p>{requirement.description}</p>}
                {requirement.instructions && <p className="provider-footnote">Instructions: {requirement.instructions}</p>}
              </div>)}
            </div>
          </details>
          <div className="opportunity-card__actions">
            <ButtonLink to={providerQuotePath(opportunity.id)}>{opportunity.already_quoted ? 'Continue quotation' : 'Prepare quotation'}</ButtonLink>
            {opportunity.invitation_status === 'PENDING' && <ButtonLink to={routes.provider.requests} variant="quiet">Respond to invitation</ButtonLink>}
          </div>
        </Card>)}</div>}
    </>}
  </section>
}

export function ServicesPage() {
  const { showToast } = useToast()
  const categoriesState = useCategories()
  const data = useApiData(() => profilesApi.listProviderServices(), [])
  const services: ApiProviderService[] = data.data ?? []
  const categories = categoriesState.data ?? []
  const available = categories.filter((category) => !services.some((service) => service.category === category.code))
  const [newCategory, setNewCategory] = useState('')
  const [error, setError] = useState('')
  const [editing, setEditing] = useState<ApiProviderService | null>(null)
  const [hiding, setHiding] = useState<ApiProviderService | null>(null)
  const [busy, setBusy] = useState(false)
  const [search, setSearch] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('ALL')
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'HIDDEN'>('ALL')

  async function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!newCategory) { setError('Choose a category to add.'); return }
    setBusy(true); setError('')
    try {
      await profilesApi.createProviderService({ category: newCategory })
      setNewCategory('')
      showToast('Service added. Add a title and price so organisers understand it.', 'success')
      data.reload()
    } catch (caught) { setError(caught instanceof Error ? caught.message : 'Could not add that service.') } finally { setBusy(false) }
  }

  async function toggleActive(service: ApiProviderService, hide: boolean) {
    setBusy(true)
    try {
      await profilesApi.updateProviderService(service.id, { is_active: !hide })
      showToast(hide ? 'Service hidden from organisers.' : 'Service visible to organisers.', 'success')
      setHiding(null)
      data.reload()
    } catch (caught) {
      showToast(caught instanceof Error ? caught.message : 'Could not update this service.', 'error')
    } finally { setBusy(false) }
  }

  const filtered = useMemo(() => services.filter((service) => {
    const query = search.trim().toLowerCase()
    if (query && !`${service.title} ${service.category_name} ${service.description}`.toLowerCase().includes(query)) return false
    if (categoryFilter !== 'ALL' && service.category !== categoryFilter) return false
    if (statusFilter === 'ACTIVE' && !service.is_active) return false
    if (statusFilter === 'HIDDEN' && service.is_active) return false
    return true
  }), [services, search, categoryFilter, statusFilter])
  const activeCount = services.filter((service) => service.is_active).length

  return <section className="customer-page">
    <PageHeading
      eyebrow="TEAM & RESOURCES"
      title="Services &amp; pricing"
      intro="A service category is what you do; a service listing is how you sell it. Keep one clear, priced offer per category so organisers can judge fit before inviting you."
      action={<ButtonLink to={routes.provider.profile} variant="secondary">Business profile</ButtonLink>}
    />
    {data.error && <ErrorState description={data.error} onRetry={data.reload} />}
    {data.loading && <Spinner label="Loading services" />}
    {!data.loading && services.length === 0 && <EmptyState title="No services yet" description="Add a service category so organisers can find you. You can refine the title, description and starting price at any time." />}

    {services.length > 0 && <>
      <div className="provider-inline-stats">
        <div><span>Listed services</span><strong>{services.length}</strong></div>
        <div><span>Visible to organisers</span><strong>{activeCount}</strong></div>
        <div><span>Hidden</span><strong>{services.length - activeCount}</strong></div>
      </div>
      <Card className="filter-panel">
        <div className="filter-grid filter-grid--compact">
          <Input label="Search services" name="serviceSearch" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Title, category or description" />
          <Select label="Category" name="serviceCategoryFilter" value={categoryFilter} onChange={(event) => setCategoryFilter(event.target.value)}>
            <option value="ALL">All categories</option>
            {services.map((service) => <option key={service.category} value={service.category}>{service.category_name}</option>)}
          </Select>
          <Select label="Visibility" name="serviceStatusFilter" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value as typeof statusFilter)}>
            <option value="ALL">All services</option>
            <option value="ACTIVE">Visible only</option>
            <option value="HIDDEN">Hidden only</option>
          </Select>
        </div>
      </Card>

      {filtered.length === 0
        ? <EmptyState title="No services match these filters" description="Try a different category or clear the search to see every service." action={<Button type="button" variant="secondary" onClick={() => { setSearch(''); setCategoryFilter('ALL'); setStatusFilter('ALL') }}>Clear filters</Button>} />
        : <div className="service-manage-list">{filtered.map((service) => <Card className={`service-manage ${service.is_active ? '' : 'service-manage--inactive'}`} key={service.id}>
          <div>
            <div className="service-manage__title"><h3>{service.title || service.category_name}</h3><Badge tone={service.is_active ? 'success' : 'neutral'}>{service.is_active ? 'Visible' : 'Hidden'}</Badge></div>
            <small>{service.category_name} · {service.base_price_paise !== null ? `from ${formatPaise(service.base_price_paise)}` : 'price on request'}</small>
            {service.description && <p>{service.description}</p>}
          </div>
          <div className="service-manage__actions">
            <Button type="button" size="sm" variant="quiet" onClick={() => setEditing(service)}>Edit</Button>
            {service.is_active
              ? <Button type="button" size="sm" variant="quiet" onClick={() => setHiding(service)}>Hide</Button>
              : <Button type="button" size="sm" variant="quiet" disabled={busy} onClick={() => void toggleActive(service, false)}>Show</Button>}
          </div>
        </Card>)}</div>}
    </>}

    <Card className="customer-form">
      <h2>Add a service category</h2>
      <p className="provider-footnote">Choose the catalogue category that best matches the work. Specialised offers within the same category belong in the service title and description, so you do not need a new category for every package.</p>
      {available.length === 0
        ? <p className="muted-note">You offer every category in the catalogue.</p>
        : <form className="inline-form" onSubmit={add}>
          <Select label="Category" name="newCategory" value={newCategory} onChange={(event) => setNewCategory(event.target.value)}>
            <option value="">Choose a category</option>
            {available.map((category) => <option key={category.code} value={category.code}>{category.name}</option>)}
          </Select>
          <Button type="submit" disabled={busy}>{busy ? 'Adding…' : 'Add service'}</Button>
        </form>}
      {error && <p className="customer-error" role="alert">{error}</p>}
    </Card>
    <p className="provider-footnote">Pricing model, capacity, per-service coverage and per-service portfolio are not stored by the current service model. Quotations carry the per-event detail instead.</p>

    {editing && <ServiceDialog service={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); data.reload(); showToast('Service updated.', 'success') }} />}
    <Modal open={Boolean(hiding)} title="Hide this service?" onClose={() => setHiding(null)}>
      <p>Hidden services are removed from organiser matching and your public profile. Existing quotations and bookings are not affected.</p>
      <div className="modal-actions">
        <Button type="button" variant="secondary" disabled={busy} onClick={() => setHiding(null)}>Cancel</Button>
        <Button type="button" disabled={busy} onClick={() => hiding && void toggleActive(hiding, true)}>{busy ? 'Hiding…' : 'Hide service'}</Button>
      </div>
    </Modal>
  </section>
}

export function ServiceDialog({ service, onClose, onSaved }: { service: ApiProviderService; onClose: () => void; onSaved: () => void }) {
  const [title, setTitle] = useState(service.title)
  const [description, setDescription] = useState(service.description)
  const [price, setPrice] = useState(service.base_price_paise === null ? '' : String(service.base_price_paise / 100))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  return <Modal open title={`Edit ${service.category_name}`} onClose={onClose}>
    <div className="modal-stack">
      <Input label="Service title" name="serviceTitle" value={title} onChange={(event) => setTitle(event.target.value)} placeholder={service.category_name} />
      <Textarea label="Description" name="serviceDescription" rows={3} maxLength={1000} value={description} onChange={(event) => setDescription(event.target.value)} hint="What is included, the event formats you cover and anything that sets this offer apart." />
      <Input label="Typical starting price in ₹ (optional)" name="servicePrice" inputMode="decimal" value={price} onChange={(event) => setPrice(event.target.value.replace(/[^0-9.]/g, ''))} hint="A guide only — quotes are prepared per event." />
      {error && <p className="customer-error" role="alert">{error}</p>}
      <div className="modal-actions">
        <Button type="button" variant="secondary" onClick={onClose} disabled={saving}>Cancel</Button>
        <Button type="button" disabled={saving} onClick={async () => {
          setSaving(true); setError('')
          try {
            await profilesApi.updateProviderService(service.id, { title: title.trim(), description: description.trim(), base_price_paise: parseRupeesToPaise(price) })
            onSaved()
          } catch (caught) { setError(caught instanceof Error ? caught.message : 'Could not save this service.') } finally { setSaving(false) }
        }}>{saving ? 'Saving…' : 'Save service'}</Button>
      </div>
    </div>
  </Modal>
}

const invitationTabs = ['PENDING', 'ACCEPTED', 'DECLINED', 'ALL'] as const
type InvitationTab = typeof invitationTabs[number]

export function InboxPage() {
  const { showToast } = useToast()
  const data = useApiData(() => marketplaceApi.listProviderInvitations(), [])
  const invitations = data.data ?? []
  const [pendingId, setPendingId] = useState('')
  const [error, setError] = useState('')
  const [tab, setTab] = useState<InvitationTab>('ALL')
  const [sort, setSort] = useState<'NEWEST' | 'DEADLINE'>('NEWEST')
  const filtered = useMemo(() => {
    const scoped = tab === 'ALL' ? invitations : invitations.filter((item) => item.status === tab)
    return [...scoped].sort((a, b) => {
      if (sort === 'DEADLINE') return (a.expires_at ?? '9999').localeCompare(b.expires_at ?? '9999')
      return b.created_at.localeCompare(a.created_at)
    })
  }, [invitations, tab, sort])
  const countFor = (value: InvitationTab) => value === 'ALL' ? invitations.length : invitations.filter((item) => item.status === value).length

  async function respond(invitation: ApiInvitation, accept: boolean) {
    setPendingId(invitation.id); setError('')
    try {
      await marketplaceApi.respondToInvitation(invitation.id, accept)
      showToast(accept ? 'Invitation accepted. You can now prepare a quotation.' : 'Invitation declined.', 'success')
      clearApiDataCache()
      data.reload()
    } catch (caught) { setError(caught instanceof Error ? caught.message : 'Could not respond to this invitation.') } finally { setPendingId('') }
  }

  return <section className="customer-page">
    <PageHeading eyebrow="BUSINESS DEVELOPMENT" title="Invitations" intro="An invitation means an organiser has read your profile and wants a quotation for a specific event. Respond before the window closes." />
    {error && <p className="customer-error" role="alert">{error}</p>}
    {data.error && <ErrorState description={data.error} onRetry={data.reload} />}
    {data.loading && <Spinner label="Loading invitations" />}
    {!data.loading && invitations.length === 0 && <EmptyState title="No invitations yet" description="Complete your profile, services and coverage so matching organisers can find you." action={<ButtonLink to={routes.provider.profile}>Edit your profile</ButtonLink>} />}
    {invitations.length > 0 && <>
      <div className="toolbar-row">
        <div className="segment-control" role="group" aria-label="Filter invitations">
          {invitationTabs.map((value) => <button key={value} type="button" aria-pressed={tab === value} className={tab === value ? 'segment-control__active' : ''} onClick={() => setTab(value)}>
            {value === 'ALL' ? 'All' : value.charAt(0) + value.slice(1).toLowerCase()} ({countFor(value)})
          </button>)}
        </div>
        <Select label="Sort" name="invitationSort" value={sort} onChange={(event) => setSort(event.target.value as typeof sort)}>
          <option value="NEWEST">Newest first</option>
          <option value="DEADLINE">Response deadline</option>
        </Select>
      </div>
      {filtered.length === 0 && <EmptyState title="Nothing in this view" description="Try another status filter to see the rest of your invitations." />}
      <div className="invitation-cards">{filtered.map((invitation) => <Card className="invitation-card" key={invitation.id}>
        <div className="invitation-card__head">
          <div>
            <span className="eyebrow">EVENT INVITATION</span>
            <h2>{invitation.event_name}</h2>
            {invitation.event_detail && <p>{formatDate(invitation.event_detail.event_date)} · {formatTimeRange(invitation.event_detail.start_time, invitation.event_detail.end_time)} · {invitation.event_detail.guest_count} guests · {invitation.event_detail.locality}, {invitation.event_detail.city} {invitation.event_detail.pin_code}</p>}
          </div>
          <InvitationStatusBadge status={invitation.status} />
        </div>
        <div className="invitation-card__meta">
          {invitation.requirement_title && <span><strong>Requested service:</strong> {invitation.requirement_title}</span>}
          {invitation.expires_at && <span className={invitation.status === 'PENDING' ? 'invitation-card__deadline' : undefined}><strong>{invitation.status === 'PENDING' ? 'Respond by:' : 'Response window:'}</strong> {formatShortDate(invitation.expires_at)}</span>}
          <span><strong>Received:</strong> {formatShortDate(invitation.created_at)}</span>
        </div>
        {invitation.message && <blockquote className="invitation-card__message">“{invitation.message}”</blockquote>}
        {invitation.event_detail && <div className="invitation-card__requirements">
          <h3>Services in this request</h3>
          <ul>{invitation.event_detail.requirements.map((requirement) => <li key={requirement.id}>
            <span>{requirement.title}</span>
            <small>{requirement.budget_paise === null ? 'No budget given' : `Budget ${formatPaise(requirement.budget_paise)}`} · {requirement.status.toLowerCase()}</small>
          </li>)}</ul>
        </div>}
        <div className="invitation-card__actions">
          {invitation.status === 'PENDING' && <>
            <Button type="button" variant="secondary" disabled={pendingId === invitation.id} onClick={() => void respond(invitation, false)}>Decline</Button>
            <Button type="button" disabled={pendingId === invitation.id} onClick={() => void respond(invitation, true)}>{pendingId === invitation.id ? 'Saving…' : 'Accept and quote'}</Button>
          </>}
          {invitation.status === 'ACCEPTED' && <ButtonLink to={providerQuotePath(invitation.event)}>Prepare quotation</ButtonLink>}
          {invitation.status === 'DECLINED' && <span className="muted-note">You declined this invitation.</span>}
          {invitation.status === 'WITHDRAWN' && <span className="muted-note">The organiser withdrew this invitation.</span>}
          {invitation.status === 'EXPIRED' && <span className="muted-note">This invitation expired before a response.</span>}
        </div>
      </Card>)}</div>
    </>}
  </section>
}

export function QuotationsPage() {
  const data = useApiData(() => marketplaceApi.listProviderQuotations(), [])
  const quotations = data.data ?? []
  const [filter, setFilter] = useState<'ALL' | 'OPEN' | 'WITHDRAWN'>('ALL')
  const [search, setSearch] = useState('')
  const visible = quotations.filter((quotation) => {
    if (filter !== 'ALL' && quotation.status !== filter) return false
    if (search.trim() && !quotation.event_name.toLowerCase().includes(search.trim().toLowerCase())) return false
    return true
  })

  return <section className="customer-page">
    <PageHeading eyebrow="BUSINESS DEVELOPMENT" title="Quotations" intro="A submitted revision is what the organiser reviews. Revisions keep the full history of what changed; submitted revisions are locked." action={<ButtonLink to={routes.provider.requests} variant="secondary">Invitations</ButtonLink>} />
    {data.error && <ErrorState description={data.error} onRetry={data.reload} />}
    {data.loading && <Spinner label="Loading quotations" />}
    {!data.loading && quotations.length === 0 && <EmptyState title="No quotations yet" description="Accept an invitation or quote a matched request, then prepare a quotation against the organiser’s brief." action={<ButtonLink to={routes.provider.requests}>Open invitations</ButtonLink>} />}
    {quotations.length > 0 && <div className="toolbar-row">
      <div className="segment-control" role="group" aria-label="Filter quotations">
        {(['ALL', 'OPEN', 'WITHDRAWN'] as const).map((value) => <button key={value} type="button" aria-pressed={filter === value} className={filter === value ? 'segment-control__active' : ''} onClick={() => setFilter(value)}>
          {value === 'ALL' ? 'All' : value === 'OPEN' ? 'Open' : 'Withdrawn'} ({value === 'ALL' ? quotations.length : quotations.filter((quotation) => quotation.status === value).length})
        </button>)}
      </div>
      <Input label="Search events" name="quotationSearch" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Event name" />
    </div>}
    {visible.length === 0 && quotations.length > 0 && <EmptyState title="No quotations in this view" description="Try another status or clear the search." action={<Button type="button" variant="secondary" onClick={() => { setFilter('ALL'); setSearch('') }}>Clear filters</Button>} />}
    <div className="quote-list">{visible.map((quotation) => {
      const latest = latestRevision(quotation)
      const active = quotation.revisions.find((revision) => revision.id === quotation.current_revision) ?? latest
      const revisionHistory = [...quotation.revisions].sort((a, b) => b.revision_number - a.revision_number)
      return <Card className="provider-quote-row" key={quotation.id}>
        <div className="provider-quote-row__head">
          <div>
            <span className="eyebrow">{quotation.status === 'WITHDRAWN' ? 'WITHDRAWN' : 'QUOTATION'}</span>
            <h2>{quotation.event_name}</h2>
            <p>{quotation.event_date ? `${formatShortDate(quotation.event_date)} · ` : ''}{quotation.revisions.length} revision{quotation.revisions.length === 1 ? '' : 's'}{latest?.valid_until ? ` · valid until ${formatShortDate(latest.valid_until)}` : ''}</p>
          </div>
          <div className="provider-quote-row__amount"><strong>{formatPaise(latest?.total_paise ?? 0)}</strong>{latest && <RevisionStatusBadge status={latest.status} />}</div>
        </div>
        {latest && <QuoteBreakdown revision={latest} />}
        <details className="revision-history">
          <summary>Revision history <span>{quotation.revisions.length}</span></summary>
          <table className="revision-table">
            <thead><tr><th scope="col">Revision</th><th scope="col">Submitted</th><th scope="col">Total</th><th scope="col">Status</th><th scope="col">Valid until</th><th scope="col">Detail</th></tr></thead>
            <tbody>{revisionHistory.map((revision) => <tr key={revision.id} className={revision.id === active?.id ? 'revision-row--active' : undefined}>
              <td>#{revision.revision_number}{revision.id === active?.id && <span className="revision-current">Current</span>}</td>
              <td>{revision.submitted_at ? formatShortDate(revision.submitted_at) : 'Not submitted'}</td>
              <td>{formatPaise(revision.total_paise)}</td>
              <td><RevisionStatusBadge status={revision.status} /></td>
              <td>{revision.valid_until ? formatShortDate(revision.valid_until) : '—'}</td>
              <td><details className="revision-inline"><summary>View</summary><QuoteBreakdown revision={revision} /></details></td>
            </tr>)}</tbody>
          </table>
        </details>
        <div className="provider-quote-row__actions">
          <Link className="text-link" to={providerQuotePath(quotation.event)}>View request</Link>
          <div>
            {quotation.status === 'OPEN' && <ButtonLink to={providerQuotePath(quotation.event)} size="sm" variant="secondary">{latest?.status === 'SUBMITTED' ? 'Revise quote' : 'Continue quote'}</ButtonLink>}
            {quotation.status === 'OPEN' && latest?.status === 'SUBMITTED' && <Button type="button" size="sm" variant="quiet" onClick={() => void marketplaceApi.withdrawQuotation(quotation.id).then(() => data.reload())}>Withdraw</Button>}
          </div>
        </div>
      </Card>
    })}</div>
  </section>
}

type DraftItem = {
  requirementId: string
  include: boolean
  kind: 'LINE' | 'PACKAGE'
  packageKey: string
  title: string
  description: string
  quantity: string
  unitPrice: string
}

function lineTotal(item: DraftItem) {
  const quantity = Number(item.quantity)
  if (!Number.isFinite(quantity) || quantity <= 0) return 0
  return Math.round(quantity * (parseRupeesToPaise(item.unitPrice) ?? 0))
}

export function QuoteEditorPage() {
  const { eventId = '' } = useParams()
  const { showToast } = useToast()
  const data = useApiData(async () => {
    const [opportunities, invitations, quotations] = await Promise.all([
      marketplaceApi.listProviderOpportunities(),
      marketplaceApi.listProviderInvitations(),
      marketplaceApi.listProviderQuotations(),
    ])
    return { opportunities, invitations, quotations }
  }, [eventId])
  const invitation = (data.data?.invitations ?? []).find((item) => item.event === eventId)
  const opportunity = (data.data?.opportunities ?? []).find((item) => item.id === eventId)
  const quotation: ApiQuotation | undefined = (data.data?.quotations ?? []).find((item) => item.event === eventId)
  const draftRevision: ApiQuoteRevision | undefined = quotation?.revisions.find((revision) => revision.status === 'DRAFT')
  const [items, setItems] = useState<DraftItem[]>([])
  const [notes, setNotes] = useState('')
  const [validUntil, setValidUntil] = useState(() => new Date(Date.now() + 14 * 86_400_000).toISOString().slice(0, 10))
  const [dateBounds] = useState(() => ({
    min: new Date().toISOString().slice(0, 10),
    max: new Date(Date.now() + 90 * 86_400_000).toISOString().slice(0, 10),
  }))
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')

  const brief = invitation?.event_detail ?? opportunity ?? quotation?.event_detail
  const eventName = invitation?.event_name ?? opportunity?.name ?? quotation?.event_name ?? 'Matched request'
  const requirements = useMemo(() => brief?.requirements ?? [], [brief])
  const openRequirements = useMemo(() => requirements.filter((requirement) => requirement.status === 'OPEN'), [requirements])
  useEffect(() => {
    if (!requirements.length) return
    setItems((current) => current.length ? current : requirements.map((requirement) => ({
      requirementId: requirement.id,
      include: false,
      kind: 'LINE',
      packageKey: '',
      title: requirement.title,
      description: '',
      quantity: '1',
      unitPrice: '',
    })))
  }, [requirements])
  useEffect(() => {
    if (!draftRevision) return
    setNotes(draftRevision.notes)
    if (draftRevision.valid_until) setValidUntil(draftRevision.valid_until)
    if (draftRevision.items.length) {
      setItems(requirements.map((requirement) => {
        const saved = draftRevision.items.find((item) => item.requirement === requirement.id)
        return {
          requirementId: requirement.id,
          include: Boolean(saved),
          kind: saved?.kind ?? 'LINE',
          packageKey: saved?.package_key ?? '',
          title: saved?.title ?? requirement.title,
          description: saved?.description ?? '',
          quantity: '1',
          unitPrice: saved ? String(saved.amount_paise / 100) : '',
        }
      }))
    }
  }, [draftRevision, requirements])

  function updateItem(requirementId: string, field: keyof DraftItem, value: string | boolean) {
    setItems((current) => current.map((item) => item.requirementId === requirementId ? { ...item, [field]: value } : item))
  }

  function payload(selected: DraftItem[]) {
    return selected.map((item) => ({
      requirement_id: item.requirementId,
      kind: item.kind,
      package_key: item.kind === 'PACKAGE' ? item.packageKey.trim() : '',
      title: item.title.trim() || 'Service',
      description: item.description.trim(),
      amount_paise: lineTotal(item),
    }))
  }

  async function ensureDraft() {
    if (!quotation) throw new Error('Start the quotation first.')
    if (draftRevision) return draftRevision
    return marketplaceApi.createRevision(quotation.id)
  }

  async function saveDraft() {
    setBusy('save'); setError('')
    try {
      const selected = items.filter((item) => item.include)
      if (selected.some((item) => item.kind === 'PACKAGE' && !item.packageKey.trim())) {
        setError('Enter a package name for every package line.')
        setBusy('')
        return
      }
      const revision = await ensureDraft()
      await marketplaceApi.updateRevision(quotation!.id, revision.id, {
        notes: notes.trim(),
        valid_until: validUntil,
        items: payload(selected),
      })
      showToast('Draft quotation saved.', 'success')
      data.reload()
    } catch (caught) {
      setError(isApiError(caught) ? caught.message : caught instanceof Error ? caught.message : 'Could not save the quotation.')
    } finally { setBusy('') }
  }

  async function submit() {
    const chosen = items.filter((item) => item.include)
    if (!chosen.length) { setError('Select at least one service and add a price.'); return }
    if (chosen.some((item) => item.kind === 'PACKAGE' && !item.packageKey.trim())) { setError('Enter a package name for every selected package line.'); return }
    if (chosen.some((item) => lineTotal(item) <= 0)) { setError('Every selected service needs a quantity and unit price greater than zero.'); return }
    if (!validUntil) { setError('Choose how long this quotation is valid.'); return }
    setBusy('submit'); setError('')
    try {
      const revision = await ensureDraft()
      await marketplaceApi.updateRevision(quotation!.id, revision.id, {
        notes: notes.trim(),
        valid_until: validUntil,
        items: payload(chosen),
      })
      await marketplaceApi.submitRevision(quotation!.id, revision.id)
      showToast('Quotation submitted. The organiser can now review it.', 'success')
      data.reload()
    } catch (caught) {
      if (isApiError(caught)) setError(caught.message)
      else setError(caught instanceof Error ? caught.message : 'Could not submit the quotation.')
    } finally { setBusy('') }
  }

  if (data.loading) return <section className="customer-page"><Spinner label="Loading the request" /></section>
  if (data.error) return <section className="customer-page"><ErrorState description={data.error} onRetry={data.reload} /></section>
  if (!invitation && !opportunity && !quotation) return <section className="customer-page"><EmptyState title="This request is not available" description="This event is not matched to your services and coverage, and you have not been invited to it." action={<ButtonLink to={routes.provider.opportunities}>Back to opportunities</ButtonLink>} /></section>
  if (!opportunity && !quotation && invitation && invitation.status !== 'ACCEPTED') return <section className="customer-page">
    <PageHeading eyebrow="QUOTATION" title="Accept the invitation first" intro="The organiser asked you to quote, but the invitation is not accepted yet." />
    <ButtonLink to={routes.provider.requests}>Respond to the invitation</ButtonLink>
  </section>

  const total = items.filter((item) => item.include).reduce((sum, item) => sum + lineTotal(item), 0)
  const latestSubmitted = quotation?.revisions.find((revision) => revision.status === 'SUBMITTED')
  const history = quotation ? [...quotation.revisions].sort((a, b) => b.revision_number - a.revision_number) : []

  return <section className="customer-page">
    <PageHeading
      eyebrow="QUOTATION"
      title={eventName}
      intro={brief ? `${formatDate(brief.event_date)} · ${formatTimeRange(brief.start_time, brief.end_time)} · ${brief.guest_count} guests · ${brief.city}${'pin_code' in brief ? ` ${brief.pin_code}` : ''}` : 'Prepare your quotation against the organiser’s brief.'}
      action={<ButtonLink to={routes.provider.quotes} variant="secondary">All quotations</ButtonLink>}
    />

    {brief && (
      <Card className="request-overview-card">
        <div className="request-overview-card__head">
          <div>
            <span className="eyebrow">EVENT SPECIFICATION & BRIEF</span>
            <h2>{brief.name || eventName}</h2>
          </div>
          {brief.event_type && <Badge tone="neutral">{brief.event_type}</Badge>}
        </div>

        <div className="request-overview-grid">
          <div className="request-overview-item">
            <span className="request-overview-label">Date & Timing</span>
            <strong className="request-overview-val">
              {formatDate(brief.event_date)}
              {brief.end_date && brief.end_date !== brief.event_date ? ` to ${formatDate(brief.end_date)}` : ''}
              {brief.start_time ? ` · ${formatTimeRange(brief.start_time, brief.end_time)}` : ''}
            </strong>
          </div>

          <div className="request-overview-item">
            <span className="request-overview-label">Location</span>
            <strong className="request-overview-val">
              {[brief.locality, brief.city, 'state' in brief ? brief.state : '', 'pin_code' in brief ? brief.pin_code : ''].filter(Boolean).join(', ') || 'Venue shared upon confirmation'}
            </strong>
          </div>

          <div className="request-overview-item">
            <span className="request-overview-label">Expected Attendance</span>
            <strong className="request-overview-val">{brief.guest_count} guests</strong>
          </div>
        </div>

        {brief.description && (
          <div className="request-overview-section">
            <span className="request-overview-label">About the Event</span>
            <p className="request-overview-text">{brief.description}</p>
          </div>
        )}

        {invitation?.message && (
          <div className="request-overview-section">
            <span className="request-overview-label">Personal Message from Organiser</span>
            <blockquote className="invitation-card__message">“{invitation.message}”</blockquote>
          </div>
        )}

        {requirements.length > 0 && (
          <div className="request-overview-section">
            <span className="request-overview-label">Requested Services & Scope</span>
            <div className="request-overview-services">
              {requirements.map((req) => (
                <div className="request-service-pill" key={req.id}>
                  <div className="request-service-pill__top">
                    <span className="request-service-pill__title">
                      <strong>{req.title}</strong>
                      {('category_name' in req && req.category_name) ? (
                        <small className="request-service-pill__cat">{req.category_name}{'custom_service_name' in req && req.custom_service_name ? ` (${req.custom_service_name})` : ''}</small>
                      ) : null}
                    </span>
                    <span className="request-service-pill__budget">
                      {req.budget_paise != null ? `Budget: ${formatPaise(req.budget_paise)}` : 'No budget specified'}
                    </span>
                  </div>
                  {('description' in req && req.description) ? (
                    <p className="request-service-pill__detail"><strong>Brief:</strong> {req.description}</p>
                  ) : null}
                  {('instructions' in req && req.instructions) ? (
                    <p className="request-service-pill__detail"><strong>Instructions:</strong> {req.instructions}</p>
                  ) : null}
                </div>
              ))}
            </div>
          </div>
        )}
      </Card>
    )}

    {opportunity && invitation?.status !== 'ACCEPTED' && !quotation && <p className="form-note">This request matches your declared services and coverage, so you can quote it directly. The customer’s contact details appear only after they choose your quotation.</p>}

    {!quotation && <Card className="customer-form">
      <h2>Start a quotation</h2>
      <p className="detail-card__hint">A quotation starts as a draft revision only you can see. The organiser sees it when you submit.</p>
      <div className="customer-form__actions"><Button type="button" disabled={busy === 'start'} onClick={async () => {
        setBusy('start'); setError('')
        try { await marketplaceApi.createQuotation(eventId); showToast('Quotation started. Add your prices.', 'success'); data.reload() }
        catch (caught) { setError(caught instanceof Error ? caught.message : 'Could not start the quotation.') }
        finally { setBusy('') }
      }}>{busy === 'start' ? 'Starting…' : 'Start quotation'}</Button></div>
      {error && <p className="customer-error" role="alert">{error}</p>}
    </Card>}

    {quotation && history.length > 0 && <Card className="provider-panel">
      <div className="provider-panel__head"><div><h2>Quotation history</h2><p>Submitted revisions are locked; changes create a new revision.</p></div></div>
      <table className="revision-table">
        <thead><tr><th scope="col">Revision</th><th scope="col">Created</th><th scope="col">Submitted</th><th scope="col">Total</th><th scope="col">Status</th><th scope="col">Valid until</th></tr></thead>
        <tbody>{history.map((revision) => <tr key={revision.id} className={revision.id === draftRevision?.id ? 'revision-row--active' : undefined}>
          <td>#{revision.revision_number}{revision.id === draftRevision?.id && <span className="revision-current">Draft</span>}</td>
          <td>{formatShortDate(revision.created_at)}</td>
          <td>{revision.submitted_at ? formatShortDate(revision.submitted_at) : '—'}</td>
          <td>{formatPaise(revision.total_paise)}</td>
          <td><RevisionStatusBadge status={revision.status} /></td>
          <td>{revision.valid_until ? formatShortDate(revision.valid_until) : '—'}</td>
        </tr>)}</tbody>
      </table>
    </Card>}

    {quotation && latestSubmitted && !draftRevision && <Card className="submitted-quote">
      <div className="submitted-quote__head">
        <div><span className="eyebrow">SUBMITTED</span><h2>Revision {latestSubmitted.revision_number} is with the organiser</h2><p>They can compare it with other quotations and choose the services they want.</p></div>
        <RevisionStatusBadge status={latestSubmitted.status} />
      </div>
      <QuoteBreakdown revision={latestSubmitted} />
      {quotation.status === 'OPEN' && openRequirements.length > 0 && <div className="submitted-quote__actions">
        <Button type="button" disabled={busy === 'revise'} onClick={async () => {
          setBusy('revise'); setError('')
          try { await marketplaceApi.createRevision(quotation.id); showToast('New revision started.', 'success'); data.reload() }
          catch (caught) { setError(caught instanceof Error ? caught.message : 'Could not start a new revision.') }
          finally { setBusy('') }
        }}>{busy === 'revise' ? 'Starting…' : 'Prepare a revision'}</Button>
      </div>}
      {quotation.status === 'OPEN' && openRequirements.length === 0 && <p className="muted-note">Every service in this request is committed. Revisions are unavailable in this release.</p>}
      {error && <p className="customer-error" role="alert">{error}</p>}
    </Card>}

    {quotation && (draftRevision || !latestSubmitted) && <Card className="customer-form quote-editor">
      <div className="quote-editor__head"><div><h2>{draftRevision ? `Draft revision ${draftRevision.revision_number}` : 'New quotation'}</h2><p>Price only the services you can deliver. Each line stores a total amount, so quantity × unit price is converted into the line total when you save.</p></div></div>
      <div className="quote-editor__items">
        {requirements.length === 0 && <p className="muted-note">This request has no service lines available to quote.</p>}
        {items.map((item) => {
          const requirement = requirements.find((entry) => entry.id === item.requirementId)
          const selectable = requirement?.status === 'OPEN'
          return <div className={`quote-editor__item ${item.include ? 'quote-editor__item--on' : ''}`} key={item.requirementId}>
            <label className="quote-editor__toggle">
              <input type="checkbox" checked={item.include} disabled={!selectable} onChange={(event) => updateItem(item.requirementId, 'include', event.target.checked)} />
              <span><strong>{requirement?.title ?? item.title}</strong><small>{requirement?.budget_paise === null || requirement?.budget_paise === undefined ? 'No budget given' : `Organiser budget ${formatPaise(requirement.budget_paise)}`}</small></span>
            </label>
            {item.include && <div className="quote-editor__fields">
              {(('description' in (requirement || {}) && requirement?.description) || ('instructions' in (requirement || {}) && requirement?.instructions)) && (
                <div className="quote-editor__req-brief">
                  {('description' in (requirement || {}) && requirement?.description) && (
                    <div><span className="eyebrow">ORGANISER BRIEF</span><p>{requirement.description}</p></div>
                  )}
                  {('instructions' in (requirement || {}) && requirement?.instructions) && (
                    <div><span className="eyebrow">SPECIAL INSTRUCTIONS</span><p>{requirement.instructions}</p></div>
                  )}
                </div>
              )}
              <Input label="Line title" name={`title-${item.requirementId}`} value={item.title} onChange={(event) => updateItem(item.requirementId, 'title', event.target.value)} />
              <div className="quote-editor__numbers quote-editor__package-options">
                <Select
                  label="Pricing type"
                  name={`kind-${item.requirementId}`}
                  value={item.kind}
                  onChange={(event) => updateItem(item.requirementId, 'kind', event.target.value)}
                >
                  <option value="LINE">Individual service line</option>
                  <option value="PACKAGE">Package line</option>
                </Select>
                {item.kind === 'PACKAGE' && (
                  <Input
                    label="Package name"
                    name={`package-${item.requirementId}`}
                    value={item.packageKey}
                    onChange={(event) => updateItem(item.requirementId, 'packageKey', event.target.value)}
                    hint="Use the same name for lines included in one package."
                  />
                )}
              </div>
              <div className="quote-editor__numbers">
                <Input label="Quantity" name={`quantity-${item.requirementId}`} inputMode="decimal" required value={item.quantity} onChange={(event) => updateItem(item.requirementId, 'quantity', event.target.value.replace(/[^0-9.]/g, ''))} />
                <Input label="Unit price in ₹" name={`price-${item.requirementId}`} inputMode="decimal" required value={item.unitPrice} onChange={(event) => updateItem(item.requirementId, 'unitPrice', event.target.value.replace(/[^0-9.]/g, ''))} />
                <div className="quote-editor__line-total"><span>Line total</span><strong>{formatPaise(lineTotal(item))}</strong></div>
              </div>
              <Textarea label="What is included" name={`description-${item.requirementId}`} rows={2} maxLength={1000} value={item.description} onChange={(event) => updateItem(item.requirementId, 'description', event.target.value)} hint="Deliverables, exclusions, crew, travel." />
            </div>}
          </div>
        })}
      </div>
      <Textarea label="Message to the organiser" name="quoteNotes" rows={3} maxLength={2000} value={notes} onChange={(event) => setNotes(event.target.value)} hint="Explain your approach, assumptions or any additional costs." />
      <Input label="Quotation valid until" name="validUntil" type="date" required value={validUntil} min={dateBounds.min} max={dateBounds.max} onChange={(event) => setValidUntil(event.target.value)} hint="Up to 90 days from today." />
      {error && <p className="customer-error" role="alert">{error}</p>}
      <div className="quote-editor__total"><span>Quotation total</span><strong>{formatPaise(total)}</strong></div>
      <div className="customer-form__actions">
        <Button type="button" variant="secondary" disabled={busy !== ''} onClick={() => void saveDraft()}>{busy === 'save' ? 'Saving…' : 'Save draft'}</Button>
        <Button type="button" disabled={busy !== ''} onClick={() => void submit()}>{busy === 'submit' ? 'Submitting…' : 'Submit quotation'}</Button>
      </div>
      <p className="form-note">Submitted revisions are locked. Start a revision to change a price or add detail; the organiser keeps the history.</p>
      <p className="provider-footnote">Discounts, taxes, additional charges, separate exclusions, terms and payment milestones are not part of the current quotation model. Add these to the line description and message so the organiser sees them.</p>
    </Card>}
  </section>
}

const commitmentFilters = ['ALL', 'UPCOMING', 'IN_PROGRESS', 'COMPLETED', 'RELEASED'] as const
type CommitmentFilter = typeof commitmentFilters[number]

export function CommitmentsPage() {
  const data = useApiData(async () => {
    const [profile, commitments, assignments] = await Promise.all([
      profilesApi.getProviderProfile(),
      marketplaceApi.listProviderCommitments(),
      networkApi.listAssignments().catch(() => []),
    ])
    return { profile, commitments, assignments }
  }, [])
  const commitments: ApiCommitment[] = data.data?.commitments ?? []
  const isManager = data.data?.profile?.kind === 'MANAGER'
  const today = todayIso()
  const [filter, setFilter] = useState<CommitmentFilter>('ALL')
  const [search, setSearch] = useState('')
  const visible = useMemo(() => commitments.filter((commitment) => {
    if (filter !== 'ALL' && commitmentStage(commitment, today) !== filter) return false
    if (search.trim() && !commitment.event_name.toLowerCase().includes(search.trim().toLowerCase())) return false
    return true
  }), [commitments, filter, search, today])
  const confirmedValue = commitments.filter((commitment) => commitment.status === 'ACTIVE').reduce((sum, commitment) => sum + commitment.total_paise, 0)

  return <section className="customer-page">
    <PageHeading eyebrow="EVENT OPERATIONS" title="Commitments &amp; bookings" intro="When an organiser selects your quotation, the agreed scope and price are recorded here for both sides. Stages are derived from the event date and the commitment status." action={<ButtonLink to={routes.provider.execution} variant="secondary">Execution tracking</ButtonLink>} />
    {data.error && <ErrorState description={data.error} onRetry={data.reload} />}
    {data.loading && <Spinner label="Loading commitments" />}
    {!data.loading && commitments.length === 0 && <EmptyState title="No commitments yet" description="A commitment appears when an organiser chooses services from one of your quotations." action={<ButtonLink to={routes.provider.quotes}>Your quotations</ButtonLink>} />}
    {commitments.length > 0 && <>
      <div className="provider-inline-stats">
        <div><span>Confirmed bookings</span><strong>{commitments.filter((commitment) => commitment.status === 'ACTIVE').length}</strong></div>
        <div><span>Confirmed contract value</span><strong>{formatPaise(confirmedValue)}</strong></div>
        <div><span>Released</span><strong>{commitments.filter((commitment) => commitment.status === 'RELEASED').length}</strong></div>
      </div>
      <div className="toolbar-row">
        <div className="segment-control" role="group" aria-label="Filter commitments">
          {commitmentFilters.map((value) => <button key={value} type="button" aria-pressed={filter === value} className={filter === value ? 'segment-control__active' : ''} onClick={() => setFilter(value)}>
            {value === 'ALL' ? 'All' : commitmentStageLabels[value].replace('_', ' ').toLowerCase()} ({value === 'ALL' ? commitments.length : commitments.filter((commitment) => commitmentStage(commitment, today) === value).length})
          </button>)}
        </div>
        <Input label="Search events" name="commitmentSearch" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Event name" />
      </div>
      <p className="provider-footnote">Payment status, advances and receivables are not exposed to the professional workspace in this release. Only the confirmed contract value is shown.</p>
      {visible.length === 0 && <EmptyState title="No bookings in this view" description="Try another stage or clear the search." action={<Button type="button" variant="secondary" onClick={() => { setFilter('ALL'); setSearch('') }}>Clear filters</Button>} />}
      <div className="commitment-list">{visible.map((commitment) => {
        const stage = commitmentStage(commitment, today)
        const progress = assignmentProgress(commitment.id, data.data?.assignments ?? [])
        return <Card className="commitment-card" key={commitment.id}>
          <div className="commitment-card__head">
            <div><span className="eyebrow">EVENT · {commitmentStageLabels[stage].toUpperCase()}</span><h2>{commitment.event_name}</h2><p>{formatDate(commitment.event_date)} · accepted {formatShortDate(commitment.accepted_at)} · {commitment.lines.length} service{commitment.lines.length === 1 ? '' : 's'}</p></div>
            <div className="commitment-card__amount"><strong>{formatPaise(commitment.total_paise)}</strong><CommitmentStatusBadge status={commitment.status} /><Badge tone={stage === 'COMPLETED' ? 'success' : stage === 'RELEASED' ? 'neutral' : 'accent'}>{commitmentStageLabels[stage]}</Badge></div>
          </div>
          <ul className="commitment-lines">{commitment.lines.map((line) => <li key={line.id}><span>{line.title}<small>{line.package_key ? `Package · ${line.package_key}` : line.requirement_title}</small></span><strong>{formatPaise(line.amount_paise)}</strong></li>)}</ul>
          <div className="commitment-progress">
            <div className="progress" role="progressbar" aria-label={`Execution progress for ${commitment.event_name}`} aria-valuenow={progress.progress} aria-valuemin={0} aria-valuemax={100}><span className="progress__bar" style={{ width: `${progress.progress}%` }} /></div>
            <small>{progress.total === 0 ? 'No crew assigned' : `${progress.completed} of ${progress.total} crew assignments complete`}</small>
          </div>
          {commitment.status === 'RELEASED' && <p className="muted-note">Released {formatShortDate(commitment.released_at)}{commitment.release_reason ? ` — ${commitment.release_reason}` : ''}. The history stays available to both sides.</p>}
          <div className="commitment-card__actions">
            <ButtonLink size="sm" to={`${routes.provider.execution}?commitment=${commitment.id}`}>Open execution</ButtonLink>
            {isManager && commitment.status === 'ACTIVE' && <ButtonLink size="sm" variant="secondary" to={`${routes.provider.customerNetwork}?userId=${encodeURIComponent(commitment.customer)}&eventId=${encodeURIComponent(commitment.event)}`}>Open event messages</ButtonLink>}
            {isManager && commitment.status === 'ACTIVE' && <ButtonLink size="sm" variant="secondary" to={`${routes.provider.assignments}?commitment=${commitment.id}`}>Manage team</ButtonLink>}
          </div>
        </Card>
      })}</div>
    </>}
  </section>
}



export function ManagerCityRequestsPage() {
  const citiesState = useApiData(() => profilesApi.listOperatingCities(), [])
  const operatingCities = citiesState.data ?? []

  const [selectedCity, setSelectedCity] = useState<string>('ALL')
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('ALL')
  const [eventType, setEventType] = useState('ALL')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [budgetMin, setBudgetMin] = useState('')
  const [budgetMax, setBudgetMax] = useState('')
  const [sort, setSort] = useState<'newest' | 'upcoming' | 'budget_high' | 'budget_low'>('newest')

  const requestsState = useApiData(
    () =>
      marketplaceApi.listManagerCityRequests({
        city: selectedCity !== 'ALL' ? selectedCity : undefined,
        category: category !== 'ALL' ? category : undefined,
        event_type: eventType !== 'ALL' ? eventType : undefined,
        date_from: dateFrom || undefined,
        date_to: dateTo || undefined,
        budget_min: budgetMin ? parseRupeesToPaise(budgetMin) ?? undefined : undefined,
        budget_max: budgetMax ? parseRupeesToPaise(budgetMax) ?? undefined : undefined,
        search: search.trim() || undefined,
        sort,
      }),
    [selectedCity, category, eventType, dateFrom, dateTo, budgetMin, budgetMax, search, sort]
  )

  const requests: ApiProviderOpportunity[] = requestsState.data ?? []

  const categories = useMemo(
    () =>
      Array.from(
        new Set(
          requests.flatMap((req) => req.requirements.map((r) => r.category_name).filter(Boolean))
        )
      ).sort(),
    [requests]
  )

  const eventTypes = useMemo(
    () => Array.from(new Set(requests.map((req) => req.event_type).filter(Boolean))).sort(),
    [requests]
  )

  const hasFilters = Boolean(search || dateFrom || dateTo || budgetMin || budgetMax) || category !== 'ALL' || eventType !== 'ALL' || selectedCity !== 'ALL'

  function resetFilters() {
    setSelectedCity('ALL')
    setSearch('')
    setCategory('ALL')
    setEventType('ALL')
    setDateFrom('')
    setDateTo('')
    setBudgetMin('')
    setBudgetMax('')
    setSort('newest')
  }

  return (
    <section className="customer-page">
      <PageHeading
        eyebrow="CITY DISCOVERY"
        title="Explore City Requests"
        intro="Discover and quote all published, active event requests in your configured operating cities. Venue addresses and customer contact information remain protected until a quotation is accepted."
        action={
          <ButtonLink to={`${routes.provider.profile}?tab=coverage`} variant="secondary">
            Configure Operating Cities
          </ButtonLink>
        }
      />

      {operatingCities.length > 0 && (
        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '1.25rem' }}>
          <button
            type="button"
            className={`button button--sm ${selectedCity === 'ALL' ? 'button--primary' : 'button--secondary'}`}
            onClick={() => setSelectedCity('ALL')}
          >
            All Operating Cities ({operatingCities.length})
          </button>
          {operatingCities.map((opCity, idx) => (
            <button
              key={opCity.id || `${opCity.city}-${idx}`}
              type="button"
              className={`button button--sm ${selectedCity.toLowerCase() === opCity.city.toLowerCase() ? 'button--primary' : 'button--secondary'}`}
              onClick={() => setSelectedCity(opCity.city)}
            >
              <Icon name="mapPin" size={12} /> {opCity.city}
              {opCity.is_primary && ' ★'}
            </button>
          ))}
        </div>
      )}

      {citiesState.loading && <Spinner label="Loading operating cities" />}

      {!citiesState.loading && operatingCities.length === 0 && (
        <EmptyState
          title="No operating cities configured"
          description="Configure the cities you operate in to automatically discover all active event requests published by organisers in those regions."
          action={
            <ButtonLink to={`${routes.provider.profile}?tab=coverage`}>
              Set up operating cities
            </ButtonLink>
          }
        />
      )}

      {requestsState.loading && <Spinner label="Loading city requests" />}
      {requestsState.error && <ErrorState description={requestsState.error} onRetry={requestsState.reload} />}

      {!requestsState.loading && !requestsState.error && operatingCities.length > 0 && (
        <>
          <Card className="filter-panel">
            <div className="filter-panel__head">
              <div>
                <strong>{requests.length}</strong> {requests.length === 1 ? 'request' : 'requests'} found
                {selectedCity !== 'ALL' && ` in ${selectedCity}`}
              </div>
              {hasFilters && (
                <Button type="button" size="sm" variant="quiet" onClick={resetFilters}>
                  Clear filters
                </Button>
              )}
            </div>
            <div className="filter-grid">
              <Input
                label="Search"
                name="cityRequestSearch"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by event title, locality..."
              />
              <Select
                label="Service category"
                name="cityRequestCategory"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
              >
                <option value="ALL">All categories</option>
                {categories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </Select>
              <Select
                label="Event type"
                name="cityRequestType"
                value={eventType}
                onChange={(e) => setEventType(e.target.value)}
              >
                <option value="ALL">All event types</option>
                {eventTypes.map((type) => (
                  <option key={type} value={type}>
                    {type}
                  </option>
                ))}
              </Select>
              <Input
                label="Date from"
                name="cityRequestDateFrom"
                type="date"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
              />
              <Input
                label="Date to"
                name="cityRequestDateTo"
                type="date"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
              />
              <Input
                label="Min budget (₹)"
                name="cityRequestBudgetMin"
                inputMode="numeric"
                value={budgetMin}
                onChange={(e) => setBudgetMin(e.target.value.replace(/[^0-9]/g, ''))}
              />
              <Input
                label="Max budget (₹)"
                name="cityRequestBudgetMax"
                inputMode="numeric"
                value={budgetMax}
                onChange={(e) => setBudgetMax(e.target.value.replace(/[^0-9]/g, ''))}
              />
              <Select
                label="Sort by"
                name="cityRequestSort"
                value={sort}
                onChange={(e) => setSort(e.target.value as typeof sort)}
              >
                <option value="newest">Newly published</option>
                <option value="upcoming">Upcoming event date</option>
                <option value="budget_high">Highest budget</option>
                <option value="budget_low">Lowest budget</option>
              </Select>
            </div>
          </Card>

          {requests.length === 0 ? (
            <EmptyState
              title="No event requests found"
              description={
                hasFilters
                  ? 'No requests match your current filters. Try clearing or widening your criteria.'
                  : `There are currently no open requests published in ${
                      selectedCity !== 'ALL' ? selectedCity : 'your operating cities'
                    }. New customer requests will appear here automatically.`
              }
              action={
                hasFilters ? (
                  <Button type="button" variant="secondary" onClick={resetFilters}>
                    Clear filters
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <div className="opportunity-list">
              {requests.map((request) => (
                <Card as="article" className="opportunity-card" key={request.id}>
                  <div className="opportunity-card__head">
                    <div>
                      <span className="eyebrow">{request.event_type.toUpperCase()}</span>
                      <h2>{request.name}</h2>
                      <p>
                        {formatDate(request.event_date)} ·{' '}
                        {formatTimeRange(request.start_time, request.end_time)} · {request.guest_count} guests
                      </p>
                      {locationMapUrl(request.locality, request.city, request.state, request.pin_code)
                        ? <a
                            className="opportunity-card__location"
                            href={locationMapUrl(request.locality, request.city, request.state, request.pin_code)!}
                            target="_blank"
                            rel="noreferrer noopener"
                            aria-label={`View ${request.name} location on a map`}
                          >
                            <Icon name="mapPin" size={13} /> {request.locality || 'Location'}, {request.city}{request.state ? `, ${request.state}` : ''}
                          </a>
                        : <p><Icon name="mapPin" size={13} /> Location not provided</p>}
                    </div>
                    <div className="opportunity-card__status">
                      {request.invitation_status === 'ACCEPTED' && (
                        <Badge tone="success">Invitation accepted</Badge>
                      )}
                      {request.invitation_status === 'PENDING' && (
                        <Badge tone="warning">Directly invited</Badge>
                      )}
                      {request.already_quoted && (
                        <Badge tone="neutral">
                          {request.latest_revision_status
                            ? revisionStatusLabels[request.latest_revision_status]
                            : 'Quotation submitted'}
                        </Badge>
                      )}
                    </div>
                  </div>

                  <dl className="opportunity-card__facts">
                    <div>
                      <dt>Total budget</dt>
                      <dd>
                        {request.total_budget_paise
                          ? formatPaise(request.total_budget_paise)
                          : requirementBudgetRange(request) ?? 'Not specified'}
                      </dd>
                    </div>
                    <div>
                      <dt>Required services</dt>
                      <dd>{request.requirements.length}</dd>
                    </div>
                    <div>
                      <dt>Guests</dt>
                      <dd>{request.guest_count}</dd>
                    </div>
                    {request.submitted_at && (
                      <div>
                        <dt>Published</dt>
                        <dd>{formatDate(request.submitted_at.slice(0, 10))}</dd>
                      </div>
                    )}
                  </dl>

                  <details className="opportunity-card__details">
                    <summary>View required services ({request.requirements.length})</summary>
                    <div className="opportunity-card__requirements">
                      {request.requirements.map((req) => (
                        <div key={req.id}>
                          <strong>{req.title}</strong>
                          <span>
                            {req.category_name} ·{' '}
                            {req.budget_paise === null
                              ? 'No individual budget'
                              : `Budget ${formatPaise(req.budget_paise)}`}
                          </span>
                          {req.description && <p>{req.description}</p>}
                          {req.instructions && (
                            <p className="provider-footnote">Instructions: {req.instructions}</p>
                          )}
                        </div>
                      ))}
                    </div>
                  </details>

                  <div className="opportunity-card__actions">
                    <ButtonLink to={providerQuotePath(request.id)}>
                      {request.already_quoted ? 'Review quotation' : 'Prepare quotation'}
                    </ButtonLink>
                    {request.invitation_status === 'PENDING' && (
                      <ButtonLink to={routes.provider.requests} variant="quiet">
                        Respond to invitation
                      </ButtonLink>
                    )}
                  </div>
                </Card>
              ))}
            </div>
          )}
        </>
      )}
    </section>
  )
}
