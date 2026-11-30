import { apiRequest } from '../client'

export type PincodeLookupResponse = {
  found: boolean
  pincode: string
  state?: string
  city?: string
  district?: string
  localities?: string[]
  source?: string
  is_verified?: boolean
  is_service_error?: boolean
  error?: string
}

export type IndianStatesResponse = {
  states: string[]
}

export type StateCitiesResponse = {
  state: string
  cities: string[]
  count: number
}

export const locationsApi = {
  lookupPincode(pincode: string): Promise<PincodeLookupResponse> {
    return apiRequest<PincodeLookupResponse>(`/locations/pincode/${encodeURIComponent(pincode)}/`)
  },
  getStates(): Promise<IndianStatesResponse> {
    return apiRequest<IndianStatesResponse>('/locations/states/')
  },
  getCities(state: string): Promise<StateCitiesResponse> {
    return apiRequest<StateCitiesResponse>(`/locations/cities/?state=${encodeURIComponent(state)}`)
  },
}
