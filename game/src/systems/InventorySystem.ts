import type { GameState, IngredientType, ProcurementChannel, Quantities, InventoryItem } from '../types'
import { getShelfLife, INGREDIENT_CONFIG_MAP } from '../core/constants'
import { money, stream } from '../core/RandomEngine'
import { post } from './FinanceSystem'

export type Purchase = {
  ingredientType: IngredientType
  quantity: number
  channel: ProcurementChannel
  unitPrice: number
}
export const usable = (i: InventoryItem) => i.remainingShelfLife > 0 || !!i.useExpired
export function officialDiscount(revenue: number) {
  // Preferred supplier terms start at the first chain revenue milestone.
  const steps = Math.floor(revenue / 175000) + (revenue >= 500000 ? 5 : 0)
  return Math.min(70, steps * 7) / 1000
}
export function unitPrice(s: GameState, type: IngredientType, channel: ProcurementChannel) {
  const cfg = INGREDIENT_CONFIG_MAP.get(type)
  if (!cfg) return 0
  const surge = s.ops.event === 'supply' && type === 'chicken_rack' ? 1.08 : 1
  if (channel === 'official') {
    const loyalty = officialDiscount(s.totalRevenue)
    return money((cfg.officialPrice ?? 0) * (1 - loyalty) * surge)
  }
  if (channel !== 'wholesale' || !cfg.otherPriceRange) return 0
  const [min, max] = cfg.otherPriceRange
  return money((min + stream(s, 'market/' + type)() * (max - min)) * surge)
}
export function quote(items: Purchase[]) {
  const discounted = items.map((i) => (i.quantity >= 1200 ? 0.88 : i.quantity >= 800 ? 0.93 : 1))
  const lines = items.map((i) => money(i.quantity * i.unitPrice))
  const subtotal = (values: number[]) => money(values.reduce((a, b) => a + b, 0))
  const separate = lines.map((v, i) => money(v * discounted[i]))
  // Use the cheaper offer for the whole order, without stacking discounts.
  const basket = subtotal(lines) >= 12000 ? lines.map((v) => money(v * 0.95)) : null
  const costs = basket && subtotal(basket) < subtotal(separate) ? basket : separate
  return { costs, total: subtotal(costs) }
}

export function purchase(s: GameState, items: Purchase[]) {
  if (!items.length || s.stamina.current < 1) return
  for (const i of items) {
    const type = i.ingredientType
    if (
      !Number.isSafeInteger(i.quantity) ||
      i.quantity < 1 ||
      i.unitPrice <= 0 ||
      i.unitPrice !== unitPrice(s, type, i.channel) ||
      (type === 'beer' && !s.hasBeerLicense) ||
      (type === 'self_sauce' && (!s.activeRecipeId || s.isFranchisePeriod)) ||
      (type === 'official_sauce' && !s.isFranchisePeriod)
    ) {
      s.notifications.push('采购未生效，请检查数量、渠道、报价和经营许可')
      return
    }
  }
  const { costs, total } = quote(items)
  if (total > s.cash) return
  s.stamina.current--
  s.weeklyProcurementCost = money(s.weeklyProcurementCost + total)
  items.forEach(({ ingredientType: type, quantity, channel }, i) => {
    s.inventory.push({
      type,
      quantity,
      channel,
      cost: costs[i],
      remainingShelfLife: getShelfLife(type, s.gameTime.month),
    })
    s.audit.purchases[type] = (s.audit.purchases[type] ?? 0) + quantity
  })
  post(s, 'stock', '采购原料', total)
  s.notifications.push('采购入库，已付 ' + total + ' 元')
}
export function discard(s: GameState, item: InventoryItem) {
  post(s, 'loss', '库存报损', item.cost)
  s.audit.wasted[item.type] = (s.audit.wasted[item.type] || 0) + item.quantity
  item.quantity = item.cost = 0
}

// Expired stock is quarantined for one decision week. Consent never resets its age.
export function ageStock(s: GameState) {
  let expired = 0
  for (const item of s.inventory) {
    if (!item.quantity) continue
    if (item.remainingShelfLife <= 0) discard(s, item)
    else if (--item.remainingShelfLife === 0) expired += item.quantity
  }
  s.inventory = s.inventory.filter((i) => i.quantity > 0)
  if (expired) s.notifications.push(expired + ' 份原料已过期并隔离。未处理的批次将在下次结算报损。')
}

export function stockRoom(s: GameState) {
  const byType = new Map<IngredientType, InventoryItem[]>()
  const available: Quantities = {}
  for (const i of s.inventory.filter(usable).sort((a, b) => a.remainingShelfLife - b.remainingShelfLife)) {
    if (!byType.has(i.type)) byType.set(i.type, [])
    byType.get(i.type)!.push(i)
    available[i.type] = (available[i.type] || 0) + i.quantity
  }
  // Reserve a complete basket before touching any of its batches.
  return (needs: Quantities, requested: number) => {
    let count = requested,
      cost = 0,
      freshness = 0,
      units = 0,
      unsafe = 0,
      risky = false
    const types = Object.keys(needs) as IngredientType[]
    for (const t of types) count = Math.min(count, Math.floor((available[t] || 0) / needs[t]!))
    if (count > 0)
      for (const t of types) {
        let left = count * needs[t]!
        available[t]! -= left
        s.audit.consumed[t] = (s.audit.consumed[t] || 0) + left
        let expired = 0
        const cfg = INGREDIENT_CONFIG_MAP.get(t)!
        for (const batch of byType.get(t)!) {
          if (!batch.quantity) continue
          const qty = Math.min(left, batch.quantity)
          const value = money((batch.cost * qty) / batch.quantity)
          cost += value
          batch.cost = money(batch.cost - value)
          batch.quantity -= qty
          left -= qty
          if (batch.remainingShelfLife <= 0) expired += qty
          const wholesale = batch.channel === 'wholesale' && cfg.hasInspectionRisk
          risky ||= wholesale
          units += qty
          freshness +=
            qty *
            (batch.remainingShelfLife <= 0
              ? 0
              : (0.65 + 0.35 * Math.min(1, batch.remainingShelfLife / cfg.shelfLife)) *
                (wholesale ? 0.86 : 1))
          if (!left) break
        }
        unsafe = Math.max(unsafe, Math.ceil(expired / needs[t]!))
      }
    return { count, cost: money(cost), freshness: units ? freshness / units : 1, unsafe, risky }
  }
}
