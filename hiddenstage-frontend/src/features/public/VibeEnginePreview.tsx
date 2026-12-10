import { useState } from 'react'
import { Badge, Button, Card, EmptyState, Input, Spinner, StatusBadge } from '../../shared/ui'
import { corporateExperiences, parentVibes, VibeScope, type CorporateExperienceKey, type MarketCode } from '../../shared/theme'
import './vibe-engine-preview.css'

export function VibeEnginePreview() {
  const [market, setMarket] = useState<MarketCode>('CORPORATE')
  const [appearance, setAppearance] = useState<'light' | 'dark'>('light')
  const [experience, setExperience] = useState<CorporateExperienceKey>('EXECUTIVE')
  const category = market === 'CORPORATE' ? { market, experience_key: experience } : null

  return <VibeScope market={market} eventCategory={category} appearance={appearance} preview className="vibe-engine-preview">
    <section className="vibe-engine-preview__inner" data-theme={appearance}>
      <div className="vibe-engine-preview__toolbar">
        <div><p className="vibe-engine-preview__eyebrow">Internal staff preview</p><h2>Adaptive Vibe Engine</h2><p>Visual configuration only. This preview cannot activate a market or modify an account.</p></div>
        <Button variant="secondary" size="sm" onClick={() => setAppearance(appearance === 'light' ? 'dark' : 'light')}>{appearance === 'light' ? 'Dark appearance' : 'Light appearance'}</Button>
      </div>
      <div className="vibe-engine-preview__selectors">
        <div><strong>Parent visual configuration</strong><div className="vibe-engine-preview__chips">{Object.keys(parentVibes).map((key) => <button type="button" key={key} className={key === market ? 'is-active' : ''} onClick={() => setMarket(key as MarketCode)}>{parentVibes[key as MarketCode].label}</button>)}</div></div>
        <div><strong>Corporate experience</strong><div className="vibe-engine-preview__chips">{Object.keys(corporateExperiences).map((key) => <button type="button" key={key} className={key === experience ? 'is-active' : ''} onClick={() => { setMarket('CORPORATE'); setExperience(key as CorporateExperienceKey) }}>{corporateExperiences[key as CorporateExperienceKey].label}</button>)}</div></div>
      </div>
      <div className="vibe-engine-preview__grid">
        <Card><Badge tone="accent">{market === 'CORPORATE' ? experience : market}</Badge><h3>{market === 'CORPORATE' ? corporateExperiences[experience].label : parentVibes[market].label} experience</h3><p>Scoped decorative tokens support discovery and event introduction while operational screens remain neutral.</p><StatusBadge tone="success">Commercial permissions unchanged</StatusBadge></Card>
        <Card><Input label="Example event search" placeholder="Search by event need" /><div className="vibe-engine-preview__buttons"><Button>Primary action</Button><Button variant="outline">Secondary action</Button></div></Card>
        <Card><h3>Operational states</h3><div className="vibe-engine-preview__states"><Spinner label="Loading preview" /><EmptyState title="No preview records" description="Illustrative state only; no business data is loaded." /></div></Card>
      </div>
    </section>
  </VibeScope>
}
