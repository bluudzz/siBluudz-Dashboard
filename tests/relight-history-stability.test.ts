import assert from 'node:assert/strict'
import test from 'node:test'
import {
  areHeroSamplesEqual,
  areRelightUsersEqual,
  areSiteConfigsEqual,
  isReusablePresignedOrMediaUrl,
  stabilizeHistoryItems,
  stripUrlSignatureForIdentity,
  type ComparableRelightUser,
  type ComparableSiteConfig,
} from '../src/features/relight-app/relight-session-stability.ts'

test('areRelightUsersEqual returns true when poll payload has identical values in a new object', () => {
  const prev: ComparableRelightUser = {
    id: 'u-1',
    username: 'bluudz',
    email: 'test@example.com',
    name: 'Bluudz',
    isActive: true,
    dailyLimit: 25,
    quotaLimit: 25,
    usageToday: 3,
    usageTotal: 10,
    remaining: 15,
    isUnlimited: false,
    canChangePassword: true,
    note: '',
  }
  const next: ComparableRelightUser = { ...prev }
  assert.equal(areRelightUsersEqual(prev, next), true)
  assert.equal(areRelightUsersEqual(prev, { ...prev, remaining: 14 }), false)
  assert.equal(areRelightUsersEqual(prev, null), false)
})

test('areSiteConfigsEqual and areHeroSamplesEqual prevent reference churn on identical payloads', () => {
  const cfg: ComparableSiteConfig = {
    studioTitle: 'Relight Studio',
    studioSubtitle: 'by siBluudz',
    loginHeadline: 'Headline',
    announcement: '',
    supportUrl: '',
    supportLabel: 'Hubungi Admin',
    defaultResolution: 'auto',
    allow4k: true,
    allowSelfPasswordChange: true,
    maintenanceMode: false,
  }
  assert.equal(areSiteConfigsEqual(cfg, { ...cfg }), true)
  assert.equal(areSiteConfigsEqual(cfg, { ...cfg, allow4k: false }), false)

  const hero = { label: 'Strobist', beforeUrl: '/a.jpg', afterUrl: '/b.jpg' }
  assert.equal(areHeroSamplesEqual(hero, { ...hero }), true)
  assert.equal(areHeroSamplesEqual(hero, { ...hero, afterUrl: '/c.jpg' }), false)
  assert.equal(areHeroSamplesEqual(null, null), true)
})

test('isReusablePresignedOrMediaUrl reuses valid B2 presigned URL across 15-minute bucket rollovers', () => {
  const nowMs = Date.parse('2026-12-05T11:16:00Z')
  const prevUrl =
    'https://s3.us-east-005.backblazeb2.com/sibluudz-relight/relight-history/u1/item1-after.png' +
    '?X-Amz-Algorithm=AWS4-HMAC-SHA256&X-Amz-Date=20261205T110000Z&X-Amz-Expires=7200&X-Amz-Signature=aaa111'
  const nextUrl =
    'https://s3.us-east-005.backblazeb2.com/sibluudz-relight/relight-history/u1/item1-after.png' +
    '?X-Amz-Algorithm=AWS4-HMAC-SHA256&X-Amz-Date=20261205T111500Z&X-Amz-Expires=7200&X-Amz-Signature=bbb222'

  // Issued at 11:00Z with 7200s TTL => expires at 13:00Z (104 minutes remaining at 11:16Z)
  assert.equal(isReusablePresignedOrMediaUrl(prevUrl, nextUrl, nowMs), true)

  // Near expiry (at 12:52Z, only 8 minutes left < 15 min safety window) => must rotate to nextUrl
  const nearExpiryNowMs = Date.parse('2026-12-05T12:52:00Z')
  assert.equal(isReusablePresignedOrMediaUrl(prevUrl, nextUrl, nearExpiryNowMs), false)

  // Different object path => must NOT reuse
  const otherObjUrl =
    'https://s3.us-east-005.backblazeb2.com/sibluudz-relight/relight-history/u1/item2-after.png' +
    '?X-Amz-Algorithm=AWS4-HMAC-SHA256&X-Amz-Date=20261205T111500Z&X-Amz-Expires=7200&X-Amz-Signature=ccc333'
  assert.equal(isReusablePresignedOrMediaUrl(prevUrl, otherObjUrl, nowMs), false)
})

test('stabilizeHistoryItems preserves exact array and item references when only presigned signatures rotated', () => {
  const nowMs = Date.parse('2026-12-05T11:16:00Z')
  const prev = [
    {
      id: 'item-1',
      beforeUrl:
        'https://s3.us-east-005.backblazeb2.com/sibluudz-relight/relight-history/u1/item-1-before.jpg?X-Amz-Date=20261205T110000Z&X-Amz-Expires=7200&X-Amz-Signature=old1',
      afterUrl:
        'https://s3.us-east-005.backblazeb2.com/sibluudz-relight/relight-history/u1/item-1-after.png?X-Amz-Date=20261205T110000Z&X-Amz-Expires=7200&X-Amz-Signature=old2',
      daysRemaining: 14,
    },
  ]
  const next = [
    {
      id: 'item-1',
      beforeUrl:
        'https://s3.us-east-005.backblazeb2.com/sibluudz-relight/relight-history/u1/item-1-before.jpg?X-Amz-Date=20261205T111500Z&X-Amz-Expires=7200&X-Amz-Signature=new1',
      afterUrl:
        'https://s3.us-east-005.backblazeb2.com/sibluudz-relight/relight-history/u1/item-1-after.png?X-Amz-Date=20261205T111500Z&X-Amz-Expires=7200&X-Amz-Signature=new2',
      daysRemaining: 14,
    },
  ]

  const merged = stabilizeHistoryItems(prev, next, nowMs)
  assert.strictEqual(merged, prev)
  assert.strictEqual(merged[0], prev[0])
})

test('stabilizeHistoryItems always places newest createdAt at index 0', () => {
  const older = {
    id: 'older',
    beforeUrl: '/a-before.jpg',
    afterUrl: '/a-after.png',
    daysRemaining: 13,
    createdAt: '2026-12-05T10:00:00.000Z',
  }
  const newest = {
    id: 'newest',
    beforeUrl: '/b-before.jpg',
    afterUrl: '/b-after.png',
    daysRemaining: 14,
    createdAt: '2026-12-05T12:30:00.000Z',
  }
  const middle = {
    id: 'middle',
    beforeUrl: '/c-before.jpg',
    afterUrl: '/c-after.png',
    daysRemaining: 14,
    createdAt: '2026-12-05T11:15:00.000Z',
  }

  const ordered = stabilizeHistoryItems([], [older, middle, newest])
  assert.deepEqual(
    ordered.map((item) => item.id),
    ['newest', 'middle', 'older']
  )
})

test('stripUrlSignatureForIdentity strips AWS SigV4 params while keeping non-signature params', () => {
  const signedA =
    'https://s3.us-east-005.backblazeb2.com/sibluudz-relight/relight-history/u1/a.png?X-Amz-Algorithm=AWS4-HMAC-SHA256&X-Amz-Date=20261205T110000Z&X-Amz-Signature=111'
  const signedB =
    'https://s3.us-east-005.backblazeb2.com/sibluudz-relight/relight-history/u1/a.png?X-Amz-Algorithm=AWS4-HMAC-SHA256&X-Amz-Date=20261205T130000Z&X-Amz-Signature=222'
  assert.equal(stripUrlSignatureForIdentity(signedA), stripUrlSignatureForIdentity(signedB))

  const localV1 = '/api/relight/samples/strobist/after?v=1'
  const localV2 = '/api/relight/samples/strobist/after?v=2'
  assert.notEqual(stripUrlSignatureForIdentity(localV1), stripUrlSignatureForIdentity(localV2))
})
