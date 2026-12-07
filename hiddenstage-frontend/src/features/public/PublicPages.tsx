import { useState, type FormEvent, type ReactNode } from 'react'
import { Link, useMatches } from 'react-router-dom'
import { routes } from '../../app/routes/routePaths'
import { Badge, Button, ButtonLink, Card, Input, Textarea } from '../../shared/ui/primitives'
import { EmptyState } from '../../shared/ui/feedback'
import { ProviderDirectoryPage, ProviderProfilePage, ServiceDiscoveryPage } from '../discovery/DiscoveryPages'
import { Icon } from '../../shared/ui/Icon'
import { LandingPage } from './LandingPage'
import './public.css'

type PageHandle = { page?: string }
function useCurrentPage() { return (useMatches().at(-1)?.handle as PageHandle | undefined)?.page ?? 'home' }

const organiserSteps = [
  { number: '01', title: 'Tell us about your event', body: 'Describe the occasion you have in mind and when it is taking place.' },
  { number: '02', title: 'Describe your requirements', body: 'Share the service categories and location details for your event.' },
  { number: '03', title: 'Receive tailored quotes', body: 'Get proposals from suppliers who are suitable for your request.' },
  { number: '04', title: 'Compare and communicate', body: 'Review quotes side by side and message the suppliers you are considering.' },
  { number: '05', title: 'Make your choice', body: 'Select the supplier that best fits your event and confirm the booking.' },
  { number: '06', title: 'Enjoy your event', body: 'Your chosen supplier delivers the experience, and you track the details in one place.' },
]

const supplierSteps = [
  { number: '01', title: 'Join the platform', body: 'Create a professional account and set up your business profile.' },
  { number: '02', title: 'List your services', body: 'Describe what you offer, your pricing, and the areas you cover.' },
  { number: '03', title: 'Discover opportunities', body: 'Browse event requests that match your services and location.' },
  { number: '04', title: 'Review and respond', body: 'Read each request and submit a quotation when it fits your business.' },
  { number: '05', title: 'Communicate with customers', body: 'Answer questions, refine your quote, and build trust with organisers.' },
  { number: '06', title: 'Win and deliver work', body: 'Get hired for matching events and deliver the experience your customers expect.' },
]

function PageHero({ eyebrow, title, intro, children }: { eyebrow: string; title: string; intro: string; children?: ReactNode }) {
  return <section className="page-hero">
    <div className="wrap page-hero__inner">
      <span className="eyebrow">{eyebrow}</span>
      <h1>{title}</h1>
      <p>{intro}</p>
      {children}
    </div>
  </section>
}

function HowItWorksPage() {
  return <>
    <PageHero eyebrow="How HiddenStage works" title="From first thought to a day that feels like yours." intro="A clear, considered route from the occasion you have in mind to the professionals who can bring it together." />
    <section className="section section--paper">
      <div className="wrap">
        <div className="how-steps">
          <div className="how-steps__section how-steps__section--organiser">
            <div className="how-steps__heading"><span className="eyebrow">I&#39;m organising an event</span><h2>Organiser journey</h2></div>
            <ol className="how-steps__list">
              {organiserSteps.map((step) => <li key={step.number} className="how-steps__row">
                <span className="how-steps__number">{step.number}</span>
                <span className="how-steps__text">
                  <span className="how-steps__title">{step.title}</span>
                  <span className="how-steps__body">{step.body}</span>
                </span>
              </li>)}
            </ol>
          </div>
          <div className="how-steps__divider" aria-hidden="true" />
          <div className="how-steps__section how-steps__section--supplier">
            <div className="how-steps__heading"><span className="eyebrow">I&#39;m an event supplier</span><h2>Supplier journey</h2></div>
            <ol className="how-steps__list">
              {supplierSteps.map((step) => <li key={step.number} className="how-steps__row">
                <span className="how-steps__number">{step.number}</span>
                <span className="how-steps__text">
                  <span className="how-steps__title">{step.title}</span>
                  <span className="how-steps__body">{step.body}</span>
                </span>
              </li>)}
            </ol>
          </div>
        </div>
        <div className="how-note"><Badge tone="warning">Preview release</Badge><p>Requests, invitations, quotations and commitments are stored in your workspace. HiddenStage does not take payments or create bookings in this release.</p></div>
      </div>
    </section>
    <section className="section">
      <div className="wrap faq-layout">
        <div><span className="eyebrow">Questions, answered</span><h2 className="faq-layout__title">A little more clarity before you begin</h2><p>Everything below reflects how HiddenStage works today.</p></div>
        <div className="faq-list">
          {[
            ['Is HiddenStage free for organisers?', 'Yes. Requesting quotes and comparing proposals is free. HiddenStage does not process payments in this release.'],
            ['How are professionals matched to my event?', 'Matching uses the service categories in your request and the coverage locations a professional explicitly sets. Nearby areas are not assumed.'],
            ['Can I change my request after sending it?', 'An event can be edited while it is a draft. Once invitations are outstanding, the details lock so professionals are quoting the same brief.'],
            ['What happens after I accept a quote?', 'Acceptance records a commitment with the agreed services and price. It is not a booking or a payment.'],
          ].map(([question, answer]) => <details key={question}><summary>{question}</summary><p>{answer}</p></details>)}
        </div>
      </div>
    </section>
    <section className="section section--tight">
      <div className="wrap final-cta">
        <div><h2>Start with the details you already know.</h2><p>You can shape the rest as your plans come together.</p></div>
        <div className="final-cta__actions"><ButtonLink to={routes.customer.newRequest} size="lg">Create an event request</ButtonLink><ButtonLink to={routes.services} variant="secondary" size="lg">Explore services</ButtonLink></div>
      </div>
    </section>
  </>
}

function ProfessionalsPage() {
  return <>
    <PageHero eyebrow="Supply a service" title="Make space for the work you do best." intro="HiddenStage is designed to help event professionals present their services and connect with people planning gatherings.">
      <div className="page-hero__actions"><ButtonLink to={routes.auth.register}>List your business</ButtonLink><ButtonLink to={routes.howItWorks} variant="secondary">How it works</ButtonLink></div>
    </PageHero>
    <section className="section section--paper">
      <div className="wrap">
        <div className="benefits-grid">
          <article><span className="benefit-icon" aria-hidden="true"><Icon name="briefcase" size={22} /></span><h3>Show what you offer</h3><p>Describe each service, set indicative prices, and keep your profile accurate.</p></article>
          <article><span className="benefit-icon" aria-hidden="true"><Icon name="mapPin" size={22} /></span><h3>Choose your coverage</h3><p>Only the locations you explicitly serve are used when matching requests to your business.</p></article>
          <article><span className="benefit-icon" aria-hidden="true"><Icon name="quote" size={22} /></span><h3>Quote with clarity</h3><p>Prepare itemised quotations, revise them when needed, and keep a visible revision history.</p></article>
        </div>
        <div className="pro-note"><h2>Professional tools are in preparation</h2><p>Profiles in this preview are fictional examples. Verification, ratings, and reviews shown anywhere in the product are demo states, not real-world claims.</p><ButtonLink to={routes.providers} variant="secondary">See demo profile examples</ButtonLink></div>
      </div>
    </section>
  </>
}

function AboutPage() {
  return <>
    <PageHero eyebrow="About HiddenStage" title="For the people and details behind a gathering." intro="HiddenStage is a marketplace for discovering event services and professionals. This frontend is a preview of that experience." />
    <section className="section section--paper">
      <div className="wrap about-layout">
        <div>
          <h2>Built for considered discovery</h2>
          <p>We want people to explore service styles, locations, and professional profiles with clarity — and to compare proposals on the details that actually matter.</p>
          <p>No live marketplace, provider availability, or payment is represented in this preview. Sample listings are fictional and clearly labelled.</p>
        </div>
        <Card className="about-card"><span className="eyebrow">What we value</span><ul className="check-list"><li><Icon className="check-list__icon" name="circleCheck" size={16} /> Clarity over noise</li><li><Icon className="check-list__icon" name="circleCheck" size={16} /> Explicit coverage, not vague proximity</li><li><Icon className="check-list__icon" name="circleCheck" size={16} /> Decisions made with real information</li></ul></Card>
      </div>
    </section>
  </>
}

function ContactPage() {
  const [validated, setValidated] = useState(false)
  function submit(event: FormEvent<HTMLFormElement>) { event.preventDefault(); if (event.currentTarget.reportValidity()) setValidated(true) }
  return <>
    <PageHero eyebrow="Contact" title="A note for the HiddenStage team." intro="This preview does not send messages. You can check how the contact form behaves; your details remain in this browser and are not transmitted." />
    <section className="section section--paper">
      <div className="wrap contact-layout">
        <form className="contact-form" onSubmit={submit} onChange={() => setValidated(false)}>
          <div className="contact-form__grid">
            <Input label="Your name" name="name" required minLength={2} autoComplete="name" />
            <Input label="Email address" name="email" type="email" required autoComplete="email" />
          </div>
          <Textarea label="How can we help?" name="message" required minLength={10} rows={6} />
          <Button type="submit">Check form only</Button>
          {validated && <p className="form-feedback" role="status">The fields look valid in this preview. Nothing was submitted or sent.</p>}
        </form>
        <aside className="contact-aside">
          <h2>Before you write</h2>
          <p>For questions about a specific event, use the workspace once you have an account. For anything else, the form demonstrates validation only.</p>
          <dl>
            <div><dt>Support hours</dt><dd>Not available in this preview</dd></div>
            <div><dt>Email</dt><dd>No public support channel is configured</dd></div>
            <div><dt>Response time</dt><dd>Usually within one working day</dd></div>
          </dl>
        </aside>
      </div>
    </section>
  </>
}

const helpEntries = [
  { q: 'Can I book a provider from this preview?', a: 'No. The sample listings are fictional and cannot receive enquiries or bookings.' },
  { q: 'Are the provider verification labels real?', a: 'No. They show an explicit demo state in sample data and do not represent a real-world check.' },
  { q: 'Can I create an event request?', a: 'Yes — inside the demo workspace you can create an event, add service requirements, and compare local sample quotations.' },
  { q: 'Where can I learn about data handling?', a: 'The Privacy page contains draft content for legal review, not an approved policy.' },
]
function HelpPage() {
  const [query, setQuery] = useState('')
  const entries = helpEntries.filter((item) => `${item.q} ${item.a}`.toLowerCase().includes(query.toLowerCase()))
  return <>
    <PageHero eyebrow="Help & support" title="A little clarity for this preview." intro="Find answers about what works in the current HiddenStage experience." />
    <section className="section section--paper">
      <div className="wrap help-layout">
        <div className="help-main">
          <Input label="Search help topics" name="help-search" placeholder="Search questions" value={query} onChange={(event) => setQuery(event.target.value)} />
          <div className="help-list">
            {entries.map((item) => <details key={item.q}><summary>{item.q}</summary><p>{item.a}</p></details>)}
          </div>
          {!entries.length && <EmptyState title="No help topics match" description="Try another search term." action={<Button variant="secondary" onClick={() => setQuery('')}>Clear search</Button>} />}
        </div>
        <aside className="help-aside">
          <h2>Popular topics</h2>
          <ul>{helpEntries.map((item) => <li key={item.q}><button type="button" className="text-link" onClick={() => setQuery(item.q)}>{item.q}</button></li>)}</ul>
          <div className="help-aside__note"><strong>Still stuck?</strong><p>Use the contact form to see how a message would be validated. Nothing is sent in this preview.</p><Link className="text-link" to={routes.contact}>Go to contact <Icon name="arrowRight" size={14} /></Link></div>
        </aside>
      </div>
    </section>
  </>
}

function LegalPage({ page }: { page: 'privacy' | 'terms' }) {
  const privacy = page === 'privacy'
  return <>
    <PageHero eyebrow="Draft — for legal review" title={privacy ? 'Privacy information (draft)' : 'Terms of use (draft)'} intro="This is placeholder draft content for product review. It is not approved legal advice or an operative policy." />
    <section className="section section--paper">
      <div className="wrap legal-layout">
        <div className="legal-body">
          <Badge tone="warning">DRAFT — NOT APPROVED</Badge>
          <h2>{privacy ? 'Information and this preview' : 'Using this preview'}</h2>
          <p>{privacy ? 'This frontend uses fictional sample listings and does not submit contact forms or booking requests. Production data practices, retention, processors, and user rights must be documented and reviewed before launch.' : 'This preview is provided to demonstrate public pages and fictional sample listings. No booking, provider enquiry, or account action is available here. Final terms, consumer disclosures, and provider terms require qualified legal review before launch.'}</p>
          <h2>{privacy ? 'Questions and rights' : 'Availability and responsibilities'}</h2>
          <p>{privacy ? 'Contact channels and operational privacy processes have not been established in this preview. Do not enter sensitive personal information.' : 'Service availability, payments, cancellations, disputes, and provider responsibilities are not represented or agreed by this draft.'}</p>
          <p className="demo-note">Draft content only. Replace with reviewed, jurisdiction-appropriate documents before public launch.</p>
        </div>
        <aside className="legal-aside">
          <h2>On this page</h2>
          <a href="#top">Overview</a>
          <a href="#top">Your information</a>
          <a href="#top">Contact</a>
        </aside>
      </div>
    </section>
  </>
}

export default function PublicPages() {
  const page = useCurrentPage()
  switch (page) {
    case 'home': return <LandingPage />
    case 'services': return <ServiceDiscoveryPage />
    case 'serviceCategory':
    case 'providers': return <ProviderDirectoryPage />
    case 'providerDetail':
    case 'providerServiceDetail': return <ProviderProfilePage />
    case 'howItWorks': return <HowItWorksPage />
    case 'forProfessionals': return <ProfessionalsPage />
    case 'about': return <AboutPage />
    case 'contact': return <ContactPage />
    case 'help': return <HelpPage />
    case 'privacy':
    case 'terms': return <LegalPage page={page} />
    default: return <LandingPage />
  }
}
