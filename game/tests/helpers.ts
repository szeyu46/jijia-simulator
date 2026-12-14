import { createInitialState, INGREDIENT_CONFIG_MAP } from '../src/core/constants'
import { gameReducer } from '../src/core/GameReducer'
import { refreshForecasts } from '../src/systems/OrderSystem'
import { unitPrice } from '../src/systems/InventorySystem'
import type { GameState, IngredientType, Quantities } from '../src/types'
export const start = (seed = 46) => gameReducer(createInitialState(seed), { type: 'START_GAME' })
export function buy(s: GameState, quantities: Quantities) {
  const items = (Object.keys(quantities) as IngredientType[]).map((ingredientType) => {
    const channel = INGREDIENT_CONFIG_MAP.get(ingredientType)?.officialPrice
      ? ('official' as const)
      : ('wholesale' as const)
    return {
      ingredientType,
      channel,
      quantity: quantities[ingredientType]!,
      unitPrice: unitPrice(s, ingredientType, channel),
    }
  })
  return gameReducer(s, { type: 'BATCH_PURCHASE_INGREDIENTS', payload: { items } })
}
export const join = (s: GameState) => gameReducer(s, { type: 'JOIN_PLATFORM', payload: { platformId: 'mt' } })
export function contract(s: GameState, n: number, index = 0) {
  const m = s.b2bMerchants[index]
  Object.assign(m, {
    isActive: true,
    discovered: true,
    currentWeekOrders: n,
    contractEnd: s.absoluteWeek + 12,
  })
  refreshForecasts(s)
  return m
}
export const step = (s: GameState) => gameReducer(s, { type: 'ADVANCE_WEEK' })
