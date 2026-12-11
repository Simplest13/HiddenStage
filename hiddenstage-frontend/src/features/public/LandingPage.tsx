import { Link } from 'react-router-dom'
import { routes, serviceCategoryPath } from '../../app/routes/routePaths'
import { ButtonLink } from '../../shared/ui/primitives'
import { Icon } from '../../shared/ui/Icon'
import { serviceCategories } from '../discovery/data/catalog'
import { useReleaseConfig } from '../../shared/api/backend/release'
import { FairyLights } from './FairyLights'
import { HeroShowcase } from './HeroShowcase'
import { HeroParticles } from './HeroParticles'
import { Ribbon } from './Ribbon'
import { Reveal } from '../../shared/motion'
import './landing.css'
import { corporateExperiences } from '../../shared/theme/registry'
import type { CorporateExperienceKey } from '../../shared/theme/types'
import { ExperienceCard } from './CorporateExperienceCard'
import './corporate-experience.css'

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

export function LandingPage() {
  const releaseConfig = useReleaseConfig()
  const enabledExperiences = (Object.keys(corporateExperiences) as CorporateExperienceKey[]).filter((key) =>
    !releaseConfig.data?.corporate_experiences?.length || releaseConfig.data.corporate_experiences.includes(key),
  )
  const corporateServices = serviceCategories.filter((category) =>
    !releaseConfig.data?.public_service_category_codes?.length || releaseConfig.data.public_service_category_codes.includes(category.slug),
  )

  return (
    <>
      <section className="stage-hero" data-market={releaseConfig.data?.default_market ?? 'CORPORATE'}>
        <FairyLights />
        <Ribbon variant="hero" />
        <HeroParticles />
        <div className="wrap stage-hero__inner">
          <div className="stage-hero__copy">
            <span className="stage-hero__badge">
              <span className="stage-hero__badge-dot" aria-hidden="true" />
              Bengaluru corporate pilot
            </span>
            <h1 className="stage-hero__title">Behind every extraordinary corporate event.<span className="sr-only"> Extraordinary events</span></h1>
            <p className="stage-hero__lede">
              Discover event partners, compare proposals and make better corporate event decisions with HiddenStage.
            </p>
            <div className="stage-hero__actions">
              <ButtonLink to={routes.customer.newRequest} size="lg">
                Plan a Corporate Event
              </ButtonLink>
              <ButtonLink to={routes.forProfessionals} variant="secondary" size="lg">
                Become an Event Partner
              </ButtonLink>
            </div>
            <ul className="stage-hero__trust">
              <li><Icon name="mapPin" size={16} /> Bengaluru-first pilot</li>
              <li><Icon name="receipt" size={16} /> Comparable proposals</li>
              <li><Icon name="shieldCheck" size={16} /> Controlled sourcing</li>
            </ul>
          </div>

          <div className="stage-hero__media">
            <HeroShowcase />
            <div className="stage-hero__aside">
              <img src="/events/corporate-stage.jpg" alt="" loading="lazy" />
            </div>
            <div className="stage-hero__note">
              <span className="stage-hero__note-label">In production</span>
              <strong>Corporate event brief</strong>
              <span className="stage-hero__note-meta">
                <Icon name="mapPin" size={13} /> Bengaluru · Pilot market
              </span>
            </div>
          </div>
        </div>
      </section>

      <section className="section corporate-experiences-section" id="experiences">
        <div className="wrap">
          <Reveal as="header" className="stage-head">
            <span className="eyebrow">Corporate experiences</span>
            <h2>Every event has its own personality.</h2>
            <p>Start with the shape of the moment. The experience registry stays tied to the corporate event taxonomy approved for this release.</p>
          </Reveal>
          <div className="corporate-experience-grid">{enabledExperiences.map((key) => <Reveal key={key}><ExperienceCard experienceKey={key} /></Reveal>)}</div>
        </div>
      </section>

      <section className="section stage-section corporate-problem-section">
        <div className="wrap corporate-problem-layout">
          <Reveal as="header" className="stage-head"><span className="eyebrow">The procurement problem</span><h2>Good events get harder when the sourcing is scattered.</h2></Reveal>
          <div className="corporate-problem-list">{['Fragmented event partner discovery', 'Inconsistent quotation formats', 'Unclear scope, inclusions and exclusions', 'Disorganized sourcing communication', 'Limited visibility into procurement decisions'].map((item) => <Reveal as="p" key={item}><Icon name="circleCheck" size={17} />{item}</Reveal>)}</div>
        </div>
      </section>

      <section className="section stage-section stage-section--tint" id="how-it-works">
        <div className="wrap">
          <Reveal as="header" className="stage-head"><span className="eyebrow">How the Bengaluru pilot works</span><h2>A clear route from requirement to recommendation.</h2><p>The current service is deliberately manual. It is designed around a complete brief, comparable sourcing and a considered commercial decision.</p></Reveal>
          <ol className="flow-grid corporate-flow-grid">{[
            ['01', 'Share your requirements', 'Provide objectives, schedule, location, budget and service requirements.'],
            ['02', 'Receive comparable proposals', 'The pilot is designed to source 3–5 comparable quotations and a recommendation within 5–7 working days, subject to the agreed brief and supplier availability.'],
            ['03', 'Select the appropriate partner', 'Review scope, commercial terms and suitability before making your decision.'],
          ].map(([number, title, body], index) => <Reveal as="li" key={number} className="flow-step" delay={index * 70}><span className="flow-step__number">{number}</span><h3>{title}</h3><p>{body}</p></Reveal>)}</ol>
        </div>
      </section>

      <section className="section stage-section" id="services">
        <div className="wrap">
          <Reveal as="header" className="stage-head">
            <span className="eyebrow">Service capabilities</span><h2>Bring the right production partners into the room.</h2><p>Initial pilot capabilities are centred on corporate event agencies, AV and production partners, with other categories shown only when the current catalogue release supports them.</p>
          </Reveal>
          <div className="service-grid">
            {corporateServices.slice(0, 6).map((category, index) => (
              <Reveal className="service-card-reveal" delay={index * 70} key={category.slug}>
                <ServiceCard slug={category.slug} />
              </Reveal>
            ))}
          </div>
          <div className="stage-section__foot">
            <ButtonLink to={routes.services} variant="quiet">
              Explore supported services <Icon name="arrowRight" size={14} />
            </ButtonLink>
          </div>
        </div>
      </section>

      <section className="section stage-section corporate-audience-section" id="companies">
        <div className="wrap">
          <div className="corporate-audience-grid"><Reveal as="article"><span className="eyebrow">For companies</span><h2>Procurement support for the decisions behind the event.</h2><p>Submit structured event requirements, discover suitable partners, compare proposals and keep the sourcing record visible.</p><ButtonLink to={routes.customer.newRequest}>Discuss your corporate event</ButtonLink></Reveal><Reveal as="article"><span className="eyebrow">For event partners</span><h2>Relevant opportunities, clearer requirements.</h2><p>Present your agency profile, respond to structured corporate briefs and prepare quotations with the scope in view. No guaranteed leads or bookings are promised.</p><ButtonLink to={routes.forProfessionals} variant="secondary">Become an event partner</ButtonLink></Reveal></div>
        </div>
      </section>

      <section className="section stage-section stage-section--tint corporate-pilot-section">
        <div className="wrap corporate-pilot-layout"><div><span className="eyebrow">Bengaluru pilot</span><h2>A focused first market for corporate procurement.</h2><p>Stage 1 is a manual service: companies submit requirements, HiddenStage sources comparable proposals and a recommendation, and the company makes the commercial decision. This is an intended service commitment, not a claim of historical performance.</p><ButtonLink to={routes.contact}>Discuss the pilot</ButtonLink></div><img src="/events/corporate-stage.jpg" alt="Corporate event production stage" loading="lazy" /></div>
      </section>

      <section className="section stage-section corporate-faq-section"><div className="wrap corporate-faq-layout"><div><span className="eyebrow">Questions, answered</span><h2>Clarity before you begin.</h2></div><div className="faq-list">{[['What does HiddenStage do?', 'HiddenStage helps corporate teams discover event partners, compare proposals and make clearer procurement decisions.'], ['Which city is supported?', 'The current commercial pilot is focused on Bengaluru.'], ['How do companies submit requirements?', 'Use the authorized event brief route or contact the team to discuss a corporate requirement.'], ['Does HiddenStage handle payments?', 'No. Payment gateways, escrow and simulated payments are not part of this release.'], ['Are wedding and social markets available?', 'No. The public commercial experience is corporate-only in this release.'], ['How do event partners participate?', 'Event agencies can review the partner proposition and use the existing authorized registration route.']].map(([question, answer]) => <details key={question}><summary>{question}</summary><p>{answer}</p></details>)}</div></div></section>

      <section className="stage-cta-wrap">
        <Ribbon variant="divider" />
        <div className="wrap">
          <Reveal as="div" delay={60}>
            <div className="stage-cta">
              <div>
                <span className="eyebrow eyebrow--light">Start here</span>
                <h2>Something extraordinary starts here.</h2>
                <p>
                  Tell us what you are planning. Let's find the right way to bring it to life.
                </p>
              </div>
              <div className="stage-cta__actions">
                <ButtonLink to={routes.customer.newRequest} size="lg">
                  Plan Your Corporate Event
                </ButtonLink>
                <ButtonLink to={routes.forProfessionals} variant="secondary" size="lg" className="stage-cta__ghost">
                  Partner With HiddenStage
                </ButtonLink>
              </div>
            </div>
          </Reveal>
        </div>
      </section>
    </>
  )
}
