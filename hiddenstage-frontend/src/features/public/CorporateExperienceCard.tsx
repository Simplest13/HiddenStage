import { Link } from 'react-router-dom'
import { routes } from '../../app/routes/routePaths'
import { Icon } from '../../shared/ui/Icon'
import { corporateExperiences } from '../../shared/theme/registry'
import type { CorporateExperienceKey } from '../../shared/theme/types'
import { VibeScope } from '../../shared/theme/VibeProvider'
import { corporateExperienceKeys, experienceContent } from './corporateExperienceData'

export function ExperienceCard({ experienceKey }: { experienceKey: CorporateExperienceKey }) {
  const config = corporateExperiences[experienceKey]
  const content = experienceContent[experienceKey]
  return <VibeScope className="experience-card__scope" eventCategory={{ market: 'CORPORATE', experience_key: experienceKey }}>
    <Link className="experience-card" to={routes.corporateExperience.replace(':experienceKey', experienceKey.toLowerCase())}>
      <img src={content.image} alt="" loading="lazy" />
      <span className="experience-card__veil" />
      <span className="experience-card__body">
        <span className="experience-card__index">{String(corporateExperienceKeys.indexOf(experienceKey) + 1).padStart(2, '0')}</span>
        <strong>{config.label}</strong>
        <span>{config.description}</span>
        <span className="experience-card__link">Explore experience <Icon name="arrowUpRight" size={16} /></span>
      </span>
    </Link>
  </VibeScope>
}
