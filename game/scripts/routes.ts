import { writeFileSync } from 'node:fs'
import type { GameAction } from '../src/core/GameAction'
import { createInitialState } from '../src/core/constants'
import { gameReducer } from '../src/core/GameReducer'
import { lossPlanDue, replenishment } from '../src/systems/Operations'
import { decode, encode } from '../src/systems/SaveManager'
import { money } from '../src/core/RandomEngine'
import { simulate } from './simulate'

function contracts(seed: number) {
  let s = createInitialState(seed)
  const act = (a: GameAction) => {
    s = gameReducer(s, a)
  }
  act({ type: 'START_GAME', goal: 'supply', lean: true })
  act({ type: 'SET_PRIORITY', payload: { strategy: 'contract' } })
  act({ type: 'SET_OFFER', channel: 'offline', offer: { campaign: 'none', delta: 1 } })
  let maxShare = 0
  for (let w = 1; w <= 180 && s.gamePhase === 'playing'; w++) {
    if (s.ops.lean && s.ops.strategic.length >= 7) {
      act({ type: 'RESCUE', payload: 'normal' })
      act({ type: 'HIRE_INTERN' })
      act({ type: 'ASSIGN_POSITION', payload: { employeeId: s.employees.at(-1)!.id, position: 'cashier' } })
    }
    if (lossPlanDue(s)) act({ type: 'RESCUE', payload: 'monitor' })
    if (w === 2 || w === 3)
      act({ type: 'BUY_FURNITURE', payload: { furnitureType: w === 2 ? 'ac_store' : 'ac_kitchen' } })
    for (const f of s.shop.furniture)
      if (f.brokenCount) act({ type: 'REPAIR_FURNITURE', payload: { furnitureType: f.type } })
    if (s.b2bMerchants.some((m) => !m.discovered && m.unlockWeek <= w) && s.stamina.current >= 3)
      act({ type: 'EXPAND_B2B' })
    for (const m of s.b2bMerchants)
      if (m.discovered && !m.isActive && !m.cooldownWeeksLeft)
        act({ type: 'SIGN_B2B_CONTRACT', payload: { merchantType: m.type, negotiate: true } })
    for (const e of s.employees)
      if (e.mood < 55 && s.stamina.current > 1)
        act({ type: 'TALK_TO_EMPLOYEE', payload: { employeeId: e.id } })
    if (s.totalRevenue >= 300000 && !s.ops.autoBuy)
      act({ type: 'CONFIGURE_TOOLS', payload: { autoBuy: true, buffer: 10 } })
    if (!s.ops.autoBuy) {
      const { items } = replenishment(s, 10)
      if (items.length) act({ type: 'BATCH_PURCHASE_INGREDIENTS', payload: { items } })
    }
    act({ type: 'ADVANCE_WEEK' })
    if (s.absoluteWeek !== w + 1) throw new Error('整改或预算未处理')
    if (w % 4 === 0) {
      maxShare = Math.max(maxShare, s.ops.lastContract / Math.max(1, s.lastCompletedMonthRevenue))
      s = decode(encode(s))
    }
  }
  return {
    seed,
    goal: s.goal,
    weeks: s.absoluteWeek - 1,
    result: s.gamePhase,
    profit: money(s.totalRevenue - s.totalExpenses),
    contracts: s.ops.strategic.length,
    maxShare,
  }
}
const runs = []
for (let seed = 1; seed <= Number(process.argv[2] || 3); seed++) {
  runs.push(contracts(seed))
  for (const goal of ['delivery', 'famous', 'freedom', 'legacy'] as const) {
    const { weeks, result, profit, reason } = simulate(
      seed,
      goal === 'delivery' ? 1 : 3,
      goal === 'delivery' ? 180 : goal === 'famous' ? 220 : goal === 'legacy' ? 540 : 640,
      false,
      goal,
    )
    runs.push({ seed, goal, weeks, result, profit, reason })
  }
}
console.table(runs)
writeFileSync(process.argv[3] || 'benchmarks/routes.json', JSON.stringify(runs))
