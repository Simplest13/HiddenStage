import { useState, useMemo, type FormEvent } from 'react'
import { Brand } from '../../layouts/PublicLayout'
import { Badge, Button } from '../../shared/ui/primitives'
import { Icon } from '../../shared/ui/Icon'
import MapPin from 'kubai-icons-react/icons/map-pin'
import Search from 'kubai-icons-react/icons/search'
import ArrowRight from 'kubai-icons-react/icons/arrow-right'
import Sparkles from 'kubai-icons-react/icons/sparkles'
import spacesImg from '../../assets/hero/spaces.jpg'
import foodImg from '../../assets/hero/food.jpg'
import photoImg from '../../assets/hero/photography.jpg'
import musicImg from '../../assets/hero/music.jpg'
import './public.css'
import './theme-concepts.css'
import { VibeEnginePreview } from './VibeEnginePreview'

export type ConceptKey =
  | 'plum-blush'
  | 'coral-atelier'
  | 'lavender-nocturne'
  | 'champagne-gala'
  | 'rosewood'

interface ConceptMeta {
  key: ConceptKey
  name: string
  subtitle: string
  mood: string
  bgDot: string
  accentDot: string
  description: string
  highlights: string[]
  tokens: {
    canvas: string
    paper: string
    card: string
    ink: string
    muted: string
    primaryAccent: string
    secondaryAccent: string
    border: string
  }
}

export const CONCEPTS: ConceptMeta[] = [
  {
    key: 'plum-blush',
    name: 'Concept 1: Plum & Blush',
    subtitle: 'Deep Plum, Rose Pink & Champagne Starlight',
    mood: 'Signature brand, after dark',
    bgDot: '#1b121a',
    accentDot: '#f5a6c8',
    description:
      'The core HiddenStage palette in its evening form: deep plum foundations, rose-pink conversation and a little champagne starlight. This is the reference every other direction is measured against.',
    highlights: [
      'Rose pink (#F5A6C8) carries primary actions, active tabs and focus rings against plum',
      'Deep plum canvas (#1B121A) keeps the room intimate without going flat black',
      'Champagne (#F4C978) reserved for ratings, awards and small celebratory marks',
      'Pearl body text (#FBF3F7) reaches 16.8:1 on canvas; muted text still clears 9.3:1',
    ],
    tokens: {
      canvas: '#1B121A',
      paper: '#241923',
      card: '#2E222E',
      ink: '#FBF3F7',
      muted: '#C6B4C1',
      primaryAccent: '#F5A6C8',
      secondaryAccent: '#F4C978',
      border: '#3E2F3C',
    },
  },
  {
    key: 'coral-atelier',
    name: 'Concept 2: Coral Atelier',
    subtitle: 'Sunset Coral Over Rosewood',
    mood: 'Warm, sociable and celebratory',
    bgDot: '#1c1016',
    accentDot: '#ff6f91',
    description:
      'A rosewood room lit by coral: the most extroverted of the directions. Coral is the working accent, champagne handles the formal moments, and the surfaces stay softly rose rather than grey.',
    highlights: [
      'Coral (#FF6F91) gives quotes and booking actions a sunset urgency',
      'Rosewood canvas (#1C1016) keeps the warmth from tipping into brown',
      'Blush-tinted muted text (#D3AAB9) stays legible at 9.0:1 on canvas',
      'Champagne (#F4C978) separates ratings and premium badges from coral actions',
    ],
    tokens: {
      canvas: '#1C1016',
      paper: '#26151D',
      card: '#331C27',
      ink: '#FFF5F8',
      muted: '#D3AAB9',
      primaryAccent: '#FF6F91',
      secondaryAccent: '#F4C978',
      border: '#44222F',
    },
  },
  {
    key: 'lavender-nocturne',
    name: 'Concept 3: Lavender Nocturne',
    subtitle: 'Plum Violet & Lavender Light',
    mood: 'Calm, modern and quietly editorial',
    bgDot: '#171223',
    accentDot: '#d9b5f5',
    description:
      'The most hushed direction: a plum-violet room with lavender light. It suits late-night planning sessions and reads as noticeably cooler than the rose-led concepts without losing the brand.',
    highlights: [
      'Lavender (#D9B5F5) leads actions with 10.4:1 against the violet canvas',
      'Blush pink (#F5A6C8) remains the secondary highlight so the brand never disappears',
      'Violet-plum surfaces (#1F1830, #2A2040) layer without muddying into grey',
      'Body text (#F8F3FF) sits at 16.8:1; muted text at 8.5:1',
    ],
    tokens: {
      canvas: '#171223',
      paper: '#1F1830',
      card: '#2A2040',
      ink: '#F8F3FF',
      muted: '#BCAACF',
      primaryAccent: '#D9B5F5',
      secondaryAccent: '#F5A6C8',
      border: '#342A4A',
    },
  },
  {
    key: 'champagne-gala',
    name: 'Concept 4: Champagne Gala',
    subtitle: 'Warm Aubergine & Champagne Gold',
    mood: 'Formal, gala-ready and polished',
    bgDot: '#1c1610',
    accentDot: '#f4c978',
    description:
      'Aubergine warmed by champagne. The most formal reading of the brand: gold leads the actions, blush handles the human details, and the whole surface feels like a lit ballroom at 9pm.',
    highlights: [
      'Champagne (#F4C978) as the primary action colour, with plum text at 10.9:1',
      'Warm aubergine canvas (#1C1610) instead of neutral black keeps the gold from looking brassy',
      'Blush (#F5A6C8) stays on badges, avatars and secondary highlights',
      'Ink reaches 17.1:1 and muted text 8.9:1 for long-form reading',
    ],
    tokens: {
      canvas: '#1C1610',
      paper: '#241C15',
      card: '#2E241B',
      ink: '#FFF9F0',
      muted: '#C7B49B',
      primaryAccent: '#F4C978',
      secondaryAccent: '#F5A6C8',
      border: '#3E3226',
    },
  },
  {
    key: 'rosewood',
    name: 'Concept 5: Rosewood',
    subtitle: 'Deep Wine Rose & Soft Blush',
    mood: 'Romantic, theatrical and intimate',
    bgDot: '#201016',
    accentDot: '#e879a9',
    description:
      'Deep wine rose with soft blush and a lavender counterpoint. The most theatrical direction: velvet curtains, low light and a stage waiting for the first cue.',
    highlights: [
      'Rose (#E879A9) leads with 6.7:1 on the wine canvas — confident without shouting',
      'Lavender (#D9B5F5) appears only as the second accent, for tags and quiet links',
      'Wine-rose surfaces (#2A151D, #361B26) give cards a velvet depth',
      'Blush body copy (#FFF6F9) reaches 17.3:1; muted text holds 8.8:1',
    ],
    tokens: {
      canvas: '#201016',
      paper: '#2A151D',
      card: '#361B26',
      ink: '#FFF6F9',
      muted: '#D2A9B8',
      primaryAccent: '#E879A9',
      secondaryAccent: '#D9B5F5',
      border: '#45232F',
    },
  },
]

export default function ThemePreviewPage() {
  const [selectedConcept, setSelectedConcept] = useState<ConceptKey>('plum-blush')
  const [viewMode, setViewMode] = useState<'full' | 'comparison' | 'tokens'>('full')
  const [activeTab, setActiveTab] = useState('popular')
  const [serviceQuery, setServiceQuery] = useState('')
  const [locationQuery, setLocationQuery] = useState('')

  const activeMeta = useMemo(
    () => CONCEPTS.find((c) => c.key === selectedConcept) || CONCEPTS[0],
    [selectedConcept]
  )

  const sampleCategories = [
    { name: 'Spaces & Venues', img: spacesImg, count: '142 available', tag: 'Top booked' },
    { name: 'Food & Catering', img: foodImg, count: '98 available', tag: 'Chef curated' },
    { name: 'Photography', img: photoImg, count: '115 available', tag: 'Verified portfolios' },
    { name: 'Sound & Live Music', img: musicImg, count: '87 available', tag: 'Trending' },
  ]

  const sampleProviders = [
    {
      id: 'pro-1',
      name: 'Silver Screen Studios',
      category: 'Photography & Cinema',
      city: 'Bengaluru · Indiranagar',
      rating: '4.95',
      reviews: '84 reviews',
      price: '₹45,000 onwards',
      badge: 'Premier Specialist',
      img: photoImg,
      desc: 'Cinematic wedding and corporate gala documentation with dual 4K crews, aerial drone coverage, and same-day teaser edits.',
    },
    {
      id: 'pro-2',
      name: 'Aura Acoustic & Live DJ',
      category: 'Music & Performance',
      city: 'Mumbai · Bandra West',
      rating: '4.98',
      reviews: '120 reviews',
      price: '₹35,000 onwards',
      badge: 'Top Rated',
      img: musicImg,
      desc: 'High-energy live hybrid DJ sets, bespoke acoustic ensembles, and premium concert-grade sound engineering for bespoke gatherings.',
    },
    {
      id: 'pro-3',
      name: 'Artisan Feast Banquets',
      category: 'Food & Catering',
      city: 'Delhi NCR · Gurugram',
      rating: '4.91',
      reviews: '62 reviews',
      price: '₹1,200 / plate',
      badge: 'Verified Caterer',
      img: foodImg,
      desc: 'Gourmet live counters, authentic regional delicacies, and sustainable farm-to-table banquet menus curated by certified executive chefs.',
    },
  ]

  return (
    <div className="theme-lab" data-theme="dark" data-theme-concept={selectedConcept}>
      <VibeEnginePreview />
      {/* =========================================================================
          CONTROL BAR: Switch concepts on the fly
          ========================================================================= */}
      <header className="theme-lab-toolbar">
        <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <span style={{ fontSize: '1.25rem' }}>🎨</span>
            <div>
              <strong style={{ fontSize: '0.95rem', display: 'block', color: 'var(--color-ink)' }}>
                HiddenStage Theme Lab
              </strong>
              <span style={{ fontSize: '0.75rem', color: 'var(--color-muted)' }}>
                5 brand palettes · live interactive preview
              </span>
            </div>
          </div>
        </div>

        {/* Concept Selector Pills */}
        <nav className="theme-lab-pills" aria-label="Concept Selector">
          {CONCEPTS.map((concept) => (
            <button
              key={concept.key}
              type="button"
              className={`theme-lab-pill ${selectedConcept === concept.key ? 'is-active' : ''}`}
              onClick={() => setSelectedConcept(concept.key)}
            >
              <span
                className="theme-lab-swatch-dot"
                style={{ backgroundColor: concept.bgDot, borderColor: concept.accentDot }}
              />
              {concept.name.split(':')[1]?.trim() || concept.name}
            </button>
          ))}
        </nav>

        {/* View Mode Switcher */}
        <div style={{ display: 'flex', gap: '0.35rem', background: 'var(--color-paper-bright)', padding: '0.2rem', borderRadius: '8px', border: '1px solid var(--color-line)' }}>
          <button
            type="button"
            onClick={() => setViewMode('full')}
            style={{
              padding: '0.35rem 0.75rem',
              border: 0,
              borderRadius: '6px',
              fontSize: '0.75rem',
              fontWeight: 700,
              cursor: 'pointer',
              background: viewMode === 'full' ? 'var(--color-primary)' : 'transparent',
              color: viewMode === 'full' ? 'var(--color-primary-fg, #111)' : 'var(--color-muted)',
            }}
          >
            Full UI Preview
          </button>
          <button
            type="button"
            onClick={() => setViewMode('comparison')}
            style={{
              padding: '0.35rem 0.75rem',
              border: 0,
              borderRadius: '6px',
              fontSize: '0.75rem',
              fontWeight: 700,
              cursor: 'pointer',
              background: viewMode === 'comparison' ? 'var(--color-primary)' : 'transparent',
              color: viewMode === 'comparison' ? 'var(--color-primary-fg, #111)' : 'var(--color-muted)',
            }}
          >
            Side-by-Side Cards
          </button>
          <button
            type="button"
            onClick={() => setViewMode('tokens')}
            style={{
              padding: '0.35rem 0.75rem',
              border: 0,
              borderRadius: '6px',
              fontSize: '0.75rem',
              fontWeight: 700,
              cursor: 'pointer',
              background: viewMode === 'tokens' ? 'var(--color-primary)' : 'transparent',
              color: viewMode === 'tokens' ? 'var(--color-primary-fg, #111)' : 'var(--color-muted)',
            }}
          >
            Color Token Spec
          </button>
        </div>
      </header>

      {/* Concept Banner Brief */}
      <div style={{ background: 'var(--color-paper)', borderBottom: '1px solid var(--color-line)', padding: '1rem 1.5rem' }}>
        <div className="wrap" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '1rem' }}>
          <div>
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.6rem', marginBottom: '0.25rem' }}>
              <span className="eyebrow" style={{ color: 'var(--color-primary)', background: 'var(--color-rose-soft)', borderColor: 'var(--color-rose-border)' }}>
                {activeMeta.mood}
              </span>
              <strong style={{ fontSize: '1.15rem', color: 'var(--color-ink)' }}>{activeMeta.name}</strong>
            </div>
            <p style={{ margin: 0, fontSize: '0.88rem', color: 'var(--color-muted)', maxWidth: '48rem' }}>
              {activeMeta.description}
            </p>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <span style={{ fontSize: '0.78rem', color: 'var(--color-muted)', fontWeight: 600 }}>Palette Signature:</span>
            <div style={{ display: 'flex', gap: '0.35rem' }}>
              <span title={`Main Background: ${activeMeta.tokens.canvas}`} style={{ width: '1.75rem', height: '1.75rem', borderRadius: '6px', background: activeMeta.tokens.canvas, border: '1px solid #ffffff44', display: 'inline-block' }} />
              <span title={`Surface: ${activeMeta.tokens.paper}`} style={{ width: '1.75rem', height: '1.75rem', borderRadius: '6px', background: activeMeta.tokens.paper, border: '1px solid #ffffff44', display: 'inline-block' }} />
              <span title={`Card: ${activeMeta.tokens.card}`} style={{ width: '1.75rem', height: '1.75rem', borderRadius: '6px', background: activeMeta.tokens.card, border: '1px solid #ffffff44', display: 'inline-block' }} />
              <span title={`Rose Accent: ${activeMeta.tokens.primaryAccent}`} style={{ width: '1.75rem', height: '1.75rem', borderRadius: '6px', background: activeMeta.tokens.primaryAccent, border: '1px solid #ffffff44', display: 'inline-block' }} />
              <span title={`Secondary Accent: ${activeMeta.tokens.secondaryAccent}`} style={{ width: '1.75rem', height: '1.75rem', borderRadius: '6px', background: activeMeta.tokens.secondaryAccent, border: '1px solid #ffffff44', display: 'inline-block' }} />
              <span title={`Ink Text: ${activeMeta.tokens.ink}`} style={{ width: '1.75rem', height: '1.75rem', borderRadius: '6px', background: activeMeta.tokens.ink, border: '1px solid #00000044', display: 'inline-block' }} />
            </div>
          </div>
        </div>
      </div>

      {/* =========================================================================
          VIEW MODE 1: FULL HOMEPAGE UI PREVIEW
          ========================================================================= */}
      {viewMode === 'full' && (
        <main>
          {/* 1. TOPBAR */}
          <div className="topbar" style={{ background: 'var(--color-canvas)', borderBottom: '1px solid var(--color-line)' }}>
            <div className="wrap topbar__inner">
              <span className="topbar__note" style={{ color: 'var(--color-rose)' }}>
                <Sparkles size={14} color="var(--color-rose)" /> India’s marketplace for event services — free to use, no commission
              </span>
              <div className="topbar__links">
                <span style={{ color: 'var(--color-muted)' }}>Help</span>
                <span style={{ color: 'var(--color-muted)' }}>Contact</span>
                <span className="topbar__phone" style={{ color: 'var(--color-ink)' }}>+91 80 4718 2200</span>
              </div>
            </div>
          </div>

          {/* 2. NAVIGATION BAR */}
          <header className="site-header" style={{ background: 'var(--color-paper-bright)', borderBottom: '1px solid var(--color-line)' }}>
            <div className="site-header__inner wrap">
              <Brand inverse />
              <nav className="site-nav" aria-label="Main navigation">
                <span style={{ color: 'var(--concept-nav-active, var(--color-primary))', fontWeight: 700, position: 'relative', padding: '0.4rem 0', cursor: 'pointer' }}>
                  Explore services
                  <span style={{ position: 'absolute', bottom: '-2px', left: 0, right: 0, height: '2.5px', background: 'var(--concept-nav-active, var(--color-primary))', borderRadius: '2px' }} />
                </span>
                <span style={{ color: 'var(--color-ink)', opacity: 0.82, fontWeight: 600, padding: '0.4rem 0', cursor: 'pointer' }}>Providers</span>
                <span style={{ color: 'var(--color-ink)', opacity: 0.82, fontWeight: 600, padding: '0.4rem 0', cursor: 'pointer' }}>My Networks</span>
                <span style={{ color: 'var(--color-ink)', opacity: 0.82, fontWeight: 600, padding: '0.4rem 0', cursor: 'pointer' }}>How it works</span>
                <span style={{ color: 'var(--color-ink)', opacity: 0.82, fontWeight: 600, padding: '0.4rem 0', cursor: 'pointer' }}>For professionals</span>
                <div className="site-nav__actions">
                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.85rem' }}>
                    <div style={{ width: '2rem', height: '2rem', borderRadius: '50%', background: 'var(--color-primary)', color: 'var(--color-primary-fg)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800, fontSize: '0.8rem', boxShadow: '0 0 10px var(--color-rose-border)' }}>
                      MS
                    </div>
                    <span style={{ color: 'var(--color-ink)', fontSize: '0.875rem', fontWeight: 600, cursor: 'pointer' }}>Sign out</span>
                  </div>
                </div>
              </nav>
            </div>
          </header>

                    {/* 3. HERO */}
          <section className="lab-hero">
            <div className="wrap lab-hero__inner">
              <div>
                <span className="eyebrow" style={{ color: 'var(--color-rose)', background: 'var(--color-rose-soft)', borderColor: 'var(--color-rose-border)' }}>
                  CURATED EVENT TALENT · ZERO MARKUP
                </span>
                <h1 className="lab-hero__title">
                  Extraordinary events,
                  <br />
                  <em>quietly</em> well run.
                </h1>
                <p className="lab-hero__lede">
                  Venues, catering, production and the people who run them, brought into one planning
                  workspace. Previewing the {activeMeta.name.replace('Concept ', '')} palette.
                </p>

                <form
                  className="lab-hero__search"
                  onSubmit={(e: FormEvent) => e.preventDefault()}
                >
                  <div className="lab-hero__field">
                    <label htmlFor="hero-service-demo">Service needed</label>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
                      <Search size={18} color="var(--color-rose)" />
                      <input
                        id="hero-service-demo"
                        name="service"
                        placeholder="Photography, catering, DJ, venue…"
                        value={serviceQuery}
                        onChange={(e) => setServiceQuery(e.target.value)}
                      />
                    </div>
                  </div>
                  <div className="lab-hero__field">
                    <label htmlFor="hero-loc-demo">Location</label>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
                      <MapPin size={18} color="var(--color-rose)" />
                      <input
                        id="hero-loc-demo"
                        name="location"
                        placeholder="City or PIN code"
                        value={locationQuery}
                        onChange={(e) => setLocationQuery(e.target.value)}
                      />
                    </div>
                  </div>
                  <Button
                    type="submit"
                    style={{
                      alignSelf: 'center',
                      background: 'var(--color-primary)',
                      color: 'var(--color-primary-fg)',
                      fontWeight: 700,
                      minHeight: '3.1rem',
                    }}
                  >
                    Search services
                  </Button>
                </form>

                <ul className="lab-hero__trust">
                  <li><Icon name="circleCheck" size={18} style={{ color: 'var(--color-rose)' }} /> Zero booking commission</li>
                  <li><Icon name="circleCheck" size={18} style={{ color: 'var(--color-rose)' }} /> Direct supplier quotations</li>
                  <li><Icon name="circleCheck" size={18} style={{ color: 'var(--color-rose)' }} /> Verified event specialists</li>
                </ul>
              </div>

              <div className="lab-hero__media" aria-hidden="true">
                <div className="lab-hero__tile lab-hero__tile--tall">
                  <img src={spacesImg} alt="" loading="eager" />
                  <span>Spaces</span>
                </div>
                <div className="lab-hero__tile">
                  <img src={foodImg} alt="" loading="eager" />
                  <span>Catering</span>
                </div>
                <div className="lab-hero__tile">
                  <img src={photoImg} alt="" loading="eager" />
                  <span>Photography</span>
                </div>
              </div>
            </div>
          </section>

          {/* 5. SERVICE CATEGORIES */}
          <section className="section" style={{ background: 'var(--color-canvas)' }}>
            <div className="wrap">
              <div className="section-head" style={{ marginBottom: '1.25rem' }}>
                <div>
                  <h2 style={{ color: 'var(--color-ink)' }}>Explore event services</h2>
                  <p style={{ color: 'var(--color-muted)' }}>Hire verified specialists across catering, sound, photography, decoration, and venue spaces.</p>
                </div>
                <span className="section-link" style={{ color: 'var(--color-primary)', display: 'inline-flex', alignItems: 'center', gap: '0.4rem', fontWeight: 600 }}>
                  View all categories <ArrowRight size={16} />
                </span>
              </div>

                            {/* Tabs */}
              <div className="lab-tabs">
                {['popular', 'food', 'media', 'entertainment', 'styling'].map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    className={activeTab === tab ? 'is-active' : ''}
                    onClick={() => setActiveTab(tab)}
                  >
                    {tab}
                  </button>
                ))}
              </div>

              {/* Category Grid */}
              <div className="lab-cat-grid">
                {sampleCategories.map((cat) => (
                  <article key={cat.name} className="lab-cat">
                    <div className="lab-cat__media">
                      <img src={cat.img} alt={cat.name} />
                      <span className="lab-cat__tag">{cat.tag}</span>
                    </div>
                    <div className="lab-cat__body">
                      <h3>{cat.name}</h3>
                      <p>{cat.count}</p>
                      <ArrowRight size={18} className="lab-cat__arrow" />
                    </div>
                  </article>
                ))}
              </div>
            </div>
          </section>

          {/* 6. FEATURED PROVIDER CARDS */}
          <section className="section" style={{ background: 'var(--color-paper)', borderTop: '1px solid var(--color-line)', borderBottom: '1px solid var(--color-line)' }}>
            <div className="wrap">
              <div className="section-head" style={{ marginBottom: '1.5rem' }}>
                <div>
                  <h2 style={{ color: 'var(--color-ink)' }}>Featured event professionals</h2>
                  <p style={{ color: 'var(--color-muted)' }}>Review verified portfolios, authentic client feedback, and direct service pricing from active suppliers.</p>
                </div>
                <span className="section-link" style={{ color: 'var(--color-primary)', display: 'inline-flex', alignItems: 'center', gap: '0.4rem', fontWeight: 600 }}>
                  Browse all professionals <ArrowRight size={16} />
                </span>
              </div>

              <div className="pro-grid">
                {sampleProviders.map((pro) => (
                  <article
                    key={pro.id}
                    className="pro-card"
                    style={{
                      background: 'var(--color-paper-bright)',
                      borderColor: 'var(--color-line)',
                      boxShadow: 'var(--shadow-soft)',
                    }}
                  >
                    <div className="pro-card__media" style={{ height: '12.5rem' }}>
                      <img src={pro.img} alt={pro.name} className="pro-card__img" />
                      <div className="pro-card__overlay" />
                      <span className="pro-card__chip" style={{ background: 'rgba(26, 18, 25, 0.9)', color: 'var(--color-rose)', borderColor: 'var(--color-rose-border)' }}>
                        ★ {pro.badge}
                      </span>
                    </div>
                    <div className="pro-card__body" style={{ padding: '1.2rem', display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
                      <div className="pro-card__meta" style={{ color: 'var(--color-muted)' }}>
                        <span>{pro.city}</span>
                        <span style={{ color: 'var(--color-champagne)', fontWeight: 700 }}>★ {pro.rating} ({pro.reviews})</span>
                      </div>
                      <h3 style={{ margin: 0, fontSize: '1.1rem', color: 'var(--color-ink)' }}>{pro.name}</h3>
                      <p style={{ color: 'var(--color-muted)', fontSize: '0.84rem', margin: 0, lineHeight: 1.5 }}>{pro.desc}</p>
                      <div style={{ marginTop: '0.4rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderTop: '1px solid var(--color-line)', paddingTop: '0.75rem' }}>
                        <div>
                          <span style={{ display: 'block', fontSize: '0.68rem', textTransform: 'uppercase', color: 'var(--color-muted)', fontWeight: 700 }}>Starting price</span>
                          <strong style={{ fontSize: '0.98rem', color: 'var(--color-ink)' }}>{pro.price}</strong>
                        </div>
                        <Button
                          size="sm"
                          style={{
                            background: 'var(--color-primary)',
                            color: 'var(--color-primary-fg, #111)',
                            fontWeight: 700,
                          }}
                        >
                          Request quote
                        </Button>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            </div>
          </section>

          {/* 7. INTERACTIVE UI PRIMITIVES DEMO BAR */}
          <section className="section" style={{ background: 'var(--color-canvas)' }}>
            <div className="wrap">
              <h2 style={{ color: 'var(--color-ink)', marginBottom: '0.5rem' }}>UI Primitives &amp; States Exploration</h2>
              <p style={{ color: 'var(--color-muted)', marginBottom: '1.5rem' }}>Verify button variants, disabled states, form controls, and badge treatments in {activeMeta.name}.</p>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(18rem, 1fr))', gap: '1.25rem' }}>
                {/* Button States Card */}
                <div style={{ padding: '1.25rem', borderRadius: '12px', background: 'var(--color-paper-bright)', border: '1px solid var(--color-line)' }}>
                  <h4 style={{ margin: '0 0 0.85rem', color: 'var(--color-ink)', fontSize: '0.95rem' }}>Buttons &amp; Actions</h4>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.6rem' }}>
                    <Button style={{ background: 'var(--color-primary)', color: 'var(--color-primary-fg, #111)', fontWeight: 700 }}>Primary CTA</Button>
                    <Button variant="secondary">Secondary Action</Button>
                    <Button variant="quiet">Quiet Button</Button>
                    <Button disabled>Disabled Action</Button>
                  </div>
                </div>

                {/* Form Controls Card */}
                <div style={{ padding: '1.25rem', borderRadius: '12px', background: 'var(--color-paper-bright)', border: '1px solid var(--color-line)' }}>
                  <h4 style={{ margin: '0 0 0.85rem', color: 'var(--color-ink)', fontSize: '0.95rem' }}>Inputs &amp; Focus States</h4>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                    <input
                      type="text"
                      defaultValue="Active focused state"
                      style={{
                        padding: '0.55rem 0.85rem',
                        borderRadius: '6px',
                        background: 'var(--color-paper)',
                        border: '1.5px solid var(--color-primary)',
                        color: 'var(--color-ink)',
                        outline: 'none',
                        boxShadow: '0 0 0 3px var(--color-rose-soft)',
                      }}
                    />
                    <input
                      type="text"
                      placeholder="Placeholder text (contrast verified)"
                      style={{
                        padding: '0.55rem 0.85rem',
                        borderRadius: '6px',
                        background: 'var(--color-paper)',
                        border: '1px solid var(--color-line)',
                        color: 'var(--color-ink)',
                      }}
                    />
                  </div>
                </div>

                {/* Badges & Pills */}
                <div style={{ padding: '1.25rem', borderRadius: '12px', background: 'var(--color-paper-bright)', border: '1px solid var(--color-line)' }}>
                  <h4 style={{ margin: '0 0 0.85rem', color: 'var(--color-ink)', fontSize: '0.95rem' }}>Badges &amp; Status Indicators</h4>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', alignItems: 'center' }}>
                    <span style={{ padding: '0.3rem 0.65rem', borderRadius: '999px', background: 'var(--color-rose-soft)', color: 'var(--color-rose)', border: '1px solid var(--color-rose-border)', fontSize: '0.75rem', fontWeight: 700 }}>
                      Rose Highlight
                    </span>
                    <span style={{ padding: '0.3rem 0.65rem', borderRadius: '999px', background: 'rgba(244, 201, 120, 0.16)', color: 'var(--color-champagne)', border: '1px solid var(--color-champagne)', fontSize: '0.75rem', fontWeight: 700 }}>
                      Champagne Accent
                    </span>
                    <span style={{ padding: '0.3rem 0.65rem', borderRadius: '999px', background: 'var(--color-tint-strong)', color: 'var(--color-ink)', border: '1px solid var(--color-line)', fontSize: '0.75rem', fontWeight: 600 }}>
                      Surface Muted
                    </span>
                    <Badge tone="success">Verified ✓</Badge>
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* 8. FOOTER */}
          <footer className="site-footer" style={{ background: 'var(--color-canvas)', borderTop: '3px solid var(--color-primary)' }}>
            <div className="wrap site-footer__main">
              <div className="site-footer__brand">
                <Brand inverse />
                <p style={{ color: 'var(--color-muted)' }}>
                  India’s premier event-services marketplace connecting organisers with vetted independent professionals and managers.
                </p>
                <div style={{ display: 'flex', gap: '0.5rem' }}>
                  <span style={{ padding: '0.25rem 0.55rem', borderRadius: '4px', background: 'var(--color-rose-soft)', color: 'var(--color-rose)', fontSize: '0.72rem', fontWeight: 700 }}>
                    Direct Quotations
                  </span>
                  <span style={{ padding: '0.25rem 0.55rem', borderRadius: '4px', background: 'rgba(244, 201, 120, 0.16)', color: 'var(--color-champagne)', fontSize: '0.72rem', fontWeight: 700 }}>
                    Zero Commission
                  </span>
                </div>
              </div>
              <div className="site-footer__links">
                <div>
                  <span className="eyebrow" style={{ color: 'var(--color-primary)' }}>Marketplace</span>
                  <span style={{ color: 'var(--color-muted)', fontSize: '0.85rem' }}>Browse Services</span>
                  <span style={{ color: 'var(--color-muted)', fontSize: '0.85rem' }}>Event Categories</span>
                  <span style={{ color: 'var(--color-muted)', fontSize: '0.85rem' }}>Top Venues</span>
                </div>
                <div>
                  <span className="eyebrow" style={{ color: 'var(--color-primary)' }}>Professionals</span>
                  <span style={{ color: 'var(--color-muted)', fontSize: '0.85rem' }}>List Business</span>
                  <span style={{ color: 'var(--color-muted)', fontSize: '0.85rem' }}>Manager Network</span>
                  <span style={{ color: 'var(--color-muted)', fontSize: '0.85rem' }}>Success Stories</span>
                </div>
                <div>
                  <span className="eyebrow" style={{ color: 'var(--color-primary)' }}>Company</span>
                  <span style={{ color: 'var(--color-muted)', fontSize: '0.85rem' }}>About Us</span>
                  <span style={{ color: 'var(--color-muted)', fontSize: '0.85rem' }}>Trust &amp; Safety</span>
                  <span style={{ color: 'var(--color-muted)', fontSize: '0.85rem' }}>Help Center</span>
                </div>
                <div>
                  <span className="eyebrow" style={{ color: 'var(--color-primary)' }}>Legal</span>
                  <span style={{ color: 'var(--color-muted)', fontSize: '0.85rem' }}>Privacy Policy</span>
                  <span style={{ color: 'var(--color-muted)', fontSize: '0.85rem' }}>Terms of Service</span>
                </div>
              </div>
            </div>
            <div className="wrap site-footer__bottom" style={{ borderTopColor: 'var(--color-line)', color: 'var(--color-muted)' }}>
              <span>© {new Date().getFullYear()} HiddenStage Marketplace. All rights reserved.</span>
              <span>Currently inspecting: <strong style={{ color: 'var(--color-primary)' }}>{activeMeta.name}</strong></span>
            </div>
          </footer>
        </main>
      )}

      {/* =========================================================================
          VIEW MODE 2: SIDE-BY-SIDE CONCEPT COMPARISON
          ========================================================================= */}
      {viewMode === 'comparison' && (
        <div className="wrap" style={{ padding: '2.5rem 1rem' }}>
          <div style={{ textAlign: 'center', marginBottom: '2.5rem' }}>
            <h1 style={{ fontSize: '2.25rem', color: 'var(--color-ink)', marginBottom: '0.5rem' }}>
              Compare the five brand palettes
            </h1>
            <p style={{ color: 'var(--color-muted)', maxWidth: '42rem', margin: '0 auto' }}>
              Evaluate each palette side-by-side using the same hero, cards and buttons to see how plum depth, rose light and accent temperature shift between moods.
            </p>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(22rem, 1fr))', gap: '1.75rem' }}>
            {CONCEPTS.map((concept) => (
              <div
                key={concept.key}
                data-theme-concept={concept.key}
                style={{
                  background: 'var(--color-canvas)',
                  border: selectedConcept === concept.key ? '2px solid var(--color-primary)' : '1px solid var(--color-line)',
                  borderRadius: '16px',
                  padding: '1.5rem',
                  boxShadow: 'var(--shadow-lift)',
                  position: 'relative',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '1.1rem',
                }}
              >
                {/* Header of Concept Card */}
                <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between' }}>
                  <div>
                    <span style={{ fontSize: '0.72rem', textTransform: 'uppercase', letterSpacing: '0.08em', fontWeight: 800, color: 'var(--color-primary)' }}>
                      {concept.mood}
                    </span>
                    <h3 style={{ margin: '0.2rem 0', color: 'var(--color-ink)', fontSize: '1.2rem' }}>{concept.name}</h3>
                    <span style={{ fontSize: '0.8rem', color: 'var(--color-muted)' }}>{concept.subtitle}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => { setSelectedConcept(concept.key); setViewMode('full') }}
                    style={{
                      padding: '0.35rem 0.75rem',
                      borderRadius: '999px',
                      background: 'var(--color-primary)',
                      color: 'var(--color-primary-fg, #111)',
                      border: 0,
                      fontWeight: 700,
                      fontSize: '0.75rem',
                      cursor: 'pointer',
                    }}
                  >
                    View Full UI ➔
                  </button>
                </div>

                {/* Mini Hero Mockup */}
                <div style={{ padding: '1.25rem', borderRadius: '12px', background: 'var(--concept-hero-bg)', border: '1px solid var(--color-line-strong)' }}>
                  <span style={{ fontSize: '0.65rem', textTransform: 'uppercase', color: 'var(--color-rose)', fontWeight: 800, letterSpacing: '0.06em' }}>
                    HERO MOCKUP
                  </span>
                  <h4 style={{ margin: '0.35rem 0', color: 'var(--color-ink)', fontSize: '1.15rem' }}>
                    Direct booking for event <em style={{ color: 'var(--concept-hero-headline-accent)', fontStyle: 'italic' }}>specialists.</em>
                  </h4>
                  <p style={{ margin: '0 0 0.85rem', color: 'var(--color-muted)', fontSize: '0.78rem', lineHeight: 1.5 }}>
                    Hire vetted caterers, photographers, venues, and DJs for your gathering.
                  </p>
                  <Button size="sm" style={{ background: 'var(--color-primary)', color: 'var(--color-primary-fg, #111)', fontWeight: 700 }}>
                    Search services
                  </Button>
                </div>

                {/* Mini Provider Card Mockup */}
                <div style={{ padding: '1rem', borderRadius: '10px', background: 'var(--color-paper-bright)', border: '1px solid var(--color-line)' }}>
                  <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center' }}>
                    <div style={{ width: '3rem', height: '3rem', borderRadius: '8px', overflow: 'hidden', flexShrink: 0 }}>
                      <img src={photoImg} alt="Thumb" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                    </div>
                    <div style={{ flex: 1 }}>
                      <strong style={{ color: 'var(--color-ink)', fontSize: '0.92rem', display: 'block' }}>Silver Screen Studios</strong>
                      <span style={{ color: 'var(--color-champagne)', fontSize: '0.75rem', fontWeight: 700 }}>★ 4.95 · Photography</span>
                    </div>
                    <span style={{ padding: '0.25rem 0.5rem', borderRadius: '4px', background: 'var(--color-rose-soft)', color: 'var(--color-rose)', fontSize: '0.7rem', fontWeight: 700 }}>
                      Featured
                    </span>
                  </div>
                </div>

                {/* Swatch Strip */}
                <div style={{ display: 'flex', gap: '0.4rem', borderTop: '1px solid var(--color-line)', paddingTop: '0.85rem', marginTop: 'auto' }}>
                  <span style={{ flex: 1, height: '1.25rem', borderRadius: '4px', background: concept.tokens.canvas }} title="Canvas" />
                  <span style={{ flex: 1, height: '1.25rem', borderRadius: '4px', background: concept.tokens.paper }} title="Paper" />
                  <span style={{ flex: 1, height: '1.25rem', borderRadius: '4px', background: concept.tokens.card }} title="Card" />
                  <span style={{ flex: 1, height: '1.25rem', borderRadius: '4px', background: concept.tokens.primaryAccent }} title="Primary Accent" />
                  <span style={{ flex: 1, height: '1.25rem', borderRadius: '4px', background: concept.tokens.secondaryAccent }} title="Secondary Accent" />
                  <span style={{ flex: 1, height: '1.25rem', borderRadius: '4px', background: concept.tokens.ink }} title="Ink" />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* =========================================================================
          VIEW MODE 3: TOKEN SPECIFICATION & WCAG CONTRAST MATRIX
          ========================================================================= */}
      {viewMode === 'tokens' && (
        <div className="wrap" style={{ padding: '2.5rem 1rem' }}>
          <div style={{ textAlign: 'center', marginBottom: '2.5rem' }}>
            <h1 style={{ fontSize: '2.25rem', color: 'var(--color-ink)', marginBottom: '0.5rem' }}>
              Design Tokens &amp; WCAG Contrast Matrix
            </h1>
            <p style={{ color: 'var(--color-muted)', maxWidth: '44rem', margin: '0 auto' }}>
              Full token specifications, HEX codes and measured contrast for all five brand palettes.
            </p>
          </div>

          <div style={{ overflowX: 'auto', borderRadius: '12px', border: '1px solid var(--color-line)', background: 'var(--color-paper-bright)' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.88rem' }}>
              <thead>
                <tr style={{ background: 'var(--color-paper)', borderBottom: '1px solid var(--color-line)' }}>
                  <th style={{ padding: '0.9rem 1.1rem', color: 'var(--color-muted)' }}>Token / Role</th>
                  <th style={{ padding: '0.9rem 1.1rem', color: 'var(--color-ink)' }}>Plum &amp; Blush</th>
                  <th style={{ padding: '0.9rem 1.1rem', color: 'var(--color-ink)' }}>Coral Atelier</th>
                  <th style={{ padding: '0.9rem 1.1rem', color: 'var(--color-ink)' }}>Lavender Nocturne</th>
                  <th style={{ padding: '0.9rem 1.1rem', color: 'var(--color-ink)' }}>Champagne Gala</th>
                  <th style={{ padding: '0.9rem 1.1rem', color: 'var(--color-ink)' }}>Rosewood</th>
                </tr>
              </thead>
              <tbody>
                {[
                  ['Main Background (--color-canvas)', '#1B121A', '#1C1016', '#171223', '#1C1610', '#201016'],
                  ['Surface 1 (--color-paper)', '#241923', '#26151D', '#1F1830', '#241C15', '#2A151D'],
                  ['Card Surface (--color-paper-bright)', '#2E222E', '#331C27', '#2A2040', '#2E241B', '#361B26'],
                  ['Primary Text (--color-ink)', '#FBF3F7', '#FFF5F8', '#F8F3FF', '#FFF9F0', '#FFF6F9'],
                  ['Muted Text (--color-muted)', '#C6B4C1', '#D3AAB9', '#BCAACF', '#C7B49B', '#D2A9B8'],
                  ['Signature Accent 1', '#F5A6C8 (Rose)', '#FF6F91 (Coral)', '#D9B5F5 (Lavender)', '#F4C978 (Champagne)', '#E879A9 (Rose)'],
                  ['Signature Accent 2', '#F4C978 (Champagne)', '#F4C978 (Champagne)', '#F5A6C8 (Blush)', '#F5A6C8 (Blush)', '#D9B5F5 (Lavender)'],
                  ['Borders (--color-line)', '#3E2F3C', '#44222F', '#342A4A', '#3E3226', '#45232F'],
                  ['Primary Text Contrast (vs Canvas)', '16.8 : 1 (AAA)', '17.3 : 1 (AAA)', '16.8 : 1 (AAA)', '17.1 : 1 (AAA)', '17.3 : 1 (AAA)'],
                  ['Muted Text Contrast (vs Canvas)', '9.3 : 1 (AAA)', '9.0 : 1 (AAA)', '8.5 : 1 (AAA)', '8.9 : 1 (AAA)', '8.8 : 1 (AAA)'],
                  ['Signature Accent Contrast (vs Canvas)', '9.7 : 1 (AAA)', '7.0 : 1 (AAA)', '10.4 : 1 (AAA)', '11.5 : 1 (AAA)', '6.7 : 1 (AAA)'],
                  ['Button Text on Accent', '9.0 : 1 (AAA)', '6.7 : 1 (AAA)', '9.6 : 1 (AAA)', '10.9 : 1 (AAA)', '6.2 : 1 (AAA)'],
                ].map(([token, c1, c2, c3, c4, c5], i) => (
                  <tr key={token} style={{ borderBottom: '1px solid var(--color-line)', background: i % 2 === 0 ? 'transparent' : 'rgba(255, 255, 255, 0.02)' }}>
                    <td style={{ padding: '0.8rem 1.1rem', fontWeight: 600, color: 'var(--color-muted)' }}>{token}</td>
                    <td style={{ padding: '0.8rem 1.1rem', color: 'var(--color-ink)', fontFamily: 'monospace' }}>{c1}</td>
                    <td style={{ padding: '0.8rem 1.1rem', color: 'var(--color-ink)', fontFamily: 'monospace' }}>{c2}</td>
                    <td style={{ padding: '0.8rem 1.1rem', color: 'var(--color-ink)', fontFamily: 'monospace' }}>{c3}</td>
                    <td style={{ padding: '0.8rem 1.1rem', color: 'var(--color-ink)', fontFamily: 'monospace' }}>{c4}</td>
                    <td style={{ padding: '0.8rem 1.1rem', color: 'var(--color-ink)', fontFamily: 'monospace' }}>{c5}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  )
}
