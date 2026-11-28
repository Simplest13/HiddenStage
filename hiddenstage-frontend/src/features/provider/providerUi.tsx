import type { ReactNode } from 'react'
import { eventsApi } from '../../shared/api/backend/events'
import { useApiData } from '../../shared/api/backend/useApiData'

export function useCategories() {
  return useApiData(() => eventsApi.categories(), [])
}

export function PageHeading({ title, intro, action }: { eyebrow?: string; title: string; intro?: string; action?: ReactNode }) {
  return <div className="customer-page__heading">
    <div><h1>{title}</h1>{intro && <p>{intro}</p>}</div>
    {action}
  </div>
}
