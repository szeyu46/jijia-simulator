import type { GameState } from '../types'
import type { GameAction } from '../core/GameAction'
import {
  isRetail,
  emptyArm,
  offerSchema,
  sameOffer,
  type Offer,
  type Channel,
  type Arm,
} from '../config/edition'
import { money } from '../core/RandomEngine'
import { campaignFee, isOpen, type Snapshot } from './MarketSystem'
import { post } from './FinanceSystem'

export function allowed(s: GameState, c: Channel, o: Offer) {
  return (
    isRetail(c) &&
    offerSchema.safeParse(o).success &&
    (!s.isFranchisePeriod || Math.abs(o.delta) <= 1) &&
    !(c === 'offline' && o.campaign === 'shipping')
  )
}
export function manageTrial(
  s: GameState,
  a: Extract<GameAction, { type: 'SET_OFFER' | 'BEGIN_EXPERIMENT' | 'END_EXPERIMENT' }>,
) {
  const o = s.ops
  if (a.type === 'END_EXPERIMENT') {
    const t = o.active
    if (!t) return
    if (t.elapsed) {
      t.stopped = true
      o.results = [t, ...o.results].slice(0, 6)
    }
    o.active = null
    s.notifications.push('实验已停止，渠道恢复常驻方案')
    return
  }
  if (a.type === 'SET_OFFER') {
    if (o.active?.channel === a.channel || !allowed(s, a.channel, a.offer)) return
    o.offers[a.channel] = { ...a.offer }
    s.notifications.push('渠道方案已更新，请核对生产计划和采购单')
    return
  }
  if (
    o.active ||
    ![1, 2, 4].includes(a.duration) ||
    !allowed(s, a.channel, a.a) ||
    !allowed(s, a.channel, a.b) ||
    !isOpen(s, a.channel) ||
    sameOffer(a.a, a.b)
  )
    return
  o.active = {
    start: s.absoluteWeek,
    duration: a.duration,
    channel: a.channel,
    elapsed: 0,
    a: emptyArm(a.a),
    b: emptyArm(a.b),
    stopped: false,
  }
  s.notifications.push('两组各分一半商圈流量，本周开始试卖')
}

export type Lots = Partial<Record<Channel, Arm[]>>
export function startLots(s: GameState, plans: Snapshot) {
  const lots: Lots = {}
  for (const plan of plans) {
    if (!isOpen(s, plan.c)) continue
    lots[plan.c] = plan.offers.map((offer) => {
      const row = emptyArm(offer)
      row.views = plan.potential * (plan.offers.length === 2 ? 1 : 2)
      row.expense = campaignFee(offer, plan.offers.length === 2)
      row.contribution = -row.expense
      return row
    })
  }
  return lots
}
function addArm(to: Arm, row: Arm) {
  for (const k of ['views', 'sold', 'orders', 'gmv', 'net', 'discount', 'expense', 'contribution'] as const)
    to[k] = money(to[k] + row[k])
}
export function finishLots(s: GameState, lots: Lots) {
  const o = s.ops
  o.ledgerOffers = []
  for (const c of Object.keys(lots) as Channel[]) {
    const arms = lots[c]!
    const sale = s.lastWeekSales.find((r) => r.channel === c)
    const n = arms.reduce((sum, r) => sum + r.sold, 0)
    const received = money(arms.reduce((sum, r) => sum + r.net, 0))
    if (n !== (sale?.orders ?? 0) || received !== (sale?.revenue ?? 0)) throw new Error('分组销售核对失败')
    // Apportion any channel-wide delegated promotion expenses after settlement.
    const diff = money(
      (sale?.contribution ?? 0) - arms.reduce((sum, r) => sum + r.expense + r.contribution, 0),
    )
    let remaining = diff
    for (const [j, row] of arms.entries()) {
      row.net = money(row.net)
      const share = j === arms.length - 1 ? remaining : money((diff * row.net) / Math.max(1, received))
      remaining = money(remaining - share)
      row.contribution = money(row.contribution + share)
      post(s, 'expense', '达人探店', row.expense)
      if (sale) sale.contribution = money((sale.contribution || 0) - row.expense)
    }
    if (sale && money(arms.reduce((v, x) => v + x.contribution, 0)) !== sale.contribution)
      throw new Error('分组贡献核对失败')
    const t = o.active
    if (t?.channel === c) {
      addArm(t.a, arms[0])
      addArm(t.b, arms[1])
      t.elapsed++
      if (t.elapsed >= t.duration) {
        o.results = [t, ...o.results].slice(0, 6)
        o.active = null
        s.notifications.push('A/B 实验结束，常驻方案已恢复。可在定价实验室查看结果并应用方案。')
      }
    } else o.ledgerOffers.push({ channel: c, data: arms[0] })
  }
}
