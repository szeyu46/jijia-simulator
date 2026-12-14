import { createInitialState } from '../src/core/constants'
import { gameReducer as act } from '../src/core/GameReducer'
import { replenishment } from '../src/systems/Operations'
import type { PlatformId } from '../src/types'
import { writeFileSync } from 'node:fs'

export function starter(seed: number, channels: PlatformId[], lean: boolean, weeks: number, auto = false) {
  let s = act(createInitialState(seed), { type: 'START_GAME', goal: lean ? 'local' : 'growth', lean })
  for (const platformId of channels) s = act(s, { type: 'JOIN_PLATFORM', payload: { platformId } })
  const record = []
  let stopped = 0
  for (let w = 1; w <= weeks && s.gamePhase === 'playing'; w++) {
    if (s.consecutiveLossMonths >= 3) s = act(s, { type: 'RESCUE', payload: 'monitor' })
    if (lean && w > 12)
      for (const f of s.shop.furniture)
        if (f.brokenCount) s = act(s, { type: 'REPAIR_FURNITURE', payload: { furnitureType: f.type } })
    if (auto && s.totalRevenue >= 300000 && !s.ops.autoBuy)
      s = act(s, { type: 'CONFIGURE_TOOLS', payload: { autoBuy: true, limit: 45000 } })
    if (!s.ops.autoBuy) {
      const { items } = replenishment(s, 5)
      if (items.length) s = act(s, { type: 'BATCH_PURCHASE_INGREDIENTS', payload: { items } })
    }
    const old = s.absoluteWeek
    s = act(s, { type: 'ADVANCE_WEEK' })
    if (old === s.absoluteWeek) {
      stopped++
      break
    }
    if (w % 4 === 0) record.push(Math.round(s.lastCompletedMonthRevenue - s.lastCompletedMonthExpenses))
  }
  return {
    seed,
    mode: lean ? '社区单店' : channels.join('+') || '标准单店',
    cash: s.cash,
    weeks: s.absoluteWeek - 1,
    record,
    end: s.gamePhase,
    loss: s.consecutiveLossMonths,
    stopped,
  }
}
const results = []
for (let seed = 1; seed <= Number(process.argv[2] || 100); seed++) {
  for (const platforms of [[], ['jd'], ['sg'], ['mt'], ['mt', 'sg'], ['jd', 'sg', 'mt']] as PlatformId[][])
    results.push(starter(seed, platforms, false, 12))
  results.push(starter(seed, [], true, 80, true))
}
for (const name of new Set(results.map((r) => r.mode))) {
  const a = results.filter((x) => x.mode === name)
  console.log(
    name,
    a.length,
    '第3月盈利',
    a.filter((r) => r.record[2] > 0).length,
    '均值',
    Math.round(a.reduce((n, r) => n + r.record[2], 0) / a.length),
    '通关',
    a.filter((x) => x.end === 'victory').length,
    '清算',
    a.filter((x) => x.end === 'game_over').length,
    '预算中止',
    a.filter((x) => x.stopped).length,
  )
}
writeFileSync(process.argv[3] || 'openings.json', JSON.stringify(results))
