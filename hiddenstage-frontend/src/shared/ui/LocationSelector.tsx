import { useCallback, useEffect, useRef, useState } from 'react'
import { locationsApi, type PincodeLookupResponse } from '../api/backend/locations'
import { Icon } from './Icon'
import { Spinner } from './feedback'
import { Input, Select } from './primitives'
import './LocationSelector.css'

export type LocationValue = {
  pinCode: string
  locality: string
  city: string
  state: string
  isManual?: boolean
}

export type LocationSelectorProps = {
  value: LocationValue
  onChange: (next: LocationValue) => void
  errors?: {
    pinCode?: string
    locality?: string
    city?: string
    state?: string
  }
  disabled?: boolean
  required?: boolean
  className?: string
  hideHeaderToggle?: boolean
}

export const FALLBACK_STATES = [
  'Andaman and Nicobar Islands',
  'Andhra Pradesh',
  'Arunachal Pradesh',
  'Assam',
  'Bihar',
  'Chandigarh',
  'Chhattisgarh',
  'Dadra and Nagar Haveli and Daman and Diu',
  'Delhi',
  'Goa',
  'Gujarat',
  'Haryana',
  'Himachal Pradesh',
  'Jammu and Kashmir',
  'Jharkhand',
  'Karnataka',
  'Kerala',
  'Ladakh',
  'Lakshadweep',
  'Madhya Pradesh',
  'Maharashtra',
  'Manipur',
  'Meghalaya',
  'Mizoram',
  'Nagaland',
  'Odisha',
  'Puducherry',
  'Punjab',
  'Rajasthan',
  'Sikkim',
  'Tamil Nadu',
  'Telangana',
  'Tripura',
  'Uttar Pradesh',
  'Uttarakhand',
  'West Bengal',
]

export function LocationSelector({
  value,
  onChange,
  errors = {},
  disabled = false,
  required = true,
  className = '',
  hideHeaderToggle = false,
}: LocationSelectorProps) {
  const [states, setStates] = useState<string[]>(FALLBACK_STATES)
  const [cities, setCities] = useState<string[]>([])
  const [localities, setLocalities] = useState<string[]>([])
  const [loadingPin, setLoadingPin] = useState(false)
  const [pinLookupSuccess, setPinLookupSuccess] = useState(false)
  const [lookupMessage, setLookupMessage] = useState('')
  const [isManual, setIsManual] = useState<boolean>(value.isManual ?? false)
  const [customCity, setCustomCity] = useState(false)
  const [customLocality, setCustomLocality] = useState(false)

  const lastLookupPin = useRef<string>('')
  const debounceTimer = useRef<number | null>(null)

  // Fetch all Indian states on mount
  useEffect(() => {
    let active = true
    locationsApi.getStates()
      .then((res) => {
        if (active && res.states && res.states.length > 0) {
          setStates(res.states)
        }
      })
      .catch(() => {
        // Fallback already set
      })
    return () => {
      active = false
    }
  }, [])

  // Fetch cities when state changes
  useEffect(() => {
    let active = true
    if (!value.state) {
      setCities([])
      return
    }

    locationsApi.getCities(value.state)
      .then((res) => {
        if (active) {
          setCities(res.cities || [])
        }
      })
      .catch(() => {
        if (active) setCities([])
      })

    return () => {
      active = false
    }
  }, [value.state])

  // Perform PIN lookup
  const performLookup = useCallback(async (pin: string) => {
    if (!/^[1-9][0-9]{5}$/.test(pin)) return
    if (lastLookupPin.current === pin) return

    lastLookupPin.current = pin
    setLoadingPin(true)
    setLookupMessage('')

    try {
      const res: PincodeLookupResponse = await locationsApi.lookupPincode(pin)
      if (res.found && res.state && res.city) {
        setPinLookupSuccess(true)
        setIsManual(false)
        const returnedLocalities = res.localities || []
        setLocalities(returnedLocalities)

        const selectedLocality = returnedLocalities.length === 1
          ? returnedLocalities[0]
          : (value.locality || returnedLocalities[0] || '')

        onChange({
          pinCode: pin,
          state: res.state,
          city: res.city,
          locality: selectedLocality,
          isManual: false,
        })

        if (returnedLocalities.length > 1) {
          setLookupMessage(`Found ${returnedLocalities.length} post offices/localities for this PIN code. Please select your locality.`)
        } else {
          setLookupMessage(`Location found: ${res.city}, ${res.state}`)
        }
      } else {
        setPinLookupSuccess(false)
        setLookupMessage(res.error || 'PIN code not found in postal directory. You can enter details manually below.')
        setIsManual(true)
      }
    } catch {
      setPinLookupSuccess(false)
      setLookupMessage('Postal lookup service is temporarily unreachable. You can enter details manually below.')
      setIsManual(true)
    } finally {
      setLoadingPin(false)
    }
  }, [value.locality, onChange])

  // Handle PIN input change with 350ms debounce
  const handlePinChange = (newPinRaw: string) => {
    const cleaned = newPinRaw.replace(/[^0-9]/g, '').slice(0, 6)
    setPinLookupSuccess(false)
    setLookupMessage('')

    onChange({
      ...value,
      pinCode: cleaned,
    })

    if (debounceTimer.current) {
      clearTimeout(debounceTimer.current)
    }

    if (cleaned.length === 6 && /^[1-9][0-9]{5}$/.test(cleaned)) {
      debounceTimer.current = window.setTimeout(() => {
        performLookup(cleaned)
      }, 350)
    }
  }

  // Handle state change (clears dependent city and locality)
  const handleStateChange = (nextState: string) => {
    setCustomCity(false)
    setCustomLocality(false)
    setLocalities([])
    onChange({
      ...value,
      state: nextState,
      city: '',
      locality: '',
    })
  }

  // Handle city change
  const handleCityChange = (nextCity: string) => {
    if (nextCity === '__OTHER__') {
      setCustomCity(true)
      onChange({ ...value, city: '' })
    } else {
      setCustomCity(false)
      onChange({ ...value, city: nextCity })
    }
  }

  // Handle locality change
  const handleLocalityChange = (nextLocality: string) => {
    if (nextLocality === '__OTHER__') {
      setCustomLocality(true)
      onChange({ ...value, locality: '' })
    } else {
      setCustomLocality(false)
      onChange({ ...value, locality: nextLocality })
    }
  }

  return (
    <div className={`location-selector ${className}`}>
      {/* Header with status badges and mode toggle */}
      {!hideHeaderToggle && (
        <div className="location-selector__header">
          <div className="location-selector__badges">
            {pinLookupSuccess && !isManual ? (
              <span className="location-selector__verified-badge">
                <Icon name="circleCheck" size={13} /> Verified postal location
              </span>
            ) : isManual ? (
              <span className="location-selector__manual-badge">
                <Icon name="circleAlert" size={13} /> Manual location entry
              </span>
            ) : null}
          </div>

          <button
            type="button"
            className="location-selector__mode-toggle"
            onClick={() => {
              const nextManual = !isManual
              setIsManual(nextManual)
              onChange({ ...value, isManual: nextManual })
            }}
          >
            {isManual ? 'Use automated PIN code lookup' : 'Enter location manually'}
          </button>
        </div>
      )}

      {/* Helpful banner if available */}
      {lookupMessage && (
        <div
          className={`location-selector__help-alert ${
            !pinLookupSuccess ? 'location-selector__help-alert--warning' : ''
          }`}
          role="status"
        >
          {lookupMessage}
        </div>
      )}

      {/* Row 1: PIN Code */}
      <div className="location-selector__pin-wrap">
        <div className="location-selector__pin-field">
          <Input
            label="PIN code"
            name="pin_code"
            type="text"
            inputMode="numeric"
            pattern="[0-9]{6}"
            maxLength={6}
            required={required}
            disabled={disabled}
            placeholder="6-digit Indian PIN (e.g. 560001)"
            value={value.pinCode}
            onChange={(e) => handlePinChange(e.target.value)}
            error={errors.pinCode}
            hint={
              isManual
                ? '6-digit postal code for the area.'
                : 'Enter 6 digits to automatically populate State, City, and Localities.'
            }
          />
        </div>
        <div className="location-selector__status-indicator">
          {loadingPin && <Spinner label="" />}
          {pinLookupSuccess && !loadingPin && (
            <span style={{ color: '#22c55e' }} title="Verified location">
              <Icon name="circleCheck" size={18} />
            </span>
          )}
        </div>
      </div>

      {/* Dependent selectors or manual fields */}
      <div className="location-selector__grid">
        {/* State */}
        <div className="field">
          <Select
            label="State / Union Territory"
            name="state"
            required={required}
            disabled={disabled}
            value={value.state}
            onChange={(e) => handleStateChange(e.target.value)}
            error={errors.state}
          >
            <option value="">Select state...</option>
            {states.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </Select>
        </div>

        {/* City (Dependent dropdown or manual input) */}
        <div className="field">
          {!isManual && cities.length > 0 && !customCity ? (
            <Select
              label="City"
              name="city"
              required={required}
              disabled={disabled || !value.state}
              value={cities.includes(value.city) ? value.city : ''}
              onChange={(e) => handleCityChange(e.target.value)}
              error={errors.city}
              hint={!value.state ? 'Select a state first' : undefined}
            >
              <option value="">
                {value.state ? 'Select city...' : 'Choose state first'}
              </option>
              {cities.map((ct) => (
                <option key={ct} value={ct}>
                  {ct}
                </option>
              ))}
              <option value="__OTHER__">Other (Enter custom city)</option>
            </Select>
          ) : (
            <div>
              <Input
                label="City"
                name="city"
                required={required}
                disabled={disabled}
                placeholder="Enter city"
                value={value.city}
                onChange={(e) => onChange({ ...value, city: e.target.value })}
                error={errors.city}
              />
              {cities.length > 0 && (
                <button
                  type="button"
                  className="location-selector__mode-toggle"
                  style={{ marginTop: '0.25rem', fontSize: '0.75rem' }}
                  onClick={() => setCustomCity(false)}
                >
                  Choose from list of {value.state} cities
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Locality (Dropdown if multiple post offices found, else text input) */}
      <div className="location-selector__localities-container">
        {!isManual && localities.length > 1 && !customLocality ? (
          <div>
            <Select
              label="Locality / Post Office"
              name="locality"
              required={required}
              disabled={disabled}
              value={localities.includes(value.locality) ? value.locality : ''}
              onChange={(e) => handleLocalityChange(e.target.value)}
              error={errors.locality}
              hint="Multiple post offices map to this PIN code. Select yours or enter custom."
            >
              <option value="">Select locality...</option>
              {localities.map((loc) => (
                <option key={loc} value={loc}>
                  {loc}
                </option>
              ))}
              <option value="__OTHER__">Other / Custom Locality</option>
            </Select>
          </div>
        ) : (
          <div>
            <Input
              label="Locality or Area"
              name="locality"
              required={required}
              disabled={disabled}
              placeholder="e.g. Koramangala, Indiranagar, Bandra West"
              value={value.locality}
              onChange={(e) => onChange({ ...value, locality: e.target.value })}
              error={errors.locality}
              hint="Specific neighbourhood, landmark, or sub-locality."
            />
            {localities.length > 1 && (
              <button
                type="button"
                className="location-selector__mode-toggle"
                style={{ marginTop: '0.25rem', fontSize: '0.75rem' }}
                onClick={() => setCustomLocality(false)}
              >
                Choose from matching post offices
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
