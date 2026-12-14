import type { EventType, GameState, Platform, PrivateDomain } from '../types'
import { EVENT_SCHEDULES, MARKETING_SETUP, MARKETING_TIERS } from '../core/constants'
import { clamp, money, stream } from '../core/RandomEngine'
import { post } from './FinanceSystem'
import { skill } from './PersonnelSystem'

export function inSeason(s: GameState, type: EventType) {
  const e = EVENT_SCHEDULES.find((a) => a.type === type)!
  const { year, month, week } = s.gameTime
  const offset = type === 'euro_cup' ? 3 : 1
  return (
    (!e.periodMonths || e.periodMonths.includes(month)) &&
    (!e.periodYears || (year - offset) % e.periodYears === 0) &&
    (!e.specificWeek || week === e.specificWeek)
  )
}
export const canWatch = (s: GameState) =>
  s.shop.furniture.some((f) => (f.type === 'tv' || f.type === 'projector') && f.count > 0)
export function syncEvents(s: GameState) {
  for (const e of s.marketingEvents) if (e.isActive && !inSeason(s, e.type)) e.isActive = false
  if (!canWatch(s) || !s.marketingEvents.some((e) => e.isActive && e.type === s.watchPartyEvent)) {
    s.watchPartyActive = false
    s.watchPartyEvent = null
  }
}
export function eventImpact(s: GameState) {
  let merch = 0,
    boost = 0,
    party = 0
  for (const e of s.marketingEvents) {
    if (!e.isActive || !inSeason(s, e.type)) continue
    const schedule = EVENT_SCHEDULES.find((a) => a.type === e.type)!
    const peak = schedule.effect !== 'stable'
    merch = Math.max(merch, peak ? 5 : 2)
    boost = Math.max(boost, 0.025 * schedule.frequencyPerWeek + (peak ? 0.045 : 0))
    if (s.watchPartyActive && e.type === s.watchPartyEvent && canWatch(s)) party = peak ? 0.8 : 0.35
  }
  return { merch, boost, party }
}
export function setMarketing(s: GameState, p: Platform, tier?: Platform['marketingTier']) {
  if (!p.isJoined || (tier && !(tier in MARKETING_TIERS))) return
  if (tier && !p.marketingActive) {
    if (s.cash < MARKETING_SETUP || p.isSuspended) return
    post(s, 'expense', '营销启动费', MARKETING_SETUP)
  }
  p.marketingActive = !!tier
  if (tier) p.marketingTier = tier
  else delete p.marketingTier
  p.marketingBoost = tier ? MARKETING_TIERS[tier] : 0
  p.extraMarketingCost = 0
}
export function marketingCost(p: Platform) {
  return p.isJoined && !p.isSuspended && p.marketingActive
    ? (p.marketingTier || 300) + p.extraMarketingCost
    : 0
}
export const followersLimit = (s: GameState) => 850 + (s.storeCount - 1) * 400
const speech = (s: GameState, d: PrivateDomain) =>
  d.isDelegated ? (s.employees.find((e) => e.id === d.delegatedEmployeeId)?.skills.speechcraft ?? 5) : 5
export function privateDemand(s: GameState, d: PrivateDomain) {
  if (!d.isActive) return 0
  const active = d.followerCount * (0.64 + 0.19 * s.quality)
  const frequency = 0.155 + 0.04 * (d.repeatRate ?? 0.5)
  const promotion =
    d.strategy === 'discount' ? 1.2 : d.strategy === 'new_product' && s.activeRecipeId ? 1.07 : 1
  const delegated = 1 + 0.036 * (speech(s, d) - 5)
  return active * frequency * promotion * delegated
}

export function updateAudience(s: GameState, fulfilled: number, requested: number) {
  const ratio = requested ? fulfilled / requested : 0
  const ads = s.platforms.reduce((a, p) => a + marketingCost(p), 0)
  const newVisitors = s.lastWeekSales
    .filter((r) => ['offline', 'jd', 'sg', 'mt'].includes(r.channel))
    .reduce((v, r) => v + r.orders, 0)
  const feedback = s.privateDomains.some(
    (d) => d.isActive && d.strategy === 'feedback' && s.lastPrivateSales[d.channel],
  )
  const rng = stream(s, 'followers')
  const limit = followersLimit(s)
  for (const d of s.privateDomains) {
    const buyers = s.lastPrivateSales[d.channel] || 0
    const loyalty = d.strategy === 'membership'
    d.repeatRate = clamp(0.82 * (d.repeatRate ?? 0.5) + 0.18 * (buyers ? s.quality + (loyalty ? 0.1 : 0) : 0))
    const churn = d.isActive ? 0.011 + (1 - s.quality * ratio) * 0.035 - (loyalty ? 0.004 : 0) : 0.035
    d.lost = Math.min(d.followerCount, Math.floor(d.followerCount * churn + rng()))
    const leads =
      (newVisitors * 0.005 + buyers * 0.035 + Math.sqrt(ads) * 0.12) *
      (0.7 + speech(s, d) * 0.06) *
      (loyalty ? 1.1 : 1) *
      (0.9 + 0.02 * skill(s, 'speechcraft'))
    d.acquired =
      d.isActive && fulfilled ? Math.floor(leads * Math.max(0, 1 - d.followerCount / limit) + rng()) : 0
    d.acquired = Math.min(d.acquired, Math.max(0, limit - d.followerCount + d.lost))
    d.followerCount += d.acquired - d.lost
    post(s, 'expense', '私域获客', d.acquired * 1.5)
  }
  const growth =
    Math.min(1.7, fulfilled / 1100) * (0.35 + s.quality) +
    (feedback ? 0.3 : 0) +
    (fulfilled ? Math.sqrt(ads) / 65 : 0) -
    (1 - ratio) * 4 -
    (s.quality < 0.62 ? 1.8 : 0)
  s.brandAwareness = money(clamp(s.brandAwareness + (growth > 0 ? growth * 0.31 : growth), 0, 100))
}
