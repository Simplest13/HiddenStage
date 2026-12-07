import { Link, useParams } from 'react-router-dom'
import { routes } from '../../app/routes/routePaths'
import { ButtonLink } from '../../shared/ui/primitives'
import { Icon } from '../../shared/ui/Icon'
import { eventsApi } from '../../shared/api/backend/events'
import { useApiData } from '../../shared/api/backend/useApiData'
import { useReleaseConfig } from '../../shared/api/backend/release'
import { corporateExperiences } from '../../shared/theme/registry'
import type { CorporateExperienceKey } from '../../shared/theme/types'
import { VibeScope } from '../../shared/theme/VibeProvider'
import { Reveal } from '../../shared/motion'
import { serviceCategories } from '../discovery/data/catalog'
import './corporate-experience.css'
import { corporateExperienceKeys, experienceContent } from './corporateExperienceData'
import { ExperienceCard } from './CorporateExperienceCard'

export default function CorporateExperiencePage() {
  const { experienceKey } = useParams<{ experienceKey: string }>()
  const release = useReleaseConfig()
  const categories = useApiData(() => eventsApi.eventCategories('CORPORATE'), [])
  const requested = experienceKey?.toUpperCase() as CorporateExperienceKey | undefined
  const activeKey = requested && corporateExperiences[requested] ? requested : null
  const active = activeKey ? corporateExperiences[activeKey] : null
  const content = activeKey ? experienceContent[activeKey] : null
  const enabledKeys = corporateExperienceKeys.filter((key) => !release.data?.corporate_experiences?.length || release.data.corporate_experiences.includes(key))
  const matchingCategories = activeKey ? (categories.data ?? []).filter((category) => category.experience_key === activeKey) : []

  if (!activeKey || !active || !content) {
    return <main className="experience-index"><section className="experience-index__intro wrap"><span className="eyebrow">Corporate experiences</span><h1>Every event has its own personality.</h1><p>Choose a starting point for the brief. Each experience keeps the commercial conversation grounded in the kind of event you are planning.</p></section><section className="experience-index__grid wrap">{enabledKeys.map((key) => <ExperienceCard key={key} experienceKey={key} />)}</section><section className="experience-index__cta wrap"><h2>Have a different brief in mind?</h2><p>Tell us what you are planning and we will help shape the right route through the Bengaluru pilot.</p><ButtonLink to={routes.contact}>Discuss your corporate event</ButtonLink></section></main>
  }

  return <VibeScope className="experience-page" eventCategory={{ market: 'CORPORATE', experience_key: activeKey }}>
    <main>
      <section className="experience-page__hero">
        <div className="wrap experience-page__hero-inner">
          <div><Link className="experience-page__back" to={routes.experiences}><Icon name="arrowLeft" size={14} /> All corporate experiences</Link><span className="eyebrow">Corporate experience</span><h1>{active.label}</h1><p>{content.summary}</p><div className="experience-page__actions"><ButtonLink to={routes.customer.newRequest}>Plan a corporate event</ButtonLink><ButtonLink to={routes.contact} variant="secondary">Discuss your brief</ButtonLink></div></div>
          <img src={content.image} alt="" />
        </div>
      </section>
      <section className="section experience-page__body"><div className="wrap experience-page__columns"><div><Reveal as="header"><span className="eyebrow">Shape the brief</span><h2>What this experience usually needs.</h2></Reveal><div className="experience-page__requirements">{content.requirements.map((item) => <Reveal as="article" key={item}><Icon name="circleCheck" size={18} /><span>{item}</span></Reveal>)}</div></div><aside className="experience-page__categories"><span className="eyebrow">Backend categories</span><h2>Relevant event categories</h2>{matchingCategories.length ? <ul>{matchingCategories.map((category) => <li key={category.code}><strong>{category.name}</strong><span>{category.description}</span></li>)}</ul> : <p>Corporate categories are loaded from the current release catalogue. If the catalogue is unavailable, this experience remains an informational starting point.</p>}</aside></div></section>
      <section className="section experience-page__services"><div className="wrap"><span className="eyebrow">Service capabilities</span><h2>Bring the right specialists into the conversation.</h2><div className="experience-page__service-list">{content.services.map((slug) => { const service = serviceCategories.find((item) => item.slug === slug); return service ? <Link key={slug} to={`/services/${slug}`}><span>{service.name}</span><Icon name="arrowUpRight" size={16} /></Link> : null })}</div></div></section>
      <section className="experience-page__final"><div className="wrap"><h2>Ready to make the brief more specific?</h2><p>HiddenStage's Bengaluru pilot starts with your objectives, schedule, location, budget and service requirements.</p><ButtonLink to={routes.customer.newRequest}>Plan your corporate event</ButtonLink></div></section>
    </main>
  </VibeScope>
}
