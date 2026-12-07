import { apiRequest } from '../../../shared/api/client'
import type { SiteMode, SiteSettings } from '../types'

export function getSiteSettings(): Promise<SiteSettings> {
  return apiRequest<SiteSettings>('/api/configuracao')
}

export function updateSiteMode(modo: SiteMode): Promise<SiteSettings> {
  return apiRequest<SiteSettings>('/api/configuracao/modo', {
    method: 'PUT',
    authenticated: true,
    body: { modo },
  })
}
