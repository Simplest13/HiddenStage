import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { customerEventPath, routes } from '../../app/routes/routePaths'
import { eventsApi } from '../../shared/api/backend/events'
import { marketplaceApi } from '../../shared/api/backend/marketplace'
import { useApiData } from '../../shared/api/backend/useApiData'
import { addDays, formatDate, formatPaise, formatTime, formatTimeRange } from '../../shared/api/backend/format'
import type { ApiAttachment, ApiCategory, EventStatus } from '../../shared/api/backend/types'
import { downloadApiFile, isApiError } from '../../shared/api/client'
import { Badge, Button, ButtonLink, Card, ErrorState, Input, Modal, Select, Spinner, Textarea, useToast } from '../../shared/ui'
import { Icon } from '../../shared/ui/Icon'
import './events.css'

type Step = 0 | 1 | 2 | 3 | 4

type EventValues = {
  name: string
  type: string
  customType?: string
  description: string
  date: string
  endDate?: string
  startTime: string
  endTime: string
  guests: string
  pinCode: string
  locality: string
  city: string
  state: string
  venueName: string
  address: string
}

type RequirementDraft = {
  key: string
  category: string
  title: string
  description: string
  budget: string
  instructions: string
  custom_service_name?: string
  custom_service_description?: string
}

type PickedFile = { id: string; file: File }

const eventTypes = ['Wedding', 'Birthday', 'Anniversary', 'Corporate event', 'Engagement', 'Housewarming', 'Festival', 'Other']
const stepLabels = ['Basic details', 'Location', 'Services', 'Attachments', 'Review']
const allowedTypes = [
  'image/*',
  'application/pdf',
  '.pdf',
  '.docx',
  '.doc',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
]
const maxFileSize = 5 * 1024 * 1024
const today = () => {
  const now = new Date()
  const year = now.getFullYear()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}
const maxAllowedDate = () => {
  const now = new Date()
  const year = now.getFullYear() + 5
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}
function isValidIsoDate(str: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(str)) return false
  const [y, m, d] = str.split('-').map(Number)
  if (m < 1 || m > 12 || d < 1 || d > 31) return false
  const dateObj = new Date(y, m - 1, d)
  return dateObj.getFullYear() === y && dateObj.getMonth() === m - 1 && dateObj.getDate() === d
}

interface ServiceCategoryExample {
  titleHint: string
  titlePlaceholder: string
  descriptionHint: string
  descriptionPlaceholder: string
  budgetHint: string
  instructionsHint: string
  sampleTitle: string
  sampleDescription: string
  sampleInstructions?: string
  quickPicks: Array<{
    title: string
    description: string
    budget?: string
    instructions?: string
  }>
}

const CATEGORY_EXAMPLES: Record<string, ServiceCategoryExample> = {
  'dj-and-sound': {
    titleHint: 'For example: "Bollywood & Commercial DJ with JBL sound setup".',
    titlePlaceholder: 'e.g. Bollywood & Commercial DJ with JBL sound setup',
    descriptionHint: 'Music genres, performance duration, sound console & stage lighting needed.',
    descriptionPlaceholder: 'e.g. 4-hour DJ performance for evening Sangeet. Need JBL audio console, bass subs, 2 cordless microphones, party lighting.',
    budgetHint: 'e.g. ₹20,000 – ₹50,000 (leave blank to let DJ quote)',
    instructionsHint: 'e.g. Setup by 6:00 PM; music starts at 7:30 PM. Needs 16A power socket.',
    sampleTitle: 'Bollywood & EDM DJ for 4 hours with sound & lighting rig',
    sampleDescription: 'Looking for an energetic DJ for an evening Sangeet party (150 guests). Need JBL sound setup, 2 wireless mics, DJ console, bass subwoofers, and moving-head stage lights. Playlist: 70% Bollywood/Punjabi hits, 30% English commercial.',
    sampleInstructions: 'Venue has indoor power hookup. Setup required by 5:00 PM; music starts at 7:00 PM.',
    quickPicks: [
      { title: 'Bollywood & Punjabi Sangeet DJ', description: 'High-energy DJ performance for wedding Sangeet. Includes JBL sound console, bass subs, 2 cordless microphones, and party lighting for 4 hours.', budget: '35000', instructions: 'Sound setup to be ready 1 hour prior to guest arrival.' },
      { title: 'Commercial EDM & Club DJ', description: 'DJ set for college fest / cocktail evening. English commercial pop & EDM mixes with Pioneer console setup and monitor speakers.', budget: '30000', instructions: 'Coordinate playlist with event manager 2 days prior.' },
      { title: 'Acoustic Sound & PA Setup with Sound Engineer', description: 'Professional PA audio system with 4 line-array speakers, 4 cordless microphones, and live audio technician for speeches and ceremonies.', budget: '20000', instructions: 'Sound check 90 minutes before ceremony.' },
    ],
  },
  'food-and-drink': {
    titleHint: 'For example: "Vegetarian buffet dinner with live chaat counters for 120 guests".',
    titlePlaceholder: 'e.g. Vegetarian buffet dinner with live counters for 120 guests',
    descriptionHint: 'Starters, main course, live counters, dessert preferences and cuisine style.',
    descriptionPlaceholder: 'e.g. Full dinner catering: 3 starters, 2 live chaat & pasta counters, rich main course, and 2 traditional desserts.',
    budgetHint: 'e.g. ₹800 – ₹1,500 per plate or total budget',
    instructionsHint: 'e.g. Setup 2 hours before dinner. 100% vegetarian; 10 Jain meals required.',
    sampleTitle: 'Vegetarian buffet dinner with live counters for 120 guests',
    sampleDescription: 'Full dinner catering for wedding reception. 3 starters (paneer tikka, spring rolls, dahi kabab), 2 live counters (chaat & pasta), main course (dal makhani, paneer butter masala, breads, biryani), and 2 desserts (gulab jamun, rasmalai).',
    sampleInstructions: 'Service staff and chafing dishes included. Setup required 2 hours prior to dinner at 8:00 PM.',
    quickPicks: [
      { title: 'Multi-Cuisine Dinner Buffet (100 guests)', description: '3 starters, soup, 2 live counters (chaat & pasta), 4 main courses, assorted breads, pulao, and 2 desserts with fine cutlery and service staff.', budget: '120000', instructions: 'Uniformed service staff and water dispensers included.' },
      { title: 'High Tea & Evening Snack Spread', description: 'Tea, coffee, 3 hot savouries (samosas, cutlets, dhokla), live jalebi counter, and dry snacks for 60 guests.', budget: '35000', instructions: 'High tea service between 4:30 PM and 6:30 PM.' },
      { title: 'Barbecue & Cocktail Finger Food', description: 'Live grill counter with skewers, sliders, loaded nachos, dips, and mocktails for 80 guests.', budget: '75000', instructions: 'Outdoor grill setup with fire safety.' },
    ],
  },
  'photography': {
    titleHint: 'For example: "Candid wedding photography & traditional coverage for 2 days".',
    titlePlaceholder: 'e.g. Candid wedding photography & traditional coverage for 2 days',
    descriptionHint: 'Candid or traditional style, number of photographers, album requirements, event timeline.',
    descriptionPlaceholder: 'e.g. Lead candid photographer + traditional photographer for Sangeet and Wedding. High-res edited photos, teasers, and 1 premium album.',
    budgetHint: 'e.g. ₹40,000 – ₹90,000',
    instructionsHint: 'e.g. Deliver soft copies within 2 weeks, printed album in 4 weeks.',
    sampleTitle: 'Candid wedding photography & traditional coverage for 2 days',
    sampleDescription: 'Coverage for Mehendi, Sangeet and Wedding Ceremony. Need 1 lead candid photographer and 1 traditional photographer. High-resolution edited digital copies (min 300 photos) and 1 premium printed photo album.',
    sampleInstructions: 'Deliver all raw photos within 1 week, final album within 4 weeks.',
    quickPicks: [
      { title: 'Candid & Traditional Wedding Photography', description: 'Two photographers covering Haldi, Sangeet, and Wedding. Candid moments, family portraits, and 300+ edited colour-graded photos.', budget: '65000', instructions: 'Raw preview link delivered in 5 days.' },
      { title: 'Pre-Wedding Outdoor Couple Shoot', description: 'Half-day outdoor portrait session at 2 scenic locations. 3 costume changes, 40 edited high-res digital frames with signature tones.', budget: '25000', instructions: 'Client will provide transport between shooting locations.' },
      { title: 'Birthday / Anniversary Event Photography (3 hrs)', description: 'One photographer capturing decor details, cake cutting, guest arrivals, and candid moments over 3 hours.', budget: '15000', instructions: 'Online digital gallery delivered within 72 hours.' },
    ],
  },
  'videography': {
    titleHint: 'For example: "Cinematic 4K wedding teaser & full documentary film".',
    titlePlaceholder: 'e.g. Cinematic 4K wedding teaser & full documentary film',
    descriptionHint: 'Teaser reel, documentary video, drone coverage, delivery format and length.',
    descriptionPlaceholder: 'e.g. 2 cinematographers with gimbal and drone coverage. 3-minute cinematic Instagram teaser + 45-minute edited documentary film.',
    budgetHint: 'e.g. ₹50,000 – ₹1,20,000',
    instructionsHint: 'e.g. Drone flight permissions to be coordinated at outdoor resort.',
    sampleTitle: 'Cinematic 4K wedding teaser & full documentary film',
    sampleDescription: '2 cinematographers with gimbal and drone coverage for outdoor venue. Need a 3-minute cinematic highlight reel for Instagram/family, plus a 40-minute edited ceremony film in 4K.',
    sampleInstructions: 'Drone permissions to be managed at outdoor farm venue. Deliver teaser in 10 days.',
    quickPicks: [
      { title: 'Cinematic 4K Wedding Highlight Reel', description: '3-minute cinematic highlight video set to music, covering bride/groom preparations, vows, and reception highlights in 4K.', budget: '50000', instructions: 'Include licensed background audio.' },
      { title: 'Full Event Multicam Video Recording', description: 'Dual camera setup recording the entire stage ceremony, speeches, and performances in full HD with direct audio feed from mixer.', budget: '40000', instructions: 'Direct line-in audio recording from stage mixer.' },
      { title: 'Drone Aerial Venue & Entry Shoot', description: 'Licensed drone operator for aerial shots of venue landscape, grand guest arrival, and fireworks entry.', budget: '25000', instructions: 'Safety clearance required for outdoor lawn.' },
    ],
  },
  'spaces': {
    titleHint: 'For example: "Open-air banquet lawn or terrace hall for 150 guests".',
    titlePlaceholder: 'e.g. Open-air banquet lawn or terrace hall for 150 guests',
    descriptionHint: 'Capacity, lawn/hall type, parking, changing rooms, outdoor vs indoor preferences.',
    descriptionPlaceholder: 'e.g. Outdoor lawn or banquet space with parking for 40 cars, green rooms/restrooms, and basic ambient lighting for an evening party.',
    budgetHint: 'e.g. ₹60,000 – ₹2,50,000',
    instructionsHint: 'e.g. Access required from 2:00 PM for decor; event runs 6:30 PM to 11:30 PM.',
    sampleTitle: 'Open-air banquet lawn or terrace hall for 150 guests',
    sampleDescription: 'Need an outdoor lawn or covered terrace venue in South Bangalore for an evening anniversary party. Must have guest parking for 40 cars, green rooms/restrooms, and basic ambient lighting.',
    sampleInstructions: 'Venue access needed from 2:00 PM for decor setup; event runs 6:00 PM to 11:30 PM.',
    quickPicks: [
      { title: 'Lawn with Indoor Banquet Hall (150 guests)', description: 'Spacious green lawn connected to air-conditioned hall. Includes changing rooms, round tables, chairs, and valet parking area.', budget: '120000', instructions: 'Kitchen prep space required for caterers.' },
      { title: 'Rooftop Terrace Venue for Evening Party', description: 'Open rooftop terrace with panoramic city views, weather canopy, bar counter area, and ambient string lights for 80 guests.', budget: '70000', instructions: 'Elevator access and service lift required.' },
      { title: 'Private Villa / Farmhouse for Day Event', description: 'Private farmhouse with swimming pool, lawn, and 3 bedrooms for day-long family get-together and celebrations.', budget: '55000', instructions: 'Poolside safety and check-in from 10:00 AM.' },
    ],
  },
  'music-and-performance': {
    titleHint: 'For example: "Live acoustic trio / Sufi fusion band for 2-hour set".',
    titlePlaceholder: 'e.g. Live acoustic trio / Sufi fusion band for 2-hour set',
    descriptionHint: 'Genre, band size, instrument requirements, set duration and guest vibe.',
    descriptionPlaceholder: 'e.g. 3-piece acoustic band (vocals, guitar, cajon/percussion) performing Bollywood retro acoustic covers and soulful fusion.',
    budgetHint: 'e.g. ₹30,000 – ₹80,000',
    instructionsHint: 'e.g. Band brings instruments; venue provides PA speakers and 3 vocal mics.',
    sampleTitle: 'Live acoustic trio / Sufi fusion band for 2-hour set',
    sampleDescription: '3-piece acoustic band (vocals, acoustic guitar, percussion/cajon) for an intimate cocktail evening. Mix of Bollywood retro acoustic covers, semi-classical and soulful fusion.',
    sampleInstructions: 'Band to bring own instruments. Venue has PA system and monitors.',
    quickPicks: [
      { title: 'Live Acoustic Duo (Vocals + Guitar)', description: 'Chilled-out acoustic setup playing romantic Bollywood melodies, pop classics, and soft rock for 2 hours during cocktail dinner.', budget: '25000', instructions: 'Sound check 45 minutes prior.' },
      { title: 'Sufi & Bollywood Fusion Band', description: '5-piece live band with lead singer, keyboard, drums, guitar, and flute for an energetic evening celebration.', budget: '65000', instructions: 'Stage space of at least 15x12 ft required.' },
      { title: 'Classical Instrumental (Flute, Sitar & Tabla)', description: 'Traditional Indian classical trio creating a serene cultural ambience for morning wedding or housewarming ceremony.', budget: '28000', instructions: 'Carpeted floor seating on raised platform.' },
    ],
  },
  'decor-and-styling': {
    titleHint: 'For example: "Boho floral stage backdrop & fairy light canopy for reception".',
    titlePlaceholder: 'e.g. Boho floral stage backdrop & fairy light canopy for reception',
    descriptionHint: 'Color palette, floral preferences, stage backdrop, photobooth, seating styling.',
    descriptionPlaceholder: 'e.g. Pastel floral stage backdrop (roses, hydrangeas, baby\'s breath), fairy light tunnel entry, 10 table centerpieces, and photo booth.',
    budgetHint: 'e.g. ₹40,000 – ₹1,80,000',
    instructionsHint: 'e.g. Fresh flowers preferred. Decor setup must be completed 2 hours prior.',
    sampleTitle: 'Boho floral stage backdrop & fairy light canopy for reception',
    sampleDescription: 'Pastel floral stage backdrop (roses, hydrangeas, baby\'s breath), fairy light tunnel entry, 10 dining table floral centerpieces, and decorative photo booth.',
    sampleInstructions: 'Fresh flowers preferred over artificial. Teardown immediately following the event at midnight.',
    quickPicks: [
      { title: 'Floral Stage Backdrop & Welcome Arch', description: 'Custom flower wall stage backdrop with warm LED spotlighting, printed welcome easel board, and floral walkway arch.', budget: '60000', instructions: 'Setup between 12:00 PM and 4:00 PM.' },
      { title: 'Fairy Light Canopy & Ambient Garden Lighting', description: 'Overhead warm fairy light canopy across lawn, tree uplighting, vintage lanterns, and illuminated photo booth.', budget: '45000', instructions: 'Requires reliable outdoor power distribution.' },
      { title: 'Traditional Marigold & Brass Decor (Haldi / Mehendi)', description: 'Vibrant yellow and orange marigold drapes, brass urli with floating flowers, traditional jhula (swing) decor, and props.', budget: '35000', instructions: 'Fresh marigold garlands with eco-friendly cleanup.' },
    ],
  },
  'event-hosting': {
    titleHint: 'For example: "Bilingual Emcee / Anchor for wedding reception & games".',
    titlePlaceholder: 'e.g. Bilingual Emcee / Anchor for wedding reception & games',
    descriptionHint: 'Language fluency, hosting tone (formal/humorous), games, duration and crowd size.',
    descriptionPlaceholder: 'e.g. Charismatic bilingual host (English + Hindi) to coordinate couple entry, lead interactive stage games, and engage 150 guests.',
    budgetHint: 'e.g. ₹15,000 – ₹40,000',
    instructionsHint: 'e.g. Pre-event call with family to finalize schedule, games, and VIP names.',
    sampleTitle: 'Bilingual Emcee / Anchor for wedding reception & games',
    sampleDescription: 'Charismatic, energetic bilingual host (English + Hindi) to coordinate bridal couple entry, facilitate stage games, invite family speakers, and engage 200 guests over 3 hours.',
    sampleInstructions: 'Pre-event coordination call with the family 3 days prior to finalize schedule & names.',
    quickPicks: [
      { title: 'Bilingual Wedding Reception & Sangeet Emcee', description: 'Warm and witty anchor to host the evening, conduct couple trivia & audience games, announce dance performances, and manage flow.', budget: '25000', instructions: 'Briefing session 2 days before event.' },
      { title: 'Corporate Conference & Awards Host', description: 'Poised professional host for keynote introductions, award presentations, and panel transition management.', budget: '30000', instructions: 'Teleprompter or cue cards will be provided.' },
      { title: 'Kids Birthday Party Host & Game Master', description: 'Fun entertainer leading musical chairs, treasure hunt, quiz games, and cake cutting celebration for children.', budget: '12000', instructions: 'Host brings own props and game gifts.' },
    ],
  },
  'planning': {
    titleHint: 'For example: "End-to-end wedding day coordinator & vendor manager".',
    titlePlaceholder: 'e.g. End-to-end wedding day coordinator & vendor manager',
    descriptionHint: 'Full planning vs on-site coordination, timeline creation, vendor supervision.',
    descriptionPlaceholder: 'e.g. On-site event coordinator to manage vendor arrivals (caterer, DJ, decor), keep itinerary on schedule, and assist guests.',
    budgetHint: 'e.g. ₹35,000 – ₹90,000',
    instructionsHint: 'e.g. Available on-site from 8:00 AM until wrap-up. Direct coordination with 6 vendors.',
    sampleTitle: 'End-to-end wedding day coordinator & vendor manager',
    sampleDescription: 'Full-day on-site event coordinator to manage vendor arrivals (catering, sound, decor), keep itinerary on schedule, oversee guest hospitality, and troubleshoot emergencies.',
    sampleInstructions: 'Available on-site from 8:00 AM until wrap-up. Will coordinate with 6 independent suppliers.',
    quickPicks: [
      { title: 'Day-of Event Coordinator (On-Site)', description: 'Dedicated coordinator managing timeline, coordinating vendors on arrival, cues for stage entries, and handling guest inquiries.', budget: '40000', instructions: 'Single point of contact for all service providers.' },
      { title: 'Full Wedding Planning & Vendor Sourcing', description: 'Comprehensive planning covering vendor selection, contracts, mood boards, run-sheets, and 3-day on-site event team management.', budget: '120000', instructions: 'Weekly progress reviews over video call.' },
      { title: 'Corporate Gala Itinerary & Hospitality Lead', description: 'Logistics coordination, guest check-in desk management, VIP handling, and schedule adherence for annual corporate summit.', budget: '50000', instructions: 'Coordinate with company HR committee.' },
    ],
  },
  'other': {
    titleHint: 'For example: "Professional Bridal Mehendi artist with assistants".',
    titlePlaceholder: 'e.g. Professional Bridal Mehendi artist with assistants',
    descriptionHint: 'Explain the custom service required, specifications, duration, and setup needed.',
    descriptionPlaceholder: 'e.g. Intricate bridal henna design (feet & hands to elbow), plus 2 assistant artists for 15 family members over 4 hours.',
    budgetHint: 'e.g. ₹10,000 – ₹35,000',
    instructionsHint: 'e.g. Organic chemical-free henna only. Natural daylight seating required.',
    sampleTitle: 'Professional Mehendi artist for bride & 15 family members',
    sampleDescription: 'Bridal mehendi up to elbows and calves with intricate Arabic/Rajasthani fusion patterns, plus 2 assistant artists for 15 guests.',
    sampleInstructions: 'Organic herbal henna paste only. Require setup in natural light area.',
    quickPicks: [
      { title: 'Bridal & Guest Henna / Mehendi Artists', description: 'Lead artist for intricate bridal work up to elbows/shins, plus 2 assistants applying guest mehendi for 20 family members.', budget: '20000', instructions: '100% natural herbal dark-stain henna paste.' },
      { title: 'Drone Videography & FPV Fly-Through', description: 'Custom indoor & outdoor FPV drone fly-through capture for dynamic social media content and cinematic perspectives.', budget: '30000', instructions: 'Requires propeller guards for indoor flight.' },
      { title: 'Cold Pyrotechnics & Low Fog Grand Entry', description: 'Cold pyro sparkular fountains (smoke-free) and dry ice heavy low fog machine for bride & groom stage entry.', budget: '22000', instructions: 'Indoor fire-safe cold spark technology only.' },
    ],
  },
}
const blankValues = (): EventValues => ({
  name: '', type: '', customType: '', description: '', date: '', endDate: '', startTime: '', endTime: '',
  guests: '50', pinCode: '', locality: '', city: '', state: '', venueName: '', address: '',
})
const blankRequirement = (): RequirementDraft => ({
  key: cryptoKey(),
  category: '',
  title: '',
  description: '',
  budget: '',
  instructions: '',
  custom_service_name: '',
  custom_service_description: '',
})
function cryptoKey() { return globalThis.crypto?.randomUUID?.() ?? `draft-${Date.now()}-${Math.random().toString(36).slice(2, 7)}` }
function budgetToPaise(value: string) {
  const amount = Number(value.replace(/[^0-9.]/g, ''))
  return value.trim() && Number.isFinite(amount) ? Math.round(amount * 100) : null
}

export default function EventPages() {
  const { eventId } = useParams()
  const [searchParams] = useSearchParams()
  const targetProviderId = searchParams.get('provider')
  const targetProviderName = searchParams.get('providerName')
  const targetCategory = searchParams.get('category')

  const editing = Boolean(eventId)
  const [step, setStep] = useState<Step>(0)
  const [values, setValues] = useState<EventValues>(blankValues)
  const [requirements, setRequirements] = useState<RequirementDraft[]>([])
  const [draftId, setDraftId] = useState<string | null>(eventId ?? null)
  const [status, setStatus] = useState<EventStatus>('DRAFT')
  const [existingAttachments, setExistingAttachments] = useState<ApiAttachment[]>([])
  const [removedAttachments, setRemovedAttachments] = useState<string[]>([])
  const [files, setFiles] = useState<PickedFile[]>([])
  const [fileError, setFileError] = useState('')
  const [draft, setDraft] = useState<RequirementDraft>(blankRequirement)
  const [editingRequirement, setEditingRequirement] = useState('')
  const [requirementError, setRequirementError] = useState('')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(editing)
  const [lockedReason, setLockedReason] = useState('')
  const [saving, setSaving] = useState<'draft' | 'publish' | ''>('')
  const [confirmPublish, setConfirmPublish] = useState(false)
  const navigate = useNavigate()
  const { showToast } = useToast()

  const categoriesState = useApiData(() => eventsApi.categories(), [])
  const categories: ApiCategory[] = useMemo(() => categoriesState.data ?? [], [categoriesState.data])

  useEffect(() => {
    if (!eventId && targetCategory && requirements.length === 0) {
      setRequirements([{
        key: cryptoKey(),
        category: targetCategory,
        title: targetProviderName ? `Quote request for ${targetProviderName}` : `${targetCategory.toUpperCase()} Service`,
        description: `Direct request initiated from ${targetProviderName || 'provider profile'}.`,
        budget: '',
        instructions: '',
      }])
    }
  }, [eventId, targetCategory, targetProviderName])

  useEffect(() => {
    if (!eventId) return
    let active = true
    Promise.all([eventsApi.get(eventId), marketplaceApi.listEventInvitations(eventId)])
      .then(([event, invitations]) => {
        if (!active) return
        setStatus(event.status)
        const isStandard = eventTypes.includes(event.event_type) && event.event_type !== 'Other'
        const formType = isStandard ? event.event_type : (event.event_type ? 'Other' : '')
        const customType = isStandard ? '' : (event.event_type === 'Other' ? '' : event.event_type)
        setValues({
          name: event.name,
          type: formType,
          customType: customType,
          description: event.description,
          date: event.event_date,
          endDate: event.end_date ?? '',
          startTime: event.start_time.slice(0, 5),
          endTime: event.end_time.slice(0, 5),
          guests: String(event.guest_count),
          pinCode: event.pin_code,
          locality: event.locality,
          city: event.city,
          state: event.state,
          venueName: event.venue_name,
          address: event.venue_address,
        })
        setRequirements(event.requirements.map((item) => ({
          key: item.id, category: item.category, title: item.title, description: item.description,
          budget: item.budget_paise === null ? '' : String(item.budget_paise / 100), instructions: item.instructions,
          custom_service_name: item.custom_service_name ?? '',
          custom_service_description: item.custom_service_description ?? '',
        })))
        setExistingAttachments(event.attachments)
        if (event.status === 'WITHDRAWN' || event.status === 'CLOSED') setLockedReason(`This request is ${event.status.toLowerCase()} and can no longer be edited.`)
        else if (event.status === 'SUBMITTED' && invitations.some((item) => item.status === 'PENDING')) setLockedReason('This request is locked because an invitation is awaiting a supplier reply. Withdraw it and publish a new request to change the brief.')
      })
      .catch((caught: unknown) => { if (active) setError(caught instanceof Error ? caught.message : 'Could not load this request.') })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [eventId])

  function update<K extends keyof EventValues>(field: K, value: EventValues[K]) {
    setValues((current) => ({ ...current, [field]: value }))
    if (errors[field]) setErrors((current) => ({ ...current, [field]: '' }))
  }

  function updateRequirement(field: keyof RequirementDraft, value: string) {
    setDraft((current) => ({ ...current, [field]: value }))
  }

  function saveRequirement() {
    if (draft.category === '') { setRequirementError('Choose the service category.'); return }
    if (draft.category === 'other' && (!draft.custom_service_name || draft.custom_service_name.trim().length < 2)) {
      setRequirementError('Enter the custom service name.')
      return
    }
    if (draft.title.trim().length < 3) { setRequirementError('Give this service a short title.'); return }
    if (draft.budget.trim() && budgetToPaise(draft.budget) === null) { setRequirementError('Enter the budget in rupees, for example 25000.'); return }
    const entry = {
      ...draft,
      title: draft.title.trim(),
      description: draft.description.trim(),
      instructions: draft.instructions.trim(),
      custom_service_name: draft.custom_service_name?.trim() || '',
      custom_service_description: draft.custom_service_description?.trim() || '',
    }
    setRequirements((current) => editingRequirement ? current.map((item) => item.key === editingRequirement ? entry : item) : [...current, entry])
    setDraft(blankRequirement()); setEditingRequirement(''); setRequirementError('')
  }

  function editRequirement(item: RequirementDraft) { setDraft(item); setEditingRequirement(item.key); setRequirementError('') }
  function removeRequirement(key: string) {
    setRequirements((current) => current.filter((item) => item.key !== key))
    if (editingRequirement === key) { setEditingRequirement(''); setDraft(blankRequirement()) }
  }

  function pickFiles(picked: FileList | null) {
    if (!picked) return
    const next: PickedFile[] = []
    let remaining = Math.max(0, 5 - existingAttachments.length + removedAttachments.length - files.length)
    let rejectedForLimit = false
    const allowedImageExts = ['jpg', 'jpeg', 'png', 'webp', 'gif', 'svg', 'bmp', 'tiff', 'tif', 'ico', 'avif', 'heic', 'heif']
    const allowedDocExts = ['pdf', 'docx', 'doc']
    for (const file of Array.from(picked)) {
      const ext = file.name.split('.').pop()?.toLowerCase() || ''
      const isImage = file.type.startsWith('image/') || allowedImageExts.includes(ext)
      const isDoc = allowedDocExts.includes(ext) || file.type.includes('pdf') || file.type.includes('word') || file.type.includes('officedocument')
      if (!isImage && !isDoc) {
        setFileError(`${file.name} is not a supported file. Please upload an image (JPG, PNG, WebP, GIF, SVG, etc.) or document (PDF, DOCX).`)
        continue
      }
      if (file.size > maxFileSize) { setFileError(`${file.name} is larger than 5 MB.`); continue }
      if (remaining <= 0) { rejectedForLimit = true; continue }
      next.push({ id: cryptoKey(), file })
      remaining -= 1
    }
    setFiles((current) => [...current, ...next])
    setFileError(rejectedForLimit ? 'An event can have up to 5 files. Remove a file to add another.' : next.length ? '' : fileError)
  }

  function validateThrough(lastStep: Step) {
    const next: Record<string, string> = {}
    if (lastStep >= 0) {
      if (values.name.trim().length < 3) next.name = 'Give your request a name of at least 3 characters.'
      if (!values.type) next.type = 'Choose the type of event.'
      else if (values.type === 'Other' && (!values.customType || values.customType.trim().length < 2)) {
        next.customType = 'Specify what type of event this is.'
      }
      const minDate = today()
      const maxDate = maxAllowedDate()
      if (!values.date) {
        next.date = 'Choose the event date.'
      } else if (!isValidIsoDate(values.date)) {
        next.date = 'Enter a valid date in DD-MM-YYYY format.'
      } else if (values.date < minDate) {
        next.date = 'The event date cannot be in the past. Choose today or a future date.'
      } else if (values.date > maxDate || Number(values.date.split('-')[0]) > new Date().getFullYear() + 5) {
        next.date = `The event date cannot be beyond year ${new Date().getFullYear() + 5}.`
      }

      if (values.endDate) {
        if (!isValidIsoDate(values.endDate)) {
          next.endDate = 'Enter a valid end date.'
        } else if (values.endDate < minDate) {
          next.endDate = 'The end date cannot be in the past.'
        } else if (values.endDate < values.date) {
          next.endDate = 'The end date cannot be before the start date.'
        } else if (values.endDate > maxDate || Number(values.endDate.split('-')[0]) > new Date().getFullYear() + 5) {
          next.endDate = `The end date cannot be beyond year ${new Date().getFullYear() + 5}.`
        }
      }
      if (!values.startTime) next.startTime = 'Add a start time.'
      if (!values.endTime) next.endTime = 'Add an end time.'
      const isMultiDay = Boolean(values.endDate && values.endDate > values.date)
      if (values.startTime && values.endTime && !isMultiDay && values.startTime === values.endTime) {
        next.endTime = 'The end time cannot be the same as the start time.'
      }
      if (!Number.isFinite(Number(values.guests)) || Number(values.guests) < 1) next.guests = 'Enter at least one guest.'
    }
    if (lastStep >= 1) {
      if (!/^[0-9]{6}$/.test(values.pinCode)) next.pinCode = 'Enter a valid 6-digit PIN code.'
      if (values.locality.trim().length < 2) next.locality = 'Add the locality or area.'
      if (values.city.trim().length < 2) next.city = 'Add the city.'
      if (values.state.trim().length < 2) next.state = 'Add the state.'
    }
    if (lastStep >= 2) {
      if (!requirements.length) next.requirements = 'Add at least one service you need quotes for.'
      if (requirements.some((item) => item.title.trim().length < 3)) next.requirements = 'Every service needs a short title.'
    }
    setErrors(next)
    if (Object.keys(next).length) {
      setError('Check the highlighted details before continuing.')
      if (next.name || next.type || next.customType || next.date || next.endDate || next.startTime || next.endTime || next.guests) setStep(0)
      else if (next.pinCode || next.locality || next.city || next.state) setStep(1)
      else setStep(2)
      return false
    }
    setError('')
    return true
  }

  function goNext() {
    if (step === 2 && (draft.title || draft.category) && !editingRequirement) {
      setRequirementError('Add the service you were editing, or clear it before continuing.')
      return
    }
    if (!validateThrough(step as 0 | 1 | 2)) return
    setStep((current) => Math.min(current + 1, 4) as Step)
  }

  function goTo(target: Step) {
    if (target <= step) { setStep(target); return }
    if (validateThrough((target - 1) as 0 | 1 | 2)) setStep(target)
  }

  function payload() {
    const isOvernight = Boolean(
      values.date && values.startTime && values.endTime && values.endTime <= values.startTime
    )
    const effectiveEndDate = values.endDate || (isOvernight ? addDays(values.date, 1) : values.date)
    const resolvedEventType = values.type === 'Other'
      ? (values.customType?.trim() || 'Other')
      : values.type

    return {
      name: values.name.trim(),
      event_type: resolvedEventType,
      description: values.description.trim(),
      event_date: values.date,
      end_date: effectiveEndDate,
      start_time: values.startTime,
      end_time: values.endTime,
      guest_count: Number(values.guests),
      pin_code: values.pinCode,
      locality: values.locality.trim(),
      city: values.city.trim(),
      state: values.state.trim(),
      venue_name: values.venueName.trim(),
      venue_address: values.address.trim(),
      requirements: requirements.map((item) => ({
        category: item.category,
        title: item.title.trim(),
        description: item.description.trim(),
        instructions: item.instructions.trim(),
        budget_paise: budgetToPaise(item.budget),
        custom_service_name: item.category === 'other' ? (item.custom_service_name?.trim() || item.title.trim()) : undefined,
        custom_service_description: item.category === 'other' ? (item.custom_service_description?.trim() || item.description.trim()) : undefined,
      })),
    }
  }

  async function persist(mode: 'draft' | 'publish') {
    if (mode === 'publish' && !validateThrough(2)) return
    if (mode === 'draft' && !validateThrough(1)) return
    if (mode === 'publish' && !requirements.length) { setStep(2); setErrors({ requirements: 'Add at least one service you need quotes for.' }); return }
    setSaving(mode); setError('')
    try {
      let savedId = draftId
      if (savedId) await eventsApi.update(savedId, payload())
      else { const created = await eventsApi.create(payload()); savedId = created.id; setDraftId(savedId) }
      const savedEventId = savedId
      await Promise.all(removedAttachments.map((attachmentId) => eventsApi.deleteAttachment(savedEventId, attachmentId)))
      if (files.length) await eventsApi.uploadAttachments(savedEventId, files.map((picked) => picked.file))
      if (mode === 'publish' && status === 'DRAFT') {
        await eventsApi.submit(savedEventId)
        if (targetProviderId) {
          try {
            await marketplaceApi.inviteProvider(savedEventId, { provider_id: targetProviderId })
          } catch {
            // direct invite is best-effort, does not block submission
          }
        }
      }
      showToast(mode === 'publish' ? (targetProviderName ? `Request published and sent to ${targetProviderName}.` : 'Request published.') : 'Draft saved.', 'success')
      navigate(customerEventPath(savedEventId))
    } catch (caught) {
      if (isApiError(caught)) {
        const mapped: Record<string, string> = {}
        for (const [field, detail] of Object.entries(caught.fields)) mapped[field] = detail
        setErrors(mapped)
        if (mapped.end_time) setStep(0)
        if (mapped.pin_code) setStep(1)
        if (mapped.requirements || mapped.requirement_count) setStep(2)
      }
      setError(caught instanceof Error ? caught.message : 'Your request could not be saved.')
    } finally { setSaving('') }
  }

  if (loading) return <section className="customer-page"><Spinner label="Loading your request" /></section>
  if (error && editing && !values.name) return <section className="customer-page"><ErrorState description={error} onRetry={() => navigate(routes.customer.requests)} /></section>
  if (lockedReason) return <section className="customer-page">
    <div className="customer-page__heading"><div><span className="eyebrow eyebrow--accent">REQUEST LOCKED</span><h1>This request cannot be edited</h1><p>{lockedReason}</p></div></div>
    <ButtonLink to={customerEventPath(eventId ?? '')} variant="secondary">Back to the request</ButtonLink>
  </section>

  return <section className="customer-page">
    <div className="customer-page__heading">
      <div>
        <span className="eyebrow eyebrow--accent">{editing ? 'EDIT REQUEST' : 'NEW REQUEST'}</span>
        <h1>{editing ? 'Refine your event request.' : 'Let’s shape your event plan.'}</h1>
        <p>Tell us what you are planning and which services you need. You can save a draft at any point and come back to it.</p>
      </div>
      <Link className="text-link" to={editing && draftId ? customerEventPath(draftId) : routes.customer.requests}>Cancel</Link>
    </div>

    {targetProviderName && (
      <div className="callout callout--accent" style={{ marginBottom: '1.5rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div>
          <strong>Direct Enquiry for {targetProviderName}</strong>
          <p style={{ margin: '0.25rem 0 0 0', fontSize: '0.875rem' }}>
            Publishing this event will automatically send an invitation and request a quotation directly from {targetProviderName}.
          </p>
        </div>
      </div>
    )}

    <div className="event-wizard">
      <ol className="wizard-steps" aria-label={`Step ${step + 1} of ${stepLabels.length}`}>
        {stepLabels.map((label, index) => <li key={label} className={index < step ? 'wizard-steps__done' : index === step ? 'wizard-steps__active' : ''}>
          <button type="button" className="wizard-step-button" onClick={() => goTo(index as Step)} aria-current={index === step ? 'step' : undefined}>
            <b>{index < step ? <Icon name="circleCheck" size={16} color="#fff" /> : index + 1}</b><small>{label}</small>
          </button>
        </li>)}
      </ol>

      {error && <p className="customer-error" role="alert">{error}</p>}

      <Card className="customer-form">
        {step === 0 && <BasicDetails values={values} errors={errors} onChange={update} />}
        {step === 1 && <Location values={values} errors={errors} onChange={update} />}
        {step === 2 && <Services
          requirements={requirements}
          categories={categories}
          draft={draft}
          editing={Boolean(editingRequirement)}
          error={requirementError || errors.requirements || ''}
          onDraftChange={updateRequirement}
          onSave={saveRequirement}
          onEdit={editRequirement}
          onRemove={removeRequirement}
          onCancel={() => { setDraft(blankRequirement()); setEditingRequirement(''); setRequirementError('') }}
        />}
        {step === 3 && <Attachments
          existing={existingAttachments}
          files={files}
          error={fileError || errors.attachments || ''}
          onPick={pickFiles}
          onRemoveFile={(id) => setFiles((current) => current.filter((item) => item.id !== id))}
          onRemoveExisting={(attachment) => {
            setRemovedAttachments((current) => [...current, attachment.id])
            setExistingAttachments((current) => current.filter((item) => item.id !== attachment.id))
          }}
        />}
        {step === 4 && <Review values={values} requirements={requirements} categories={categories} files={files} existing={existingAttachments} onEdit={goTo} status={status} />}

        <div className="wizard-actions">
          <div className="wizard-actions__secondary">
            {step > 0 && <Button type="button" variant="secondary" onClick={() => setStep((current) => Math.max(current - 1, 0) as Step)}>Back</Button>}
            {!editing && <Button type="button" variant="quiet" disabled={saving !== ''} onClick={() => void persist('draft')}>{saving === 'draft' ? 'Saving…' : 'Save as draft'}</Button>}
          </div>
          {step < 4
            ? <Button type="button" onClick={goNext}>Continue</Button>
            : <Button type="button" disabled={saving !== ''} onClick={() => setConfirmPublish(true)}>{saving === 'publish' ? 'Publishing…' : status === 'DRAFT' ? 'Publish request' : 'Save changes'}</Button>}
        </div>
      </Card>
      <p className="form-note">Your request stays private until you publish it. Publishing opens it to matching professionals, and you can still edit it until an invited supplier replies.</p>
    </div>

    {confirmPublish && <Modal open title={status === 'DRAFT' ? 'Publish this request?' : 'Save your changes?'} onClose={() => setConfirmPublish(false)}>
      <div className="modal-stack">
        <p>{status === 'DRAFT'
          ? `Publishing "${values.name || 'this request'}" makes it available to matching professionals and opens it for quotes. You can compare quotes and choose suppliers from the request workspace.`
          : 'Your changes will replace the current brief. Suppliers who already replied will see the updated request.'}</p>
        <ul className="confirm-summary">
          <li><span>Event</span><strong>{values.name || '—'}</strong></li>
          <li><span>Date</span><strong>{values.date ? (values.startTime && values.endTime && values.endTime <= values.startTime ? `${formatDate(values.date)} – ${formatDate(addDays(values.date, 1))} (Overnight)` : formatDate(values.date)) : '—'}</strong></li>
          <li><span>Area</span><strong>{[values.locality, values.city, values.pinCode].filter(Boolean).join(', ') || '—'}</strong></li>
          <li><span>Services</span><strong>{requirements.length}</strong></li>
          <li><span>Attachments</span><strong>{existingAttachments.length + files.length}</strong></li>
        </ul>
        {error && <p className="customer-error" role="alert">{error}</p>}
        <div className="modal-actions">
          <Button type="button" variant="secondary" onClick={() => setConfirmPublish(false)} disabled={saving !== ''}>Keep editing</Button>
          <Button type="button" disabled={saving !== ''} onClick={() => { setConfirmPublish(false); void persist('publish') }}>{status === 'DRAFT' ? 'Publish request' : 'Save changes'}</Button>
        </div>
      </div>
    </Modal>}
  </section>
}

function FormHeading({ number, title, intro }: { number: string; title: string; intro: ReactNode }) {
  return <div className="form-heading"><span className="form-heading__number">{number}</span><div><h2>{title}</h2><p>{intro}</p></div></div>
}

function BasicDetails({ values, errors, onChange }: { values: EventValues; errors: Record<string, string>; onChange: <K extends keyof EventValues>(field: K, value: EventValues[K]) => void }) {
  const isOvernight = Boolean(
    values.date && values.startTime && values.endTime && values.endTime <= values.startTime
  )
  const computedEndDate = isOvernight ? addDays(values.date, 1) : values.date
  const effectiveEndDate = values.endDate || computedEndDate
  const isMultiDay = Boolean(values.date && effectiveEndDate && effectiveEndDate > values.date)

  return <>
    <FormHeading number="01" title="The essentials" intro="What is the occasion, when is it, and how many people are you expecting?" />
    <Input label="Request name" name="name" required minLength={3} maxLength={120} value={values.name} onChange={(event) => onChange('name', event.target.value)} hint="A name only you see, for example “Aisha & Tom’s wedding”." error={errors.name} />
    <div className="event-form-grid">
      <Select
        label="Type of event"
        name="type"
        required
        value={values.type}
        onChange={(event) => {
          const selected = event.target.value
          onChange('type', selected)
          if (selected !== 'Other') {
            onChange('customType', '')
          }
        }}
        error={errors.type}
      >
        <option value="">Choose an event type</option>
        {eventTypes.map((type) => <option key={type} value={type}>{type}</option>)}
      </Select>
      <Input label="Guest count" name="guests" type="number" min={1} max={10000} required value={values.guests} onChange={(event) => onChange('guests', event.target.value)} error={errors.guests} />
      {values.type === 'Other' && (
        <div style={{ gridColumn: '1 / -1' }}>
          <Input
            label="Other type of event"
            name="customType"
            required
            minLength={2}
            maxLength={60}
            placeholder="e.g. Baby shower, Exhibition, Reunion, Gala dinner"
            value={values.customType ?? ''}
            onChange={(event) => onChange('customType', event.target.value)}
            error={errors.customType}
            hint="Please specify the type of event so specialists can tailor their quote."
          />
        </div>
      )}
      <Input
        label="Event start date"
        name="date"
        type="date"
        min={today()}
        max={maxAllowedDate()}
        required
        value={values.date}
        onChange={(event) => {
          let val = event.target.value
          if (val) {
            const parts = val.split('-')
            if (parts[0] && parts[0].length > 4) {
              parts[0] = parts[0].slice(0, 4)
              val = parts.join('-')
            }
          }
          onChange('date', val)
        }}
        error={errors.date}
      />
      <Input
        label="Event end date"
        name="endDate"
        type="date"
        min={values.date || today()}
        max={maxAllowedDate()}
        value={values.endDate || (isOvernight ? computedEndDate : values.date)}
        onChange={(event) => {
          let val = event.target.value
          if (val) {
            const parts = val.split('-')
            if (parts[0] && parts[0].length > 4) {
              parts[0] = parts[0].slice(0, 4)
              val = parts.join('-')
            }
          }
          onChange('endDate', val)
        }}
        error={errors.endDate}
        hint="For multi-day events or overnight celebrations."
      />
      {values.date && (
        <div className="event-duration-selector" style={{ gridColumn: '1 / -1', display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
          <span style={{ fontSize: '0.85rem', color: 'var(--color-muted)' }}>Quick duration:</span>
          <Button type="button" size="sm" variant={(!values.endDate || values.endDate === values.date) && !isOvernight ? 'primary' : 'quiet'} onClick={() => onChange('endDate', values.date)}>1 Day</Button>
          <Button type="button" size="sm" variant={values.endDate === addDays(values.date, 1) ? 'primary' : 'quiet'} onClick={() => onChange('endDate', addDays(values.date, 1))}>2 Days</Button>
          <Button type="button" size="sm" variant={values.endDate === addDays(values.date, 2) ? 'primary' : 'quiet'} onClick={() => onChange('endDate', addDays(values.date, 2))}>3 Days</Button>
          <Button type="button" size="sm" variant={values.endDate === addDays(values.date, 6) ? 'primary' : 'quiet'} onClick={() => onChange('endDate', addDays(values.date, 6))}>7 Days</Button>
        </div>
      )}
      <div className="event-form-grid event-form-grid--tight">
        <Input label="Start time" name="startTime" type="time" required value={values.startTime} onChange={(event) => onChange('startTime', event.target.value)} error={errors.startTime} />
        <Input label="End time" name="endTime" type="time" required value={values.endTime} onChange={(event) => onChange('endTime', event.target.value)} error={errors.endTime} />
      </div>
      {isOvernight && (!values.endDate || values.endDate === computedEndDate) && (
        <div className="event-overnight-note" role="status" style={{ gridColumn: '1 / -1' }}>
          <span><Icon name="moon" size={15} /> Overnight event — ends on <strong>{formatDate(computedEndDate)}</strong> at <strong>{formatTime(values.endTime)}</strong></span>
        </div>
      )}
      {isMultiDay && !isOvernight && (
        <div className="event-overnight-note" role="status" style={{ gridColumn: '1 / -1' }}>
          <span><Icon name="calendarDays" size={15} /> Multi-day event — from <strong>{formatDate(values.date)}</strong> to <strong>{formatDate(effectiveEndDate)}</strong></span>
        </div>
      )}
    </div>
    <Textarea label="About the event (optional)" name="description" rows={4} maxLength={2000} value={values.description} onChange={(event) => onChange('description', event.target.value)} hint="The mood, the plan, anything a supplier should understand." />
  </>
}

function Location({ values, errors, onChange }: { values: EventValues; errors: Record<string, string>; onChange: <K extends keyof EventValues>(field: K, value: EventValues[K]) => void }) {
  return <>
    <FormHeading number="02" title="Where is it happening?" intro="Professionals are matched on the PIN code and city you enter. Nearby areas are never assumed." />
    <Input label="PIN code" name="pinCode" inputMode="numeric" autoComplete="postal-code" pattern="[0-9]{6}" maxLength={6} required value={values.pinCode} onChange={(event) => onChange('pinCode', event.target.value.replace(/\D/g, ''))} error={errors.pinCode} />
    <Input label="Locality or area" name="locality" autoComplete="address-level3" required minLength={2} value={values.locality} onChange={(event) => onChange('locality', event.target.value)} error={errors.locality} />
    <div className="event-form-grid">
      <Input label="City" name="city" autoComplete="address-level2" required minLength={2} value={values.city} onChange={(event) => onChange('city', event.target.value)} error={errors.city} />
      <Input label="State" name="state" autoComplete="address-level1" required minLength={2} value={values.state} onChange={(event) => onChange('state', event.target.value)} error={errors.state} />
    </div>
    <Input label="Venue name (optional)" name="venueName" value={values.venueName} onChange={(event) => onChange('venueName', event.target.value)} hint="For example the hotel, hall or garden." />
    <Input label="Street address (optional)" name="address" autoComplete="street-address" value={values.address} onChange={(event) => onChange('address', event.target.value)} hint="Only shared with the supplier you choose." />
  </>
}

function Services({ requirements, categories, draft, editing, error, onDraftChange, onSave, onEdit, onRemove, onCancel }: {
  requirements: RequirementDraft[]
  categories: ApiCategory[]
  draft: RequirementDraft
  editing: boolean
  error: string
  onDraftChange: (field: keyof RequirementDraft, value: string) => void
  onSave: () => void
  onEdit: (item: RequirementDraft) => void
  onRemove: (key: string) => void
  onCancel: () => void
}) {
  const normCategory = draft.category ? draft.category.toLowerCase().replace(/_/g, '-') : ''
  const categoryExamples = normCategory ? (CATEGORY_EXAMPLES[normCategory] || CATEGORY_EXAMPLES['other']) : null
  const selectedCategoryName = categories.find((c) => c.code === draft.category)?.name || (draft.category === 'other' ? 'Other Custom Service' : 'Selected Category')

  return <>
    <FormHeading number="03" title="What do you need?" intro="Add one service per line — catering, photography, music — each with its own brief and budget." />
    {requirements.length > 0 && <div className="requirement-list">
      {requirements.map((item) => {
        const catBadge = item.category === 'other'
          ? (item.custom_service_name ? `Other: ${item.custom_service_name}` : 'Other')
          : (categories.find((category) => category.code === item.category)?.name ?? item.category)
        return <Card className="requirement-card" key={item.key}>
          <div>
            <Badge>{catBadge}</Badge>
            <h3>{item.title}</h3>
            {item.description && <p>{item.description}</p>}
            <small>Budget: {item.budget ? formatPaise(budgetToPaise(item.budget) ?? 0) : 'Not specified'}{item.instructions ? ` · ${item.instructions}` : ''}</small>
          </div>
          <div className="requirement-card__actions">
            <Button type="button" size="sm" variant="quiet" onClick={() => onEdit(item)}>Edit</Button>
            <Button type="button" size="sm" variant="quiet" onClick={() => onRemove(item.key)}>Remove</Button>
          </div>
        </Card>
      })}
    </div>}
    <div className="requirement-editor">
      <h3>{editing ? 'Edit this service' : 'Add a service'}</h3>
      <div className="event-form-grid">
        <Select label="Service category" name="requirementCategory" required value={draft.category} onChange={(event) => onDraftChange('category', event.target.value)}>
          <option value="">Choose a category</option>
          {categories.map((category) => <option key={category.code} value={category.code}>{category.name}</option>)}
        </Select>
        <Input
          label="Short title"
          name="requirementTitle"
          required
          minLength={3}
          maxLength={120}
          value={draft.title}
          placeholder={categoryExamples?.titlePlaceholder || 'e.g. Vegetarian dinner for 80'}
          onChange={(event) => onDraftChange('title', event.target.value)}
          hint={categoryExamples?.titleHint || 'For example “Vegetarian dinner for 80”.'}
        />
      </div>
      {draft.category === 'other' && (
        <div className="custom-service-fields">
          <Input
            label="Custom service name"
            name="customServiceName"
            required
            minLength={2}
            maxLength={100}
            value={draft.custom_service_name ?? ''}
            onChange={(event) => onDraftChange('custom_service_name', event.target.value)}
            hint="Specify the exact service, e.g. Drone Videography, Mehendi Artist, Pyrotechnics."
          />
          <Textarea
            label="Custom service details"
            name="customServiceDescription"
            rows={2}
            maxLength={500}
            value={draft.custom_service_description ?? ''}
            onChange={(event) => onDraftChange('custom_service_description', event.target.value)}
            hint="Special requirements or expectations for this custom service."
          />
        </div>
      )}
      <Textarea
        label="What do you need?"
        name="requirementDescription"
        rows={3}
        maxLength={1000}
        value={draft.description}
        placeholder={categoryExamples?.descriptionPlaceholder || 'Describe what you need suppliers to quote on...'}
        onChange={(event) => onDraftChange('description', event.target.value)}
        hint={categoryExamples?.descriptionHint || 'Style, timings, must-haves — this is what suppliers quote against.'}
      />
      <div className="event-form-grid">
        <Input
          label="Budget in ₹ (optional)"
          name="requirementBudget"
          inputMode="decimal"
          value={draft.budget}
          onChange={(event) => onDraftChange('budget', event.target.value.replace(/[^0-9.]/g, ''))}
          hint={categoryExamples?.budgetHint || 'Leave blank to let suppliers propose a price.'}
        />
        <Input
          label="Extra instructions (optional)"
          name="requirementInstructions"
          maxLength={500}
          value={draft.instructions}
          onChange={(event) => onDraftChange('instructions', event.target.value)}
          hint={categoryExamples?.instructionsHint || 'Access, setup time, dietary notes.'}
        />
      </div>

      {categoryExamples && (
        <div className="category-examples-card">
          <div className="category-examples-card__header">
            <span className="category-examples-badge">
              <Icon name="sparkles" size={14} /> Examples for {selectedCategoryName}
            </span>
            <span className="category-examples-hint">Click any suggestion to pre-fill the fields:</span>
          </div>
          <div className="category-examples-chips">
            {categoryExamples.quickPicks.map((pick, idx) => (
              <button
                type="button"
                key={idx}
                className="category-example-chip"
                onClick={() => {
                  onDraftChange('title', pick.title)
                  onDraftChange('description', pick.description)
                  if (pick.budget) onDraftChange('budget', pick.budget)
                  if (pick.instructions) onDraftChange('instructions', pick.instructions)
                }}
              >
                + {pick.title}
              </button>
            ))}
          </div>
          <div className="category-examples-details">
            <div className="category-example-item">
              <strong>Example title:</strong>
              <span>"{categoryExamples.sampleTitle}"</span>
            </div>
            <div className="category-example-item">
              <strong>Example brief:</strong>
              <span>"{categoryExamples.sampleDescription}"</span>
            </div>
            {categoryExamples.sampleInstructions && (
              <div className="category-example-item">
                <strong>Example instructions:</strong>
                <span>"{categoryExamples.sampleInstructions}"</span>
              </div>
            )}
          </div>
        </div>
      )}

      {error && <p className="customer-error" role="alert">{error}</p>}
      <div className="requirement-editor__actions">
        {editing && <Button type="button" variant="secondary" onClick={onCancel}>Cancel edit</Button>}
        <Button type="button" onClick={onSave}>{editing ? 'Save service' : 'Add service'}</Button>
      </div>
    </div>
    <p className="form-note">{requirements.length ? `${requirements.length} service${requirements.length === 1 ? '' : 's'} added.` : 'Add at least one service before publishing.'}</p>
  </>
}

function Attachments({ existing, files, error, onPick, onRemoveFile, onRemoveExisting }: {
  existing: ApiAttachment[]
  files: PickedFile[]
  error: string
  onPick: (files: FileList | null) => void
  onRemoveFile: (id: string) => void
  onRemoveExisting: (attachment: ApiAttachment) => void
}) {
  const { showToast } = useToast()

  function handleDownload(file: ApiAttachment) {
    downloadApiFile(file.download_url, file.original_name).catch((caught: unknown) => {
      showToast(caught instanceof Error ? caught.message : 'That file could not be downloaded.', 'error')
    })
  }

  function handlePreview(file: ApiAttachment) {
    window.open(file.download_url, '_blank')
  }

  function handleLocalPreview(file: File) {
    const url = URL.createObjectURL(file)
    window.open(url, '_blank')
  }

  return <>
    <FormHeading number="04" title="Reference files (optional)" intro="Share a mood board, floor plan or brief. All image formats (JPG, PNG, WebP, GIF, SVG, etc.) and PDF/DOCX accepted, up to 5 MB each." />
    <div className="attachment-upload">
      <label className="attachment-drop">
        <input
          type="file"
          multiple
          accept={allowedTypes.join(',')}
          onChange={(event) => { onPick(event.target.files); event.target.value = '' }}
        />
        <strong>Choose files</strong>
        <span>or drag them into this area</span>
      </label>
      {error && <p className="customer-error" role="alert">{error}</p>}
    </div>
    {(existing.length > 0 || files.length > 0) && <div className="attachment-list">
      {existing.map((file) => {
        const ext = file.original_name.split('.').pop()?.toUpperCase().slice(0, 4) || 'FILE'
        return <div className="attachment-preview" key={file.id}>
          <span className="attachment-preview__type">{ext}</span>
          <div>
            <strong>{file.original_name}</strong>
            <small>{file.content_type || ext} · {(file.size_bytes / 1024).toFixed(0)} KB · already attached</small>
          </div>
          <div style={{ display: 'flex', gap: '0.25rem', alignItems: 'center' }}>
            <Button type="button" size="sm" variant="quiet" onClick={() => handlePreview(file)}>Preview</Button>
            <Button type="button" size="sm" variant="quiet" onClick={() => handleDownload(file)}>Download</Button>
            <Button type="button" size="sm" variant="quiet" aria-label={`Remove ${file.original_name}`} onClick={() => onRemoveExisting(file)}>Remove</Button>
          </div>
        </div>
      })}
      {files.map((picked) => {
        const ext = picked.file.name.split('.').pop()?.toUpperCase().slice(0, 4) || 'FILE'
        return <div className="attachment-preview" key={picked.id}>
          <span className="attachment-preview__type">{ext}</span>
          <div>
            <strong>{picked.file.name}</strong>
            <small>{picked.file.type || ext} · {(picked.file.size / 1024).toFixed(0)} KB · uploads when you save</small>
          </div>
          <div style={{ display: 'flex', gap: '0.25rem', alignItems: 'center' }}>
            <Button type="button" size="sm" variant="quiet" onClick={() => handleLocalPreview(picked.file)}>Preview</Button>
            <Button type="button" size="sm" variant="quiet" aria-label={`Remove ${picked.file.name}`} onClick={() => onRemoveFile(picked.id)}>Remove</Button>
          </div>
        </div>
      })}
    </div>}
  </>
}

function Review({ values, requirements, categories, files, existing, onEdit, status }: {
  values: EventValues
  requirements: RequirementDraft[]
  categories: ApiCategory[]
  files: PickedFile[]
  existing: ApiAttachment[]
  onEdit: (step: Step) => void
  status: EventStatus
}) {
  const isOvernight = Boolean(
    values.date && values.startTime && values.endTime && values.endTime <= values.startTime
  )
  const effectiveEndDate = values.endDate || (isOvernight ? addDays(values.date, 1) : values.date)
  const isMultiDay = Boolean(values.date && effectiveEndDate && effectiveEndDate > values.date)

  let dateSummary = '—'
  if (values.date) {
    if (isOvernight && (!values.endDate || values.endDate === effectiveEndDate)) {
      dateSummary = `${formatDate(values.date)} at ${formatTime(values.startTime)} – ${formatDate(effectiveEndDate)} at ${formatTime(values.endTime)} (Overnight)`
    } else if (isMultiDay) {
      dateSummary = `${formatDate(values.date)} – ${formatDate(effectiveEndDate)} · ${formatTimeRange(values.startTime, values.endTime)}`
    } else {
      dateSummary = `${formatDate(values.date)} · ${formatTimeRange(values.startTime, values.endTime)}`
    }
  }

  return <>
    <div className="review-heading">
      <div><span className="eyebrow eyebrow--accent">STEP 05</span><h2>Review before you publish</h2><p>Check the brief a supplier will read. You can jump back to any step.</p></div>
      <Badge tone={status === 'DRAFT' ? 'warning' : 'success'}>{status === 'DRAFT' ? 'Draft' : 'Published'}</Badge>
    </div>
    <ReviewSection title="Event" onEdit={() => onEdit(0)}>
      <ReviewRow label="Request name" value={values.name} />
      <ReviewRow
        label="Type"
        value={
          values.type === 'Other'
            ? (values.customType?.trim() ? `Other (${values.customType.trim()})` : 'Other')
            : values.type
        }
      />
      <ReviewRow label="Date and time" value={dateSummary} />
      <ReviewRow label="Guests" value={`${values.guests} guests`} />
      {values.description && <ReviewRow label="About" value={values.description} />}
    </ReviewSection>
    <ReviewSection title="Location" onEdit={() => onEdit(1)}>
      <ReviewRow label="Area" value={`${values.locality}, ${values.city}, ${values.state} ${values.pinCode}`} />
      <ReviewRow label="Venue" value={[values.venueName, values.address].filter(Boolean).join(', ') || 'Not specified'} />
    </ReviewSection>
    <ReviewSection title={`Services (${requirements.length})`} onEdit={() => onEdit(2)}>
      {requirements.map((item) => {
        const catBadge = item.category === 'other'
          ? (item.custom_service_name ? `Other: ${item.custom_service_name}` : 'Other')
          : (categories.find((category) => category.code === item.category)?.name ?? item.category)
        return <div className="review-requirement" key={item.key}>
          <Badge>{catBadge}</Badge>
          <strong>{item.title}</strong>
          {item.description && <p>{item.description}</p>}
          <small>Budget: {item.budget ? formatPaise(budgetToPaise(item.budget) ?? 0) : 'Not specified'}{item.instructions ? ` · ${item.instructions}` : ''}</small>
        </div>
      })}
    </ReviewSection>
    <ReviewSection title={`Attachments (${existing.length + files.length})`} onEdit={() => onEdit(3)}>
      {existing.length + files.length
        ? <>{existing.map((file) => <ReviewRow key={file.id} label={file.original_name} value={`${(file.size_bytes / 1024).toFixed(0)} KB`} />)}{files.map((picked) => <ReviewRow key={picked.id} label={picked.file.name} value={`${(picked.file.size / 1024).toFixed(0)} KB`} />)}</>
        : <p className="form-note">No files attached.</p>}
    </ReviewSection>
    <div className="review-confirm">
      <strong>{status === 'DRAFT' ? 'Ready to publish?' : 'Ready to save these changes?'}</strong>
      <p>Publishing opens the request to matching professionals so they can send quotations. You choose suppliers only after comparing quotes, and no payment is taken here.</p>
    </div>
  </>
}

function ReviewSection({ title, onEdit, children }: { title: string; onEdit: () => void; children: ReactNode }) {
  return <div className="review-section">
    <div className="review-section__heading"><h3>{title}</h3><Button type="button" size="sm" variant="quiet" onClick={onEdit}>Edit</Button></div>
    <div className="review-section__body">{children}</div>
  </div>
}

function ReviewRow({ label, value }: { label: string; value: string }) {
  return <p className="review-row"><strong>{label}</strong><span>{value || '—'}</span></p>
}
