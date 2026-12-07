import type { AppearanceMode, CorporateExperienceKey, MarketCode, MotionTokens, ThemeTokens, VibeConfiguration } from './types'
import { contrastRatio } from './contrast'

const motion = (transition = '220ms cubic-bezier(0.2, 0, 0, 1)', reveal = '480ms cubic-bezier(0.16, 1, 0.3, 1)', ambient = '2600ms ease-in-out') : MotionTokens => ({ transition, reveal, ambient })

function tokens(light: ThemeTokens, dark: ThemeTokens): Record<AppearanceMode, ThemeTokens> {
  return { light, dark }
}

const corporateLight: ThemeTokens = {
  accent: '#4776B4', accentStrong: '#315C92', secondaryAccent: '#C3A46D', surface: '#FFFFFF', surfaceSubtle: '#F1F5F9', foreground: '#14243A', heroBackground: '#F1F5F9', heroForeground: '#14243A', decorativeSurface: '#E5EDF7', decorativeGradient: 'linear-gradient(135deg, #F1F5F9, #FFFFFF)', focus: '#315C92', textOnAccent: '#FFFFFF',
}
const corporateDark: ThemeTokens = {
  accent: '#8DB7EA', accentStrong: '#B9D7F7', secondaryAccent: '#E1C27B', surface: '#1C2B42', surfaceSubtle: '#243753', foreground: '#F5F8FC', heroBackground: '#14243A', heroForeground: '#F5F8FC', decorativeSurface: '#263D5B', decorativeGradient: 'linear-gradient(135deg, #14243A, #243753)', focus: '#B9D7F7', textOnAccent: '#14243A',
}

const parent = (key: MarketCode, label: string, description: string, theme: Record<AppearanceMode, ThemeTokens>, treatment: VibeConfiguration['decorative']['treatment'], intensity: VibeConfiguration['decorative']['intensity'] = 'balanced'): VibeConfiguration => ({
  key, label, market: key, description, tokens: theme, decorative: { treatment, intensity }, motion: motion(),
})

export const parentVibes: Record<MarketCode, VibeConfiguration> = {
  CORPORATE: parent('CORPORATE', 'Corporate', 'Structured, premium and procurement-ready.', tokens(corporateLight, corporateDark), 'geometry', 'quiet'),
  SHAADI: parent('SHAADI', 'Shaadi', 'Romantic, elegant and festive.', tokensFor('#800E32', '#E879A9', '#D4AF37', '#FFF3DF', '#3D0718', '#3D0718', '#FFF3DF'), 'lights'),
  CELEBRATION: parent('CELEBRATION', 'Celebration', 'Warm, cheerful and playful.', tokensFor('#B83C5A', '#FF8FAB', '#C28A00', '#FFF8F0', '#3D1823', '#3D1823', '#FFF8F0'), 'confetti'),
  FESTIVAL: parent('FESTIVAL', 'Festival', 'Energetic, immersive and expressive.', tokensFor('#7C3AED', '#A78BFA', '#FF8A35', '#141023', '#F8FAFC', '#0B0714', '#F8FAFC'), 'trail', 'expressive'),
  CULTURAL: parent('CULTURAL', 'Cultural', 'Traditional, warm and expressive.', tokensFor('#A32638', '#E8871E', '#B77A00', '#FFF1D6', '#3B0D16', '#3B0D16', '#FFF7EC'), 'pattern'),
  CAMPUS: parent('CAMPUS', 'Campus', 'Youthful, creative and modern.', tokensFor('#4F46E5', '#818CF8', '#0F766E', '#F8FAFC', '#131536', '#131536', '#FFFFFF'), 'geometry'),
}

function tokensFor(accent: string, accentStrong: string, secondaryAccent: string, surface: string, foreground: string, darkSurface: string, darkForeground: string): Record<AppearanceMode, ThemeTokens> {
  const lightStrong = contrastRatio(accentStrong, surface) >= 3 ? accentStrong : foreground
  const darkStrong = contrastRatio(accentStrong, darkSurface) >= 3 ? accentStrong : darkForeground
  const lightTextOnAccent = contrastRatio(foreground, accent) >= contrastRatio('#FFFFFF', accent) ? foreground : '#FFFFFF'
  const darkTextOnAccent = contrastRatio(darkForeground, accentStrong) >= contrastRatio('#14243A', accentStrong) ? darkForeground : '#14243A'
  return tokens(
    { accent, accentStrong: lightStrong, secondaryAccent, surface, surfaceSubtle: '#FFF8FA', foreground, heroBackground: surface, heroForeground: foreground, decorativeSurface: '#FFFFFF', decorativeGradient: `linear-gradient(135deg, ${surface}, #FFFFFF)`, focus: lightStrong, textOnAccent: lightTextOnAccent },
    { accent: accentStrong, accentStrong: darkStrong, secondaryAccent, surface: darkSurface, surfaceSubtle: '#2A202B', foreground: darkForeground, heroBackground: darkSurface, heroForeground: darkForeground, decorativeSurface: '#342A35', decorativeGradient: `linear-gradient(135deg, ${darkSurface}, #342A35)`, focus: darkStrong, textOnAccent: darkTextOnAccent },
  )
}

const experience = (key: CorporateExperienceKey, label: string, description: string, theme: Record<AppearanceMode, ThemeTokens>, treatment: VibeConfiguration['decorative']['treatment'], intensity: VibeConfiguration['decorative']['intensity'] = 'balanced'): VibeConfiguration => ({
  key, label, market: 'CORPORATE', description, tokens: theme, decorative: { treatment, intensity }, motion: motion(),
})

export const corporateExperiences: Record<CorporateExperienceKey, VibeConfiguration> = {
  EXECUTIVE: experience('EXECUTIVE', 'Executive', 'Structured geometry and restrained premium detail.', tokens(corporateLight, corporateDark), 'geometry', 'quiet'),
  BRAND_ACTIVATION: experience('BRAND_ACTIVATION', 'Brand Activation', 'Expressive energy for launches and campaign moments.', tokensFor('#7C3AED', '#5B21B6', '#FF6F91', '#FFF8FA', '#241923', '#241923', '#FFF8FA'), 'trail', 'expressive'),
  GALA: experience('GALA', 'Gala', 'Champagne accents and an elegant evening atmosphere.', tokensFor('#78445C', '#5E3047', '#B98A45', '#FFF4E0', '#19151F', '#19151F', '#FFF4E0'), 'lights'),
  EXPO: experience('EXPO', 'Expo', 'Architectural grids and clear exhibition structure.', tokensFor('#0E7490', '#164E63', '#164E63', '#E0F2FE', '#164E63', '#164E63', '#E0F2FE'), 'grid'),
  CONNECT: experience('CONNECT', 'Connect', 'Warm, human-centred surfaces for team engagement.', tokensFor('#18776D', '#0F5D56', '#C47A2C', '#FFF8F0', '#20312D', '#20312D', '#FFF8F0'), 'organic'),
  INNOVATION: experience('INNOVATION', 'Innovation', 'Digital grids and quiet neon accents for technology events.', tokensFor('#4F46E5', '#4338CA', '#0891B2', '#F8FAFC', '#111827', '#111827', '#F8FAFC'), 'grid'),
}

export const allVibes = { parentVibes, corporateExperiences }
