import type { GameState } from '../types'
import type { Production } from './ProductionSystem'
import { shopLabel } from '../utils/format'
import { rivals } from '../config/edition'
import { money, stream } from '../core/RandomEngine'
import { post } from './FinanceSystem'
import {
  DIRECT_STORE_WEEK,
  EXPIRED_FOOD_COMPENSATION_MULTIPLIER,
  EXPIRED_FOOD_LAWSUIT_COMPENSATION,
  EXPIRED_FOOD_LAWSUIT_PROBABILITY,
  EXPIRED_FOOD_SICKNESS_PROBABILITY,
  FURNITURE_CONFIG_MAP,
  INSPECTION_MONTHS,
  RANDOM_NEGATIVE_EVENTS,
  RANDOM_POSITIVE_EVENTS,
  TITLE_THRESHOLDS,
  WHOLESALE_INSPECTION_FAIL_PROB,
} from '../core/constants'

export function incidents(s: GameState, result: Production) {
  const rng = stream(s, 'safety')
  const occurred = !!result.exposure && rng() < EXPIRED_FOOD_SICKNESS_PROBABILITY
  const lawsuitTriggered = occurred && rng() < EXPIRED_FOOD_LAWSUIT_PROBABILITY
  const compensation = occurred
    ? money(
        result.exposedSales * EXPIRED_FOOD_COMPENSATION_MULTIPLIER +
          (lawsuitTriggered ? EXPIRED_FOOD_LAWSUIT_COMPENSATION : 0),
      )
    : 0
  s.lastFoodIncident = { occurred, lawsuitTriggered, compensation }
  if (occurred) {
    s.brandAwareness = Math.max(0, s.brandAwareness - 15)
    post(s, 'expense', '食品安全赔偿', compensation)
    s.notifications.push(
      '过期原料引发顾客不适，' + (lawsuitTriggered ? '发生诉讼，' : '') + '合计赔偿 ' + compensation + ' 元',
    )
  }
  if (INSPECTION_MONTHS.includes(s.gameTime.month) && s.gameTime.week < 4 && rng() < 0.3) {
    if (result.exposure || (result.risky && rng() < WHOLESALE_INSPECTION_FAIL_PROB)) {
      post(s, 'expense', '检查罚款', 2000)
      s.brandAwareness = Math.max(0, s.brandAwareness - 5)
      s.quality = Math.max(0, s.quality - 0.1)
      s.notifications.push('飞行检查未通过，罚款 2000 元')
    } else s.notifications.push('飞行检查通过')
  }
}

function bonus(rank: number, score: number) {
  if (!rank || score < 9) return '未上榜'
  if (rank === 1) return '本月平台承担优惠券'
  if (rank <= 4 && score >= 9.5) return '本月到店 +15%，外卖 +5%'
  return score >= 9.1 ? '本月到店 +10%，外卖 +5%' : '本月到店 +10%'
}

export function monthlyRanking(s: GameState, r: Production) {
  s.monthDemand += r.demand
  s.monthQuality += r.sold * s.quality
  s.monthReviews += s.reviews.length
  s.lastMonthOrders += r.sold
  s.lastMonthOfflineOrders += r.served
  s.lastMonthOnlineOrders += s.platforms.reduce((v, p) => v + (s.fulfilledOrders[p.id] || 0), 0)
  s.lastMonthBadReviews += s.reviews.filter((v) => !v.isPositive).length
  s.lastMonthChickenRackSales += r.sold
  if (s.gameTime.week !== 4) return
  const quality = s.monthQuality / Math.max(1, s.lastMonthOrders)
  const rate = s.lastMonthOrders / Math.max(1, s.monthDemand)
  const approval = s.monthReviews ? 1 - s.lastMonthBadReviews / s.monthReviews : 0
  const score = Math.round(10 * (4.5 * quality + 3 * rate + 2.5 * approval)) / 10
  const others = s.ops.rivals
    .map((r, i) => ({
      name: rivals[i].name,
      score: r.pause ? 0 : Math.round(10 * (6.4 + 2.8 * r.quality + Math.min(0.65, r.sold / 3000))) / 10,
    }))
    .filter((r) => r.score > 0)
  const player = { name: shopLabel(s.shopName), score }
  const list = [...others, player].sort((a, b) => b.score - a.score)
  const rank = list.indexOf(player) + 1
  s.dianpingScore = score
  s.dianpingRank = rank <= 10 && score >= 9 ? rank : null
  s.dianpingBonus = s.dianpingRank ? bonus(rank, score) : null
  s.dianpingRanking = list
    .slice(0, s.dianpingRank ? 10 : 11)
    .map((v, i) => ({ ...v, bonus: bonus(i + 1, v.score) }))
  s.notifications.push('本月点评 ' + score.toFixed(1) + ' 分，' + (s.dianpingBonus ?? '未上榜'))
  s.monthDemand = s.monthReviews = s.monthQuality = 0
  s.lastMonthOnlineOrders =
    s.lastMonthOrders =
    s.lastMonthOfflineOrders =
    s.lastMonthBadReviews =
    s.lastMonthChickenRackSales =
      0
}

export function milestones(s: GameState) {
  const rng = stream(s, 'events')
  const week = s.absoluteWeek
  s.ops.event = 'none'
  if (week === DIRECT_STORE_WEEK) {
    const competitor = s.ops.rivals[3]
    competitor.shops = Math.min(4, competitor.shops + 1)
    competitor.promo = 0.3
    s.notifications.push('总部直营店增设门店，下周开展促销')
  }
  if (week > 1 && rng() < 0.12) {
    const positive = rng() < 0.5
    const options = positive ? RANDOM_POSITIVE_EVENTS : RANDOM_NEGATIVE_EVENTS
    const e = options[Math.floor(rng() * options.length)]
    if (e.id === 'equipment_failure') {
      const f = s.shop.furniture.find((f) => f.count && FURNITURE_CONFIG_MAP.get(f.type)!.breakRate > 0)
      if (f) {
        f.count--
        f.brokenCount = (f.brokenCount ?? 0) + 1
        s.notifications.push('设备故障，' + FURNITURE_CONFIG_MAP.get(f.type)!.name + '需要维修')
      }
    } else {
      const effects: Record<string, GameState['ops']['event']> = {
        food_blogger: 'blog',
        regular_bring_new: 'referral',
        nearby_event: 'festival',
        competitor_price_cut: 'cut',
        supplier_price_hike: 'supply',
      }
      s.ops.event = effects[e.id] ?? 'none'
      s.notifications.push(e.title + '，将在下周影响商圈或进货价')
    }
  }
  const headlines = {
    none: '',
    blog: '博主探店 · 游客关注增加',
    referral: '熟客推荐 · 回头客带来新单',
    festival: '附近有活动 · 到店人气升温',
    cut: '同行促销 · 本周主餐降价 1 元',
    supply: '鸡架进价上涨 8% · 仅本周',
  }
  const lead = [
    headlines[s.ops.event],
    week === DIRECT_STORE_WEEK ? '总部直营扩张 · 同行促销加码' : '',
  ].filter(Boolean)
  if (lead.length)
    s.ops.trend = [...lead, ...(s.ops.trend.startsWith('商圈平稳') ? [] : [s.ops.trend])].join(' / ')
  if (week % 48 === 0)
    s.notifications.push('第 ' + s.gameTime.year + ' 年结束，累计营收 ' + s.totalRevenue + ' 元')
  const unlocked = TITLE_THRESHOLDS.filter((t) => s.totalRevenue >= t.cashThreshold).map((t) => t.name)
  if (s.watchPartyActive && s.fulfilledOrders.offline) unlocked.push('观赛圣地')
  if (s.totalOutsourceCount >= 10) unlocked.push('外包达人')
  if (s.totalInternsHired >= 10) unlocked.push('实习证明')
  if (s.platforms.reduce((n, p) => n + (s.fulfilledOrders[p.id] || 0), 0) > 2000) unlocked.push('专做外卖')
  if (s.storeCount === 3) unlocked.push('连锁掌柜')
  if (s.patentedRecipeCount >= 3) unlocked.push('风味大师')
  s.titles = [...new Set([...s.titles, ...unlocked])]
  s.currentTitle ??= s.titles[0] ?? null
}
