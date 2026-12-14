import Constants from 'expo-constants'

const extra = Constants.expoConfig?.extra || Constants.manifest?.extra || {}

export const API_URL = extra.apiUrl || process.env.EXPO_PUBLIC_API_URL || 'https://signal-moi-backend.onrender.com/api'
export const SOCKET_URL = extra.socketUrl || process.env.EXPO_PUBLIC_SOCKET_URL || 'https://signal-moi-backend.onrender.com'
export const API_ORIGIN = API_URL.replace(/\/api\/?$/, '')
export const GOOGLE_WEB_CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID || ''
export const GOOGLE_ANDROID_CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID || ''
export const GOOGLE_IOS_CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID || ''
export const ORANGE_MONEY_URL = process.env.EXPO_PUBLIC_ORANGE_MONEY_URL || ''
export const WAVE_MERCHANT_URL = process.env.EXPO_PUBLIC_WAVE_MERCHANT_URL || 'https://pay.wave.com/m/M_sn_WALm6CkqL2VK/c/sn/'

export function resolveMediaUrl(url) {
  if (!url) return null
  const value = String(url)
  if (value.startsWith('data:') || value.startsWith('http')) return value
  if (value.startsWith('/')) return `${API_ORIGIN}${value}`
  return `${API_ORIGIN}/${value}`
}

// Palette Signal-Moi : mauve fonce, fonds clairs et contrastes lisibles.
export const COLORS = {
  primary: '#5B2A63',
  primaryDark: '#35163D',
  primaryLight: '#F1E6F3',
  accent: '#D6A84F',
  accentSoft: '#FBF4E5',
  danger: '#C62828',
  dangerSoft: '#FDECEC',
  ink: '#241B29',
  muted: '#716778',
  surface: '#FFFFFF',
  soft: '#FAF7FB',
  border: '#E7DCE9',
  police: '#344E8C',
  policeSoft: '#EEF2FA'
}
