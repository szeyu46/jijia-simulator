import type { GameState, B2BMerchant, MerchantFulfillment } from '../types'
import {
  B2B_BREACH_PENALTIES,
  B2B_COOLDOWN_WEEKS,
  B2B_REJECTION_PROBABILITY,
  B2B_RELATION_CONFIGS,
  ROUTE_COST,
} from '../core/constants'
import { money, shuffle, stream, type Rng } from '../core/RandomEngine'
import { post } from './FinanceSystem'

export const route = (m: B2BMerchant) =>
  m.deliveryHour <= 12 ? '午间' : m.deliveryHour <= 18 ? '傍晚' : '夜间'
export function contractPrice(m: B2BMerchant) {
  const mod = B2B_RELATION_CONFIGS.find((r) => r.level === m.relationLevel)!.priceModifier
  return money(m.unitPrice * (1 + mod) + (m.negotiated ? 0.6 : 0))
}
export function discover(s: GameState, rng: Rng) {
  const pool = s.b2bMerchants.filter(
    (m) => !m.isActive && !m.discovered && !m.cooldownWeeksLeft && m.unlockWeek <= s.absoluteWeek,
  )
  if (!pool.length || s.stamina.current < 2) return
  const found = shuffle(pool, rng).slice(0, rng() < 0.5 ? 2 : 3)
  for (const m of found) m.discovered = true
  s.stamina.current -= 2
  s.notifications.push('新客户 ' + found.map((m) => m.name).join('、'))
}
export function sign(s: GameState, m: B2BMerchant, negotiate: boolean, rng: Rng) {
  if (m.isActive || !m.discovered || m.cooldownWeeksLeft || m.unlockWeek > s.absoluteWeek) return
  const speech = Math.max(0, ...s.employees.map((e) => e.skills.speechcraft))
  const rejection = B2B_REJECTION_PROBABILITY + (negotiate ? 0.22 : 0) - Math.max(0, speech - 6) * 0.025
  if (rng() < rejection) {
    m.cooldownWeeksLeft = B2B_COOLDOWN_WEEKS
    s.notifications.push(m.name + '拒绝了报价，4 周后可重谈')
    return
  }
  m.isActive = true
  m.negotiated = negotiate
  m.contractEnd = s.absoluteWeek + 12
  m.breachCount = 0
  planContract(s, m)
  s.notifications.push(m.name + '已签约 12 周，每周至少 ' + m.minWeeklyOrders + ' 份')
}
export function planContract(s: GameState, m: B2BMerchant) {
  if (!m.isActive) {
    m.currentWeekOrders = 0
    return
  }
  m.currentWeekOrders =
    m.minWeeklyOrders +
    Math.floor(stream(s, 'contract/' + m.type)() * (m.maxWeeklyOrders - m.minWeeklyOrders + 1))
}
export function finishContracts(s: GameState, results: MerchantFulfillment[]) {
  s.merchantResults = results
  const routes = new Map<string, MerchantFulfillment[]>()
  for (const m of s.b2bMerchants) {
    if (!m.isActive) {
      if (m.cooldownWeeksLeft > 0) m.cooldownWeeksLeft--
      continue
    }
    const r = results.find((item) => item.merchantId === m.type)
    if (!r || !r.requestedOrders) continue
    if (r.fulfilledOrders) {
      const key = route(m)
      if (!routes.has(key)) routes.set(key, [])
      routes.get(key)!.push(r)
    }
    if (r.cancelledOrders) {
      const rule = B2B_BREACH_PENALTIES[Math.min(m.breachCount++, 2)]
      r.breachPenalty = money(r.cancelledOrders * r.unitPrice * rule.deductionRate + rule.fine)
      post(s, 'expense', '合同违约金', r.breachPenalty)
      const level = B2B_RELATION_CONFIGS.findIndex((l) => l.level === m.relationLevel)
      const target = B2B_RELATION_CONFIGS[Math.max(0, level - rule.relationDrop)]
      m.fulfilledCount = rule.terminate
        ? 0
        : Math.min(Math.max(0, m.fulfilledCount - 1), target.fulfilledThreshold)
      if (rule.terminate) {
        m.isActive = false
        m.cooldownWeeksLeft = B2B_COOLDOWN_WEEKS
        m.currentWeekOrders = 0
      }
      s.notifications.push(
        m.name +
          '缺交 ' +
          r.cancelledOrders +
          ' 份，违约金 ' +
          r.breachPenalty +
          ' 元' +
          (rule.terminate ? '，合同终止' : ''),
      )
    } else m.fulfilledCount++
    m.relationLevel = B2B_RELATION_CONFIGS.filter((l) => l.fulfilledThreshold <= m.fulfilledCount).at(
      -1,
    )!.level
    if (m.isActive && s.absoluteWeek + 1 >= (m.contractEnd ?? Infinity)) {
      m.isActive = false
      m.currentWeekOrders = 0
      s.notifications.push(m.name + '合同到期，可在 B 端客户页续约')
    }
  }
  for (const [name, group] of routes) {
    post(s, 'expense', name + '线路配送', ROUTE_COST)
    const share = money(ROUTE_COST / group.length)
    group.forEach((r, i) => {
      r.deliveryFee = i === 0 ? money(ROUTE_COST - share * (group.length - 1)) : share
    })
  }
  const sale = s.lastWeekSales.find((r) => r.channel === 'b2b')
  if (sale)
    sale.contribution = money(
      (sale.contribution || 0) - ROUTE_COST * routes.size - results.reduce((v, r) => v + r.breachPenalty, 0),
    )
}
