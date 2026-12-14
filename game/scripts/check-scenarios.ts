import { gameReducer as act } from '../src/core/GameReducer'
import { join, start, step } from '../tests/helpers'
import { encode, decode } from '../src/systems/SaveManager'
import { lossPlanDue, replenishment } from '../src/systems/Operations'
import { campaigns, neutral } from '../src/config/edition'
import { writeFileSync, mkdirSync } from 'node:fs'
import { join as filePath } from 'node:path'
import { createInitialState } from '../src/core/constants'
import type { GameState } from '../src/types'
const folder = process.argv[2]
if (folder) mkdirSync(folder, { recursive: true })
function out(s: GameState, name: string) {
  const json = encode({ ...s, talentSubsidyShown: true, tutorialDismissed: true })
  decode(json)
  if (folder) writeFileSync(filePath(folder, name + '.json'), json)
}
const supply = (s: GameState) =>
  act(s, { type: 'BATCH_PURCHASE_INGREDIENTS', payload: { items: replenishment(s, 5).items } })
let s = start()
for (let i = 1; i <= 12; i++) s = step(supply(s))
if (!lossPlanDue(s)) throw new Error('整改场景异常')
out(s, 'crisis')
s = act(createInitialState(1), { type: 'START_GAME', goal: 'local', lean: true })
for (let i = 1; i <= 80 && s.gamePhase === 'playing'; i++) {
  for (const f of s.shop.furniture)
    if (f.brokenCount) s = act(s, { type: 'REPAIR_FURNITURE', payload: { furnitureType: f.type } })
  if (lossPlanDue(s)) s = act(s, { type: 'RESCUE', payload: 'monitor' })
  s = step(supply(s))
}
console.log('local', s.gamePhase, s.absoluteWeek)
if ((s.gamePhase as string) !== 'victory') throw new Error('结局场景异常')
out(s, 'victory')
s = act(start(), { type: 'RESCUE', payload: 'platforms' })
for (let i = 0; i < 85 && s.totalRevenue < 500000; i++) {
  if (lossPlanDue(s)) s = act(s, { type: 'RESCUE', payload: 'monitor' })
  if (i === 1 || i === 2)
    s = act(s, { type: 'BUY_FURNITURE', payload: { furnitureType: i === 1 ? 'ac_store' : 'ac_kitchen' } })
  for (const e of s.employees)
    if (e.mood < 50 && s.stamina.current > 2)
      s = act(s, { type: 'TALK_TO_EMPLOYEE', payload: { employeeId: e.id } })
  for (const f of s.shop.furniture)
    if (f.brokenCount) s = act(s, { type: 'REPAIR_FURNITURE', payload: { furnitureType: f.type } })
  s = step(supply(s))
}
console.log('manager', s.totalRevenue, s.absoluteWeek, s.gameTime, s.consecutiveLossMonths)
if (s.totalRevenue < 500000) throw new Error('委托场景未解锁')
out(s, 'tools')
let checked = 0
const choices = Object.keys(campaigns) as (keyof typeof campaigns)[]
for (let seed = 1; seed <= 18; seed++) {
  let v = join(start(seed))
  v = act(v, { type: 'GET_BEER_LICENSE' })
  v = act(v, { type: 'TOGGLE_PLATFORM_DELEGATION', payload: { platformId: 'mt' } })
  for (let t = 0; t < 38 && v.gamePhase === 'playing'; t++) {
    if (lossPlanDue(v)) v = act(v, { type: 'RESCUE', payload: 'monitor' })
    const channel = t % 3 ? 'mt' : 'offline'
    if (t % 3 || seed % 2 === 0)
      v = act(v, {
        type: 'OUTSOURCE_CHANNEL',
        payload: { channel, outsourceType: t % 2 ? 'emergency' : 'longterm' },
      })
    const campaign = choices[(t + seed) % choices.length]
    v = act(v, {
      type: 'BEGIN_EXPERIMENT',
      a: neutral(),
      b: {
        delta: t % 2 ? 1 : -1,
        campaign: channel === 'offline' && campaign === 'shipping' ? 'meal' : campaign,
      },
      duration: 1,
      channel,
    })
    const started = !!v.ops.active
    if (started) checked++
    v = step(t % 7 ? supply(v) : v)
    if (started && v.ops.results[0]?.start !== t + 1) throw new Error('试卖未按期归档')
    if (t % 4 === 0) v = decode(encode(v))
  }
}
console.log('experiments stress runs', checked)
