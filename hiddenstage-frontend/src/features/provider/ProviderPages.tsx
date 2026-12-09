import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { useMatches, useOutletContext, useSearchParams } from 'react-router-dom'
import { Icon } from '../../shared/ui/Icon'
import { routes } from '../../app/routes/routePaths'
import { Avatar, Badge, Button, ButtonLink, Card, Checkbox, EmptyState, ErrorState, FALLBACK_STATES, Input, LocationSelector, type LocationValue, Modal, Select, Spinner, Textarea, useToast } from '../../shared/ui'
import { locationsApi } from '../../shared/api/backend/locations'
import { networkApi } from '../../shared/api/backend/network'
import { profilesApi } from '../../shared/api/backend/profiles'
import { sessionApi } from '../../shared/api/backend/session'
import { useApiData } from '../../shared/api/backend/useApiData'
import {
  formatPaise,
  formatShortDate,
  verificationStatusLabels,
} from '../../shared/api/backend/format'
import type {
  ApiManagerSearchResult,
  ApiNetworkAssociation,
  ApiNetworkInvitation,
  ApiPortfolioItem,
  ApiProfileTeamMember,
  ApiProviderProfile,
  ApiProviderService,
  NetworkInvitationStatus,
  PortfolioVisibility,
  ProfileTeamPermission,
  ProviderKind,
} from '../../shared/api/backend/types'
import { isApiError, resolveMediaUrl } from '../../shared/api/client'
import { ProviderAnalyticsPage, ProviderDashboardPage, ProviderExecutionPage } from './ProviderBusinessPages'
import {
  CommitmentsPage,
  InboxPage,
  ManagerCityRequestsPage,
  OpportunitiesPage,
  QuotationsPage,
  QuoteEditorPage,
  ManagerProcurementWorkspacePage,
  ServiceDialog,
  ServicesPage,
} from './ProviderOperationsPages'
import { PageHeading, useCategories } from './providerUi'
import '../customer/customer.css'
import '../marketplace/marketplace.css'
import '../network/network.css'
import './provider.css'
import './workspace.css'

type Page = 'providerHome' | 'providerProfile' | 'providerServices' | 'providerCoverage' | 'providerOpportunities' | 'providerCityRequests' | 'providerRequests' | 'providerProcurementEvent' | 'providerQuotes' | 'providerQuoteEditor' | 'providerCommitments' | 'providerAnalytics' | 'providerExecution'

const providerKindLabels = {
  MANAGER: 'Manager',
  INDIVIDUAL_SERVICE_PROVIDER: 'Individual Service Provider',
  ASSOCIATED_SERVICE_PROVIDER: 'Associated Service Provider',
  TALENT: 'Talent / Performer',
  WORKER: 'Worker / Crew',
} as const

const networkInvitationStatusLabels: Record<NetworkInvitationStatus, string> = {
  PENDING: 'Pending',
  ACCEPTED: 'Accepted',
  DECLINED: 'Rejected',
  CANCELLED: 'Cancelled',
  EXPIRED: 'Expired',
}

async function cropImageFile(file: File, width: number, height: number): Promise<File> {
  const sourceUrl = URL.createObjectURL(file)
  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const loaded = new Image()
      loaded.onload = () => resolve(loaded)
      loaded.onerror = () => reject(new Error('Could not read the selected image.'))
      loaded.src = sourceUrl
    })
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const context = canvas.getContext('2d')
    if (!context) throw new Error('Image preview could not be prepared.')

    const scale = Math.max(width / image.naturalWidth, height / image.naturalHeight)
    const renderedWidth = image.naturalWidth * scale
    const renderedHeight = image.naturalHeight * scale
    const offsetX = (width - renderedWidth) / 2
    const offsetY = (height - renderedHeight) / 2
    context.drawImage(image, offsetX, offsetY, renderedWidth, renderedHeight)

    const mimeType = file.type === 'image/png' || file.type === 'image/gif' ? 'image/png' : 'image/jpeg'
    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((result) => result ? resolve(result) : reject(new Error('Could not prepare the image.')), mimeType, 0.92)
    })
    const extension = mimeType === 'image/png' ? 'png' : 'jpg'
    return new File([blob], file.name.replace(/\.[^.]+$/, `.${extension}`), { type: mimeType })
  } finally {
    URL.revokeObjectURL(sourceUrl)
  }
}

export default function ProviderPages() {
  const workspaceProfile = useOutletContext<ApiProviderProfile | null | undefined>()
  const page = (useMatches().at(-1)?.handle as { page?: Page } | undefined)?.page ?? 'providerHome'
  if (page === 'providerProfile') return <ProfilePage />
  if (page === 'providerServices') return <ServicesPage />
  if (page === 'providerCoverage') return <CoveragePage />
  if (page === 'providerOpportunities') return <OpportunitiesPage />
  if (page === 'providerCityRequests') return <ManagerCityRequestsPage />
  if (page === 'providerRequests') return <InboxPage />
  if (page === 'providerProcurementEvent') return <ManagerProcurementWorkspacePage />
  if (page === 'providerQuotes') return <QuotationsPage />
  if (page === 'providerQuoteEditor') return <QuoteEditorPage />
  if (page === 'providerCommitments') return <CommitmentsPage />
  if (page === 'providerAnalytics') return <ProviderAnalyticsPage />
  if (page === 'providerExecution') return <ProviderExecutionPage />
  return <ProviderDashboardPage workspaceProfile={workspaceProfile} />
}

type ProfileChecklistItem = { label: string; complete: boolean; points: number; required?: boolean }

function calculateProfileScore(profile?: ApiProviderProfile | null, portfolioCount = 0): {
  score: number
  missing: string[]
  checklist: ProfileChecklistItem[]
} {
  if (!profile) return { score: 0, missing: [], checklist: [] }
  let score = 0
  const missing: string[] = []
  const checklist: ProfileChecklistItem[] = []
  const addItem = (label: string, complete: boolean, points: number, required = false) => {
    checklist.push({ label, complete, points, required })
    if (complete) score += points
    else if (points > 0) missing.push(label)
  }

  addItem('Business profile photo', Boolean(profile.logo?.trim()), 10, true)
  addItem('Business name', Boolean(profile.display_name?.trim()), 10)
  addItem('Professional headline', Boolean(profile.headline?.trim()), 10)
  addItem('Detailed description', Boolean(profile.description?.trim().length >= 20), 10)
  addItem('Experience & background', Boolean(profile.experience_summary?.trim()), 10)
  addItem('Service categories', Boolean(profile.categories?.length), 10)
  addItem('Coverage locations', Boolean(profile.coverage?.length), 10)
  addItem('Contact information', Boolean(profile.contact?.trim()), 10)
  addItem('Social / web links', Boolean(profile.instagram?.trim() || profile.website?.trim() || profile.youtube?.trim()), 5)
  addItem('Showcase & portfolio items', portfolioCount > 0, 15)

  return { score: Math.min(score, 100), missing, checklist }
}

function ProfilePage() {
  const { showToast } = useToast()
  const [searchParams, setSearchParams] = useSearchParams()
  const categoriesState = useCategories()
  const data = useApiData(() => profilesApi.getProviderProfile(), [])
  const portfolioData = useApiData(() => profilesApi.listPortfolioItems(), [])

  const initialTab = searchParams.get('tab') as 'details' | 'services' | 'coverage' | 'portfolio' | 'team' | 'association' | null
  const [activeTab, setActiveTab] = useState<'details' | 'services' | 'coverage' | 'portfolio' | 'team' | 'association'>(initialTab || 'details')

  const [values, setValues] = useState({
    displayName: '',
    username: '',
    headline: '',
    description: '',
    experienceSummary: '',
    languages: '',
    specializations: '',
    contact: '',
    website: '',
    instagram: '',
    youtube: '',
    availabilityNote: '',
    talentCategory: '',
    performanceStyles: '',
    logo: '',
    coverImage: '',
    isPublic: true,
  })
  const [kind, setKind] = useState<ProviderKind>('MANAGER')
  const [selected, setSelected] = useState<string[]>([])
  const [coverage, setCoverage] = useState<ApiProviderProfile['coverage']>([])
  const [saving, setSaving] = useState(false)
  const [uploadingPhoto, setUploadingPhoto] = useState(false)
  const [uploadingBanner, setUploadingBanner] = useState(false)
  const [photoError, setPhotoError] = useState('')
  const [bannerError, setBannerError] = useState('')
  const [error, setError] = useState('')
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})

  useEffect(() => {
    const tabParam = searchParams.get('tab') as 'details' | 'services' | 'coverage' | 'portfolio' | 'team' | 'association' | null
    if (tabParam && ['details', 'services', 'coverage', 'portfolio', 'team', 'association'].includes(tabParam)) {
      setActiveTab(tabParam)
    }
  }, [searchParams])

  function switchTab(nextTab: 'details' | 'services' | 'coverage' | 'portfolio' | 'team' | 'association') {
    setActiveTab(nextTab)
    setSearchParams({ tab: nextTab })
  }

  useEffect(() => {
    if (!data.data) return
    const p = data.data
    setValues({
      displayName: p.display_name,
      username: p.username || '',
      headline: p.headline || '',
      description: p.description,
      experienceSummary: p.experience_summary || '',
      languages: Array.isArray(p.languages) ? p.languages.join(', ') : (p.languages || ''),
      specializations: Array.isArray(p.specializations) ? p.specializations.join(', ') : (p.specializations || ''),
      contact: p.contact,
      website: p.website || '',
      instagram: p.instagram || '',
      youtube: p.youtube || '',
      availabilityNote: p.availability_note || '',
      talentCategory: p.talent_category || '',
      performanceStyles: Array.isArray(p.performance_styles) ? p.performance_styles.join(', ') : (p.performance_styles || ''),
      logo: p.logo || '',
      coverImage: p.cover_image || '',
      isPublic: p.is_public ?? true,
    })
    setKind(p.kind)
    setSelected(p.categories)
    setCoverage(p.coverage)
  }, [data.data])

  function handleKindChange(nextKind: ProviderKind) {
    setKind(nextKind)
    if (nextKind === 'INDIVIDUAL_SERVICE_PROVIDER' && selected.length > 1) {
      setSelected(selected.slice(0, 1))
    }
  }

  function toggleCategory(code: string) {
    if (kind === 'INDIVIDUAL_SERVICE_PROVIDER') {
      setSelected([code])
      return
    }
    setSelected((items) => (items.includes(code) ? items.filter((item) => item !== code) : [...items, code]))
  }

  async function uploadBusinessPhoto(file: File) {
    const extension = file.name.split('.').pop()?.toLowerCase()
    if (file.size > 5 * 1024 * 1024) {
      setPhotoError('Image size must be 5 MB or less.')
      return
    }
    if (!['jpg', 'jpeg', 'png', 'webp', 'gif'].includes(extension || '')) {
      setPhotoError('Choose a JPG, PNG, WebP, or GIF image.')
      return
    }

    setUploadingPhoto(true)
    setPhotoError('')
    try {
      const preparedFile = await cropImageFile(file, 400, 400)
      const uploadedPhoto = await sessionApi.uploadBusinessPhoto(preparedFile)
      const photoUrl = uploadedPhoto.logo
      if (!photoUrl) throw new Error('The upload did not return a photo URL.')
      setValues((current) => ({ ...current, logo: photoUrl }))
      await data.reload()
      showToast('Business profile photo updated.', 'success')
    } catch (caught) {
      setPhotoError(caught instanceof Error ? caught.message : 'Could not upload your business photo.')
    } finally {
      setUploadingPhoto(false)
    }
  }

  async function uploadBusinessBanner(file: File) {
    const extension = file.name.split('.').pop()?.toLowerCase()
    if (file.size > 10 * 1024 * 1024) {
      setBannerError('Banner size must be 10 MB or less.')
      return
    }
    if (!['jpg', 'jpeg', 'png', 'webp', 'gif'].includes(extension || '')) {
      setBannerError('Choose a JPG, PNG, WebP, or GIF banner.')
      return
    }

    setUploadingBanner(true)
    setBannerError('')
    try {
      const preparedFile = await cropImageFile(file, 1600, 500)
      const uploadedBanner = await sessionApi.uploadBusinessBanner(preparedFile)
      if (!uploadedBanner.cover_image) throw new Error('The upload did not return a banner URL.')
      setValues((current) => ({ ...current, coverImage: uploadedBanner.cover_image }))
      await data.reload()
      showToast('Business banner updated.', 'success')
    } catch (caught) {
      setBannerError(caught instanceof Error ? caught.message : 'Could not upload your banner.')
    } finally {
      setUploadingBanner(false)
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!event.currentTarget.reportValidity()) return
    if (!values.logo.trim()) {
      setError('Upload a business profile photo before saving your professional profile.')
      return
    }
    if (!selected.length) {
      setError('Choose at least one service category.')
      return
    }
    if (kind === 'INDIVIDUAL_SERVICE_PROVIDER' && selected.length > 1) {
      setError('Individual Service Providers can select only one primary service category.')
      return
    }
    setSaving(true)
    setError('')
    setFieldErrors({})
    try {
      await profilesApi.saveProviderProfile({
        display_name: values.displayName.trim(),
        username: values.username.trim() || undefined,
        headline: values.headline.trim() || undefined,
        kind,
        description: values.description.trim(),
        experience_summary: values.experienceSummary.trim() || undefined,
        languages: values.languages.trim() || undefined,
        specializations: values.specializations.trim() || undefined,
        contact: values.contact.trim(),
        website: values.website.trim() || undefined,
        instagram: values.instagram.trim() || undefined,
        youtube: values.youtube.trim() || undefined,
        availability_note: values.availabilityNote.trim() || undefined,
        talent_category: kind === 'TALENT' ? values.talentCategory.trim() : undefined,
        performance_styles: kind === 'TALENT' ? values.performanceStyles.trim() || undefined : undefined,
        logo: values.logo.trim() || undefined,
        cover_image: values.coverImage.trim() || undefined,
        is_public: values.isPublic,
        categories: selected,
        coverage: coverage.map(({ pin_code, locality, city, state }) => ({ pin_code, locality, city, state })),
      })
      showToast('Profile updated.', 'success')
      data.reload()
    } catch (caught) {
      if (isApiError(caught)) setFieldErrors(caught.fields)
      setError(caught instanceof Error ? caught.message : 'Could not save your profile.')
    } finally {
      setSaving(false)
    }
  }

  const profile = data.data
  const scoreInfo = useMemo(
    () => calculateProfileScore(profile ? { ...profile, logo: values.logo } : profile, portfolioData.data?.length ?? 0),
    [profile, portfolioData.data, values.logo],
  )

  return (
    <section className="customer-page">
      <PageHeading
        eyebrow="PROFILE & PORTFOLIO"
        title="Professional Profile & Portfolio"
        intro="Manage your public business profile, services, coverage locations, showcase items, and team delegation."
        action={
          profile ? (
            <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
              <a
                href={`/providers/${profile.username || profile.id}`}
                target="_blank"
                rel="noopener noreferrer"
                className="button button--secondary"
                style={{ textDecoration: 'none' }}
              >
                Preview Public Profile <Icon name="arrowUpRight" size={14} />
              </a>
            </div>
          ) : undefined
        }
      />

      {profile && <VerificationCard profile={profile} onSubmitted={() => data.reload()} />}

      {profile && (
        <div style={{ background: 'var(--color-surface, #fff)', border: '1px solid var(--color-border)', borderRadius: '12px', padding: '1.25rem', marginBottom: '1.5rem', boxShadow: '0 1px 3px rgba(0,0,0,0.04)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem', flexWrap: 'wrap', gap: '0.75rem' }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                <strong style={{ fontSize: '1.1rem' }}>Profile Strength & Readiness: {scoreInfo.score}%</strong>
                <Badge tone={values.isPublic ? 'success' : 'neutral'}>
                  {values.isPublic ? 'Publicly Listed' : 'Draft / Private'}
                </Badge>
                <Badge tone={profile.verification_status === 'VERIFIED' ? 'success' : 'neutral'}>
                  {verificationStatusLabels[profile.verification_status]}
                </Badge>
              </div>
              <p style={{ margin: '0.25rem 0 0 0', fontSize: '0.85rem', color: 'var(--color-muted)' }}>
                {scoreInfo.score === 100
                  ? <><Icon name="sparkles" size={14} /> Outstanding! Your profile is 100% complete with services, coverage, and media showcase.</>
                  : `Next step: Add ${scoreInfo.missing.slice(0, 2).join(' & ')} to reach full customer discoverability.`}
              </p>
            </div>
            <div style={{ fontSize: '0.875rem', color: 'var(--color-muted)' }}>
              {providerKindLabels[profile.kind]} · {profile.completed_at ? `Profile completed ${formatShortDate(profile.completed_at)}` : 'Incomplete'}
            </div>
          </div>
          <div style={{ background: 'var(--color-border, #ebd7cd)', borderRadius: '9999px', height: '10px', overflow: 'hidden' }}>
            <div
              style={{
                width: `${scoreInfo.score}%`,
                background: scoreInfo.score > 80
                  ? 'linear-gradient(90deg, #f5a6c8, #e879a9)'
                  : scoreInfo.score > 50
                  ? 'linear-gradient(90deg, #f5a6c8, #d65f92)'
                  : 'var(--color-espresso-light)',
                height: '100%',
                borderRadius: '9999px',
                transition: 'width 0.4s ease',
              }}
            />
          </div>
          <details className="provider-profile-checklist" open={scoreInfo.missing.length > 0}>
            <summary>
              <span>Profile update checklist</span>
              <span>{scoreInfo.checklist.filter((item) => item.complete).length} of {scoreInfo.checklist.length} complete</span>
            </summary>
            <ul>
              {scoreInfo.checklist.map((item) => (
                <li key={item.label}>
                  <span>{item.label}</span>
                  {item.complete
                    ? <Badge tone="success">Complete</Badge>
                    : item.required
                      ? <Badge tone="warning">Required</Badge>
                      : <Badge>Recommended</Badge>}
                </li>
              ))}
            </ul>
          </details>
        </div>
      )}

      <div style={{ display: 'flex', gap: '0.5rem', borderBottom: '1px solid var(--color-border)', margin: '1.5rem 0', overflowX: 'auto' }}>
        <button
          type="button"
          className="tab-button"
          style={{
            padding: '0.75rem 1rem',
            background: 'none',
            border: 'none',
            cursor: 'pointer',
            borderBottom: activeTab === 'details' ? '2.5px solid var(--color-orange)' : 'none',
            fontWeight: activeTab === 'details' ? 'bold' : 'normal',
            color: activeTab === 'details' ? 'var(--color-orange)' : 'var(--color-muted)',
          }}
          onClick={() => switchTab('details')}
        >
          Profile Details
        </button>
        <button
          type="button"
          className="tab-button"
          style={{
            padding: '0.75rem 1rem',
            background: 'none',
            border: 'none',
            cursor: 'pointer',
            borderBottom: activeTab === 'services' ? '2.5px solid var(--color-orange)' : 'none',
            fontWeight: activeTab === 'services' ? 'bold' : 'normal',
            color: activeTab === 'services' ? 'var(--color-orange)' : 'var(--color-muted)',
          }}
          onClick={() => switchTab('services')}
        >
          Services & Pricing
        </button>
        <button
          type="button"
          className="tab-button"
          style={{
            padding: '0.75rem 1rem',
            background: 'none',
            border: 'none',
            cursor: 'pointer',
            borderBottom: activeTab === 'coverage' ? '2.5px solid var(--color-orange)' : 'none',
            fontWeight: activeTab === 'coverage' ? 'bold' : 'normal',
            color: activeTab === 'coverage' ? 'var(--color-orange)' : 'var(--color-muted)',
          }}
          onClick={() => switchTab('coverage')}
        >
          Service Coverage
        </button>
        <button
          type="button"
          className="tab-button"
          style={{
            padding: '0.75rem 1rem',
            background: 'none',
            border: 'none',
            cursor: 'pointer',
            borderBottom: activeTab === 'portfolio' ? '2.5px solid var(--color-orange)' : 'none',
            fontWeight: activeTab === 'portfolio' ? 'bold' : 'normal',
            color: activeTab === 'portfolio' ? 'var(--color-orange)' : 'var(--color-muted)',
          }}
          onClick={() => switchTab('portfolio')}
        >
          Portfolio & Showcase
        </button>
        {kind === 'MANAGER' && (
          <button
            type="button"
            className="tab-button"
            style={{
              padding: '0.75rem 1rem',
              background: 'none',
              border: 'none',
              cursor: 'pointer',
              borderBottom: activeTab === 'team' ? '2.5px solid var(--color-orange)' : 'none',
              fontWeight: activeTab === 'team' ? 'bold' : 'normal',
              color: activeTab === 'team' ? 'var(--color-orange)' : 'var(--color-muted)',
            }}
            onClick={() => switchTab('team')}
          >
            Team & Delegation
          </button>
        )}
        {kind === 'ASSOCIATED_SERVICE_PROVIDER' && (
          <button
            type="button"
            className="tab-button"
            style={{
              padding: '0.75rem 1rem',
              background: 'none',
              border: 'none',
              cursor: 'pointer',
              borderBottom: activeTab === 'association' ? '2.5px solid var(--color-orange)' : 'none',
              fontWeight: activeTab === 'association' ? 'bold' : 'normal',
              color: activeTab === 'association' ? 'var(--color-orange)' : 'var(--color-muted)',
            }}
            onClick={() => switchTab('association')}
          >
            Manager Network
          </button>
        )}
        {kind === 'ASSOCIATED_SERVICE_PROVIDER' && (
          <button
            type="button"
            className="tab-button"
            style={{
              padding: '0.75rem 1rem',
              background: 'none',
              border: 'none',
              cursor: 'pointer',
              borderBottom: activeTab === 'association' ? '2px solid var(--color-primary)' : 'none',
              fontWeight: activeTab === 'association' ? 'bold' : 'normal',
            }}
            onClick={() => switchTab('association')}
          >
            Manager Affiliation
          </button>
        )}
      </div>

      {data.loading && <Spinner label="Loading your profile" />}
      {data.error && <ErrorState description={data.error} onRetry={data.reload} />}

      {profile && activeTab === 'details' && (
        <form className="customer-form" onSubmit={submit} noValidate>
          <div className="event-form-grid">
            <Input
              label="Professional or business name"
              name="displayName"
              required
              minLength={2}
              maxLength={150}
              value={values.displayName}
              onChange={(event) => setValues((current) => ({ ...current, displayName: event.target.value }))}
              error={fieldErrors.display_name}
            />
            <Input
              label="Public profile username"
              name="username"
              placeholder="e.g. soundcraft-audio"
              value={values.username}
              onChange={(event) => setValues((current) => ({ ...current, username: event.target.value }))}
              error={fieldErrors.username}
              hint="Creates your permanent clean URL: /providers/username"
            />
          </div>

          <Input
            label="Professional headline"
            name="headline"
            maxLength={200}
            placeholder="e.g. Premier Destination Wedding Sound & Light Specialist"
            value={values.headline}
            onChange={(event) => setValues((current) => ({ ...current, headline: event.target.value }))}
            error={fieldErrors.headline}
          />

          <Select
            label="How you work"
            name="kind"
            value={kind}
            onChange={(event) => handleKindChange(event.target.value as ProviderKind)}
            required
            hint="Select your professional identity on HiddenStage."
          >
            <option value="MANAGER">Manager — coordinate events and build a team</option>
            <option value="INDIVIDUAL_SERVICE_PROVIDER">Individual Service Provider — deliver a single specialized service directly</option>
            <option value="ASSOCIATED_SERVICE_PROVIDER">Associated Service Provider — independent provider affiliated with an event company</option>
            <option value="TALENT">Talent / Performer — artist, DJ, musician, anchor, dancer, entertainer</option>
            <option value="WORKER">Worker / Crew — event setup, coordination, and on-ground operations</option>
          </Select>

          {kind === 'TALENT' && (
            <div style={{ background: 'var(--color-surface-subtle, #f8f9fa)', padding: '1rem', borderRadius: '8px', border: '1px solid var(--color-border)' }}>
              <h3 style={{ margin: '0 0 0.5rem 0' }}>Talent & Performance Details</h3>
              <div className="event-form-grid">
                <Input
                  label="Talent category"
                  name="talentCategory"
                  placeholder="e.g. DJ, Solo Guitarist, Emcee"
                  value={values.talentCategory}
                  onChange={(event) => setValues((current) => ({ ...current, talentCategory: event.target.value }))}
                />
                <Input
                  label="Performance styles"
                  name="performanceStyles"
                  placeholder="e.g. Commercial, Bollywood, Western Acoustic"
                  value={values.performanceStyles}
                  onChange={(event) => setValues((current) => ({ ...current, performanceStyles: event.target.value }))}
                />
              </div>
            </div>
          )}

          <Textarea
            label="About your work"
            name="description"
            rows={4}
            required
            minLength={20}
            maxLength={1000}
            value={values.description}
            onChange={(event) => setValues((current) => ({ ...current, description: event.target.value }))}
            hint="20–1000 characters. What you do, equipment, style, and track record."
            error={fieldErrors.description}
          />

          <Textarea
            label="Experience & Track Record"
            name="experienceSummary"
            rows={3}
            maxLength={2000}
            value={values.experienceSummary}
            onChange={(event) => setValues((current) => ({ ...current, experienceSummary: event.target.value }))}
            placeholder="Years in business, venues worked, notable celebrations, awards, or signature production milestones."
            hint="Displayed prominently in your profile's Experience & Story section."
          />

          <div className="event-form-grid">
            <Input
              label="Languages spoken (comma separated)"
              name="languages"
              placeholder="e.g. English, Hindi, Kannada, Tamil"
              value={values.languages}
              onChange={(event) => setValues((current) => ({ ...current, languages: event.target.value }))}
            />
            <Input
              label="Specializations (comma separated)"
              name="specializations"
              placeholder="e.g. Destination Weddings, Sangeet Night, Corporate Galas"
              value={values.specializations}
              onChange={(event) => setValues((current) => ({ ...current, specializations: event.target.value }))}
            />
          </div>

          <div className="event-form-grid">
            <Input
              label="Contact phone or email"
              name="contact"
              required
              minLength={5}
              value={values.contact}
              onChange={(event) => setValues((current) => ({ ...current, contact: event.target.value }))}
              hint="Only shared with an organiser who chooses you."
              error={fieldErrors.contact}
            />
            <Input
              label="Availability notes (optional)"
              name="availabilityNote"
              placeholder="e.g. Available across South India with 3-day notice"
              value={values.availabilityNote}
              onChange={(event) => setValues((current) => ({ ...current, availabilityNote: event.target.value }))}
            />
          </div>

          <div className="event-form-grid">
            <Input
              label="Website or portfolio URL"
              name="website"
              value={values.website}
              onChange={(event) => setValues((current) => ({ ...current, website: event.target.value }))}
            />
            <Input
              label="Instagram URL or handle"
              name="instagram"
              value={values.instagram}
              onChange={(event) => setValues((current) => ({ ...current, instagram: event.target.value }))}
            />
            <Input
              label="YouTube link"
              name="youtube"
              value={values.youtube}
              onChange={(event) => setValues((current) => ({ ...current, youtube: event.target.value }))}
            />
          </div>

          <div className="provider-profile-media-grid">
            <div className="provider-profile-photo">
              <div className="provider-profile-photo__preview">
                {resolveMediaUrl(values.logo)
                  ? <img src={resolveMediaUrl(values.logo) ?? undefined} alt={`${values.displayName || 'Business'} profile`} />
                  : <Avatar name={values.displayName || 'Your business'} size="lg" />}
              </div>
              <div className="provider-profile-photo__copy">
                <div className="provider-profile-photo__title">
                  <strong>Business profile photo</strong>
                  <Badge tone={values.logo ? 'success' : 'warning'}>{values.logo ? 'Uploaded' : 'Required'}</Badge>
                </div>
                <p>This photo appears on your public directory listing, professional profile, and network cards.</p>
                <div className="provider-profile-media__actions">
                  <label className="button button--secondary button--sm provider-profile-photo__upload">
                    {uploadingPhoto ? 'Uploading…' : values.logo ? 'Replace photo' : 'Upload photo'}
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/gif"
                      aria-label="Upload business profile photo"
                      disabled={uploadingPhoto}
                      onChange={(event) => {
                        const file = event.currentTarget.files?.[0]
                        event.currentTarget.value = ''
                        if (file) void uploadBusinessPhoto(file)
                      }}
                    />
                  </label>
                  {values.logo && (
                    <Button type="button" size="sm" variant="quiet" onClick={() => setValues((current) => ({ ...current, logo: '' }))}>
                      Remove
                    </Button>
                  )}
                </div>
                <small>Square 1:1 crop. JPG, PNG, WebP, or GIF. Maximum 5 MB.</small>
                {photoError && <p className="provider-profile-photo__error" role="alert">{photoError}</p>}
              </div>
            </div>

            <div className="provider-profile-banner">
              <div className="provider-profile-banner__preview">
                {resolveMediaUrl(values.coverImage)
                  ? <img src={resolveMediaUrl(values.coverImage) ?? undefined} alt={`${values.displayName || 'Business'} banner preview`} />
                  : <span>No banner selected</span>}
              </div>
              <div className="provider-profile-photo__copy">
                <strong>Profile banner</strong>
                <p>The banner uses a 16:5 cover frame and is aligned consistently across profile previews.</p>
                <div className="provider-profile-media__actions">
                  <label className="button button--secondary button--sm provider-profile-photo__upload">
                    {uploadingBanner ? 'Uploading…' : values.coverImage ? 'Replace banner' : 'Upload banner'}
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/gif"
                      aria-label="Upload profile banner"
                      disabled={uploadingBanner}
                      onChange={(event) => {
                        const file = event.currentTarget.files?.[0]
                        event.currentTarget.value = ''
                        if (file) void uploadBusinessBanner(file)
                      }}
                    />
                  </label>
                  {values.coverImage && (
                    <Button type="button" size="sm" variant="quiet" onClick={() => setValues((current) => ({ ...current, coverImage: '' }))}>
                      Remove
                    </Button>
                  )}
                </div>
                <small>Landscape 16:5. JPG, PNG, WebP, or GIF. Maximum 10 MB.</small>
                {bannerError && <p className="provider-profile-photo__error" role="alert">{bannerError}</p>}
              </div>
            </div>
          </div>

          <div style={{ background: 'var(--color-surface-subtle, #f9fafb)', padding: '1rem', borderRadius: '8px', border: '1px solid var(--color-border)', margin: '1rem 0' }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', fontWeight: 600, cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={values.isPublic}
                onChange={(e) => setValues((current) => ({ ...current, isPublic: e.target.checked }))}
                style={{ width: '1.15rem', height: '1.15rem' }}
              />
              <span>Publish profile to public directory and client search</span>
            </label>
            <p style={{ margin: '0.25rem 0 0 1.9rem', fontSize: '0.85rem', color: 'var(--color-muted)' }}>
              When enabled, your business profile and showcase can be discovered by customers at /providers and via search engines.
            </p>
          </div>

          <fieldset className="provider-onboarding__categories">
            <legend>Service categories</legend>
            {kind === 'INDIVIDUAL_SERVICE_PROVIDER' ? (
              <p><strong>Individual Service Providers specialize in exactly one primary category.</strong></p>
            ) : (
              <p>Removing a category hides it from matching. Existing quotations keep their history.</p>
            )}
            <div>
              {(categoriesState.data ?? []).map((category) => (
                <label key={category.code}>
                  <input
                    type={kind === 'INDIVIDUAL_SERVICE_PROVIDER' ? 'radio' : 'checkbox'}
                    name={kind === 'INDIVIDUAL_SERVICE_PROVIDER' ? 'providerPrimaryCategory' : undefined}
                    checked={selected.includes(category.code)}
                    onChange={() => toggleCategory(category.code)}
                  />
                  {category.name}
                </label>
              ))}
            </div>
            {fieldErrors.categories && <span className="field__error">{fieldErrors.categories}</span>}
          </fieldset>

          {error && <p className="customer-error" role="alert">{error}</p>}
          <div className="customer-form__actions">
            <Button type="submit" disabled={saving}>{saving ? 'Saving…' : 'Save profile'}</Button>
          </div>
        </form>
      )}

      {profile && activeTab === 'services' && (
        <EmbeddedServicesManager providerKind={kind} onServicesChanged={() => data.reload()} />
      )}

      {profile && activeTab === 'coverage' && (
        <EmbeddedCoverageManager providerKind={kind} onCoverageChanged={() => data.reload()} />
      )}

      {profile && activeTab === 'portfolio' && (
        <PortfolioManager
          categories={categoriesState.data ?? []}
          services={profile.services || []}
          providerCategories={profile.categories || []}
          onItemsChanged={() => {
            portfolioData.reload()
            data.reload()
          }}
        />
      )}

      {profile && activeTab === 'team' && (
        <div>
          <Card className="provider-panel provider-relationship-guide">
            <div className="provider-panel__head"><div><h2>Three different relationships</h2><p>They are deliberately separate, with different access and different commercial meaning.</p></div></div>
            <div className="provider-relationship-guide__grid">
              <div><strong>Team assistants</strong><span>Act inside your business account with only the permissions you grant. They never receive their own commercial relationship or a share of your bookings.</span></div>
              <div><strong>Associated service providers</strong><span>Independent businesses in your network. They keep their own profile, quotations and customers, and never inherit team-assistant permissions.</span></div>
              <div><strong>Workers &amp; crew</strong><span>Operational assignments against a confirmed booking. They are allocated through Assignments, not through team delegation.</span></div>
            </div>
          </Card>
          <TeamManager />
        </div>
      )}

      {profile && activeTab === 'association' && (
        <AssociationManager />
      )}
    </section>
  )
}

function ManagerOperatingCitiesSection({ onCitiesChanged }: { onCitiesChanged?: () => void }) {
  const { showToast } = useToast()
  const data = useApiData(() => profilesApi.listOperatingCities(), [])
  const cities = data.data ?? []

  const [states, setStates] = useState<string[]>(FALLBACK_STATES)
  const [selectedState, setSelectedState] = useState('')
  const [availableCities, setAvailableCities] = useState<string[]>([])
  const [selectedCity, setSelectedCity] = useState('')
  const [customCity, setCustomCity] = useState('')
  const [isPrimary, setIsPrimary] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    locationsApi.getStates().then((res) => {
      if (res.states && res.states.length > 0) setStates(res.states)
    }).catch(() => {})
  }, [])

  useEffect(() => {
    if (!selectedState) {
      setAvailableCities([])
      setSelectedCity('')
      return
    }
    locationsApi.getCities(selectedState).then((res) => {
      setAvailableCities(res.cities || [])
    }).catch(() => setAvailableCities([]))
  }, [selectedState])

  async function handleAddCity(e: FormEvent) {
    e.preventDefault()
    const targetCity = selectedCity === '__OTHER__' ? customCity.trim() : selectedCity.trim()
    if (!selectedState) {
      setError('Please select a state.')
      return
    }
    if (!targetCity) {
      setError('Please select or enter a city.')
      return
    }
    setSaving(true)
    setError('')
    try {
      await profilesApi.createOperatingCity({
        state: selectedState,
        city: targetCity,
        is_primary: isPrimary || cities.length === 0,
      })
      showToast(`${targetCity}, ${selectedState} added as operating city.`, 'success')
      setSelectedCity('')
      setCustomCity('')
      setIsPrimary(false)
      data.reload()
      onCitiesChanged?.()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not add operating city.')
    } finally {
      setSaving(false)
    }
  }

  async function handleSetPrimary(id: string, cityName: string) {
    try {
      await profilesApi.setPrimaryOperatingCity(id)
      showToast(`${cityName} is now your primary operating city.`, 'success')
      data.reload()
      onCitiesChanged?.()
    } catch (caught) {
      showToast(caught instanceof Error ? caught.message : 'Could not set primary city.', 'error')
    }
  }

  async function handleDelete(id: string, cityName: string) {
    try {
      await profilesApi.deleteOperatingCity(id)
      showToast(`${cityName} removed from operating cities.`, 'success')
      data.reload()
      onCitiesChanged?.()
    } catch (caught) {
      showToast(caught instanceof Error ? caught.message : 'Could not remove operating city.', 'error')
    }
  }

  return (
    <div className="manager-operating-cities" style={{ marginBottom: '2.5rem' }}>
      <div style={{ marginBottom: '1.25rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.25rem' }}>
          <h3 style={{ margin: 0 }}>Operating Cities ({cities.length})</h3>
          <Badge tone="accent">Event Manager Scope</Badge>
        </div>
        <p style={{ margin: 0, fontSize: '0.875rem', color: 'var(--color-muted)' }}>
          As an Event Manager, you discover and quote published event requests across entire cities. Configure your primary operating city and any additional regions you service.
        </p>
      </div>

      {data.error && <ErrorState description={data.error} onRetry={data.reload} />}
      {data.loading && <Spinner label="Loading operating cities" />}

      {cities.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', marginBottom: '1.5rem' }}>
          {cities.map((item, idx) => (
            <div
              key={item.id || `${item.city}-${idx}`}
              className="card"
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                padding: '0.85rem 1.15rem',
                borderLeft: item.is_primary ? '4px solid var(--color-orange, #e879a9)' : undefined,
              }}
            >
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                  <Icon name="mapPin" size={16} />
                  <strong style={{ fontSize: '1rem' }}>{item.city}</strong>
                  <span style={{ color: 'var(--color-muted)', fontSize: '0.875rem' }}>{item.state}</span>
                  {item.is_primary && <Badge tone="accent">Primary Operating City</Badge>}
                  {item.is_derived && <Badge tone="neutral">Derived from coverage</Badge>}
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                {!item.is_primary && item.id && (
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={() => handleSetPrimary(item.id!, item.city)}
                  >
                    Set as Primary
                  </Button>
                )}
                {item.id && (
                  <Button
                    type="button"
                    size="sm"
                    variant="quiet"
                    onClick={() => handleDelete(item.id!, item.city)}
                  >
                    Remove
                  </Button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      <Card style={{ padding: '1.25rem' }}>
        <h4 style={{ margin: '0 0 0.75rem 0' }}>Add an Operating City</h4>
        <form onSubmit={handleAddCity} noValidate>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1rem', marginBottom: '1rem' }}>
            <Select
              label="State / Union Territory"
              name="opState"
              required
              value={selectedState}
              onChange={(e) => {
                setSelectedState(e.target.value)
                setSelectedCity('')
                setCustomCity('')
              }}
            >
              <option value="">Select State...</option>
              {states.map((st) => (
                <option key={st} value={st}>{st}</option>
              ))}
            </Select>

            {availableCities.length > 0 && selectedCity !== '__OTHER__' ? (
              <Select
                label="City"
                name="opCity"
                required
                disabled={!selectedState}
                value={selectedCity}
                onChange={(e) => setSelectedCity(e.target.value)}
              >
                <option value="">{selectedState ? 'Select City...' : 'Choose State first'}</option>
                {availableCities.map((ct) => (
                  <option key={ct} value={ct}>{ct}</option>
                ))}
                <option value="__OTHER__">Other (Enter custom city)</option>
              </Select>
            ) : (
              <div>
                <Input
                  label="City"
                  name="opCityCustom"
                  required
                  placeholder="Enter city name"
                  value={selectedCity === '__OTHER__' ? customCity : selectedCity}
                  onChange={(e) => {
                    if (selectedCity === '__OTHER__') setCustomCity(e.target.value)
                    else setSelectedCity(e.target.value)
                  }}
                />
                {availableCities.length > 0 && (
                  <button
                    type="button"
                    className="location-selector__mode-toggle"
                    style={{ marginTop: '0.25rem', fontSize: '0.75rem' }}
                    onClick={() => setSelectedCity('')}
                  >
                    Choose from list of {selectedState} cities
                  </button>
                )}
              </div>
            )}
          </div>

          <div style={{ marginBottom: '1rem' }}>
            <Checkbox
              label="Set as primary operating city"
              name="opIsPrimary"
              checked={isPrimary || cities.length === 0}
              disabled={cities.length === 0}
              onChange={(e) => setIsPrimary(e.target.checked)}
            />
          </div>

          {error && <p className="customer-error" role="alert" style={{ marginBottom: '1rem' }}>{error}</p>}

          <Button type="submit" disabled={saving}>
            {saving ? 'Adding...' : '+ Add Operating City'}
          </Button>
        </form>
      </Card>
    </div>
  )
}

function EmbeddedCoverageManager({ providerKind, onCoverageChanged }: { providerKind?: ProviderKind; onCoverageChanged?: () => void }) {
  const { showToast } = useToast()
  const data = useApiData(() => profilesApi.listProviderCoverage(), [])
  const coverage = data.data ?? []
  const [values, setValues] = useState<LocationValue>({ pinCode: '', locality: '', city: '', state: '' })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!values.pinCode || !values.locality || !values.city || !values.state) {
      setError('Please fill in PIN code, locality, city, and state.')
      return
    }
    setSaving(true)
    setError('')
    try {
      await profilesApi.createProviderCoverage({
        pin_code: values.pinCode,
        locality: values.locality.trim(),
        city: values.city.trim(),
        state: values.state.trim(),
      })
      setValues({ pinCode: '', locality: '', city: '', state: '' })
      showToast('Coverage location added.', 'success')
      data.reload()
      onCoverageChanged?.()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not add that location.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="coverage-manager">
      {/* Event Managers have operating cities */}
      {providerKind === 'MANAGER' && (
        <ManagerOperatingCitiesSection onCitiesChanged={onCoverageChanged} />
      )}

      <div style={{ marginBottom: '1.5rem' }}>
        <h3>Specific Service Coverage Locations ({coverage.length})</h3>
        <p style={{ margin: 0, fontSize: '0.875rem', color: 'var(--color-muted)' }}>
          HiddenStage matches individual service requests strictly by the exact PIN codes and localities you cover.
        </p>
      </div>

      {data.error && <ErrorState description={data.error} onRetry={data.reload} />}
      {data.loading && <Spinner label="Loading coverage" />}

      {coverage.length === 0 && !data.loading && (
        <EmptyState title="No coverage locations yet" description="Add at least one PIN code so organisers in that area can find and invite you." />
      )}

      {coverage.length > 0 && (
        <div className="coverage-list" style={{ marginBottom: '1.5rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          {coverage.map((location) => (
            <div className="card coverage-row" key={location.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0.75rem 1rem' }}>
              <div>
                <strong>{location.locality}</strong>
                <small style={{ display: 'block', color: 'var(--color-muted)' }}>
                  {location.city}, {location.state} · PIN {location.pin_code}
                </small>
              </div>
              <Button
                type="button"
                size="sm"
                variant="quiet"
                onClick={() =>
                  void profilesApi.deleteProviderCoverage(location.id).then(() => {
                    showToast('Coverage removed.', 'success')
                    data.reload()
                    onCoverageChanged?.()
                  })
                }
              >
                Remove
              </Button>
            </div>
          ))}
        </div>
      )}

      <div className="card customer-form" style={{ padding: '1.25rem' }}>
        <h4 style={{ margin: '0 0 1rem 0' }}>Add a new coverage location</h4>
        <form onSubmit={submit} noValidate>
          <LocationSelector
            value={values}
            onChange={(next) => setValues(next)}
          />
          {error && <p className="customer-error" role="alert" style={{ marginTop: '1rem' }}>{error}</p>}
          <div style={{ marginTop: '1rem' }}>
            <Button type="submit" disabled={saving}>{saving ? 'Adding…' : '+ Add coverage location'}</Button>
          </div>
        </form>
      </div>
    </div>
  )
}

function EmbeddedServicesManager({ providerKind, onServicesChanged }: { providerKind: ProviderKind; onServicesChanged?: () => void }) {
  const { showToast } = useToast()
  const categoriesState = useCategories()
  const data = useApiData(() => profilesApi.listProviderServices(), [])
  const services: ApiProviderService[] = data.data ?? []
  const categories = categoriesState.data ?? []
  const available = categories.filter((category) => !services.some((service) => service.category === category.code))
  const [newCategory, setNewCategory] = useState('')
  const [error, setError] = useState('')
  const [editing, setEditing] = useState<ApiProviderService | null>(null)
  const [busy, setBusy] = useState(false)

  const isIndividual = providerKind === 'INDIVIDUAL_SERVICE_PROVIDER'
  const canAddMore = !isIndividual || services.length === 0

  async function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!newCategory) {
      setError('Choose a category to add.')
      return
    }
    if (isIndividual && services.length >= 1) {
      setError('Individual Service Providers can offer only one primary service category.')
      return
    }
    setBusy(true)
    setError('')
    try {
      await profilesApi.createProviderService({ category: newCategory })
      setNewCategory('')
      showToast('Service added. Configure pricing and description.', 'success')
      data.reload()
      onServicesChanged?.()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not add service.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="services-manager">
      <div style={{ marginBottom: '1.5rem' }}>
        <h3>Services & Packages ({services.length})</h3>
        <p style={{ margin: 0, fontSize: '0.875rem', color: 'var(--color-muted)' }}>
          {isIndividual
            ? 'Individual Service Providers offer one specialized service. Keep starting prices and details accurate.'
            : 'List all services, packages, and starting prices you offer for events.'}
        </p>
      </div>

      {data.error && <ErrorState description={data.error} onRetry={data.reload} />}
      {data.loading && <Spinner label="Loading services" />}

      {!data.loading && services.length === 0 && (
        <EmptyState title="No services configured" description="Add a service category to display on your profile and receive quote requests." />
      )}

      {services.length > 0 && (
        <div className="service-manage-list" style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', marginBottom: '1.5rem' }}>
          {services.map((service) => (
            <div className={`card service-manage ${service.is_active ? '' : 'service-manage--inactive'}`} key={service.id} style={{ padding: '1rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.25rem' }}>
                    <h4 style={{ margin: 0 }}>{service.title || service.category_name}</h4>
                    <Badge tone={service.is_active ? 'success' : 'neutral'}>{service.is_active ? 'Active' : 'Hidden'}</Badge>
                  </div>
                  <small style={{ color: 'var(--color-muted)' }}>
                    {service.category_name} · {service.base_price_paise !== null ? `Starting from ${formatPaise(service.base_price_paise)}` : 'Price on request'}
                  </small>
                  {service.description && <p style={{ fontSize: '0.875rem', margin: '0.5rem 0 0 0' }}>{service.description}</p>}
                </div>
                <div style={{ display: 'flex', gap: '0.5rem' }}>
                  <Button type="button" size="sm" variant="quiet" onClick={() => setEditing(service)}>Edit</Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="quiet"
                    onClick={() =>
                      void profilesApi.updateProviderService(service.id, { is_active: !service.is_active }).then(() => {
                        data.reload()
                        onServicesChanged?.()
                      })
                    }
                  >
                    {service.is_active ? 'Hide' : 'Show'}
                  </Button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {canAddMore ? (
        <div className="card customer-form" style={{ padding: '1.25rem' }}>
          <h4 style={{ margin: '0 0 1rem 0' }}>Add a service category</h4>
          {available.length === 0 ? (
            <p className="muted-note">All catalogue categories are already in your services.</p>
          ) : (
            <form onSubmit={add} style={{ display: 'flex', gap: '0.5rem', alignItems: 'flex-end', flexWrap: 'wrap' }}>
              <div style={{ flex: 1, minWidth: '220px' }}>
                <Select label="Category" name="newCategory" value={newCategory} onChange={(event) => setNewCategory(event.target.value)}>
                  <option value="">Choose a category</option>
                  {available.map((category) => (
                    <option key={category.code} value={category.code}>
                      {category.name}
                    </option>
                  ))}
                </Select>
              </div>
              <Button type="submit" disabled={busy}>{busy ? 'Adding…' : '+ Add Service'}</Button>
            </form>
          )}
          {error && <p className="customer-error" role="alert">{error}</p>}
        </div>
      ) : (
        <p className="muted-note" style={{ fontSize: '0.875rem' }}>
          Individual Service Providers can offer only one primary category. Change your profile role in "Profile Details" if you manage multiple categories.
        </p>
      )}

      {editing && (
        <ServiceDialog
          service={editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null)
            data.reload()
            onServicesChanged?.()
            showToast('Service updated.', 'success')
          }}
        />
      )}
    </div>
  )
}

function PortfolioManager({
  categories,
  services = [],
  providerCategories = [],
  onItemsChanged,
}: {
  categories: { code: string; name: string }[]
  services?: ApiProviderService[]
  providerCategories?: string[]
  onItemsChanged?: () => void
}) {
  const { showToast } = useToast()
  const data = useApiData(() => profilesApi.listPortfolioItems(), [])
  const items = useMemo(() => data.data ?? [], [data.data])

  const [activeAlbumTab, setActiveAlbumTab] = useState<string>('ALL')
  const [showAdd, setShowAdd] = useState(false)
  const uploadHeadingRef = useRef<HTMLHeadingElement>(null)
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [category, setCategory] = useState('')
  const [eventDate, setEventDate] = useState('')
  const [files, setFiles] = useState<File[]>([])
  const [filePreviews, setFilePreviews] = useState<string[]>([])
  const [newAlbumName, setNewAlbumName] = useState('')
  const [visibility, setVisibility] = useState<PortfolioVisibility>('PUBLIC')
  const [setAsCover, setSetAsCover] = useState(true)
  const [saving, setSaving] = useState(false)
  const [uploadProgress, setUploadProgress] = useState('')
  const [error, setError] = useState('')
  const [editingItem, setEditingItem] = useState<ApiPortfolioItem | null>(null)
  const [editingTitle, setEditingTitle] = useState('')
  const [editingDescription, setEditingDescription] = useState('')
  const [editingVisibility, setEditingVisibility] = useState<PortfolioVisibility>('PUBLIC')
  const [editingFile, setEditingFile] = useState<File | null>(null)
  const [editingPreview, setEditingPreview] = useState('')

  useEffect(() => {
    if (!showAdd) return

    const frame = window.requestAnimationFrame(() => {
      const heading = uploadHeadingRef.current
      if (!heading) return

      heading.scrollIntoView({
        behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
        block: 'center',
      })
      heading.focus({ preventScroll: true })
    })

    return () => window.cancelAnimationFrame(frame)
  }, [showAdd])

  // Compute dedicated service category albums from provider services and categories
  const serviceAlbums = useMemo(() => {
    const codes = new Set<string>()
    services.forEach((s) => {
      if (s.category) codes.add(s.category)
    })
    providerCategories.forEach((c) => {
      if (c) codes.add(c)
    })
    items.forEach((item) => {
      const categoryCode = item.category?.trim()
      if (categoryCode && !codes.has(categoryCode)) codes.add(categoryCode)
    })
    const baseCodes = codes.size > 0 ? Array.from(codes) : categories.map((c) => c.code)

    return baseCodes.map((code) => {
      const catObj = categories.find((c) => c.code === code)
      const serviceObj = services.find((s) => s.category === code)
      const albumName = catObj?.name || serviceObj?.title || code.replace(/-/g, ' ').replace(/\b\w/g, (l) => l.toUpperCase())

      const albumItems = items.filter((it) => {
        const icat = (it.category || '').toLowerCase().trim()
        const cCode = code.toLowerCase().trim()
        const sTitle = (serviceObj?.title || '').toLowerCase().trim()
        return (
          icat === cCode ||
          (sTitle && icat === sTitle) ||
          (cCode && icat.replace(/-/g, '') === cCode.replace(/-/g, ''))
        )
      })

      return {
        code,
        name: albumName,
        service: serviceObj,
        items: albumItems,
      }
    })
  }, [categories, services, providerCategories, items])

  const generalItems = useMemo(() => {
    const allAlbumCodes = new Set(serviceAlbums.map((a) => a.code.toLowerCase().trim()))
    return items.filter((it) => {
      const icat = (it.category || '').toLowerCase().trim()
      return !icat || !allAlbumCodes.has(icat)
    })
  }, [serviceAlbums, items])

  function openUploadForCategory(catCode?: string) {
    if (catCode) {
      setCategory(catCode)
    } else if (serviceAlbums.length > 0 && !category) {
      setCategory(serviceAlbums[0].code)
    }
    setShowAdd(true)
  }

  function handleFileChange(selectedFiles: FileList | null) {
    filePreviews.forEach((url) => URL.revokeObjectURL(url))
    if (!selectedFiles?.length) {
      setFiles([])
      setFilePreviews([])
      return
    }
    const selected = Array.from(selectedFiles)
    if (selected.length > 10) {
      setError('You can add up to 10 photos at a time.')
      setFiles([])
      setFilePreviews([])
      return
    }
    for (const selectedFile of selected) {
      const ext = selectedFile.name.split('.').pop()?.toLowerCase() || ''
      if (!['jpg', 'jpeg', 'png', 'webp', 'gif'].includes(ext)) {
        setError(`Unsupported file extension '.${ext}'. Only JPG, PNG, WebP, and GIF images are allowed.`)
        setFiles([])
        setFilePreviews([])
        return
      }
      if (selectedFile.size > 10 * 1024 * 1024) {
        setError(`"${selectedFile.name}" exceeds the 10 MB image limit.`)
        setFiles([])
        setFilePreviews([])
        return
      }
    }
    setError('')
    setFiles(selected)
    setFilePreviews(selected.map((selectedFile) => URL.createObjectURL(selectedFile)))
  }

  async function handleAdd(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!title.trim()) {
      setError('Title is required.')
      return
    }
    if (category === '__new__' && !newAlbumName.trim()) {
      setError('Enter a name for the new album.')
      return
    }
    if (files.length === 0) {
      setError('Choose at least one image to upload.')
      return
    }
    setSaving(true)
    setUploadProgress(`Preparing ${files.length} image${files.length === 1 ? '' : 's'}…`)
    setError('')
    try {
      const albumCategory = category === '__new__' ? newAlbumName.trim() : category
      for (let index = 0; index < files.length; index++) {
        const selectedFile = files[index]
        setUploadProgress(`Uploading ${index + 1} of ${files.length}…`)
        const formData = new FormData()
        formData.append('title', files.length === 1 ? title.trim() : `${title.trim()} ${index + 1}`)
        if (description.trim()) formData.append('description', description.trim())
        if (albumCategory) formData.append('category', albumCategory)
        if (eventDate) formData.append('event_date', eventDate)
        formData.append('media_kind', 'IMAGE')
        formData.append('visibility', visibility)
        formData.append('file', selectedFile)
        if (setAsCover && index === 0) formData.append('position', '0')
        await profilesApi.createPortfolioItem(formData)
      }
      showToast(`${files.length === 1 ? 'Showcase photo' : `${files.length} showcase photos`} added to album.`, 'success')
      filePreviews.forEach((url) => URL.revokeObjectURL(url))
      setShowAdd(false)
      setTitle('')
      setDescription('')
      setEventDate('')
      setFiles([])
      setFilePreviews([])
      setNewAlbumName('')
      setCategory(albumCategory)
      setUploadProgress('')
      data.reload()
      onItemsChanged?.()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not add portfolio item.')
    } finally {
      setUploadProgress('')
      setSaving(false)
    }
  }

  async function handleSetCover(targetItem: ApiPortfolioItem, albumItems: ApiPortfolioItem[]) {
    try {
      await profilesApi.updatePortfolioItem(targetItem.id, { position: 0 })
      // Bump remaining items
      for (let i = 0; i < albumItems.length; i++) {
        const it = albumItems[i]
        if (it.id !== targetItem.id && it.position <= 0) {
          await profilesApi.updatePortfolioItem(it.id, { position: i + 1 })
        }
      }
      showToast(`"${targetItem.title}" set as service card background!`, 'success')
      data.reload()
      onItemsChanged?.()
    } catch (caught) {
      showToast(caught instanceof Error ? caught.message : 'Could not update cover photo.', 'error')
    }
  }

  async function handleDelete(id: string) {
    try {
      await profilesApi.deletePortfolioItem(id)
      showToast('Portfolio item removed.', 'success')
      data.reload()
      onItemsChanged?.()
    } catch (caught) {
      showToast(caught instanceof Error ? caught.message : 'Could not delete item.', 'error')
    }
  }

  function openEdit(item: ApiPortfolioItem) {
    setEditingItem(item)
    setEditingTitle(item.title)
    setEditingDescription(item.description)
    setEditingVisibility(item.visibility)
    setEditingFile(null)
    setEditingPreview('')
  }

  async function saveEdit() {
    if (!editingItem) return
    if (!editingTitle.trim()) {
      setError('Title is required.')
      return
    }
    setSaving(true)
    setError('')
    try {
      if (editingFile) {
        const ext = editingFile.name.split('.').pop()?.toLowerCase() || ''
        if (!['jpg', 'jpeg', 'png', 'webp', 'gif'].includes(ext)) {
          throw new Error('Choose a JPG, PNG, WebP, or GIF replacement image.')
        }
        if (editingFile.size > 10 * 1024 * 1024) {
          throw new Error('Replacement image size must be 10 MB or less.')
        }
        const formData = new FormData()
        formData.append('title', editingTitle.trim())
        formData.append('description', editingDescription.trim())
        formData.append('visibility', editingVisibility)
        formData.append('file', editingFile)
        formData.append('media_kind', 'IMAGE')
        await profilesApi.updatePortfolioItem(editingItem.id, formData)
      } else {
        await profilesApi.updatePortfolioItem(editingItem.id, {
          title: editingTitle.trim(),
          description: editingDescription.trim(),
          visibility: editingVisibility,
        })
      }
      showToast('Portfolio item updated.', 'success')
      setEditingItem(null)
      setEditingPreview('')
      data.reload()
      onItemsChanged?.()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not update portfolio item.')
    } finally {
      setSaving(false)
    }
  }

  const displayedAlbums = activeAlbumTab === 'ALL'
    ? serviceAlbums
    : serviceAlbums.filter((a) => a.code === activeAlbumTab)

  const showGeneralAlbum = activeAlbumTab === 'ALL' || activeAlbumTab === 'GENERAL'

  return (
    <div className="portfolio-manager">
      {/* Overview Notice */}
      <div className="portfolio-banner">
        <div className="portfolio-banner__text">
          <h3 style={{ margin: '0 0 0.35rem 0', color: 'var(--color-orange)' }}>
            Service Category Albums & Background Showcase
          </h3>
          <p style={{ margin: 0, fontSize: '0.9rem', color: 'var(--color-muted)' }}>
            Every service category you offer has its own dedicated portfolio album. Photos uploaded into a category album will appear in your public portfolio, and the <strong>Cover Photo (first image)</strong> will automatically be displayed as the photo background for that service offering on your profile.
          </p>
        </div>
        <Button type="button" onClick={() => openUploadForCategory()}>
          {showAdd ? 'Close upload form' : '+ Upload to Portfolio'}
        </Button>
      </div>

      {/* Album Filter Tabs */}
      <div className="portfolio-filter-tabs">
        <button
          type="button"
          className={`portfolio-filter-tab ${activeAlbumTab === 'ALL' ? 'portfolio-filter-tab--active' : ''}`}
          onClick={() => setActiveAlbumTab('ALL')}
        >
          All Albums ({items.length})
        </button>
        {serviceAlbums.map((album) => (
          <button
            key={album.code}
            type="button"
            className={`portfolio-filter-tab ${activeAlbumTab === album.code ? 'portfolio-filter-tab--active' : ''}`}
            onClick={() => setActiveAlbumTab(album.code)}
          >
            {album.name} ({album.items.length})
          </button>
        ))}
        {generalItems.length > 0 && (
          <button
            type="button"
            className={`portfolio-filter-tab ${activeAlbumTab === 'GENERAL' ? 'portfolio-filter-tab--active' : ''}`}
            onClick={() => setActiveAlbumTab('GENERAL')}
          >
            General Showcase ({generalItems.length})
          </button>
        )}
      </div>

      {/* Upload Form */}
      {showAdd && (
        <div className="card portfolio-upload-card" style={{ padding: '1.5rem', marginBottom: '1.75rem', border: '1px solid var(--color-orange)' }}>
          <form onSubmit={handleAdd} noValidate>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <h4 ref={uploadHeadingRef} tabIndex={-1} style={{ margin: 0 }}>Add Photo to Album</h4>
              <Badge tone="accent">
                {serviceAlbums.find((a) => a.code === category)?.name || 'Select Category Album'}
              </Badge>
            </div>

            <div className="event-form-grid">
              <Select
                label="Service Category Album"
                name="portfolioCategory"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                required
                hint="Choose which service offering this photo represents"
              >
                <option value="">Choose service category album</option>
                {serviceAlbums.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.name} Album
                  </option>
                ))}
                <option value="general">General / Other Showcase</option>
                <option value="__new__">Create a new album</option>
              </Select>

              <Input
                label="Photo / Project Title"
                name="portfolioTitle"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Royal Banquet Hall Lighting Setup"
              />
            </div>

            {category === '__new__' && (
              <Input
                label="New album name"
                name="newPortfolioAlbum"
                required
                value={newAlbumName}
                onChange={(e) => setNewAlbumName(e.target.value)}
                placeholder="e.g. Luxury Weddings"
                hint="A custom album will be created when you upload the photos."
              />
            )}

            <div className="event-form-grid">
              <Select
                label="Visibility"
                name="visibility"
                value={visibility}
                onChange={(e) => setVisibility(e.target.value as PortfolioVisibility)}
              >
                <option value="PUBLIC">Public — visible on public profile</option>
                <option value="PRIVATE">Private — client reference only</option>
              </Select>
            </div>

            <div className="portfolio-multi-upload">
              <label>
                <span>Photos</span>
                <input
                  type="file"
                  multiple
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  onChange={(e) => handleFileChange(e.target.files)}
                />
                <small>Select up to 10 JPG, PNG, WebP, or GIF images.</small>
              </label>
              {filePreviews.length > 0 && (
                <div className="portfolio-preview-grid" aria-label="Selected photo previews">
                  {filePreviews.map((preview, index) => (
                    <div className="portfolio-preview-thumb" key={`${preview}-${index}`}>
                      <img src={preview} alt={`Selected photo ${index + 1} preview`} />
                      <button type="button" onClick={() => {
                        URL.revokeObjectURL(preview)
                        setFiles((current) => current.filter((_, fileIndex) => fileIndex !== index))
                        setFilePreviews((current) => current.filter((_, previewIndex) => previewIndex !== index))
                      }} aria-label={`Remove selected photo ${index + 1}`}>×</button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div style={{ margin: '0.75rem 0' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer', fontSize: '0.9rem' }}>
                <input
                  type="checkbox"
                  checked={setAsCover}
                  onChange={(e) => setSetAsCover(e.target.checked)}
                />
                <strong>Set as Cover Photo</strong> (Use this picture as the background for this service category card)
              </label>
            </div>

            <Input
              label="Event Date (optional)"
              name="portfolioDate"
              type="date"
              value={eventDate}
              onChange={(e) => setEventDate(e.target.value)}
            />

            <Textarea
              label="Description (optional)"
              name="portfolioDescription"
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Highlight key details, themes, venue, or outcomes..."
            />

            {error && <p className="customer-error" role="alert">{error}</p>}

            <div style={{ display: 'flex', gap: '0.75rem', marginTop: '1.25rem' }}>
              <Button type="submit" disabled={saving}>
                {saving ? (uploadProgress || 'Uploading…') : 'Upload to Album'}
              </Button>
              <Button type="button" variant="secondary" onClick={() => setShowAdd(false)}>
                Cancel
              </Button>
            </div>
          </form>
        </div>
      )}

      {/* Render Service Category Albums */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '2rem' }}>
        {displayedAlbums.map((album) => {
          const firstImage = album.items.find((it) => it.media_kind === 'IMAGE' && it.media)
          return (
            <div key={album.code} className="portfolio-album-box">
              <div className="portfolio-album-header">
                <div className="portfolio-album-info">
                  <div className="portfolio-album-title-row">
                    <h4 className="portfolio-album-title">{album.name} Album</h4>
                    <Badge tone={album.items.length > 0 ? 'success' : 'neutral'}>
                      {album.items.length} {album.items.length === 1 ? 'photo' : 'photos'}
                    </Badge>
                  </div>
                  <p className="portfolio-album-subtitle">
                    ★ <strong>Service Card Background:</strong> {firstImage ? 'The photo marked with ★ below is used as the background on your public profile.' : 'Upload a photo to give your service card an authentic photo background.'}
                  </p>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => openUploadForCategory(album.code)}
                >
                  + Add to {album.name}
                </Button>
              </div>

              {album.items.length === 0 ? (
                <div className="portfolio-album-empty">
                  <div className="portfolio-album-empty__icon">
                    <Icon name="camera" size={26} />
                  </div>
                  <p className="portfolio-album-empty__text">
                    No photos in the <strong>{album.name}</strong> album yet. Upload photos of your past {album.name.toLowerCase()} work to make your service card stand out with a custom background!
                  </p>
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => openUploadForCategory(album.code)}
                  >
                    Upload {album.name} Photo
                  </Button>
                </div>
              ) : (
                <div className="portfolio-album-gallery">
                  {album.items.map((item) => {
                    const isCover = item.id === firstImage?.id
                    return (
                      <div
                        key={item.id}
                        className={`portfolio-album-card ${isCover ? 'portfolio-album-card--cover' : ''}`}
                      >
                        <div className="portfolio-album-card__media">
                          {item.media ? (
                            <img src={item.media} alt={item.title} />
                          ) : (
                            <div className="portfolio-album-card__placeholder">
                              <Icon name="fileText" size={28} />
                            </div>
                          )}
                          {isCover && (
                            <div className="portfolio-album-card__cover-tag">
                              ★ Service Card Background
                            </div>
                          )}
                        </div>

                        <div className="portfolio-album-card__content">
                          <div className="portfolio-album-card__meta">
                            <Badge tone={item.visibility === 'PUBLIC' ? 'success' : 'neutral'}>
                              {item.visibility}
                            </Badge>
                            {item.event_date && <small>{item.event_date}</small>}
                          </div>
                          <h5 className="portfolio-album-card__title">{item.title}</h5>
                          {item.description && (
                            <p className="portfolio-album-card__desc">{item.description}</p>
                          )}
                        </div>

                        <div className="portfolio-album-card__actions">
                          {!isCover && item.media_kind === 'IMAGE' && (
                            <button
                              type="button"
                              className="portfolio-action-btn"
                              onClick={() => void handleSetCover(item, album.items)}
                              title="Set as background image for this service category card"
                            >
                              ★ Set as Background
                            </button>
                          )}
                          {item.media && (
                            <a
                              href={item.media}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="portfolio-action-btn"
                            >
                              View <Icon name="arrowUpRight" size={12} />
                            </a>
                          )}
                          {item.external_url && (
                            <a
                              href={item.external_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="portfolio-action-btn"
                            >
                              Link <Icon name="arrowUpRight" size={12} />
                            </a>
                          )}
                          <button
                            type="button"
                            className="portfolio-action-btn"
                            onClick={() => openEdit(item)}
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            className="portfolio-action-btn"
                            onClick={() => openEdit(item)}
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            className="portfolio-action-btn portfolio-action-btn--danger"
                            onClick={() => void handleDelete(item.id)}
                          >
                            Delete
                          </button>
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          )
        })}

        {/* General Showcase Album if exists */}
        {showGeneralAlbum && generalItems.length > 0 && (
          <div className="portfolio-album-box">
            <div className="portfolio-album-header">
              <div className="portfolio-album-info">
                <div className="portfolio-album-title-row">
                  <h4 className="portfolio-album-title">General / Additional Showcase</h4>
                  <Badge tone="neutral">{generalItems.length} items</Badge>
                </div>
                <p className="portfolio-album-subtitle">
                  Work showcase items not tied to a specific service category offering.
                </p>
              </div>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={() => openUploadForCategory('general')}
              >
                + Add General Item
              </Button>
            </div>

            <div className="portfolio-album-gallery">
              {generalItems.map((item) => (
                <div key={item.id} className="portfolio-album-card">
                  <div className="portfolio-album-card__media">
                    {item.media ? (
                      <img src={item.media} alt={item.title} />
                    ) : (
                      <div className="portfolio-album-card__placeholder">
                        <Icon name="fileText" size={28} />
                      </div>
                    )}
                  </div>

                  <div className="portfolio-album-card__content">
                    <div className="portfolio-album-card__meta">
                      <Badge tone={item.visibility === 'PUBLIC' ? 'success' : 'neutral'}>
                        {item.visibility}
                      </Badge>
                      {item.event_date && <small>{item.event_date}</small>}
                    </div>
                    <h5 className="portfolio-album-card__title">{item.title}</h5>
                    {item.description && (
                      <p className="portfolio-album-card__desc">{item.description}</p>
                    )}
                  </div>

                  <div className="portfolio-album-card__actions">
                    {item.media && (
                      <a
                        href={item.media}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="portfolio-action-btn"
                      >
                        View <Icon name="arrowUpRight" size={12} />
                      </a>
                    )}
                    {item.external_url && (
                      <a
                        href={item.external_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="portfolio-action-btn"
                      >
                        Link <Icon name="arrowUpRight" size={12} />
                      </a>
                    )}
                    <button
                      type="button"
                      className="portfolio-action-btn portfolio-action-btn--danger"
                      onClick={() => void handleDelete(item.id)}
                    >
                      Delete
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
      {editingItem && (
        <Modal open title={`Edit ${editingItem.title}`} onClose={() => setEditingItem(null)}>
          <div className="modal-stack">
            <Input label="Photo title" name="editPortfolioTitle" required value={editingTitle} onChange={(event) => setEditingTitle(event.target.value)} />
            <Textarea label="Description" name="editPortfolioDescription" rows={3} value={editingDescription} onChange={(event) => setEditingDescription(event.target.value)} />
            <Select label="Visibility" name="editPortfolioVisibility" value={editingVisibility} onChange={(event) => setEditingVisibility(event.target.value as PortfolioVisibility)}>
              <option value="PUBLIC">Public — visible on public profile</option>
              <option value="PRIVATE">Private — client reference only</option>
            </Select>
            <label className="field">
              <span className="field__label">Replace image (optional)</span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
                onChange={(event) => {
                  const file = event.target.files?.[0] ?? null
                  if (editingPreview) URL.revokeObjectURL(editingPreview)
                  setEditingFile(file)
                  setEditingPreview(file ? URL.createObjectURL(file) : '')
                }}
              />
              <small className="field__hint">JPG, PNG, WebP, or GIF. Maximum 10 MB.</small>
            </label>
            {editingPreview && (
              <div className="portfolio-preview-thumb">
                <img src={editingPreview} alt="Replacement image preview" />
              </div>
            )}
            {error && <p className="customer-error" role="alert">{error}</p>}
            <div className="modal-actions">
              <Button type="button" variant="secondary" onClick={() => setEditingItem(null)} disabled={saving}>Cancel</Button>
              <Button type="button" onClick={() => void saveEdit()} disabled={saving}>{saving ? 'Saving…' : 'Save changes'}</Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  )
}

function TeamManager() {
  const { showToast } = useToast()
  const data = useApiData(() => profilesApi.listTeamMembers(), [])
  const team = data.data ?? []
  const [showAdd, setShowAdd] = useState(false)
  const [email, setEmail] = useState('')
  const [permissions, setPermissions] = useState<ProfileTeamPermission[]>([
    'MANAGE_PORTFOLIO',
    'VIEW_EVENTS',
  ])
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [editing, setEditing] = useState<ApiProfileTeamMember | null>(null)
  const [editPermissions, setEditPermissions] = useState<ProfileTeamPermission[]>([])
  const [editSaving, setEditSaving] = useState(false)
  const [editError, setEditError] = useState('')

  const allPermissions: { key: ProfileTeamPermission; label: string }[] = [
    { key: 'MANAGE_BUSINESS_PROFILE', label: 'Manage Business Profile & Details' },
    { key: 'MANAGE_PORTFOLIO', label: 'Manage Portfolio & Showcase' },
    { key: 'MANAGE_SERVICES', label: 'Manage Services & Pricing' },
    { key: 'MANAGE_TEAM', label: 'Manage Team Members' },
    { key: 'VIEW_EVENTS', label: 'View Client Events & Briefs' },
    { key: 'MANAGE_EVENTS', label: 'Manage Quotations & Events' },
  ]

  function togglePermission(key: ProfileTeamPermission) {
    setPermissions((prev) => (prev.includes(key) ? prev.filter((p) => p !== key) : [...prev, key]))
  }

  async function handleAdd(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!email.trim()) { setError('Email is required.'); return }
    setSaving(true); setError('')
    try {
      await profilesApi.createTeamMember({ email: email.trim(), permissions })
      showToast('Team assistant invited.', 'success')
      setShowAdd(false)
      setEmail('')
      data.reload()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not add team member.')
    } finally {
      setSaving(false)
    }
  }

  async function handleRemove(id: string) {
    try {
      await profilesApi.deleteTeamMember(id)
      showToast('Team member access revoked.', 'success')
      data.reload()
    } catch (caught) {
      showToast(caught instanceof Error ? caught.message : 'Could not revoke member.', 'error')
    }
  }

  async function handleToggleAccess(member: ApiProfileTeamMember) {
    try {
      await profilesApi.updateTeamMember(member.id, { is_active: !member.is_active })
      showToast(member.is_active ? 'Team assistant access paused.' : 'Team assistant access restored.', 'success')
      data.reload()
    } catch (caught) {
      showToast(caught instanceof Error ? caught.message : 'Could not update this assistant.', 'error')
    }
  }

  async function handleSavePermissions() {
    if (!editing) return
    setEditSaving(true); setEditError('')
    try {
      await profilesApi.updateTeamMember(editing.id, { permissions: editPermissions })
      showToast('Assistant permissions updated.', 'success')
      setEditing(null)
      data.reload()
    } catch (caught) {
      setEditError(caught instanceof Error ? caught.message : 'Could not update permissions.')
    } finally { setEditSaving(false) }
  }

  return (
    <div className="team-manager">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
        <div>
          <h3>Team assistants ({team.length})</h3>
          <p style={{ margin: 0, fontSize: '0.875rem', color: 'var(--color-muted)' }}>Grant trusted assistants access to manage your profile, portfolio or events with the existing permission set. An assistant is not an associated provider and is never granted crew access by this step.</p>
        </div>
        <Button type="button" onClick={() => setShowAdd(!showAdd)}>{showAdd ? 'Close form' : '+ Add Team Assistant'}</Button>
      </div>

      {showAdd && (
        <div className="card" style={{ padding: '1.25rem', marginBottom: '1.5rem', border: '1px solid var(--color-border)' }}>
          <form onSubmit={handleAdd} noValidate>
            <h4 style={{ margin: '0 0 1rem 0' }}>Invite Team Assistant</h4>
            <Input label="Assistant User Email" name="assistantEmail" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="assistant@example.com" />
            <fieldset style={{ border: 'none', padding: 0, margin: '1rem 0' }}>
              <legend style={{ fontWeight: 600, fontSize: '0.875rem', marginBottom: '0.5rem' }}>Permissions Granted:</legend>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: '0.5rem' }}>
                {allPermissions.map((p) => (
                  <label key={p.key} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.875rem' }}>
                    <input type="checkbox" checked={permissions.includes(p.key)} onChange={() => togglePermission(p.key)} />
                    {p.label}
                  </label>
                ))}
              </div>
            </fieldset>
            {error && <p className="customer-error" role="alert">{error}</p>}
            <div style={{ display: 'flex', gap: '0.5rem', marginTop: '1rem' }}>
              <Button type="submit" disabled={saving}>{saving ? 'Adding…' : 'Grant Permissions'}</Button>
              <Button type="button" variant="secondary" onClick={() => setShowAdd(false)}>Cancel</Button>
            </div>
          </form>
        </div>
      )}

      {team.length === 0 ? (
        <EmptyState title="No assistants added" description="Managers can delegate profile and event management permissions to staff or coordinators." />
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          {team.map((member) => (
            <div key={member.id} className="card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem', padding: '1rem', flexWrap: 'wrap' }}>
              <div>
                <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
                  <strong>{member.member_name || member.member_email}</strong>
                  <Badge tone={member.is_active ? 'success' : 'neutral'}>{member.is_active ? 'Active access' : 'Access paused'}</Badge>
                </div>
                <span style={{ color: 'var(--color-muted)', fontSize: '0.8rem' }}>{member.member_email}</span>
                <div style={{ display: 'flex', gap: '0.25rem', flexWrap: 'wrap', marginTop: '0.5rem' }}>
                  {member.permissions.length === 0
                    ? <small style={{ color: 'var(--color-muted)' }}>No permissions granted</small>
                    : member.permissions.map((p) => (
                      <Badge key={p}>{p.replace('MANAGE_', '').replace('VIEW_', '')}</Badge>
                    ))}
                </div>
              </div>
              <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                <Button type="button" size="sm" variant="quiet" onClick={() => { setEditing(member); setEditPermissions(member.permissions); setEditError('') }}>Edit permissions</Button>
                <Button type="button" size="sm" variant="quiet" onClick={() => void handleToggleAccess(member)}>{member.is_active ? 'Pause access' : 'Restore access'}</Button>
                <Button type="button" size="sm" variant="quiet" onClick={() => void handleRemove(member.id)}>Revoke</Button>
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal open={Boolean(editing)} title={`Permissions for ${editing?.member_name || editing?.member_email || 'team assistant'}`} onClose={() => setEditing(null)}>
        <div className="modal-stack">
          <p>These permissions apply to your business account only. Associated providers and crew never inherit them, and an assistant does not gain ownership or payouts.</p>
          <fieldset style={{ border: 'none', padding: 0, margin: 0 }}>
            <legend style={{ fontWeight: 600, fontSize: '0.875rem', marginBottom: '0.5rem' }}>Permissions granted</legend>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: '0.5rem' }}>
              {allPermissions.map((p) => (
                <label key={p.key} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.875rem' }}>
                  <input
                    type="checkbox"
                    checked={editPermissions.includes(p.key)}
                    onChange={() => setEditPermissions((prev) => prev.includes(p.key) ? prev.filter((item) => item !== p.key) : [...prev, p.key])}
                  />
                  {p.label}
                </label>
              ))}
            </div>
          </fieldset>
          {editError && <p className="customer-error" role="alert">{editError}</p>}
          <div className="modal-actions">
            <Button type="button" variant="secondary" disabled={editSaving} onClick={() => setEditing(null)}>Cancel</Button>
            <Button type="button" disabled={editSaving} onClick={() => void handleSavePermissions()}>{editSaving ? 'Saving…' : 'Save permissions'}</Button>
          </div>
        </div>
      </Modal>
    </div>
  )
}

function AssociationManager() {
  const { showToast } = useToast()
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<ApiManagerSearchResult[]>([])
  const [searching, setSearching] = useState(false)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [declining, setDeclining] = useState<ApiNetworkInvitation | null>(null)
  const [ending, setEnding] = useState<ApiNetworkAssociation | null>(null)
  const [endReason, setEndReason] = useState('')
  const data = useApiData(async () => {
    const [associations, invitations] = await Promise.all([
      networkApi.listAssociations(true),
      networkApi.listInvitations(),
    ])
    return { associations, invitations }
  }, [])
  const associations = data.data?.associations ?? []
  const invitations = data.data?.invitations ?? []
  const active = associations.filter((item) => item.status === 'ACTIVE')
  const ended = associations.filter((item) => item.status === 'ENDED')
  const incoming = invitations.filter((item) => item.status === 'PENDING' && item.direction !== 'OUTGOING')
  const outgoing = invitations.filter((item) => item.status === 'PENDING' && item.direction === 'OUTGOING')
  const answered = invitations.filter((item) => item.status !== 'PENDING')
  const relatedManagerIds = new Set([
    ...active.map((item) => item.counterpart_user_id),
    ...outgoing.map((item) => item.manager),
  ])
  const availableResults = results.filter((item) => !relatedManagerIds.has(item.user_id))

  async function handleSearch() {
    if (!query.trim()) return
    setSearching(true)
    try {
      const res = await profilesApi.searchManagers(query.trim())
      setResults(res)
    } catch {
      // ignore
    } finally {
      setSearching(false)
    }
  }

  async function handleRequest(managerUserId: string) {
    setBusy(managerUserId); setError('')
    try {
      await networkApi.requestAssociation(managerUserId, 'Requesting association to collaborate on events.')
      showToast('Association request sent.', 'success')
      data.reload()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not send request.')
    } finally { setBusy('') }
  }

  async function respond(invitation: ApiNetworkInvitation, accept: boolean) {
    setBusy(invitation.id); setError('')
    try {
      await networkApi.respondToInvitation(invitation.id, accept)
      showToast(accept ? 'Association accepted. The Manager can now send you work requests.' : 'Association request rejected.', accept ? 'success' : 'info')
      setDeclining(null)
      data.reload()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'The request could not be answered.')
    } finally { setBusy('') }
  }

  async function cancel(invitation: ApiNetworkInvitation) {
    setBusy(invitation.id); setError('')
    try {
      await networkApi.cancelInvitation(invitation.id)
      showToast('Association request cancelled.', 'success')
      data.reload()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'The request could not be cancelled.')
    } finally { setBusy('') }
  }

  async function confirmEnd() {
    if (!ending) return
    setBusy(ending.id); setError('')
    try {
      await networkApi.endAssociation(ending.id, endReason.trim())
      showToast('Association ended.', 'success')
      setEnding(null); setEndReason(''); data.reload()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'The association could not be ended.')
    } finally { setBusy('') }
  }

  return (
    <div className="association-manager">
      <h3>Affiliated Managers ({active.length})</h3>
      <p style={{ fontSize: '0.875rem', color: 'var(--color-muted)', marginBottom: '1rem' }}>An association lets a Manager send you work requests. It never grants access to their customers, quotations, financial records or account settings, and you keep quoting independently.</p>

      {error && <p className="customer-error" role="alert">{error}</p>}
      {data.loading && <Spinner label="Loading your associations" />}
      {data.error && <ErrorState description={data.error} onRetry={data.reload} />}

      <section className="network-section" id="incoming-association-requests">
        <div className="section-toolbar">
          <div><h2>Incoming association requests</h2><p>Managers asking to add you to their network. Accepting does not accept any work on your behalf.</p></div>
          <Badge tone="accent">{incoming.length}</Badge>
        </div>
        {incoming.length === 0
          ? <p className="muted-note">No incoming association requests right now.</p>
          : <div className="network-list">{incoming.map((invitation) => (
            <Card className="network-card" key={invitation.id}>
              <div className="network-card__head">
                <div className="network-card__identity">
                  <Avatar name={invitation.manager_profile?.display_name ?? invitation.manager_name} />
                  <div>
                    <h3>{invitation.manager_profile?.display_name ?? invitation.manager_name}</h3>
                    <p>{invitation.manager_profile?.description || 'Manager on HiddenStage'}</p>
                  </div>
                </div>
                <Badge tone="accent">Awaiting your response</Badge>
              </div>
              {invitation.message && <blockquote className="network-message">“{invitation.message}”</blockquote>}
              <div className="network-tags">{(invitation.manager_profile?.categories ?? []).map((code) => <Badge key={code}>{code}</Badge>)}</div>
              <p className="network-meta">Received {formatShortDate(invitation.created_at)} · expires {formatShortDate(invitation.expires_at)}</p>
              <div className="network-actions">
                <Button type="button" disabled={busy === invitation.id} onClick={() => void respond(invitation, true)}>{busy === invitation.id ? 'Saving…' : 'Accept request'}</Button>
                <Button type="button" variant="secondary" disabled={busy === invitation.id} onClick={() => setDeclining(invitation)}>Reject</Button>
              </div>
            </Card>
          ))}</div>}
      </section>

      <section className="network-section" id="active-associations">
        <div className="section-toolbar">
          <div><h2>Active associations</h2><p>Managers who can send you work requests and review your published services.</p></div>
          <Badge tone="success">{active.length}</Badge>
        </div>
        {active.length === 0
          ? <p className="muted-note">You are not associated with a Manager yet.</p>
          : <div className="network-list">{active.map((assoc) => (
            <Card className="network-card" key={assoc.id}>
              <div className="network-card__head">
                <div className="network-card__identity">
                  <Avatar name={assoc.counterpart_profile?.display_name ?? 'Manager'} />
                  <div>
                    <h3>{assoc.counterpart_profile?.display_name ?? 'Manager'}</h3>
                    <p>{assoc.counterpart_profile?.description || 'Manager on HiddenStage'}</p>
                  </div>
                </div>
                <Badge tone="success">Associated</Badge>
              </div>
              <div className="network-tags">{(assoc.counterpart_profile?.categories ?? []).map((code) => <Badge key={code}>{code}</Badge>)}</div>
              <p className="network-meta">Connected {formatShortDate(assoc.associated_at)} · {assoc.active_assignments} active · {assoc.completed_assignments} completed work request{assoc.completed_assignments === 1 ? '' : 's'}</p>
              <div className="network-actions">
                <ButtonLink to={routes.provider.assignments} size="sm" variant="secondary">View work requests</ButtonLink>
                <Button type="button" variant="quiet" size="sm" onClick={() => { setEnding(assoc); setEndReason('') }}>End association</Button>
              </div>
            </Card>
          ))}</div>}
      </section>

      {outgoing.length > 0 && <section className="network-section" id="sent-association-requests">
        <div className="section-toolbar">
          <div><h2>Requests you sent</h2><p>Waiting for the Manager to respond. You can withdraw a pending request.</p></div>
          <Badge>{outgoing.length}</Badge>
        </div>
        <div className="network-list">{outgoing.map((invitation) => (
          <Card className="network-card" key={invitation.id}>
            <div className="network-card__head">
              <div className="network-card__identity">
                <Avatar name={invitation.manager_profile?.display_name ?? invitation.manager_name} />
                <div><h3>{invitation.manager_profile?.display_name ?? invitation.manager_name}</h3><p>Awaiting the Manager's response</p></div>
              </div>
              <Badge tone="accent">Pending</Badge>
            </div>
            <p className="network-meta">Sent {formatShortDate(invitation.created_at)} · expires {formatShortDate(invitation.expires_at)}</p>
            <div className="network-actions">
              <Button type="button" variant="quiet" size="sm" disabled={busy === invitation.id} onClick={() => void cancel(invitation)}>Cancel request</Button>
            </div>
          </Card>
        ))}</div>
      </section>}

      {answered.length > 0 && <section className="network-section" id="association-request-history">
        <div className="section-toolbar"><div><h2>Request history</h2><p>Answered and withdrawn association requests are retained for your records.</p></div><Badge>{answered.length}</Badge></div>
        <div className="network-list">{answered.map((invitation) => (
          <Card className="network-card" key={invitation.id}>
            <div className="network-card__head">
              <div className="network-card__identity">
                <Avatar name={invitation.manager_profile?.display_name ?? invitation.manager_name} />
                <div><h3>{invitation.manager_profile?.display_name ?? invitation.manager_name}</h3><p>{invitation.direction === 'OUTGOING' ? 'Request you sent' : 'Request you received'}</p></div>
              </div>
              <Badge tone={invitation.status === 'ACCEPTED' ? 'success' : invitation.status === 'DECLINED' ? 'warning' : 'neutral'}>{networkInvitationStatusLabels[invitation.status]}</Badge>
            </div>
            <p className="network-meta">{formatShortDate(invitation.created_at)}{invitation.responded_at ? ` · answered ${formatShortDate(invitation.responded_at)}` : ''}</p>
          </Card>
        ))}</div>
      </section>}

      {ended.length > 0 && <section className="network-section" id="association-history">
        <div className="section-toolbar"><div><h2>Ended associations</h2><p>Ending an association does not erase accepted work or your own commitments.</p></div><Badge>{ended.length}</Badge></div>
        <div className="network-list">{ended.map((assoc) => (
          <Card className="network-card network-card--ended" key={assoc.id}>
            <div className="network-card__head">
              <div className="network-card__identity"><Avatar name={assoc.counterpart_profile?.display_name ?? 'Manager'} /><div><h3>{assoc.counterpart_profile?.display_name ?? 'Manager'}</h3><p>{assoc.ended_reason || 'Association ended'}</p></div></div>
              <Badge>Ended</Badge>
            </div>
            <p className="network-meta">Connected {formatShortDate(assoc.associated_at)} · ended {formatShortDate(assoc.ended_at)}</p>
          </Card>
        ))}</div>
      </section>}

      <div className="card" style={{ padding: '1rem' }}>
        <h4>Find & Connect with Managers</h4>
        <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.5rem' }}>
          <Input label="Manager search" name="assocQuery" placeholder="Search by name, company, or username..." value={query} onChange={(e) => setQuery(e.target.value)} />
          <Button type="button" variant="secondary" onClick={() => void handleSearch()} disabled={searching}>
            {searching ? 'Searching…' : 'Search'}
          </Button>
        </div>

        {results.length > 0 && availableResults.length === 0 && (
          <p className="muted-note" style={{ marginTop: '0.75rem' }}>Every matching Manager is already in your network or has a pending request.</p>
        )}
        {availableResults.length > 0 && (
          <div style={{ marginTop: '1rem', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
            {availableResults.map((m) => (
              <div key={m.id} className="card" style={{ padding: '0.85rem 1rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <strong>{m.display_name}</strong>
                    <span className="manager-id-tag">Manager ID: {m.manager_id || `@${m.username}` || m.user_id.slice(0, 8)}</span>
                  </div>
                  {m.business_name && <p style={{ fontSize: '0.85rem', color: 'var(--color-muted)', margin: '0.2rem 0 0 0' }}>{m.business_name}</p>}
                  {m.headline && <p style={{ fontSize: '0.85rem', margin: '0.25rem 0 0 0' }}>{m.headline}</p>}
                </div>
                <Button type="button" size="sm" disabled={busy === m.user_id} onClick={() => void handleRequest(m.user_id)}>{busy === m.user_id ? 'Sending…' : 'Request Association'}</Button>
              </div>
            ))}
          </div>
        )}
      </div>

      <Modal open={Boolean(declining)} title="Reject this association request?" onClose={() => setDeclining(null)}>
        <p>{declining ? `${declining.manager_profile?.display_name ?? declining.manager_name} will be told you rejected the request. They can send a new request later, and your profile and services stay visible in the directory.` : ''}</p>
        <div className="modal-actions">
          <Button type="button" variant="secondary" onClick={() => setDeclining(null)} disabled={Boolean(busy)}>Keep pending</Button>
          <Button type="button" disabled={Boolean(busy)} onClick={() => declining && void respond(declining, false)}>{busy ? 'Rejecting…' : 'Reject request'}</Button>
        </div>
      </Modal>

      <Modal open={Boolean(ending)} title="End this association?" onClose={() => setEnding(null)}>
        <p>The Manager will no longer be able to send you new work requests. Accepted work, your quotations and your independent customer commitments are not cancelled.</p>
        <Textarea label="Reason (optional)" name="endAssociationReason" rows={3} maxLength={500} value={endReason} onChange={(event) => setEndReason(event.target.value)} />
        <div className="modal-actions">
          <Button type="button" variant="secondary" onClick={() => setEnding(null)} disabled={Boolean(busy)}>Cancel</Button>
          <Button type="button" disabled={Boolean(busy)} onClick={() => void confirmEnd()}>{busy ? 'Ending…' : 'End association'}</Button>
        </div>
      </Modal>
    </div>
  )
}

function CoveragePage() {
  const { showToast } = useToast()
  const data = useApiData(() => profilesApi.listProviderCoverage(), [])
  const coverage = data.data ?? []
  const [values, setValues] = useState({ pinCode: '', locality: '', city: '', state: '' })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!event.currentTarget.reportValidity()) return
    setSaving(true); setError('')
    try {
      await profilesApi.createProviderCoverage({ pin_code: values.pinCode, locality: values.locality.trim(), city: values.city.trim(), state: values.state.trim() })
      setValues({ pinCode: '', locality: '', city: '', state: '' })
      showToast('Coverage added. Matching organisers in that area can now find you.', 'success')
      data.reload()
    } catch (caught) { setError(caught instanceof Error ? caught.message : 'Could not add that location.') } finally { setSaving(false) }
  }

  return <section className="customer-page">
    <PageHeading eyebrow="COVERAGE" title="Where you work" intro="Matching uses only the exact PIN codes you list. A city name alone does not imply coverage of every area within it." />
    {data.error && <ErrorState description={data.error} onRetry={data.reload} />}
    {data.loading && <Spinner label="Loading coverage" />}
    {coverage.length === 0 && !data.loading && <EmptyState title="No coverage locations yet" description="Add at least one PIN code so organisers in that area can match with you." />}
    {coverage.length > 0 && <div className="coverage-list">{coverage.map((location) => <Card className="coverage-row" key={location.id}>
      <div><strong>{location.locality}</strong><small>{location.city}, {location.state} · {location.pin_code}</small></div>
      <Button type="button" size="sm" variant="quiet" onClick={() => void profilesApi.deleteProviderCoverage(location.id).then(() => { showToast('Coverage removed.', 'success'); data.reload() })}>Remove</Button>
    </Card>)}</div>}

    <Card className="customer-form">
      <h2>Add a coverage location</h2>
      <form className="customer-form" onSubmit={submit} noValidate>
        <Input label="PIN code" name="pinCode" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} required value={values.pinCode} onChange={(event) => setValues((current) => ({ ...current, pinCode: event.target.value.replace(/\D/g, '') }))} />
        <Input label="Locality" name="locality" required minLength={2} value={values.locality} onChange={(event) => setValues((current) => ({ ...current, locality: event.target.value }))} />
        <div className="event-form-grid">
          <Input label="City" name="city" required minLength={2} value={values.city} onChange={(event) => setValues((current) => ({ ...current, city: event.target.value }))} />
          <Input label="State" name="state" required minLength={2} value={values.state} onChange={(event) => setValues((current) => ({ ...current, state: event.target.value }))} />
        </div>
        {error && <p className="customer-error" role="alert">{error}</p>}
        <div className="customer-form__actions"><Button type="submit" disabled={saving}>{saving ? 'Adding…' : 'Add location'}</Button></div>
      </form>
    </Card>
  </section>
}

/**
 * Verification is a staff decision; the provider can only submit evidence for
 * review. Pending and verified profiles cannot resubmit.
 */
function VerificationCard({ profile, onSubmitted }: { profile: ApiProviderProfile; onSubmitted: () => void }) {
  const { showToast } = useToast()
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const status = profile.verification_status ?? 'UNVERIFIED'
  const canSubmit = status === 'UNVERIFIED' || status === 'REJECTED'

  async function submitVerification() {
    try {
      setBusy(true)
      setError('')
      await profilesApi.submitProviderVerification(note)
      showToast('Verification evidence submitted for review.', 'success')
      setNote('')
      onSubmitted()
    } catch (err) {
      setError((err as Error)?.message || 'Could not submit verification evidence.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div
      className="card"
      style={{
        padding: '1.25rem',
        marginBottom: '1.5rem',
        border: status === 'VERIFIED' ? '1px solid var(--color-success)' : '1px solid var(--color-border)',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap', marginBottom: '0.5rem' }}>
        <strong style={{ fontSize: '1.05rem' }}>Profile verification</strong>
        <Badge tone={status === 'VERIFIED' ? 'success' : status === 'PENDING' ? 'warning' : 'neutral'}>
          {verificationStatusLabels[status]}
        </Badge>
        {status === 'PENDING' && profile.verification_submitted_at ? (
          <span style={{ fontSize: '0.8rem', color: 'var(--color-muted)' }}>
            Submitted {formatShortDate(profile.verification_submitted_at)} — our team reviews it before any badge appears.
          </span>
        ) : null}
      </div>

      {status === 'VERIFIED' ? (
        <p style={{ margin: 0, fontSize: '0.88rem', color: 'var(--color-muted)' }}>
          Your identity and business evidence were reviewed and approved. Only reviewed profiles show a verified badge.
        </p>
      ) : status === 'PENDING' ? (
        <p style={{ margin: 0, fontSize: '0.88rem', color: 'var(--color-muted)' }}>
          Your evidence is with the review team. You will be notified when the decision is recorded; profile completeness alone does not verify you.
        </p>
      ) : (
        <>
          <p style={{ margin: '0 0 0.75rem', fontSize: '0.88rem', color: 'var(--color-muted)' }}>
            {status === 'REJECTED'
              ? 'Your previous submission was not approved. Update the evidence below and submit again.'
              : 'Describe the evidence you can provide — business registration or GST details, address proof, and references from events you have delivered.'}
          </p>
          {status === 'REJECTED' && profile.verification_note ? (
            <p style={{ margin: '0 0 0.75rem', fontSize: '0.82rem', color: 'var(--color-muted)' }}>
              <strong>Previous submission:</strong> {profile.verification_note}
            </p>
          ) : null}
          <label htmlFor="verification-note" style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '0.4rem' }}>
            VERIFICATION EVIDENCE
          </label>
          <textarea
            id="verification-note"
            rows={3}
            value={note}
            onChange={(event) => setNote(event.target.value)}
            placeholder="e.g. GSTIN 29XXXXX1234X1ZX, studio address proof in Koramangala, references from two corporate events in 2026."
            style={{ width: '100%', padding: '0.65rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--color-line)', fontFamily: 'inherit', fontSize: '0.88rem', resize: 'vertical' }}
          />
          {error ? <p className="customer-error" role="alert">{error}</p> : null}
          <div style={{ marginTop: '0.75rem' }}>
            <Button type="button" disabled={busy || !canSubmit || note.trim().length < 20} onClick={() => void submitVerification()}>
              {busy ? 'Submitting…' : 'Submit for review'}
            </Button>
          </div>
        </>
      )}
    </div>
  )
}
