import type { GameState } from '../types'
import { channels, rivals, segments, campaigns, type Offer, type Channel } from '../config/edition'
import { stream, money, clamp } from '../core/RandomEngine'
import { eventImpact } from './MarketingSystem'
import { rawDemand, realized } from './DemandSystem'
const base = { offline: 255, mt: 550, sg: 500, jd: 200 }
const mixes = {
  offline: [0.19, 0.16, 0.35, 0.15, 0.15],
  mt: [0.28, 0.32, 0.22, 0.12, 0.06],
  sg: [0.23, 0.35, 0.27, 0.1, 0.05],
  jd: [0.18, 0.37, 0.29, 0.1, 0.06],
}
// Largest remainder allocation. Totals stay exact, even with small samples.
export function splitBy(n: number, weights: number[]) {
  const total = weights.reduce((a, b) => a + b, 0)
  if (!total || !n) return weights.map(() => 0)
  const raw = weights.map((v) => (v * n) / total),
    out = raw.map(Math.floor)
  const order = raw.map((v, i) => ({ i, f: v - out[i] })).sort((a, b) => b.f - a.f)
  for (let j = 0, left = n - out.reduce((a, b) => a + b, 0); j < left; j++) out[order[j].i]++
  return out
}
export const isOpen = (s: GameState, c: Channel) =>
  s.enabledSkus.includes('main_chicken_rack') &&
  (c === 'offline' || s.platforms.some((p) => p.id === c && p.isJoined && !p.isSuspended))
function uplift(s: GameState, o: Offer, i: number) {
  const l = s.ops.profiles[i].loyalty
  switch (o.campaign) {
    case 'meal':
      return s.enabledSkus.some((id) => id.startsWith('side_') || id.startsWith('drink_'))
        ? [1.32, 1.17, 1.21, 1.09, 1.1][i]
        : 1
    case 'feast':
      return s.enabledSkus.some(
        (id) => id === 'drink_juice' || (s.hasBeerLicense && ['drink_beer', 'combo_d'].includes(id)),
      )
        ? [1.2, 1.16, 1.13, 1.25, 1.09][i]
        : 1
    case 'trial':
      return 1 + (1 - l) * 0.28 * segments[i].price
    case 'return':
      return 1 + l * 0.46
    case 'evening':
      return 1 + (i === 3 ? 0.3 : 0.08)
    case 'referral':
      return 1 + l * 0.38
    case 'shipping':
      return 1.12
    case 'extra':
      return s.enabledSkus.some((id) => id.startsWith('side_')) ? [1.33, 1.1, 1.18, 1.11, 1.08][i] : 1
    case 'influencer':
      return [1.55, 1.14, 1.1, 1.33, 1.85][i]
    default:
      return 1
  }
}
export function allocation(s: GameState, c: Channel, actual = false) {
  const ops = s.ops,
    ab = ops.active?.channel === c ? ops.active : null
  const offers = ab ? [ab.a.offer, ab.b.offer] : [ops.offers[c]]
  const { month } = s.gameTime
  const sports = eventImpact(s)
  const holiday = [1, 2, 7, 8].includes(month)
  const growth = 1 + s.branchWeeks.reduce((n, w) => n + 0.55 * clamp((s.absoluteWeek - w + 4) / 12), 0)
  const catchment =
    (c === 'offline' ? s.shop.maxCustomers / 6 : growth) * (s.acquiredBrand ? s.brandShare / 10 : 1)
  const potential = Math.round(
    base[c] * 6.15 * catchment * (s.difficulty === 'hard' ? 0.9 : s.difficulty === 'easy' ? 1.12 : 1),
  )
  const strength =
    rawDemand(s, c) /
    (base[c] * catchment * (s.difficulty === 'hard' ? 0.9 : s.difficulty === 'easy' ? 1.12 : 1))
  const mix = mixes[c].map(
    (v, i) =>
      v *
      (i === 0 && holiday
        ? 0.58
        : i === 4 && [2, 5, 10].includes(month)
          ? 1.62
          : i === 3 && sports.boost
            ? 1.7
            : 1),
  )
  const pool = splitBy(potential, mix)
  const competitor = segments.map((seg, i) =>
    ops.rivals.map((r, j) => {
      if (r.pause) return 0
      const price = r.price - (ops.event === 'cut' ? 1 : 0)
      return (
        rivals[j].bias[i] *
        Math.exp((13 - price) * 0.102 * seg.price + (r.quality - 0.84) * seg.quality * 1.25) *
        (1 + r.promo + 0.16 * (r.shops - 1)) *
        (i === 3 && j === 2 && sports.boost ? 1.45 : 1)
      )
    }),
  )
  const byOffer = offers.map((offer) =>
    segments.map((seg, i) => {
      const previous = ops.profiles[i].loyalty
      const ask = s.mainPrice + offer.delta
      const event =
        ops.event === 'blog'
          ? i === 4
            ? 1.75
            : 1.21
          : ops.event === 'festival' && c === 'offline'
            ? 1.34
            : ops.event === 'referral'
              ? 1 + previous * 0.6
              : 1
      const local = ops.lean ? (c === 'offline' ? (i === 2 ? 2.45 : 1.36) : 0.62) : 1
      const score =
        strength *
        local *
        event *
        uplift(s, offer, i) *
        (1 + previous * 0.18) *
        Math.exp((13 - ask) * seg.price * 0.137 + (s.quality - 0.82) * (seg.quality - 1))
      const other = competitor[i].reduce((n, v) => n + v, 0)
      return (pool[i] * score) / Math.max(0.001, score + other) / offers.length
    }),
  )
  const wants = pool.map((_, i) => byOffer.reduce((a, w) => a + w[i], 0))
  const exp = Math.round(wants.reduce((a, b) => a + b, 0))
  const n = actual ? Math.min(potential, realized(s, c, exp)) : exp
  const requested = splitBy(n, wants)
  // Saturated niches cannot contribute more orders than their total population.
  let excess = 0
  for (let i = 0; i < pool.length; i++) {
    excess += Math.max(0, requested[i] - pool[i])
    requested[i] = Math.min(requested[i], pool[i])
  }
  for (let i = 0; i < pool.length && excess; i++) {
    const take = Math.min(pool[i] - requested[i], excess)
    requested[i] += take
    excess -= take
  }
  const armWeights = byOffer.map((w) => w.reduce((a, b) => a + b, 0))
  if (ab && actual && n) {
    const swing = (stream(s, 'split/' + c)() - 0.5) * Math.min(0.12, 1.3 / Math.sqrt(n))
    armWeights[0] *= 1 + swing
    armWeights[1] *= 1 - swing
  }
  const orders = splitBy(n, armWeights)
  const repeat = byOffer.map(
    (weights, j) =>
      (weights.reduce((v, w, i) => v + w * ops.profiles[i].loyalty, 0) /
        Math.max(
          1,
          weights.reduce((a, b) => a + b, 0),
        )) *
      (offers[j].campaign === 'return' ? 1.15 : 1),
  )
  return { pool, requested, competitor, orders, offers, repeat, potential, exp }
}
export function capture(s: GameState) {
  return channels.map((c) => ({ c, ...allocation(s, c, true) }))
}
export type Snapshot = ReturnType<typeof capture>
export function closeMarket(s: GameState, plans: Snapshot) {
  const o = s.ops
  const rivalsSold = rivals.map(() => 0)
  const counted = segments.map(() => ({ potential: 0, wanted: 0, sold: 0 }))
  let total = 0,
    placed = 0
  for (const p of plans) {
    const satisfied = splitBy(s.fulfilledOrders[p.c] || 0, p.requested)
    for (const [i, pool] of p.pool.entries()) {
      counted[i].potential += pool
      counted[i].wanted += p.requested[i]
      counted[i].sold += satisfied[i]
      total += pool
      placed += satisfied[i]
      // A portion of our unfilled orders switches to competing stores.
      const unclaimed = pool - p.requested[i] + Math.floor((p.requested[i] - satisfied[i]) * 0.65)
      splitBy(unclaimed, p.competitor[i]).forEach((v, j) => (rivalsSold[j] += v))
    }
  }
  o.profiles = counted.map((p, i) => {
    const fill = p.wanted ? p.sold / p.wanted : 0
    const bonus = plans.some((t) => s.fulfilledOrders[t.c] && t.offers.some((x) => x.campaign === 'return'))
      ? 0.045
      : 0
    const target = segments[i].loyalty * s.quality * fill * 0.79 + bonus
    return { ...p, loyalty: clamp(o.profiles[i].loyalty * 0.86 + target * 0.14, 0.02, 0.82) }
  })
  o.lastMarket = total
  o.lastSold = placed
  const news: string[] = []
  for (const [j, r] of o.rivals.entries()) {
    const identity = rivals[j]
    const rng = stream(s, 'competitor/' + j)
    if (r.pause) {
      r.sold = 0
      r.profit = 0
      r.pause--
      if (!r.pause) {
        r.cash = 25000
        r.price = identity.price
        r.quality = identity.quality
        r.shops = 1
        r.losses = 0
        r.action = '重整开业'
        news.push(identity.name + ' 重新开业')
      }
      continue
    }
    const capacity = 2000 + (r.shops - 1) * 1250
    r.sold = Math.min(capacity, rivalsSold[j])
    const margin = r.price - (o.event === 'cut' ? 1 : 0) - 7.6 - Math.max(0, r.quality - 0.75) * 5
    r.profit = money(r.sold * margin - 5350 - (r.shops - 1) * 3400 - r.promo * 6200)
    r.cash = money(r.cash + r.profit)
    r.losses = r.profit < 0 ? r.losses + 1 : 0
    r.promo = 0
    if (r.cash < 0) {
      r.pause = 6
      r.action = '停业重整'
      news.push(identity.name + ' 资金耗尽，暂停 6 周')
      continue
    }
    if (r.sold > 0.84 * capacity && r.cash > 65000 && r.shops < 4) {
      r.shops++
      r.cash -= 42000
      r.action = '开设分店'
      news.push(identity.name + ' 开出第 ' + r.shops + ' 家店')
    } else if (r.losses >= 3) {
      r.price = money(clamp(r.price + 0.5, 10, 16))
      r.action = '提价止损'
      r.losses = 0
    } else if (j === 0 && r.sold < capacity * 0.75 && r.cash > 16500) {
      r.price = money(clamp(r.price - 0.35, 10.5, 13))
      r.action = '降价抢客'
    } else if (j === 1 && r.quality < 0.99 && r.cash > 25000 && rng() < 0.35) {
      r.quality = money(r.quality + 0.01)
      r.cash -= 1800
      r.action = '升级食材'
    } else if (
      (j === 2 && s.marketingEvents.some((e) => e.isActive)) ||
      rng() < (j === 4 ? 0.48 : 0.16) ||
      placed > r.sold * 1.4
    ) {
      r.promo = j === 4 ? 0.26 : 0.15
      r.action = j === 2 ? '球迷特惠' : j === 4 ? '探店推广' : '抢占客源'
    } else {
      r.price = money(r.price + (identity.price - r.price) * 0.35)
      r.action = '按标价经营'
    }
  }
  o.lastUnserved = total - placed - o.rivals.reduce((n, r) => n + r.sold, 0)
  if (o.lastUnserved < 0 || placed !== channels.reduce((sum, c) => sum + (s.fulfilledOrders[c] || 0), 0))
    throw new Error('商圈份额核对失败')
  o.trend = news.join(' · ') || '商圈平稳，留意同行的报价与促销。'
}
export function campaignFee(offer: Offer, split = false) {
  return campaigns[offer.campaign].cost / (split ? 2 : 1)
}
