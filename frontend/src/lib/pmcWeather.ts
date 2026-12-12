/**
 * PMC DPR: the day's Min / Max temperature at the site, from its location (Open-Meteo, free, no key). The project's site location
 * is used; a project without one uses the phone's / computer's GPS. Min / Max temperature are taken only from here.
 */
import { locate } from './hr'

export interface SiteWeather { min: string; max: string; from: 'site' | 'gps' }

const daysAgo = (iso: string) => Math.round((Date.now() - new Date(`${iso}T12:00:00+05:30`).getTime()) / 86400000)
const round = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? String(Math.round(v)) : '')

export async function siteWeather(date: string, site: { lat: number | null; lng: number | null }): Promise<SiteWeather> {
  let lat = site.lat
  let lng = site.lng
  let from: SiteWeather['from'] = 'site'
  if (lat === null || lng === null) {
    const here = await locate()
    lat = here.lat
    lng = here.lng
    from = 'gps'
  }
  // The forecast service has the last 3 months; older days come from the archive
  const host = daysAgo(date) > 80 ? 'https://archive-api.open-meteo.com/v1/archive' : 'https://api.open-meteo.com/v1/forecast'
  const q = new URLSearchParams({
    latitude: lat.toFixed(4), longitude: lng.toFixed(4), daily: 'temperature_2m_min,temperature_2m_max',
    timezone: 'Asia/Kolkata', start_date: date, end_date: date,
  })
  const res = await fetch(`${host}?${q}`)
  if (!res.ok) throw new Error('Could not get the temperature for this day.')
  const j = await res.json() as { daily?: { temperature_2m_min?: number[]; temperature_2m_max?: number[] } }
  const min = j.daily?.temperature_2m_min?.[0]
  const max = j.daily?.temperature_2m_max?.[0]
  if (typeof min !== 'number' && typeof max !== 'number') throw new Error('No temperature found for this day yet.')
  return { min: round(min), max: round(max), from }
}
