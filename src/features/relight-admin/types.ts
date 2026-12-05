import type { RelightSiteConfig } from '@/features/relight-app/RelightAccountView'

export interface RelightAdminUser {
  id: string
  username: string
  email: string
  name: string
  isActive: boolean
  dailyLimit: number
  quotaLimit?: number
  usageToday: number
  usageTotal: number
  historyCount?: number
  activeSessions?: number
  remaining: number
  note: string
  lastLoginAt: string
  createdAt: string
}

export interface RelightSampleItem {
  id: string
  label: string
  description: string
  hasCustomBefore: boolean
  hasCustomAfter: boolean
  beforeUrl: string
  afterUrl: string
  updatedAt: string
}

export interface RelightOverviewConfig {
  defaultDailyLimit: number
  imageModel: string
  globalImageModel: string
  availableImageModels: string[]
  hasApiKey: boolean
  baseUrl: string
  relightUrl: string
  siteConfig?: RelightSiteConfig
}

export interface RelightOverviewStats {
  totalUsageAllTime: number
  totalActiveHistory: number
  retentionDays: number
}

export interface RelightOverviewPayload {
  users?: RelightAdminUser[]
  samples?: RelightSampleItem[]
  config?: RelightOverviewConfig
  stats?: RelightOverviewStats
}

export type RelightAdminTabId = 'users' | 'site' | 'samples'
export type RelightUserFilter = 'all' | 'active' | 'depleted' | 'inactive'

export const DEFAULT_SITE_DRAFT: RelightSiteConfig = {
  studioTitle: 'Relight Studio',
  studioSubtitle: 'by siBluudz',
  loginHeadline: 'Pencahayaan studio presisi untuk potret dan produk',
  announcement: '',
  supportUrl: '',
  supportLabel: 'Hubungi Admin',
  defaultResolution: 'auto',
  allow4k: true,
  allowSelfPasswordChange: true,
  maintenanceMode: false,
}
