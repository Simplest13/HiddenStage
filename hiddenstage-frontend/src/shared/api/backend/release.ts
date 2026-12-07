import { useQuery } from '@tanstack/react-query'
import { apiRequest } from '../client'

export type ApiReleaseConfig = {
  version: string
  default_market: string
  enabled_public_markets: string[]
  corporate_experiences: string[]
  enabled_public_event_categories: string[]
  public_service_category_codes: string[]
  public_features: Record<string, boolean>
}

export const releaseConfigApi = {
  get() {
    return apiRequest<ApiReleaseConfig>('/release-config/')
  },
}

export function useReleaseConfig() {
  return useQuery({
    queryKey: ['release-config'],
    queryFn: releaseConfigApi.get,
    staleTime: 5 * 60_000,
    retry: 1,
  })
}
