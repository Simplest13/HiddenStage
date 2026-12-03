import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { routes, serviceCategoryPath } from '../../app/routes/routePaths'
import { Badge, ButtonLink, Card } from '../../shared/ui/primitives'
import { Icon } from '../../shared/ui/Icon'
import { demoProviders, serviceCategories } from '../discovery/data/catalog'
import { marketplaceApi } from '../../shared/api/backend/marketplace'
import { publicFeedApi } from '../../shared/api/backend/ecosystem'
import { useApiData } from '../../shared/api/backend/useApiData'
import { formatShortDate } from '../../shared/api/backend/format'
import { resolveMediaUrl } from '../../shared/api/client'
import type { ApiPublicDirectoryProvider, ApiPublicFeedEvent } from '../../shared/api/backend/types'
import { FairyLights } from './FairyLights'
import { HeroShowcase } from './HeroShowcase'
import { HeroParticles } from './HeroParticles'
import { Ribbon } from './Ribbon'
import { AnimatedTitle } from './AnimatedTitle'
import { Reveal } from '../../shared/motion'
import './landing.css'

const serviceImages: Record<string, string> = {
  spaces: '/categories/spaces.jpg',
  'food-and-drink': '/events/catering.jpg',
  'music-and-performance': '/categories/music-and-performance.jpg',
  photography: '/hero/photography.jpg',
  videography: '/categories/videography.jpg',
  'decor-and-styling': '/events/decor.jpg',
  'dj-and-sound': '/categories/dj-and-sound.jpg',
  'event-hosting': '/categories/event-hosting.jpg',
  planning: '/categories/planning.jpg',
}

const featuredSlugs = [
  'decor-and-styling',
  'food-and-drink',
  'photography',
  'spaces',
  'music-and-performance',
  'dj-and-sound',
]

const steps = [
  {
    number: '01',
    title: 'Write the brief once',
    body: 'Dates, city, guest count and the services you need. One brief replaces a dozen enquiry emails.',
  },
  {
    number: '02',
    title: 'Compare real quotes',
    body: 'Itemised proposals from professionals who cover your location, lined up side by side.',
  },
  {
    number: '03',
    title: 'Lock the line-up',
    body: 'Confirm each supplier, agree the inclusions and keep every revision in one thread.',
  },
  {
    number: '04',
    title: 'Run the day',
    body: 'Crews arrive briefed, timings are shared and the workspace stays open while the event is live.',
  },
]

const gallery = [
  { src: '/events/corporate-stage.jpg', label: 'Conference production', meta: 'Stage, LED and lighting' },
  { src: '/events/brand-activation.jpg', label: 'Brand activation', meta: 'Build and guest experience' },
  { src: '/events/decor.jpg', label: 'Decor and styling', meta: 'Florals and tablescapes' },
  { src: '/events/catering.jpg', label: 'Catering', meta: 'Menu, service and bar' },
  { src: '/events/stage-lighting.jpg', label: 'Lighting design', meta: 'Rig, haze and colour' },
]

const audiences = [
  {
    eyebrow: 'For organisers',
    title: 'Plan with the whole picture',
    body: 'See every service in one request, then choose suppliers on what is included rather than who shouted loudest.',
    points: ['One structured brief', 'Quotes compared line by line', 'Every decision in one workspace'],
    to: routes.customer.newRequest,
    action: 'Start a request',
  },
  {
    eyebrow: 'For event managers',
    title: 'Coordinate the entire production',
    body: 'Run multi-supplier events without losing the thread: briefs, revisions, confirmations and timings stay together.',
    points: ['Shared event records', 'Revision history on quotes', 'Supplier coverage by city and PIN'],
    to: routes.forProfessionals,
    action: 'See the manager workflow',
  },
  {
    eyebrow: 'For service providers',
    title: 'Quote the work you want',
    body: 'Your profile states what you do and where you work, so the requests that reach you are the ones worth answering.',
    points: ['Services and coverage you control', 'Requests matched to your area', 'Your pricing, your terms'],
    to: routes.auth.register,
    action: 'List your business',
  },
]

const reasons = [
  {
    icon: 'clipboardCheck' as const,
    title: 'One brief, not twelve',
    body: 'Describe the event once. Requirements, dates and locations reach only the professionals who can deliver them.',
  },
  {
    icon: 'receipt' as const,
    title: 'Quotes built to compare',
    body: 'Itemised inclusions, deliverables and milestones, so two proposals are read on the same terms.',
  },
  {
    icon: 'mapPin' as const,
    title: 'Coverage that actually matches',
    body: 'Matching uses the cities and PIN codes a business sets, not an optimistic radius on a map.',
  },
  {
    icon: 'message' as const,
    title: 'A record of every decision',
    body: 'Questions, revisions and confirmations stay attached to the event instead of scattered across inboxes.',
  },
]

const trustItems = [
  {
    icon: 'shieldCheck' as const,
    title: 'Verification is visible',
    body: 'Each profile shows the checks a business has completed, and sample data is labelled as sample data.',
  },
  {
    icon: 'receipt' as const,
    title: 'Line-item pricing',
    body: 'Quotes show what is included, what is optional and how payment milestones are staged.',
  },
  {
    icon: 'users' as const,
    title: 'No commission on quotes',
    body: 'HiddenStage does not add a booking fee to the figures your supplier quotes you.',
  },
]

function ServiceCard({ slug }: { slug: string }) {
  const category = serviceCategories.find((item) => item.slug === slug)
  if (!category) return null

  return (
    <Link to={serviceCategoryPath(category.slug)} className="service-card">
      <span className="service-card__media">
        <img src={serviceImages[category.slug]} alt="" loading="lazy" />
      </span>
      <span className="service-card__body">
        <h3>{category.name}</h3>
        <p>{category.description}</p>
        <span className="service-card__action">
          Explore {category.name.toLowerCase()}
          <Icon name="arrowRight" size={14} />
        </span>
      </span>
    </Link>
  )
}

const fallbackProviderImages = ['/events/catering.jpg', '/events/decor.jpg', '/events/stage-lighting.jpg']

const demoProviderImages: Record<string, string> = {
  'studio-ambar': '/events/decor.jpg',
  'the-small-feast': '/events/catering.jpg',
  'raag-room': '/events/stage-lighting.jpg',
}

function ProviderPreview({
  provider,
  index = 0,
}: {
  provider: ApiPublicDirectoryProvider | (typeof demoProviders)[number]
  index?: number
}) {
  const displayName =
    'display_name' in provider && provider.display_name
      ? provider.display_name
      : 'name' in provider
        ? provider.name
        : 'Event professional'
  const targetId = 'username' in provider && provider.username ? provider.username : provider.id
  const detailUrl = `/providers/${encodeURIComponent(targetId)}`
  const isDemo = !('display_name' in provider && provider.display_name)
  const profileImage =
    ('cover_image' in provider && provider.cover_image) || ('logo' in provider && provider.logo) || null
  const imgUrl =
    (profileImage ? resolveMediaUrl(profileImage) : null) ||
    demoProviderImages[provider.id] ||
    fallbackProviderImages[index % fallbackProviderImages.length]
  const categories: string[] = provider.categories || []
  const verification = 'verification_status' in provider ? provider.verification_status : undefined

  return (
    <article className="pro-card">
      <Link to={detailUrl} className="pro-card__media" aria-hidden="true" tabIndex={-1}>
        <img src={imgUrl} alt="" className="pro-card__img" loading="lazy" />
        <div className="pro-card__overlay" />
        <span className="pro-card__chip">Featured profile</span>
      </Link>
      <div className="pro-card__body">
        <div className="pro-card__meta">
          <span>{provider.city || 'Available across locations'}</span>
          <span className="pro-card__rating">
            {isDemo ? (
              'Sample listing'
            ) : verification === 'VERIFIED' ? (
              'Verified partner'
            ) : (
              'Registered professional'
            )}
          </span>
        </div>
        <h3><Link to={detailUrl}>{displayName}</Link></h3>
        {provider.description && <p>{provider.description}</p>}
        {categories.length > 0 && (
          <div className="pro-card__tags">
            {categories.slice(0, 3).map((slug) => (
              <Badge key={slug}>{serviceCategories.find((item) => item.slug === slug)?.name ?? slug}</Badge>
            ))}
          </div>
        )}
        <Link className="text-link" to={detailUrl}>
          {isDemo ? 'View sample profile' : 'View profile'} <Icon name="arrowRight" size={14} />
        </Link>
      </div>
    </article>
  )
}

function FeaturedProfessionals() {
  const featured = useApiData(() => marketplaceApi.listPublicProviders({ featured: true }), [])
  const live = featured.data ?? []
  const list = live.length > 0 ? live.slice(0, 3) : demoProviders.slice(0, 3)

  return (
    <section className="section stage-section stage-section--tint">
      <div className="wrap">
        <Reveal as="header" className="stage-head">
          <span className="eyebrow">Featured professionals</span>
          <h2>Specialists with work you can look at.</h2>
          <p>
            Portfolios, services and coverage set by the businesses themselves, so you can judge the fit before
            you ever ask for a price.
          </p>
        </Reveal>
        <div className="pro-grid">
          {list.map((provider, index) => (
            <Reveal className="pro-reveal" delay={index * 70} key={provider.id}>
              <ProviderPreview provider={provider} index={index} />
            </Reveal>
          ))}
        </div>
        <div className="stage-section__foot">
          <ButtonLink to={routes.providers} variant="quiet">
            Browse all professionals <Icon name="arrowRight" size={14} />
          </ButtonLink>
        </div>
      </div>
    </section>
  )
}

function OpenRequests() {
  const [feed, setFeed] = useState<ApiPublicFeedEvent[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let active = true
    publicFeedApi
      .getFeed()
      .then((data) => {
        if (active) setFeed(data ?? [])
      })
      .catch(() => {
        if (active) setFeed([])
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  return (
    <section className="section stage-section">
      <div className="wrap">
        <Reveal as="header" className="stage-head stage-head--split">
          <div>
            <span className="eyebrow">Live marketplace</span>
            <h2>Open requests from organisers.</h2>
            <p>Published briefs that specialists can price. Cities and dates are shown as the organiser shared them.</p>
          </div>
          <ButtonLink to={routes.forProfessionals} variant="secondary" size="sm">
            How quoting works
          </ButtonLink>
        </Reveal>
        {loading ? (
          <p className="stage-empty">Looking for open requests…</p>
        ) : feed.length === 0 ? (
          <p className="stage-empty">
            No open requests are published right now. New briefs appear here as organisers share their plans.
          </p>
        ) : (
          <div className="opportunity-grid">
            {feed.slice(0, 3).map((item, index) => (
              <Reveal as="div" className="opportunity-reveal" delay={index * 70} key={item.id}>
                <Card as="article" className="opportunity-card">
                <div className="opportunity-card__content">
                  <div className="opportunity-card__header">
                    <Badge tone="accent">{item.event_type || 'Event'}</Badge>
                    <span className="opportunity-card__location">
                      <Icon name="mapPin" size={14} />
                      <span>{item.city}{item.state ? `, ${item.state}` : ''}</span>
                    </span>
                  </div>
                  <h3 className="opportunity-card__title">{item.name}</h3>
                  <div className="opportunity-card__details">
                    <span className="opportunity-card__detail">
                      <Icon name="calendarDays" size={14} />
                      <span>{item.event_date ? formatShortDate(item.event_date) : 'Date to be confirmed'}</span>
                    </span>
                    {item.guest_count ? (
                      <span className="opportunity-card__detail">
                        <Icon name="users" size={14} />
                        <span>{item.guest_count} guests</span>
                      </span>
                    ) : null}
                  </div>
                  <div className="opportunity-card__requirements">
                    {item.requirements?.slice(0, 4).map((req) => (
                      <Badge key={req.id} tone="neutral">{req.category_name || req.title}</Badge>
                    ))}
                  </div>
                </div>
                <footer className="opportunity-card__footer">
                  <span className="opportunity-card__host">
                    <Icon name="user" size={14} />
                    <span>{item.anonymized_host || `Host in ${item.city || 'India'}`}</span>
                  </span>
                  <ButtonLink to={routes.forProfessionals} size="sm" variant="primary" className="quote-event-btn">
                    Quote this event <Icon name="arrowRight" size={14} />
                  </ButtonLink>
                </footer>
                </Card>
              </Reveal>
            ))}
          </div>
        )}
      </div>
    </section>
  )
}

export function LandingPage() {
  return (
    <>
      <section className="stage-hero">
        <FairyLights />
        <Ribbon variant="hero" />
        <HeroParticles />
        <div className="wrap stage-hero__inner">
          <div className="stage-hero__copy">
            <span className="stage-hero__badge">
              <span className="stage-hero__badge-dot" aria-hidden="true" />
              Event services marketplace
            </span>
            <AnimatedTitle lead="Extraordinary events," accent="quietly" tail="well run." />
            <p className="stage-hero__lede">
              Venues, catering, production, styling and the people who run them, brought into one planning
              workspace. So the work behind the day stays invisible, and the day itself feels effortless.
            </p>
            <div className="stage-hero__actions">
              <ButtonLink to={routes.customer.newRequest} size="lg">
                Plan your event
              </ButtonLink>
              <ButtonLink to={routes.services} variant="secondary" size="lg">
                Explore services
              </ButtonLink>
            </div>
            <ul className="stage-hero__trust">
              <li><Icon name="circleCheck" size={16} /> Free for organisers</li>
              <li><Icon name="circleCheck" size={16} /> No commission on quotes</li>
              <li><Icon name="circleCheck" size={16} /> Verified professionals</li>
            </ul>
          </div>

          <div className="stage-hero__media">
            <HeroShowcase />
            <div className="stage-hero__aside">
              <img src="/events/corporate-stage.jpg" alt="" loading="lazy" />
            </div>
            <div className="stage-hero__note">
              <span className="stage-hero__note-label">In production</span>
              <strong>320-guest reception</strong>
              <span className="stage-hero__note-meta">
                <Icon name="users" size={13} /> Bengaluru · 6 services
              </span>
            </div>
          </div>
        </div>
      </section>

      <section className="section stage-section" id="services">
        <div className="wrap">
          <Reveal as="header" className="stage-head">
            <span className="eyebrow">Explore services</span>
            <h2>Every service a gathering needs, in one place.</h2>
            <p>
              Browse by craft rather than by catalogue. Each category opens onto professionals, sample work
              and indicative pricing.
            </p>
          </Reveal>
          <div className="service-grid">
            {featuredSlugs.map((slug, index) => (
              <Reveal className="service-card-reveal" delay={index * 70} key={slug}>
                <ServiceCard slug={slug} />
              </Reveal>
            ))}
          </div>
          <div className="stage-section__foot">
            <ButtonLink to={routes.services} variant="quiet">
              All nine service categories <Icon name="arrowRight" size={14} />
            </ButtonLink>
          </div>
        </div>
      </section>

      <section className="section stage-section stage-section--tint">
        <div className="wrap">
          <Reveal as="header" className="stage-head">
            <span className="eyebrow">How HiddenStage works</span>
            <h2>One brief. Everyone on the same page.</h2>
          </Reveal>
          <ol className="flow-grid">
            {steps.map((step, index) => (
              <Reveal as="li" key={step.number} className="flow-step" delay={index * 70}>
                <span className="flow-step__number">{step.number}</span>
                <h3>{step.title}</h3>
                <p>{step.body}</p>
              </Reveal>
            ))}
          </ol>
        </div>
      </section>

      <FeaturedProfessionals />

      <section className="showcase">
        <div className="wrap showcase__inner">
          <Reveal as="header" className="stage-head stage-head--light">
            <span className="eyebrow eyebrow--light">Event execution</span>
            <h2>From the first walkthrough to the final curtain.</h2>
            <p>Production, styling, food and the details that hold a room together.</p>
          </Reveal>
          <div className="showcase-grid">
            {gallery.map((item, index) => (
              <Reveal
                as="figure"
                key={item.label}
                className={`showcase-tile showcase-tile--${index + 1}`}
                delay={index * 80}
              >
                <img src={item.src} alt={item.label} loading="lazy" />
                <figcaption>
                  <strong>{item.label}</strong>
                  <span>{item.meta}</span>
                </figcaption>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      <OpenRequests />

      <section className="section stage-section">
        <div className="wrap">
          <Reveal as="header" className="stage-head">
            <span className="eyebrow">The ecosystem</span>
            <h2>Built for the people who make events happen.</h2>
            <p>Organisers, managers and suppliers work from the same record, each with a view that fits their job.</p>
          </Reveal>
          <div className="audience-grid">
            {audiences.map((audience, index) => (
              <Reveal as="article" key={audience.title} className="audience-card" delay={index * 70}>
                <span className="audience-card__eyebrow">{audience.eyebrow}</span>
                <h3>{audience.title}</h3>
                <p>{audience.body}</p>
                <ul className="check-list">
                  {audience.points.map((point) => (
                    <li key={point}><Icon className="check-list__icon" name="circleCheck" size={16} /> {point}</li>
                  ))}
                </ul>
                <Link className="text-link" to={audience.to}>
                  {audience.action} <Icon name="arrowRight" size={14} />
                </Link>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      <section className="section stage-section stage-section--tint">
        <div className="wrap why-layout">
          <div className="why-copy">
            <span className="eyebrow">Why HiddenStage</span>
            <h2>Less chasing. More of the work that matters.</h2>
            <div className="why-grid">
              {reasons.map((reason, index) => (
                <Reveal as="article" key={reason.title} delay={index * 60}>
                  <span className="why-grid__icon" aria-hidden="true"><Icon name={reason.icon} size={20} /></span>
                  <h3>{reason.title}</h3>
                  <p>{reason.body}</p>
                </Reveal>
              ))}
            </div>
          </div>
          <Reveal as="aside" className="event-dossier" aria-label="Example event workspace" delay={120}>
            <div className="event-dossier__top">
              <span>Event workspace</span>
              <span className="event-dossier__status">On track</span>
            </div>
            <h3>Ananya &amp; Rohan, reception</h3>
            <dl>
              <div><dt>Date</dt><dd>14 February 2027</dd></div>
              <div><dt>Venue</dt><dd>The Glasshouse, Bengaluru</dd></div>
              <div><dt>Guests</dt><dd>320</dd></div>
            </dl>
            <ul className="event-dossier__rows">
              <li><span>Catering</span><span className="pill pill--ok">Quote received</span></li>
              <li><span>Stage &amp; lighting</span><span className="pill">In review</span></li>
              <li><span>Photography</span><span className="pill pill--ok">Confirmed</span></li>
            </ul>
            <p className="event-dossier__note">Illustrative workspace view</p>
          </Reveal>
        </div>
      </section>

      <section className="section stage-section">
        <div className="wrap">
          <Reveal as="header" className="stage-head">
            <span className="eyebrow">Trust and credibility</span>
            <h2>Evidence you can check before you commit.</h2>
          </Reveal>
          <div className="trust-grid">
            {trustItems.map((item, index) => (
              <Reveal as="article" key={item.title} delay={index * 70}>
                <span className="trust-grid__icon" aria-hidden="true"><Icon name={item.icon} size={22} /></span>
                <h3>{item.title}</h3>
                <p>{item.body}</p>
              </Reveal>
            ))}
          </div>
          <p className="stage-disclaimer">
            Preview release: profiles, portfolios and verification states shown on this site are sample data for
            product review, not live marketplace listings.
          </p>
        </div>
      </section>

      <section className="stage-cta-wrap">
        <Ribbon variant="divider" />
        <div className="wrap">
          <Reveal as="div" delay={60}>
            <div className="stage-cta">
              <div>
                <span className="eyebrow eyebrow--light">Start here</span>
                <h2>Tell us what you are planning.</h2>
                <p>
                  Share the date and the services you need. The brief takes a few minutes, and the first quotes
                  come back to the same place.
                </p>
              </div>
              <div className="stage-cta__actions">
                <ButtonLink to={routes.customer.newRequest} size="lg">
                  Plan your event
                </ButtonLink>
                <ButtonLink to={routes.services} variant="secondary" size="lg" className="stage-cta__ghost">
                  Explore services
                </ButtonLink>
              </div>
            </div>
          </Reveal>
        </div>
      </section>
    </>
  )
}
