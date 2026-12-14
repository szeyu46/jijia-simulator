import type { GameState, GameTime } from '../types'
import {
  ACQUISITION_WEEKS,
  VICTORY_BRAND_AWARENESS,
  VICTORY_REVENUE_THRESHOLD,
  VICTORY_MONTHLY_REVENUE,
  VICTORY_PATENTED_RECIPES,
  VICTORY_RECIPE_MIN_SCORE,
  VICTORY_STORE_COUNT,
} from './constants'
import { closeOperations, freeCash, runTools, lossPlanDue } from '../systems/Operations'
import { finishLots } from '../systems/Experiments'
import { closeMarket } from '../systems/MarketSystem'
import { goals } from '../config/edition'
import { signature } from '../systems/RecipeSystem'
import { ageStock } from '../systems/InventorySystem'
import { assertWeek, accrueCosts, closeBooks, resetAudit, settleLoans } from '../systems/FinanceSystem'
import { planContract } from '../systems/B2BSystem'
import { syncEvents, updateAudience } from '../systems/MarketingSystem'
import { produce } from '../systems/ProductionSystem'
import { feedback, finishPlatforms } from '../systems/PlatformSystem'
import { finishStaff } from '../systems/PersonnelSystem'
import { incidents, milestones, monthlyRanking } from '../systems/BrandSystem'
import { refreshForecasts } from '../systems/OrderSystem'
import { setPrices } from '../systems/DemandSystem'

export { kitchenCapacity as calculateKitchenCapacity } from '../systems/PersonnelSystem'

export function patentCount(s: GameState) {
  return new Set(
    s.recipes
      .filter((r) => r.isPatented && r.score >= VICTORY_RECIPE_MIN_SCORE)
      .map((r) => signature(r.sauces)),
  ).size
}
export function checkVictoryConditions(s: GameState) {
  const o = s.ops
  if (o.won) return false
  switch (s.goal) {
    case 'local':
      return s.storeCount === 1 && o.streak >= 12 && o.profiles[2].loyalty >= 0.35
    case 'delivery':
      return (
        o.lastDelivery >= 5000 &&
        s.lastCompletedMonthRevenue > s.lastCompletedMonthExpenses &&
        s.totalRevenue > s.totalExpenses &&
        s.platforms.every((p) => p.isJoined && !p.isSuspended && p.rating >= 4.8)
      )
    case 'supply':
      return (
        o.strategic.length >= 8 &&
        o.lastContract >= s.lastCompletedMonthRevenue * 0.5 &&
        s.lastCompletedMonthRevenue > s.lastCompletedMonthExpenses
      )
    case 'famous':
      return (
        s.brandAwareness >= 90 &&
        s.privateDomains.reduce((a, d) => a + d.followerCount, 0) >= 1200 &&
        patentCount(s) >= 1
      )
    case 'freedom':
      return freeCash(s) >= 3000000 && s.totalRevenue - s.totalExpenses >= 3000000
    case 'legacy':
      return s.absoluteWeek >= 480 && o.streak >= 6
  }
  if (s.goal === 'acquisition')
    return (
      s.acquiredBrand &&
      s.acquiredBrandWeek !== null &&
      s.absoluteWeek - s.acquiredBrandWeek + 1 >= ACQUISITION_WEEKS &&
      s.cash >= 0
    )
  return (
    s.totalRevenue >= VICTORY_REVENUE_THRESHOLD &&
    (s.brandAwareness >= VICTORY_BRAND_AWARENESS || (s.brandAwareness >= 40 && o.streak >= 3)) &&
    s.storeCount >= VICTORY_STORE_COUNT &&
    s.lastCompletedMonthRevenue >= VICTORY_MONTHLY_REVENUE &&
    patentCount(s) >= VICTORY_PATENTED_RECIPES
  )
}
export function checkDefeatConditions(s: GameState) {
  return !!s.endReason
}

// Ledger entries and forecasts are immutable. Copy the append-only array, not its entire history.
export function draft(state: GameState): GameState {
  const { ledger, channelOrderForecasts, lastWeekSales, lastWeekNotes, lastAudit, ...rest } = state
  return {
    ...structuredClone(rest),
    ledger: ledger.slice(),
    channelOrderForecasts,
    lastWeekSales,
    lastWeekNotes,
    lastAudit,
  }
}
function nextTime(t: GameTime): GameTime {
  const roll = t.week === 4
  return {
    year: t.year + Number(roll && t.month === 12),
    month: (roll ? (t.month % 12) + 1 : t.month) as GameTime['month'],
    week: ((t.week % 4) + 1) as GameTime['week'],
  }
}
export function prepareWeek(s: GameState) {
  syncEvents(s)
  for (const m of s.b2bMerchants) planContract(s, m)
  setPrices(s)
  refreshForecasts(s)
}
export function advanceWeek(state: GameState): GameState {
  if (state.gamePhase !== 'playing') return state
  const stop = (reason: string) => ({
    ...state,
    notifications: [reason],
    ops: { ...state.ops, lastNotice: reason },
  })
  if (lossPlanDue(state)) return stop('请在经营周报选择本月整改计划，或选择自主整改继续营业')
  const s = draft(state)
  s.notifications = []
  s.ops.lastNotice = ''
  const block = runTools(s)
  if (block) return stop(block + '，本周未推进。请调整委托或关闭自动采购。')
  syncEvents(s)
  const r = produce(s)
  closeMarket(s, r.plans)
  incidents(s, r)
  ageStock(s)
  accrueCosts(s, r.cooked)
  feedback(s, r)
  updateAudience(s, r.sold, r.demand)
  finishPlatforms(s)
  finishLots(s, r.lots)
  monthlyRanking(s, r)
  finishStaff(s, r.cooked, r.served, r.packed)
  milestones(s)
  closeBooks(s)
  settleLoans(s)
  closeOperations(s, r)
  if (checkDefeatConditions(s)) {
    s.gamePhase = 'game_over'
  } else if (checkVictoryConditions(s)) {
    s.gamePhase = 'victory'
    s.currentTitle = goals[s.goal][0]
    s.ops.winWeek = s.absoluteWeek
    if (!s.titles.includes(s.currentTitle)) s.titles.push(s.currentTitle)
  }
  if (s.gamePhase !== 'playing') s.pendingBankruptcyStory = null
  assertWeek(s)
  s.lastWeekNotes = [...s.notifications]
  s.lastAudit = s.audit
  s.absoluteWeek++
  s.gameTime = nextTime(s.gameTime)
  s.weekPhase = 'review'
  s.stamina.current = s.stamina.max - (s.ops.lean ? 3 : 0)
  s.weeklyProcurementCost = 0
  s.platformOperationStaminaUsed = s.privateDomainOperationStaminaUsed = false
  for (const channel in s.outsourcing)
    if (s.outsourcing[channel] === 'emergency') delete s.outsourcing[channel]
  resetAudit(s)
  prepareWeek(s)
  return s
}

export function runMonth(state: GameState) {
  let s = state
  if (s.gamePhase !== 'playing' || s.storeCount < 3 || !s.ops.manager || !s.ops.autoBuy) return s
  const weeks = 5 - s.gameTime.week
  function pause(message: string) {
    const note = '托管暂停 · ' + message
    return { ...s, notifications: [note], ops: { ...s.ops, lastNotice: note } }
  }
  for (let i = 0; i < weeks; i++) {
    if (s.activeLoans.some((l) => l.dueWeek <= s.absoluteWeek + 1))
      return pause('下周初有借款到期，请核对现金余额')
    if (s.shop.furniture.some((f) => f.brokenCount)) return pause('请先在店铺装潢修理设备')
    if (s.pendingBankruptcyStory) return pause('请查看资金周转提醒')
    if (s.ops.active) return pause('请先完成本次试卖')
    if (s.employees.some((e) => e.mood < 30)) return pause('有员工心情低于 30，请查看店员管理')
    if (s.inventory.some((i) => i.remainingShelfLife <= 0)) return pause('存在到期原料，请先在采购页处理')
    if (s.platforms.some((p) => p.isSuspended)) return pause('外卖平台处于停业期，请手动处理本周')
    if (s.b2bMerchants.some((m) => m.isActive && m.contractEnd === s.absoluteWeek + 1))
      return pause('有商户合同即将到期，请核对履约安排')
    const previous = s.absoluteWeek
    s = advanceWeek(s)
    if (s.absoluteWeek === previous || s.gamePhase !== 'playing') break
    if (s.lastFoodIncident.occurred) return pause('上周出现食品安全事件，请核对库存和赔偿')
    if (s.merchantResults.some((m) => m.cancelledOrders > 0))
      return pause('上周有合同缺交，请检查订单和生产优先级')
    if (s.weeklyRevenue < s.weeklyExpenses) return pause('上周出现亏损，请查看利润复盘')
  }
  return s
}
