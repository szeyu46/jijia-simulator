import { test } from 'node:test'
import assert from 'node:assert/strict'
import { gameReducer as act } from '../src/core/GameReducer'
import { money } from '../src/core/RandomEngine'
import { buy, contract, join, start, step } from './helpers'
import { calculateTotalNeededIngredients, refreshForecasts } from '../src/systems/OrderSystem'
import { inSeason, followersLimit, updateAudience } from '../src/systems/MarketingSystem'
import { stats } from '../src/systems/PlatformSystem'
import { contractPrice } from '../src/systems/B2BSystem'
import { capacities } from '../src/systems/PersonnelSystem'
import { OUTSOURCE } from '../src/core/constants'

test('100 单合同实交 60，按 60 结算和 40 罚付，合作进度下降', () => {
  const s = start()
  const m = contract(s, 100)
  m.relationLevel = 'friendly'
  m.fulfilledCount = 3
  const next = step(buy(s, { chicken_rack: 60, official_sauce: 60 }))
  const r = next.merchantResults[0]
  assert.equal(r.revenue, money(60 * contractPrice(m)))
  assert.equal(r.cancelledOrders, 40)
  assert.equal(r.breachPenalty, money(40 * 0.5 * contractPrice(m)))
  assert.equal(next.b2bMerchants[0].breachCount, 1)
  assert.equal(next.b2bMerchants[0].fulfilledCount, 1)
  assert.equal(next.weeklyRevenue, r.revenue)
})
test('45 份合同实交 1 份；其他商户独立归责', () => {
  const s = start()
  contract(s, 45)
  contract(s, 35, 1)
  const next = step(buy(s, { chicken_rack: 1, official_sauce: 1 }))
  assert.deepEqual(
    next.merchantResults.map((m) => m.fulfilledOrders),
    [1, 0],
  )
  assert.equal(next.weeklyRevenue, 9)
  assert.equal(next.merchantResults[1].deliveryFee, 0)
  assert.deepEqual(
    next.b2bMerchants.slice(0, 2).map((m) => m.fulfilledCount),
    [0, 0],
  )
})
test('同一配送线路合并，两个完整合同独立结算', () => {
  const s = start()
  contract(s, 40, 1)
  contract(s, 30, 2)
  const next = step(buy(s, { chicken_rack: 70, official_sauce: 70 }))
  assert.equal(next.weeklyRevenue, 700)
  assert.equal(
    next.merchantResults.reduce((n, r) => n + r.deliveryFee, 0),
    38,
  )
  assert.equal(next.b2bMerchants[1].relationLevel, 'normal')
})
test('无库存、无后厨、缺少拌料、无收银均不能凭空销售', () => {
  const s = start()
  assert.equal(step(s).weeklyRevenue, 0)
  const noSauce = step(buy(s, { chicken_rack: 500 }))
  assert.equal(noSauce.weeklyRevenue, 0)
  assert.equal(noSauce.inventory[0].quantity, 500)
  for (const role of ['kitchen', 'cashier']) {
    const v = buy(s, { chicken_rack: 500, official_sauce: 500 })
    v.employees = v.employees.filter((e) => e.position !== role)
    assert.equal(step(v).weeklyRevenue, 0)
  }
})
test('预测、实际和明细同价，套餐与单品互斥，原料按实扣减', () => {
  const s = join(start())
  const needs = calculateTotalNeededIngredients(s.channelOrderForecasts)
  assert.equal(
    needs.chicken_rack,
    s.channelOrderForecasts.reduce((n, f) => n + f.orders, 0),
  )
  assert.equal(needs.beer, undefined)
  const v = step(buy(s, needs))
  assert.equal(v.lastAudit?.consumed.chicken_rack, v.lastChickenSales)
  assert.equal(v.lastAudit?.consumed.official_sauce, v.lastChickenSales)
  for (const r of v.lastWeekSales) {
    const f = s.channelOrderForecasts.find((f) => f.channel === r.channel)!
    assert.ok(r.actualOrders! >= f.minOrders && r.actualOrders! <= f.maxOrders)
    assert.equal(r.predictedOrders, f.orders)
    assert.equal(r.actualOrders!, r.orders + v.cancelledOrdersByChannel[r.channel])
  }
  const licensed = act(s, { type: 'GET_BEER_LICENSE' })
  assert.ok(calculateTotalNeededIngredients(licensed.channelOrderForecasts).beer! > 0)
})
test('下架主食切断零售，下架套餐及配饮同步改变销量、备货和收入', () => {
  const s = join(start())
  const first = s.channelOrderForecasts.find((f) => f.channel === 'offline')!
  s.isFranchisePeriod = false
  s.leftFranchise = true
  s.enabledSkus = ['main_chicken_rack']
  refreshForecasts(s)
  const plain = s.channelOrderForecasts.find((f) => f.channel === 'offline')!
  assert.equal(plain.estimatedRevenue, plain.orders * 13)
  assert.ok(plain.estimatedRevenue < first.estimatedRevenue)
  assert.deepEqual(plain.skuBreakdown, { chicken_rack: plain.orders, self_sauce: plain.orders })
  const v = act(s, { type: 'TOGGLE_SKU_INDEPENDENT', payload: { skuId: 'main_chicken_rack' } })
  assert.deepEqual(calculateTotalNeededIngredients(v.channelOrderForecasts), {})
  assert.equal(step(v).weeklyRevenue, 0)
})
test('外包有共享上限和真实成本；到店须接待与制作，紧急合同单周有效', () => {
  let s = join(start())
  s.employees = []
  s = act(s, { type: 'OUTSOURCE_CHANNEL', payload: { channel: 'offline', outsourceType: 'longterm' } })
  assert.equal(s.outsourcing.offline, undefined)
  for (const channel of ['mt', 'offline'])
    s = act(s, { type: 'OUTSOURCE_CHANNEL', payload: { channel, outsourceType: 'emergency' } })
  const n = step(s)
  assert.equal(n.fulfilledOrders.offline, 0)
  assert.equal(n.fulfilledOrders.mt, OUTSOURCE.emergency.capacity)
  assert.equal(n.ledger.find((e) => e.item === '外包履约')?.amount, 250 * 13)
  assert.equal(n.ledger.find((e) => e.item === '配送费')?.amount, 250)
  assert.deepEqual(n.outsourcing, {})
  assert.equal(n.totalOutsourceCount, 1)
})
test('平台入驻扣体力，投放和退出实时刷新预测，重新入驻不继承加成', () => {
  const s = join(start())
  assert.equal(s.stamina.current, 9)
  const mt = (v: typeof s) => v.channelOrderForecasts.find((f) => f.channel === 'mt')!.orders
  const ads = act(s, { type: 'SET_MARKETING_TIER', payload: { platformId: 'mt', tier: 800 } })
  assert.ok(mt(ads) > mt(s))
  const left = act(ads, { type: 'LEAVE_PLATFORM', payload: { platformId: 'mt' } })
  assert.equal(mt(left), 0)
  assert.equal(mt(join(left)), mt(s))
  assert.deepEqual(s.weeklyPriceAdjustments, ads.weeklyPriceAdjustments)
})
test('滚动取消率处罚从下周算满 2 周；样本不足不处罚', () => {
  const s = step(join(start()))
  const p = (v: typeof s) => v.platforms.find((p) => p.id === 'mt')!
  assert.equal(p(s).suspensionWeeksLeft, 2)
  assert.equal(stats(p(s)).rate, 1)
  const first = step(s),
    second = step(first)
  assert.equal(p(first).suspensionWeeksLeft, 1)
  assert.equal(p(second).suspensionWeeksLeft, 0)
  assert.equal(second.fulfilledOrders.mt, undefined)
  assert.ok(second.channelOrderForecasts.find((f) => f.channel === 'mt')!.orders > 0)
})
test('结束观赛或跨赛期立即移除增益，世界杯与欧洲杯错峰，欧冠只在指定周', () => {
  let s = start()
  s.gameTime = { year: 1, month: 6, week: 1 }
  assert.ok(inSeason(s, 'world_cup') && !inSeason(s, 'euro_cup'))
  s.gameTime.year = 3
  assert.ok(!inSeason(s, 'world_cup') && inSeason(s, 'euro_cup'))
  s.gameTime = { year: 1, month: 5, week: 2 }
  assert.equal(inSeason(s, 'champions_league'), false)
  s.gameTime.week = 3
  assert.ok(inSeason(s, 'champions_league'))
  s = act(s, { type: 'BUY_FURNITURE', payload: { furnitureType: 'tv' } })
  s = act(s, { type: 'PLAN_MARKETING' })
  const party = act(s, { type: 'TOGGLE_WATCH_PARTY', payload: { eventType: 'champions_league' } })
  assert.equal(party.watchPartyActive, true)
  const stopped = act(party, { type: 'STOP_MARKETING', payload: { eventType: 'champions_league' } })
  assert.equal(stopped.watchPartyEvent, null)
  assert.equal(step(party).watchPartyActive, false)
})
test('按私域单独定价、转化和委托，暂停渠道不共享优惠', () => {
  let s = start()
  for (const channel of ['wechat_group', 'moments'] as const)
    s = act(s, { type: 'ACTIVATE_PRIVATE_DOMAIN', payload: { channel } })
  const rows = (v: typeof s) => v.channelOrderForecasts.find((f) => f.channel === 'private_domain')!.baskets
  const disc = act(s, {
    type: 'SET_PRIVATE_DOMAIN_STRATEGY',
    payload: { channel: 'moments', strategy: 'discount' },
  })
  assert.deepEqual(
    rows(s).filter((r) => r.source === 'wechat_group'),
    rows(disc).filter((r) => r.source === 'wechat_group'),
  )
  assert.notDeepEqual(
    rows(s).filter((r) => r.source === 'moments'),
    rows(disc).filter((r) => r.source === 'moments'),
  )
  const d = step(disc).privateDomains[0]
  assert.equal(d.followerCount, 50 + d.acquired! - d.lost!)
})
test('按实际负荷而非需求计加班成本和心情', () => {
  const s = start()
  s.employees = s.employees.filter((e, i) => i !== 2 && e.position !== 'waiter')
  const standard = capacities(s).standard
  contract(s, standard + 80)
  const empty = step(s)
  const busy = step(buy(s, { chicken_rack: standard + 80, official_sauce: standard + 80 }))
  assert.equal(busy.ledger.find((e) => e.item === '加班费')?.amount, 80)
  assert.ok(busy.employees[0].mood < empty.employees[0].mood)
})
test('明确选择使用隔离库存且实际售出才能触发食品事件并产生赔偿', () => {
  let cases = 0
  for (let i = 1; i <= 40; i++) {
    let s = buy(start(i), { chicken_rack: 1, official_sauce: 1 })
    s.inventory[0].remainingShelfLife = 0
    contract(s, 1)
    assert.equal(step(s).lastFoodIncident.occurred, false)
    s = act(s, { type: 'USE_EXPIRED', payload: { inventoryIndex: 0 } })
    const v = step(s)
    if (v.lastFoodIncident.occurred) {
      cases++
      assert.equal(v.ledger.find((e) => e.item === '食品安全赔偿')?.amount, v.lastFoodIncident.compensation)
      assert.ok(v.lastFoodIncident.compensation >= 27)
    }
  }
  assert.ok(cases > 0 && cases < 40)
})

test('库存竞争时利润、合同及自定义顺序实际改变交付，非法顺序被拒绝', () => {
  let s = start()
  contract(s, 1)
  s.enabledSkus = ['main_chicken_rack']
  refreshForecasts(s)
  s = buy(s, { chicken_rack: 1, official_sauce: 1 })
  assert.equal(step(s).fulfilledOrders.b2b, 1)
  const byMargin = act(s, { type: 'SET_PRIORITY', payload: { strategy: 'profit' } })
  assert.equal(step(byMargin).fulfilledOrders.offline, 1)
  const channels = ['offline', 'jd', 'b2b', 'mt', 'sg', 'private_domain']
  const custom = act(s, { type: 'SET_PRIORITY', payload: { strategy: 'custom', channels } })
  assert.equal(step(custom).fulfilledOrders.offline, 1)
  assert.deepEqual(
    act(custom, { type: 'SET_PRIORITY', payload: { strategy: 'custom', channels: ['offline', 'offline'] } })
      .customPriority,
    channels,
  )
})
test('平台样本量过少不处罚，过时记录出窗', () => {
  const s = join(start())
  const p = s.platforms.find((v) => v.id === 'mt')!
  s.absoluteWeek = 5
  s.gameTime = { year: 1, month: 2, week: 1 }
  s.audit.openingCash = s.cash
  s.enabledSkus = []
  p.history = [
    { week: 1, requested: 500, cancelled: 500 },
    { week: 3, requested: 99, cancelled: 99 },
  ]
  const n = step(s).platforms.find((v) => v.id === 'mt')!
  assert.equal(stats(n).total, 99)
  assert.equal(n.isSuspended, false)
})
test('营销启动只付一次，换档按周收费，关闭后不残留', () => {
  let s = join(start())
  const initial = s.cash
  s = act(s, { type: 'SET_MARKETING_TIER', payload: { platformId: 'mt', tier: 300 } })
  s = act(s, { type: 'SET_MARKETING_TIER', payload: { platformId: 'mt', tier: 800 } })
  assert.equal(initial - s.cash, 2500)
  assert.equal(step(s).ledger.find((e) => e.item === 'MT外卖投放')?.amount, 800)
  const stopped = act(s, { type: 'SET_MARKETING_TIER', payload: { platformId: 'mt' } })
  assert.equal(
    step(stopped).ledger.some((e) => e.item === 'MT外卖投放'),
    false,
  )
})
test('榜单前列提高到店与外卖需求，品牌及质量影响需求', () => {
  const s = join(start())
  const forecast = (ch: string) => s.channelOrderForecasts.find((f) => f.channel === ch)!.orders
  const mt = forecast('mt'),
    dine = forecast('offline')
  s.dianpingScore = 9.6
  s.dianpingRank = 2
  refreshForecasts(s)
  assert.ok(forecast('mt') > mt && forecast('offline') > dine)
  const listed = forecast('mt')
  s.brandAwareness = 80
  refreshForecasts(s)
  assert.ok(forecast('mt') > listed)
  s.quality = 0
  refreshForecasts(s)
  assert.ok(forecast('mt') < listed)
})

test('私域新增受容量限制，获客费用只对实际新增人数收取', () => {
  const s = start()
  const d = s.privateDomains[0]
  d.isActive = true
  d.followerCount = followersLimit(s) - 1
  const before = s.cash
  s.lastWeekSales = [{ channel: 'offline', orders: 10000000, revenue: 130000000 }]
  updateAudience(s, 10000000, 10000000)
  assert.equal(d.followerCount, followersLimit(s))
  assert.equal(d.acquired, 1 + d.lost!)
  assert.equal(s.cash, before - 1.5 * d.acquired!)
})
