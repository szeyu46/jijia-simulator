import type { GameState, Platform, Review } from '../types'
import {
  CANCELLATION_LIMIT,
  MIN_PLATFORM_ORDERS,
  SUSPENSION_WEEKS,
  DELEGATE_REVENUE_DROP_PROBABILITY,
  DELEGATE_MARKETING_RISE_PROBABILITY,
  DUAL_ROLE_COMPLAINT_PROBABILITY,
} from '../core/constants'
import { clamp, money, stream } from '../core/RandomEngine'
import { post } from './FinanceSystem'
import { marketingCost, setMarketing } from './MarketingSystem'
import { skill } from './PersonnelSystem'
import type { Production } from './ProductionSystem'

export function leave(s: GameState, p: Platform) {
  if (p.isJoined) post(s, 'deposit', '退回' + p.name + '保证金', -p.deposit)
  setMarketing(s, p)
  p.isJoined = p.isDelegated = false
  delete p.weekJoined
  delete s.outsourcing[p.id]
}
export function stats(p: Platform) {
  const total = (p.history || []).reduce((v, r) => v + r.requested, 0)
  const cancelled = (p.history || []).reduce((v, r) => v + r.cancelled, 0)
  return { total, cancelled, rate: cancelled / Math.max(1, total) }
}
export function appeal(s: GameState, index?: number) {
  const rng = stream(s, 'appeal/' + s.actionIndex)
  let won = 0,
    count = 0
  if (s.stamina.current < 1) return
  s.reviews.forEach((r, i) => {
    if ((index !== undefined && index !== i) || r.isPositive || !r.canAppeal || r.isAppealed) return
    const p = s.platforms.find((p) => p.id === r.channel)
    if (!p) return
    count++
    r.isAppealed = true
    if (rng() < 0.8) {
      won++
      r.isPositive = true
      p.rating = Math.min(5, money(p.rating + (r.ratingLoss ?? 0.05)))
      if (s.gameTime.week !== 1) s.lastMonthBadReviews = Math.max(0, s.lastMonthBadReviews - 1)
    }
  })
  if (count) {
    s.stamina.current--
    s.notifications.push('申诉 ' + count + ' 条，成功 ' + won + ' 条，平台评分已同步')
  }
}

export function feedback(s: GameState, result: Production) {
  const attention = skill(s, 'carefulness', true)
  const patience = skill(s, 'patience')
  const recipe = s.isFranchisePeriod ? 8 : (s.recipes.find((r) => r.id === s.activeRecipeId)?.score ?? 5)
  const pressure = result.cooked / Math.max(1, result.cap.standard)
  const dual = s.employees.some((e) => e.isDualRole)
  let weighted = 0
  s.reviews = []
  for (const r of s.lastWeekSales) {
    if (!r.orders) continue
    const rng = stream(s, 'ratings/' + r.channel)
    const p = s.platforms.find((p) => p.id === r.channel)
    const info = result.performance[r.channel]
    const taste = clamp(
      (recipe * 0.071 + attention * 0.032 + 0.13) * info.quality - Math.max(0, pressure - 1) * 0.2,
    )
    const freshness = clamp(info.freshness - (info.unsafe ? 0.35 : 0))
    const service = clamp(
      0.72 +
        patience * 0.03 -
        Math.max(0, pressure - 0.8) * 0.24 -
        (p?.deliveryMethod === 'self_delivery' ? 0.09 : 0) -
        (dual && rng() < DUAL_ROLE_COMPLAINT_PROBABILITY ? 0.12 : 0),
    )
    weighted += r.orders * (0.42 * taste + 0.32 * freshness + 0.26 * service)
    if (r.channel === 'b2b') continue
    const n = Math.min(24, Math.ceil(r.orders / 30))
    for (let i = 0; i < n; i++) {
      const tags: Review['tags'] = {
        delivery_speed: rng() < service ? 'good' : 'bad',
        ingredient_freshness: rng() < freshness ? 'good' : 'bad',
        taste: rng() < taste ? 'good' : 'bad',
      }
      const isPositive =
        Object.values(tags).filter((t) => t === 'good').length >= 2 && !(info.unsafe && i === 0)
      const loss = p && !isPositive ? Math.min(p.rating - 1, 0.05) : 0
      if (p) p.rating = money(clamp(p.rating + (isPositive ? 0.006 : -loss), 1, 5))
      s.reviews.push({
        channel: r.channel,
        tags,
        isPositive,
        ratingLoss: money(loss),
        canAppeal: !!p && !isPositive && !info.unsafe,
        isAppealed: false,
      })
    }
  }
  const satisfaction = result.sold ? weighted / result.sold : 0.3
  s.quality = money(clamp(0.45 * s.quality + 0.55 * satisfaction - (s.lastFoodIncident.occurred ? 0.32 : 0)))
}

export function finishPlatforms(s: GameState) {
  for (const p of s.platforms) {
    const sale = s.lastWeekSales.find((r) => r.channel === p.id)
    const rng = stream(s, 'platform/' + p.id)
    if (p.isDelegated && sale && rng() < DELEGATE_REVENUE_DROP_PROBABILITY) {
      const charge = money(sale.revenue * (0.1 + 0.2 * rng()))
      post(s, 'expense', p.name + '托管促销', charge)
      sale.contribution = money((sale.contribution || 0) - charge)
    }
    p.extraMarketingCost =
      p.isDelegated && p.marketingActive && rng() < DELEGATE_MARKETING_RISE_PROBABILITY
        ? Math.round((p.marketingTier ?? 300) * (0.1 + 0.1 * rng()))
        : 0
    post(s, 'expense', p.name + '投放', marketingCost(p))
    p.extraMarketingCost = 0
    p.history = (p.history ?? []).filter((r) => r.week > s.absoluteWeek - 4)
    if (p.suspensionWeeksLeft) {
      p.suspensionWeeksLeft--
      if (!p.suspensionWeeksLeft) {
        p.isSuspended = false
        p.history = []
      }
    } else if (sale) {
      p.history.push({
        week: s.absoluteWeek,
        requested: sale.actualOrders!,
        cancelled: s.cancelledOrdersByChannel[p.id],
      })
      const { total, rate } = stats(p)
      if (total >= MIN_PLATFORM_ORDERS && rate >= CANCELLATION_LIMIT) {
        p.isSuspended = true
        p.suspensionWeeksLeft = SUSPENSION_WEEKS
        s.notifications.push(p.name + '取消率过高，接下来暂停 ' + SUSPENSION_WEEKS + ' 周')
      }
    }
    p.cancelledOrders = stats(p).cancelled
  }
}
