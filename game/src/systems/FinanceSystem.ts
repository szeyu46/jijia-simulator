import type { Entry, GameState, Quantities, RevenueExpenseDetail } from '../types'
import {
  EXPANSION_LOAN_FEE,
  BANKRUPTCY_LOAN_AMOUNT,
  BANKRUPTCY_LOAN_REPAY_WEEKS,
  MAX_BANKRUPTCIES,
  SHOP_CONFIG,
} from '../core/constants'
import { money } from '../core/RandomEngine'

const expenses = new Set(['expense', 'consume', 'loss', 'accrue'])
export const stockValue = (s: GameState) => money(s.inventory.reduce((v, i) => v + i.cost, 0))
export const debt = (s: GameState) => money(s.activeLoans.reduce((v, l) => v + l.amount, 0))
export function balance(s: GameState) {
  const stock = stockValue(s)
  const loans = debt(s)
  const assets = money(s.cash + stock + s.fixedAssets + s.deposits)
  const liabilities = money(loans + s.payables)
  const equity = money(s.capital + s.totalRevenue - s.totalExpenses)
  return { stock, loans, assets, liabilities, equity }
}

// All amounts are positive except refunds (deposit) and repayments (loan).
export function post(s: GameState, kind: Entry['kind'], item: string, value: number) {
  const amount = money(value)
  if (!Number.isFinite(amount)) throw new Error('金额无效 ' + item)
  if (!amount) return
  const cash = ['accrue', 'consume', 'loss'].includes(kind)
    ? 0
    : ['capital', 'loan', 'sale'].includes(kind)
      ? amount
      : -amount
  s.ledger.push({ week: s.absoluteWeek, kind, item, amount, cash })
  s.cash = money(s.cash + cash)
  if (kind === 'sale') {
    s.totalRevenue = s.totalCashEarned = money(s.totalRevenue + amount)
    s.monthlyRevenue = money(s.monthlyRevenue + amount)
  }
  if (expenses.has(kind)) {
    s.totalExpenses = money(s.totalExpenses + amount)
    s.monthlyExpenses = money(s.monthlyExpenses + amount)
  }
  if (kind === 'invest') s.fixedAssets = money(s.fixedAssets + amount)
  if (kind === 'deposit') s.deposits = money(s.deposits + amount)
  if (kind === 'accrue') s.payables = money(s.payables + amount)
  if (kind === 'pay') s.payables = money(s.payables - amount)
}

export function cashFlow(entries: Entry[]) {
  const result = { operating: 0, investing: 0, financing: 0, net: 0 }
  for (const e of entries) {
    const group =
      e.kind === 'invest' ? 'investing' : ['loan', 'capital'].includes(e.kind) ? 'financing' : 'operating'
    result[group] = money(result[group] + e.cash)
    result.net = money(result.net + e.cash)
  }
  return result
}

export function rent(s: GameState) {
  return Math.max(0, s.shop.rent - (s.absoluteWeek <= 12 ? 6000 : s.ops.lean ? 3600 : 0))
}
export function accrueCosts(s: GameState, made: number) {
  post(s, 'accrue', '房租', rent(s) / 4)
  if (s.ops.manager) post(s, 'accrue', '店长津贴', 550)
  post(s, 'accrue', '员工工资', s.employees.reduce((sum, e) => sum + e.salary, 0) / 4)
  post(s, 'accrue', '水电', made * SHOP_CONFIG.utilitiesCostPerChickenRack)
  if (s.gameTime.week === 4) post(s, 'pay', '结清本月房租、人员及水电', s.payables)
}

export function repay(s: GameState, index: number) {
  const loan = s.activeLoans[index]
  if (!loan || s.cash < loan.amount) return false
  post(s, 'loan', '偿还' + loan.source, -loan.amount)
  s.activeLoans.splice(index, 1)
  s.notifications.push('已归还' + loan.source + '借款 ' + loan.amount + ' 元')
  return true
}

export function borrowForExpansion(s: GameState) {
  if (s.activeLoans.length || s.storeCount >= 3 || s.absoluteWeek < 5) return
  const amount = BANKRUPTCY_LOAN_AMOUNT
  const dueWeek = s.absoluteWeek + BANKRUPTCY_LOAN_REPAY_WEEKS
  post(s, 'loan', '扩张借款', amount)
  s.activeLoans.push({ source: '扩张贷款', amount, dueWeek })
  post(s, 'expense', '贷款手续费', EXPANSION_LOAN_FEE)
  s.notifications.push('扩张贷款已发放，第 ' + dueWeek + ' 周开始时还本')
}

export function settleLoans(s: GameState) {
  // A loan maturing on week N is due at its opening, after week N-1's bills.
  for (let i = 0; i < s.activeLoans.length;) {
    const loan = s.activeLoans[i]
    const left = loan.dueWeek - (s.absoluteWeek + 1)
    if (left <= 0) {
      if (!repay(s, i)) {
        s.endReason = loan.source + '借款到期，现金不足以归还 ' + loan.amount + ' 元，进入清算。'
        return
      }
    } else {
      if (left <= 4) s.notifications.push(loan.source + '借款还有 ' + left + ' 周到期')
      i++
    }
  }
  if (s.cash >= 0) return
  if (++s.bankruptcyCount >= MAX_BANKRUPTCIES || s.cash + BANKRUPTCY_LOAN_AMOUNT < 0) {
    s.endReason = '现金耗尽，救助额度不足。'
    return
  }
  const source = s.bankruptcyCount === 1 && s.isFranchisePeriod ? '总部' : '朋友'
  const amount = BANKRUPTCY_LOAN_AMOUNT
  const dueWeek = s.absoluteWeek + 1 + BANKRUPTCY_LOAN_REPAY_WEEKS
  post(s, 'loan', source + '借款', amount)
  s.activeLoans.push({ source, amount, dueWeek })
  s.pendingBankruptcyStory =
    source +
    '提供了 ' +
    amount / 10000 +
    ' 万元免息周转金。第 ' +
    dueWeek +
    ' 周开始时自动还款，现金不足将进入清算。你可以在周报提前还款。'
}

export function weekEntries(s: GameState, week: number) {
  let i = s.ledger.length
  while (i && s.ledger[i - 1].week >= week) i--
  return s.ledger.slice(i).filter((e) => e.week === week)
}
function summarize(entries: Entry[]): RevenueExpenseDetail[] {
  const details = new Map<string, number>()
  for (const e of entries) details.set(e.item, money((details.get(e.item) || 0) + e.amount))
  return Array.from(details, ([item, amount]) => ({ item, amount }))
}
const sum = (items: RevenueExpenseDetail[]) => money(items.reduce((a, e) => a + e.amount, 0))
export function closeBooks(s: GameState) {
  const entries = weekEntries(s, s.absoluteWeek)
  s.weeklyRevenueDetail = summarize(entries.filter((e) => e.kind === 'sale'))
  s.weeklyExpensesDetail = summarize(entries.filter((e) => expenses.has(e.kind)))
  s.monthlyExpensesDetail = summarize(entries.filter((e) => e.kind === 'pay'))
  s.weeklyRevenue = sum(s.weeklyRevenueDetail)
  s.weeklyExpenses = sum(s.weeklyExpensesDetail)
  if (s.gameTime.week === 4) {
    s.lastCompletedMonthRevenue = s.monthlyRevenue
    s.lastCompletedMonthExpenses = s.monthlyExpenses
    s.consecutiveLossMonths = s.monthlyRevenue < s.monthlyExpenses ? s.consecutiveLossMonths + 1 : 0
    s.monthlyExpenses = s.monthlyRevenue = 0
  }
}

export function quantities(s: GameState) {
  const result: Quantities = {}
  for (const i of s.inventory) result[i.type] = (result[i.type] ?? 0) + i.quantity
  return result
}
export function resetAudit(s: GameState) {
  s.audit = { openingCash: s.cash, openingInventory: quantities(s), purchases: {}, consumed: {}, wasted: {} }
}
export function assertBooks(s: GameState) {
  const { assets, liabilities, equity } = balance(s)
  if (assets !== money(liabilities + equity)) throw new Error('资产负债不平衡')
  if (money(s.audit.openingCash + cashFlow(weekEntries(s, s.absoluteWeek)).net) !== s.cash)
    throw new Error('现金流不平衡')
  const stock = quantities(s)
  const { openingInventory, purchases, consumed, wasted } = s.audit
  const keys = Object.keys({
    ...stock,
    ...openingInventory,
    ...purchases,
    ...consumed,
    ...wasted,
  }) as (keyof Quantities)[]
  for (const key of keys) {
    if (
      (openingInventory[key] ?? 0) + (purchases[key] ?? 0) - (consumed[key] ?? 0) - (wasted[key] ?? 0) !==
      (stock[key] ?? 0)
    )
      throw new Error('库存不平衡 ' + key)
  }
}
export function assertWeek(s: GameState) {
  assertBooks(s)
  for (const m of s.merchantResults) {
    if (
      m.requestedOrders !== m.fulfilledOrders + m.cancelledOrders ||
      m.revenue !== money(m.fulfilledOrders * m.unitPrice)
    )
      throw new Error('商户履约结算异常 ' + m.merchantId)
  }
  if (s.merchantResults.reduce((v, m) => v + m.fulfilledOrders, 0) !== (s.fulfilledOrders.b2b || 0))
    throw new Error('B 端履约汇总不平衡')
  for (const r of s.lastWeekSales) {
    if (
      r.actualOrders !== (s.fulfilledOrders[r.channel] || 0) + (s.cancelledOrdersByChannel[r.channel] || 0) ||
      r.fulfilledOrders !== r.orders ||
      r.orders !== s.fulfilledOrders[r.channel]
    )
      throw new Error('履约数量不平衡 ' + r.channel)
  }
  if (money(s.lastWeekSales.reduce((v, r) => v + r.revenue, 0)) !== s.weeklyRevenue)
    throw new Error('营收不平衡')
}
