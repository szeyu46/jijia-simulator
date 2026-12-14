import type { GameState, IngredientType } from '../types'
import type { GameAction } from '../core/GameAction'
import { INGREDIENT_CONFIG_MAP } from '../config/products'
import { money } from '../core/RandomEngine'
import { post, debt, rent } from './FinanceSystem'
import { marketingCost } from './MarketingSystem'
import { purchase, quote, unitPrice, usable, type Purchase } from './InventorySystem'
import { calculateTotalNeededIngredients } from './OrderSystem'
import { appeal } from './PlatformSystem'
import type { Production } from './ProductionSystem'
import { channels } from '../config/edition'
import { campaignFee, isOpen } from './MarketSystem'

export const unlocks = { template: 100000, buy: 300000, manager: 500000 }
export function replenishment(s: GameState, buffer = s.ops.buffer) {
  const need = calculateTotalNeededIngredients(s.channelOrderForecasts)
  const items: Purchase[] = []
  for (const t of Object.keys(need) as IngredientType[]) {
    const current = s.inventory.reduce((v, i) => v + (i.type === t && usable(i) ? i.quantity : 0), 0)
    const quantity = Math.ceil((need[t]! * (100 + buffer)) / 100) - current
    if (quantity < 1) continue
    const channel = INGREDIENT_CONFIG_MAP.get(t)!.officialPrice ? 'official' : 'wholesale'
    items.push({ ingredientType: t, channel, quantity, unitPrice: unitPrice(s, t, channel) })
  }
  const total = quote(items).total
  const block = !items.length
    ? ''
    : total > s.ops.limit
      ? '超过采购预算'
      : total > s.cash
        ? '采购现金不足'
        : s.stamina.current < 1
          ? '采购还需要 1 点体力'
          : ''
  return { items, total, block }
}
export function configure(s: GameState, p: Extract<GameAction, { type: 'CONFIGURE_TOOLS' }>['payload']) {
  const o = s.ops
  o.lastNotice = ''
  if (p.template !== undefined && s.totalRevenue >= unlocks.template) o.template = p.template
  if (p.buffer !== undefined && [0, 5, 10, 18].includes(p.buffer)) o.buffer = p.buffer
  if (p.limit !== undefined && Number.isSafeInteger(p.limit) && p.limit >= 0 && p.limit <= 1000000)
    o.limit = p.limit
  if (p.autoBuy !== undefined && s.totalRevenue >= unlocks.buy) o.autoBuy = p.autoBuy
  if (p.manager !== undefined && s.totalRevenue >= unlocks.manager) {
    o.manager = p.manager
    o.autoAppeal = p.manager
  }
  if (p.autoAppeal !== undefined && o.manager) o.autoAppeal = p.autoAppeal
}
export function runTools(s: GameState) {
  if (s.ops.autoBuy) {
    const { items, total, block } = replenishment(s)
    if (block) return block
    if (items.length) {
      const before = s.cash
      purchase(s, items)
      if (money(before - s.cash) !== total) return '采购单校验失败'
      s.notifications.push('自动补齐 ' + items.length + ' 种原料，支出 ' + total + ' 元')
    }
  }
  if (
    s.ops.manager &&
    s.ops.autoAppeal &&
    s.reviews.some((r) => r.canAppeal && !r.isAppealed && !r.isPositive)
  ) {
    const stamina = s.stamina.current
    s.stamina.current = 1
    appeal(s)
    s.stamina.current = stamina
  }
  return ''
}
export const lossPlanDue = (s: GameState) =>
  s.consecutiveLossMonths >= 3 && s.ops.planMonth !== Math.floor((s.absoluteWeek - 1) / 4)
export function rescue(s: GameState, choice: Extract<GameAction, { type: 'RESCUE' }>['payload']) {
  const o = s.ops
  let label = ''
  if (choice === 'community') {
    if (s.storeCount !== 1 || o.lean || s.stamina.current < 3 || o.scaledWeek === s.absoluteWeek) return
    s.stamina.current -= 3
    o.lean = true
    o.scaledWeek = s.absoluteWeek
    label = '社区小店 · 老板收银，员工名单保留'
  } else if (choice === 'normal') {
    if (!o.lean || o.scaledWeek === s.absoluteWeek) return
    o.lean = false
    o.scaledWeek = s.absoluteWeek
    label = '标准门店 · 请安排收银员'
  } else if (choice === 'platforms') {
    const target = s.platforms.filter((p) => !p.isJoined)
    if (
      !target.length ||
      s.stamina.current < target.length ||
      s.cash < target.reduce((a, p) => a + p.deposit, 0)
    )
      return
    for (const p of target) {
      post(s, 'deposit', p.name + '保证金', p.deposit)
      p.isJoined = true
      p.weekJoined = s.absoluteWeek
      s.stamina.current--
    }
    label = '拓展外卖 · 已入驻所有平台'
  } else if (choice === 'aid') {
    if (o.assisted || !s.isFranchisePeriod || s.consecutiveLossMonths < 2) return
    post(s, 'loan', '总部整改周转金', 30000)
    s.activeLoans.push({ source: '总部整改周转金', amount: 30000, dueWeek: s.absoluteWeek + 24 })
    o.assisted = true
    label = '总部周转 · 第 ' + (s.absoluteWeek + 24) + ' 周初归还 3 万元'
  } else if (choice === 'monitor' && lossPlanDue(s)) {
    label = '自主整改 · 按现有预算继续经营'
  }
  if (label) {
    o.lastNotice = ''
    o.plan = label
    o.planMonth = Math.floor((s.absoluteWeek - 1) / 4)
    s.notifications.push(label)
  }
}
export function financialView(s: GameState) {
  const sales = s.channelOrderForecasts
  const orders = sales.reduce((a, v) => a + v.orders, 0)
  const contribution = sales.reduce((a, v) => a + v.margin * v.orders, 0)
  const fees = channels.reduce((a, c) => {
    if (!isOpen(s, c)) return a
    const x = s.ops.active
    return (
      a +
      (x?.channel === c
        ? campaignFee(x.a.offer, true) + campaignFee(x.b.offer, true)
        : campaignFee(s.ops.offers[c]))
    )
  }, 0)
  const fixed =
    s.employees.reduce((a, e) => a + e.salary, 0) / 4 +
    rent(s) / 4 +
    s.platforms.reduce((a, p) => a + marketingCost(p), 0) +
    fees +
    (s.ops.manager ? 550 : 0)
  const breakeven = contribution > 0 ? Math.ceil((fixed * orders) / contribution) : null
  return { fixed: money(fixed), breakeven, expected: money(contribution - fixed), orders }
}
export const freeCash = (s: GameState) => money(s.cash - debt(s) - s.payables)
export function closeOperations(s: GameState, r: Production) {
  const o = s.ops
  o.previousCosts = o.lastCosts
  o.lastCosts = Object.fromEntries(s.weeklyExpensesDetail.map((x) => [x.item, x.amount]))
  o.monthDelivery += s.platforms.reduce((n, p) => n + (s.fulfilledOrders[p.id] || 0), 0)
  o.monthContract = money(o.monthContract + s.merchantResults.reduce((n, m) => n + m.revenue, 0))
  for (const m of s.b2bMerchants)
    if (m.relationLevel === 'strategic' && !o.strategic.includes(m.type)) o.strategic.push(m.type)
  o.history.push({
    week: s.absoluteWeek,
    profit: money(s.weeklyRevenue - s.weeklyExpenses),
    sales: s.weeklyRevenue,
    fulfilled: r.sold,
    demand: r.demand,
    cash: s.cash,
    load: r.cooked / Math.max(1, r.cap.standard),
    brand: s.brandAwareness,
    share: o.lastSold / Math.max(1, o.lastMarket),
    spoilage: o.lastCosts['库存报损'] ?? 0,
  })
  if (o.history.length > 16) o.history.shift()
  if (s.gameTime.week === 4) {
    o.lastDelivery = o.monthDelivery
    o.lastContract = o.monthContract
    o.monthDelivery = o.monthContract = 0
    o.streak = s.lastCompletedMonthRevenue > s.lastCompletedMonthExpenses ? o.streak + 1 : 0
    if (s.consecutiveLossMonths >= 2)
      s.notifications.push('连续亏损 ' + s.consecutiveLossMonths + ' 个月，请查看周报中的整改建议')
    else if (s.consecutiveLossMonths === 0) {
      o.plan = ''
      o.planMonth = 0
    }
  }
}
