import type { GameState, PlatformId, PrivateDomain } from '../types'
import { clamp, stream } from '../core/RandomEngine'
import { eventImpact, privateDemand, marketingCost } from './MarketingSystem'
import { skill } from './PersonnelSystem'

export const baseDemand = { mt: 550, sg: 500, jd: 200 }
export const commissions = { mt: 0.15, sg: 0.1, jd: 0.1 }
export const isPlatform = (c: string): c is PlatformId => Object.hasOwn(baseDemand, c)
export function setPrices(s: GameState) {
  const prices: Record<string, number> = { b2b: 0, offline: 0 }
  for (const id of Object.keys(baseDemand)) {
    const x = stream(s, 'coupon/' + id)()
    prices[id] = s.dianpingRank === 1 ? 0 : x < 0.2 ? 0 : x < 0.5 ? -1 : x < 0.8 ? -2 : -3
  }
  prices.private_domain = 1 + Math.floor(stream(s, 'private-price')() * 3)
  s.weeklyPriceAdjustments = prices
}
export function rawDemand(s: GameState, channel: string, d?: PrivateDomain) {
  const { party, boost } = eventImpact(s)
  const rank = s.dianpingRank
  const site = s.difficulty === 'hard' ? 0.9 : s.difficulty === 'easy' ? 1.12 : 1
  const branches = s.branchWeeks.reduce((a, w) => a + 0.55 * clamp((s.absoluteWeek - w + 4) / 12, 0, 1), 0)
  const brand = (s.isFranchisePeriod ? 1 : 0.91) + s.brandAwareness * 0.003
  const quality = 0.76 + 0.3 * s.quality
  const campaign = s.platforms.reduce((v, p) => v + (marketingCost(p) ? p.marketingBoost || 0 : 0), 0)
  const season = 1 + 0.035 * Math.sin(((s.gameTime.month - 1) * Math.PI) / 6)
  const price = d ? 1 - (s.mainPrice - 13) * 0.085 : 1
  const reach = s.acquiredBrand && channel !== 'private_domain' ? (10 * s.brandShare) / 100 : 1
  const common = reach * brand * site * quality * season * price * (1 + boost + campaign * 0.07)
  const main = s.enabledSkus.includes('main_chicken_rack')
  if (!main) return 0
  if (isPlatform(channel)) {
    const p = s.platforms.find((p) => p.id === channel)!
    if (!p.isJoined || p.isSuspended) return 0
    const ramp = s.absoluteWeek - (p.weekJoined ?? 0) < 8 ? 0.75 : 1
    const promo = 1 + (p.marketingActive ? p.marketingBoost || 0 : 0)
    const coupon = 1 - (s.weeklyPriceAdjustments[channel] ?? 0) * 0.032
    const rankBonus = rank && rank > 1 && (s.dianpingScore ?? 0) >= 9.1 ? 1.05 : 1
    return Math.round(
      baseDemand[channel] *
        (1 + branches) *
        common *
        ramp *
        (0.5 + p.rating / 10) *
        promo *
        coupon *
        rankBonus,
    )
  }
  if (channel === 'offline') {
    const ad = s.shop.furniture.some((f) => f.type === 'ad_screen' && f.count) ? 1.1 : 1
    const rankBonus = rank && rank > 1 ? (rank <= 4 && (s.dianpingScore ?? 0) >= 9.5 ? 1.15 : 1.1) : 1
    const turns = 38 + skill(s, 'speechcraft') * 0.75
    return Math.round(s.shop.maxCustomers * turns * common * ad * rankBonus * (1 + party))
  }
  if (!d || !d.isActive) return 0
  return Math.round(clamp(privateDemand(s, d) * common, d.followerCount * 0.1, d.followerCount * 0.25))
}
export const variance = (channel: string) => (channel === 'b2b' ? 0 : isPlatform(channel) ? 0.18 : 0.12)
export function realized(s: GameState, channel: string, expected: number) {
  return Math.round(expected * (1 + variance(channel) * (stream(s, 'demand/' + channel)() * 2 - 1)))
}
