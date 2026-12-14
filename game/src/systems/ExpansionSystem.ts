import type { GameState } from '../types'
import {
  SHOP_CONFIG,
  STORE_EXPANSION_COSTS,
  REQUIRED_FURNITURE_TYPES,
  PLATFORM_CONFIGS,
} from '../core/constants'
import { post } from './FinanceSystem'
import { leave } from './PlatformSystem'

export function independenceAllowed(s: GameState) {
  return (
    s.isFranchisePeriod &&
    s.stamina.current >= 1 &&
    s.recipes.some((r) => r.id === s.activeRecipeId && r.isPatented && r.score >= 8)
  )
}
export function independent(s: GameState) {
  if (!independenceAllowed(s)) return
  s.isFranchisePeriod = false
  s.leftFranchise = true
  s.stamina.current--
  const refund = s.deposits
  for (const p of s.platforms) {
    leave(s, p)
    p.rating = 3
    p.deposit = PLATFORM_CONFIGS.find((item) => item.id === p.id)!.deposit
  }
  s.brandAwareness = Math.max(0, s.brandAwareness - 15)
  s.notifications.push('已独立经营，退回保证金 ' + refund + ' 元。请重新入驻平台并采购自研拌料。')
}
export const branchCost = (s: GameState): number | undefined => STORE_EXPANSION_COSTS[s.storeCount - 1]
export const branchRent = 6000
export function openBranch(s: GameState) {
  const cost = branchCost(s)
  if (!cost || s.cash < cost || s.stamina.current < 2) return
  post(s, 'invest', '开设第 ' + (s.storeCount + 1) + ' 家店', cost)
  s.storeCount++
  s.stamina.current -= 2
  s.branchWeeks.push(s.absoluteWeek)
  s.shop.maxCustomers += SHOP_CONFIG.initialMaxCustomers
  s.shop.maxStaff += SHOP_CONFIG.initialMaxStaff
  s.shop.rent += branchRent
  for (const type of REQUIRED_FURNITURE_TYPES) {
    const f = s.shop.furniture.find((f) => f.type === type)
    if (f) f.count++
    else s.shop.furniture.push({ type, count: 1 })
  }
  s.notifications.push('分店开业，客流逐步增长，请安排全店排班与备货')
}
