import { test } from 'node:test'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { gameReducer as act } from '../src/core/GameReducer'
import { createInitialState } from '../src/core/constants'
import { checkVictoryConditions } from '../src/core/GameEngine'
import { money } from '../src/core/RandomEngine'
import { assertBooks } from '../src/systems/FinanceSystem'
import { decode, encode } from '../src/systems/SaveManager'
import { allocation } from '../src/systems/MarketSystem'
import { financialView, freeCash, replenishment, lossPlanDue } from '../src/systems/Operations'
import { campaigns, neutral, type Offer, type Channel } from '../src/config/edition'
import { start, step, join, buy } from './helpers'
import type { GameState } from '../src/types'
const lean = (seed = 46) => act(createInitialState(seed), { type: 'START_GAME', lean: true, goal: 'local' })
const supply = (s: GameState) =>
  act(s, { type: 'BATCH_PURCHASE_INGREDIENTS', payload: { items: replenishment(s, 18).items } })
const offer = (campaign: Offer['campaign'], delta = 0): Offer => ({ campaign, delta })
const begin = (s: GameState, channel: Channel = 'offline', duration: 1 | 2 | 4 = 2, b = offer('meal')) =>
  act(s, { type: 'BEGIN_EXPERIMENT', channel, a: neutral(), b, duration })
const round = (s: GameState) => decode(encode(s))

test('V2.0 实际网页存档能继续经营，新版存档可以再次读取', () => {
  const old = readFileSync(new URL('./fixtures/v2-week3.json', import.meta.url), 'utf8')
  const s = decode(old)
  assert.equal(s.absoluteWeek, 3)
  assert.equal(s.cash, JSON.parse(old).state.cash)
  assert.deepEqual(s.ledger, JSON.parse(old).state.ledger)
  assert.equal(round(step(supply(s))).absoluteWeek, 4)
})
test('社区店由老板收银，转店保留原工资和人员，单周限调整一次', () => {
  const s = lean()
  assert.equal(s.employees.length, 1)
  assert.equal(s.stamina.current, 7)
  assert.equal(financialView(s).fixed, s.employees[0].salary / 4)
  assert.ok(financialView(s).orders > financialView(start()).orders)
  const v = step(supply(s))
  assert.ok(v.fulfilledOrders.offline)
  assert.equal(v.stamina.current, 7)
  assert.equal(act(v, { type: 'OPEN_BRANCH' }).storeCount, 1)
  const switched = act(v, { type: 'RESCUE', payload: 'normal' })
  assert.equal(switched.ops.lean, false)
  assert.equal(act(switched, { type: 'RESCUE', payload: 'community' }).ops.lean, false)
  const normal = act(start(), { type: 'RESCUE', payload: 'community' })
  assert.equal(normal.employees.length, 4)
  assert.equal(normal.stamina.current, 7)
})
test('连续三个月亏损可自主整改，第四个月重新检查，继续营业', () => {
  let s = start()
  for (let i = 0; i < 12; i++) s = step(supply(s))
  assert.equal(s.gamePhase, 'playing')
  assert.equal(s.consecutiveLossMonths, 3)
  assert.ok(lossPlanDue(s))
  const held = step(s)
  assert.equal(held.absoluteWeek, 13)
  assert.deepEqual(held.ledger, s.ledger)
  s = act(held, { type: 'RESCUE', payload: 'monitor' })
  assert.equal(lossPlanDue(s), false)
  for (let i = 0; i < 4; i++) s = step(supply(s))
  assert.ok(lossPlanDue(s))
  assert.equal(s.ops.history.length, 16)
  const next = act(s, { type: 'RESCUE', payload: 'platforms' })
  assert.ok(next.platforms.every((p) => p.isJoined))
  assert.equal(lossPlanDue(next), false)
  assertBooks(round(next))
})
test('周转只可申请一次，净现金不变，24 周到期如数还款', () => {
  let s = start()
  assert.equal(act(s, { type: 'RESCUE', payload: 'aid' }).cash, s.cash)
  s.consecutiveLossMonths = 2
  const base = freeCash(s)
  const aid = act(s, { type: 'RESCUE', payload: 'aid' })
  assert.equal(aid.cash, s.cash + 30000)
  assert.equal(freeCash(aid), base)
  s = act(aid, { type: 'RESCUE', payload: 'aid' })
  assert.equal(s.activeLoans.length, 1)
  assert.equal(s.activeLoans[0].dueWeek, 25)
  for (let i = 1; i <= 24; i++) {
    if (lossPlanDue(s)) s = act(s, { type: 'RESCUE', payload: 'monitor' })
    s = step(supply(s))
  }
  assert.equal(s.absoluteWeek, 25)
  assert.equal(s.activeLoans.length, 0)
  assert.ok(s.ledger.some((e) => e.amount === -30000 && e.kind === 'loan'))
  assertBooks(round(s))
})
function earnUntil(minimum: number) {
  let s = act(start(), { type: 'RESCUE', payload: 'platforms' })
  for (let i = 0; i < 60 && s.totalRevenue < minimum; i++) {
    if (lossPlanDue(s)) s = act(s, { type: 'RESCUE', payload: 'monitor' })
    if (i === 1 || i === 2)
      s = act(s, { type: 'BUY_FURNITURE', payload: { furnitureType: i === 1 ? 'ac_store' : 'ac_kitchen' } })
    for (const e of s.employees)
      if (e.mood < 50 && s.stamina.current > 2)
        s = act(s, { type: 'TALK_TO_EMPLOYEE', payload: { employeeId: e.id } })
    for (const f of s.shop.furniture)
      if (f.brokenCount) s = act(s, { type: 'REPAIR_FURNITURE', payload: { furnitureType: f.type } })
    const { items } = replenishment(s, 5)
    s = step(act(s, { type: 'BATCH_PURCHASE_INGREDIENTS', payload: { items } }))
  }
  assert.ok(s.totalRevenue >= minimum)
  return round(s)
}
test('按营收解锁，超限暂停，已有库存不重复采购，费用与手动采购一致', () => {
  const enable = {
    type: 'CONFIGURE_TOOLS',
    payload: { autoBuy: true, template: true, manager: true, buffer: 5, limit: 1 },
  } as const
  assert.equal(act(start(), enable).ops.autoBuy, false)
  assert.equal(act(earnUntil(100000), enable).ops.template, true)
  const s = earnUntil(300000)
  const low = act(s, enable)
  assert.equal(low.ops.manager, false)
  assert.ok(low.ops.autoBuy)
  assert.equal(step(low).absoluteWeek, s.absoluteWeek)
  assert.equal(step(low).cash, s.cash)
  const funded = act(low, { type: 'CONFIGURE_TOOLS', payload: { limit: 30000 } })
  const manual = act(s, { type: 'BATCH_PURCHASE_INGREDIENTS', payload: { items: replenishment(s, 5).items } })
  const assisted = step(funded)
  assert.equal(assisted.absoluteWeek, s.absoluteWeek + 1)
  assert.equal(assisted.cash, step(manual).cash)
  assert.deepEqual(assisted.lastAudit?.purchases, step(manual).lastAudit?.purchases)
  assert.equal(replenishment(manual, 5).total, 0)
  assert.equal(step({ ...funded, stamina: { max: 10, current: 0 } }).absoluteWeek, s.absoluteWeek)
})
test('店长按周计费，托管仅限连锁，试卖期间暂停', () => {
  let s = earnUntil(500000)
  for (const f of s.shop.furniture)
    if (f.brokenCount) s = act(s, { type: 'REPAIR_FURNITURE', payload: { furnitureType: f.type } })
  for (let i = s.inventory.length - 1; i >= 0; i--)
    if (s.inventory[i].remainingShelfLife <= 0)
      s = act(s, { type: 'DISCARD_EXPIRED', payload: { inventoryIndex: i } })
  if (lossPlanDue(s)) s = act(s, { type: 'RESCUE', payload: 'monitor' })
  s = act(s, { type: 'CONFIGURE_TOOLS', payload: { autoBuy: true, manager: true } })
  const week = s.absoluteWeek
  assert.equal(act(s, { type: 'RUN_MONTH' }).absoluteWeek, week)
  assert.equal(step(s).ops.lastCosts['店长津贴'], 550)
  s.storeCount = 3
  s.branchWeeks = [1, 1]
  assert.equal(act(begin(s), { type: 'RUN_MONTH' }).absoluteWeek, week)
  const r = act(s, { type: 'RUN_MONTH' })
  assert.ok(r.absoluteWeek > week && r.absoluteWeek <= week + 5 - s.gameTime.week)
  assert.equal(r.ops.history.at(-1)?.week, r.absoluteWeek - 1)
})
test('商圈需求守恒，份额与订单对账，竞争对手会调价和复业', () => {
  let s = join(start())
  const initial = allocation(s, 'offline').exp
  for (const rival of s.ops.rivals) rival.price = 9
  assert.ok(allocation(s, 'offline').exp < initial)
  s.ops.rivals[0].pause = 2
  for (let w = 1; w <= 16; w++) {
    s = step(supply(s))
    const o = s.ops
    assert.equal(o.lastMarket, o.lastSold + o.lastUnserved + o.rivals.reduce((n, r) => n + r.sold, 0))
    assert.equal(
      o.lastSold,
      o.profiles.reduce((n, r) => n + r.sold, 0),
    )
    assert.ok(o.profiles.every((p) => p.sold <= p.wanted && p.wanted <= p.potential))
    if (w === 1) assert.equal(o.rivals[0].sold, 0)
    if (w === 2) assert.equal(o.rivals[0].action, '重整开业')
    assertBooks(round(s))
  }
})
test('小数报损可读档，营收和成本变动可精确解释每周利润', () => {
  let s = buy(start(), { chicken_rack: 2000, kelp: 311 })
  for (let i = 0; i < 6; i++) s = step(s)
  const o = s.ops,
    prev = o.history.at(-2)!,
    last = o.history.at(-1)!
  const sum = (obj: Record<string, number>) => Object.values(obj).reduce((n, c) => n + c, 0)
  assert.equal(
    money(last.profit - prev.profit),
    money(last.sales - prev.sales + sum(o.previousCosts) - sum(o.lastCosts)),
  )
  assert.ok(o.history.some((h) => h.spoilage > 0))
  assert.deepEqual(round(s).ops.history, o.history)
})
test('加盟价格边界、渠道限制、重复方案与并行试卖均有拦截', () => {
  const s = start()
  assert.equal(begin(s, 'mt').ops.active, null)
  for (const b of [offer('meal', 2), offer('shipping'), neutral()])
    assert.equal(begin(s, 'offline', 1, b).ops.active, null)
  const t = begin(join(s))
  assert.equal(begin(t, 'mt').ops.active?.channel, 'offline')
  const locked = act(t, { type: 'SET_OFFER', channel: 'offline', offer: offer('trial') })
  assert.deepEqual(locked.ops.offers.offline, neutral())
  assert.equal(act(t, { type: 'END_EXPERIMENT' }).ops.results.length, 0)
})
test('每种价格活动的两组销量、让利和贡献与真实销售一致', () => {
  for (const key of Object.keys(campaigns) as Offer['campaign'][]) {
    for (const seed of [1, 17, 42]) {
      const s = begin(join(start(seed)), 'mt', 1, offer(key, 1))
      const v = step(supply(s))
      const { a, b } = v.ops.results[0]
      const sale = v.lastWeekSales.find((x) => x.channel === 'mt')!
      assert.equal(a.views, b.views)
      assert.equal(a.orders + b.orders, sale.actualOrders)
      assert.equal(a.sold + b.sold, sale.orders)
      assert.equal(money(a.net + b.net), sale.revenue)
      assert.equal(money(a.contribution + b.contribution), sale.contribution)
      if (key === 'influencer') {
        assert.equal(b.expense, 240)
        assert.equal(v.ops.lastCosts['达人探店'], 240)
      } else if (key !== 'none') assert.ok(b.discount > 0, key)
      assert.equal(v.ops.active, null)
      assert.deepEqual(v.ops.offers.mt, neutral())
      assertBooks(round(v))
    }
  }
})
test('四周试卖可读档续跑、提前停止、选择常驻方案，结果仅保留六轮', () => {
  let s = begin(lean(), 'offline', 4, offer('return', 1))
  s = step(supply(s))
  assert.equal(s.ops.active?.elapsed, 1)
  const stop = act(round(s), { type: 'END_EXPERIMENT' })
  assert.ok(stop.ops.results[0].stopped)
  let replay = round(s)
  for (let i = 0; i < 3; i++) {
    replay = step(supply(replay))
    s = step(supply(s))
  }
  assert.deepEqual(replay.ops.results, s.ops.results)
  assert.equal(s.ops.results[0].elapsed, 4)
  const o = s.ops.results[0].b.offer
  s = act(s, { type: 'SET_OFFER', channel: 'offline', offer: o })
  for (let i = 0; i < 8; i++) s = step(supply(begin(s, 'offline', 1)))
  assert.equal(s.ops.results.length, 6)
  assert.deepEqual(round(s).ops.offers.offline, o)
})
test('实验耗尽库存仍按交付结算，未成交的探店广告照常付费', () => {
  const s = step(begin(start(), 'offline', 1, offer('influencer')))
  const { a, b } = s.ops.results[0]
  assert.ok(a.orders + b.orders > 0)
  assert.equal(a.sold + b.sold, 0)
  assert.equal(a.net + b.net, 0)
  assert.equal(b.contribution, -240)
  assertBooks(s)
})
test('新结局边界及达成后继续经营', () => {
  const s = lean()
  s.ops.streak = 12
  s.ops.profiles[2].loyalty = 0.349
  assert.ok(!checkVictoryConditions(s))
  s.ops.profiles[2].loyalty = 0.36
  const win = step(supply(s))
  assert.equal(win.gamePhase, 'victory')
  const extra = act(round(win), { type: 'CONTINUE_GAME' })
  assert.equal(step(supply(extra)).gamePhase, 'playing')
  assert.ok(extra.ops.won)
  s.goal = 'delivery'
  s.ops.lastDelivery = 5000
  for (const p of s.platforms) {
    p.rating = 4.8
    p.isJoined = true
  }
  s.lastCompletedMonthRevenue = 25000
  assert.ok(!checkVictoryConditions(s))
  s.totalRevenue = s.totalExpenses + 10
  assert.ok(checkVictoryConditions(s))
  s.platforms[1].isSuspended = true
  assert.ok(!checkVictoryConditions(s))
  s.goal = 'supply'
  s.ops.strategic = s.b2bMerchants.map((m) => m.type)
  s.lastCompletedMonthRevenue = 7000
  s.ops.lastContract = 3500
  assert.ok(checkVictoryConditions(s))
  s.lastCompletedMonthExpenses = 7000
  assert.ok(!checkVictoryConditions(s))
  s.goal = 'legacy'
  s.absoluteWeek = 479
  assert.ok(!checkVictoryConditions(s))
  s.absoluteWeek++
  assert.ok(checkVictoryConditions(s))
  s.goal = 'freedom'
  s.totalRevenue = 3000000 + s.totalExpenses
  s.cash = 3000000
  assert.ok(checkVictoryConditions(s))
  s.payables = 0.01
  assert.ok(!checkVictoryConditions(s))
})
test('拦截份额错误、越权自动采购和损坏的试卖记录', () => {
  const s = begin(start())
  s.ops.active!.elapsed = 2
  assert.throws(() => round(s))
  const r = start()
  r.ops.autoBuy = true
  assert.throws(() => round(r))
  r.ops.autoBuy = false
  r.ops.lastMarket++
  assert.throws(() => round(r))
})
