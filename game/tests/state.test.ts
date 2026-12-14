import { test } from 'node:test'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { gameReducer as act } from '../src/core/GameReducer'
import { checkVictoryConditions, patentCount } from '../src/core/GameEngine'
import { assertBooks, post } from '../src/systems/FinanceSystem'
import { scoreRecipe } from '../src/systems/RecipeSystem'
import { createInitialState, CLASSIC_RECIPES } from '../src/core/constants'
import { encode, decode, loadGame, saveGame } from '../src/systems/SaveManager'
import { buy, start, step, join } from './helpers'
import { calculateTotalNeededIngredients } from '../src/systems/OrderSystem'

test('仅选中者入职，砍价后薪资持久化，候选人本周失效', () => {
  let found = false
  for (let seed = 1; seed <= 20; seed++) {
    const s = act(start(seed), { type: 'RECRUIT_EMPLOYEES' })
    const c = s.pendingHires[1]
    const v = act(s, { type: 'HIRE_EMPLOYEE', payload: { candidateId: c.id, bargain: true } })
    assert.equal(v.employees.length, 4)
    const n = step(v)
    assert.equal(n.pendingHires.length, 0)
    assert.equal(n.pendingEmployees.length, 0)
    if (!v.pendingEmployees.length) {
      assert.equal(n.employees.length, 4)
      continue
    }
    assert.equal(n.employees.length, 5)
    assert.equal(n.employees.at(-1)?.id, c.id)
    assert.equal(n.employees.at(-1)?.salary, Math.round(c.expectedSalary * 0.8))
    found = true
  }
  assert.ok(found)
})
test('待入职、实习与在岗共用编制', () => {
  let s = act(start(), { type: 'RECRUIT_EMPLOYEES' })
  const candidates = s.pendingHires
  s = act(s, { type: 'HIRE_EMPLOYEE', payload: { candidateId: candidates[0].id, bargain: false } })
  s = act(s, { type: 'HIRE_INTERN' })
  const cash = s.cash
  s = act(s, { type: 'HIRE_INTERN' })
  s = act(s, { type: 'HIRE_EMPLOYEE', payload: { candidateId: candidates[1].id, bargain: false } })
  assert.equal(s.cash, cash)
  assert.equal(step(s).employees.length, 6)
})
test('B 端先走访后签约，拒签冷却、签单量冻结及进度存档', () => {
  let rejected = 0
  for (let seed = 1; seed <= 25; seed++) {
    const s = step(start(seed))
    const sign = { type: 'SIGN_B2B_CONTRACT', payload: { merchantType: 'night_stall' } } as const
    assert.equal(act(s, sign).b2bMerchants[0].isActive, false)
    const found = act(s, { type: 'EXPAND_B2B' })
    assert.equal(found.stamina.current, 8)
    assert.equal(decode(encode(found)).b2bMerchants[0].discovered, true)
    const v = act(found, sign)
    if (v.b2bMerchants[0].isActive) {
      assert.equal(
        v.channelOrderForecasts.find((f) => f.channel === 'b2b')?.orders,
        v.b2bMerchants[0].currentWeekOrders,
      )
      assert.equal(step(v).merchantResults[0].requestedOrders, v.b2bMerchants[0].currentWeekOrders)
    } else {
      rejected++
      assert.equal(v.b2bMerchants[0].cooldownWeeksLeft, 4)
      assert.equal(act(v, sign).b2bMerchants[0].isActive, false)
    }
  }
  assert.ok(rejected > 0 && rejected < 25)
})
test('配方创新度随偏离经典增加；重复配方与重复专利不收费不涨品牌', () => {
  const classic = CLASSIC_RECIPES[0].sauces
  assert.equal(scoreRecipe(classic).innovation, 0)
  assert.ok(scoreRecipe({ ...classic, sugar: 3 }).innovation > 0)
  const a = { type: 'RESEARCH_RECIPE', payload: classic } as const
  let s = act(start(), a)
  assert.equal(act(s, a).cash, s.cash)
  assert.equal(act(s, a).recipes.length, 1)
  s.recipes[0].score = 9
  const patent = { type: 'PATENT_RECIPE', payload: { recipeId: s.recipes[0].id } } as const
  s = act(act(s, patent), patent)
  assert.equal(patentCount(s), 1)
  assert.equal(s.brandAwareness, 5)
  s.recipes.push({ ...s.recipes[0], id: 'duplicate' })
  assert.equal(patentCount(s), 1)
})
test('独立经营检查选中高分专利、保证金退回与重新入驻、切换自研拌料', () => {
  const s = join(start())
  const leave = { type: 'LEAVE_FRANCHISE' } as const
  assert.equal(act(s, leave).leftFranchise, false)
  s.recipes = [{ ...CLASSIC_RECIPES[0], score: 9, isPatented: true }]
  s.activeRecipeId = s.recipes[0].id
  const v = act(s, leave)
  assert.equal(v.cash, s.cash + 2000)
  assert.equal(v.deposits, 0)
  assert.equal(v.platforms.find((p) => p.id === 'mt')!.deposit, 2000)
  const n = join(v)
  const needs = calculateTotalNeededIngredients(n.channelOrderForecasts)
  assert.equal(needs.chicken_rack, needs.self_sauce)
  assert.equal(needs.official_sauce, undefined)
  assert.equal(n.cash, s.cash)
  const final = step(buy(n, needs))
  assert.ok(final.fulfilledOrders.mt > 0)
  assert.equal(final.lastAudit!.consumed.self_sauce, final.lastChickenSales)
})
test('差评申诉成功恢复平台分数且同一条只能申诉一次', () => {
  let success = 0
  for (let i = 1; i <= 12; i++) {
    const s = join(start(i))
    s.platforms.find((p) => p.id === 'mt')!.rating = 4.95
    s.reviews = [
      {
        isAppealed: false,
        canAppeal: true,
        isPositive: false,
        channel: 'mt',
        tags: { delivery_speed: 'bad', taste: 'bad', ingredient_freshness: 'good' },
      },
    ]
    const v = act(s, { type: 'APPEAL_ALL_REVIEWS' })
    assert.equal(v.reviews[0].isAppealed, true)
    const won = v.reviews[0].isPositive
    if (won) success++
    assert.equal(v.platforms.find((p) => p.id === 'mt')!.rating, won ? 5 : 4.95)
    assert.deepEqual(act(v, { type: 'APPEAL_ALL_REVIEWS' }).stamina, v.stamina)
  }
  assert.ok(success > 0)
})
test('完整第四周入账后满足全部目标，扩面积不增加门店数', () => {
  let s = act(start(), { type: 'EXPAND_SHOP' })
  assert.equal(s.storeCount, 1)
  post(s, 'sale', '历史收入', 500000)
  s = act(act(s, { type: 'OPEN_BRANCH' }), { type: 'OPEN_BRANCH' })
  assert.equal(s.storeCount, 3)
  s.recipes = CLASSIC_RECIPES.slice(0, 3).map((r) => ({ ...r, score: 8, isPatented: true }))
  s.brandAwareness = 100
  s.gameTime.week = 4
  s.absoluteWeek = 4
  s.audit.openingCash = s.cash
  s.monthlyRevenue = 99999
  assert.equal(checkVictoryConditions(s), false)
  const n = step(buy(s, { chicken_rack: 80, official_sauce: 80 }))
  assert.equal(n.gamePhase, 'victory')
  assert.equal(n.monthlyRevenue, 0)
  assert.ok(n.lastCompletedMonthRevenue > 100000)
  assert.equal(checkVictoryConditions({ ...n, storeCount: 2 }), false)
  assert.equal(checkVictoryConditions({ ...n, brandAwareness: 79 }), false)
  assert.equal(checkVictoryConditions({ ...n, recipes: n.recipes.slice(0, 2) }), false)
})
test('旧网页收购路线独立记账，收购恰好 12 周后可通关', () => {
  let s = start()
  s.goal = 'acquisition'
  s.isFranchisePeriod = false
  s.leftFranchise = true
  post(s, 'sale', '历史营收', 500000)
  s = act(s, { type: 'ACQUIRE_BRAND' })
  assert.equal(s.acquiredBrand, true)
  assert.equal(s.fixedAssets, 510700)
  assert.equal(s.cash, 119300)
  assertBooks(s)
  assert.equal(checkVictoryConditions({ ...s, absoluteWeek: 11 }), false)
  assert.equal(checkVictoryConditions({ ...s, absoluteWeek: 12 }), true)
})
test('一致种子、动作及存读档生成相同状态，原状态保持不变', () => {
  const a = join(start(174))
  const s = buy(a, calculateTotalNeededIngredients(a.channelOrderForecasts))
  const before = structuredClone(s)
  assert.deepEqual(s, decode(encode(s)))
  const n = step(s)
  assert.deepEqual(step(s), n)
  assert.deepEqual(s, before)
  assert.deepEqual(step(decode(encode(n))), step(n))
  assert.notDeepEqual(start(174).employees, start(175).employees)
})
test('版本、类型、缺项、无效 JSON、非法档位与配额错误', () => {
  const s = start()
  for (const v of [
    { version: 99, state: s },
    { version: 2, state: { ...s, cash: 2 } },
    { version: 2, state: { ...s, platforms: [] } },
    {},
    { cash: 5 },
  ])
    assert.throws(() => decode(JSON.stringify(v)))
  assert.throws(() => decode('bad'))
  const cache = new Map<string, string>()
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      setItem: (k: string, v: string) => cache.set(k, v),
      getItem: (k: string) => cache.get(k),
    },
  })
  assert.equal(saveGame(1, s), true)
  assert.deepEqual(loadGame(1), s)
  assert.equal(saveGame(5, s), false)
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      setItem() {
        throw new Error('quota')
      },
    },
  })
  assert.equal(saveGame(0, s), false)
  assert.equal(loadGame(0), null)
})
test('无版本 V1 的 Map 空对象、缺失成本迁移后能推进下一周', () => {
  const s = buy(start(), { chicken_rack: 20 })
  const raw: Record<string, unknown> = JSON.parse(JSON.stringify(s))
  delete raw.seed
  delete raw.ledger
  delete raw.goal
  raw.fulfilledOrders = {}
  raw.inventory = [{ type: 'chicken_rack', quantity: 20, channel: 'official', remainingShelfLife: 2 }]
  const r = decode(JSON.stringify(raw))
  assert.equal(r.inventory[0].cost, 140)
  assert.equal(step(r).absoluteWeek, 2)
  assert.equal(decode(encode(r)).cash, r.cash)
})
test('固定种子长局每周自动守恒，任意周可读档后继续', () => {
  let s = join(start(310))
  for (let i = 0; i < 12 && s.gamePhase === 'playing'; i++) {
    const needs = calculateTotalNeededIngredients(s.channelOrderForecasts)
    s = step(buy(s, needs))
    assert.deepEqual(decode(encode(s)), s)
    assertBooks(s)
  }
  assert.equal(s.absoluteWeek, 13)
  assert.equal(createInitialState().gamePhase, 'story')
})

test('只在符合条件且开店成功时借款，重复贷款不增加负债', () => {
  const s = start()
  assert.equal(act(s, { type: 'OPEN_BRANCH', finance: true }).activeLoans.length, 0)
  s.absoluteWeek = 5
  s.gameTime = { year: 1, month: 2, week: 1 }
  s.audit.openingCash = s.cash
  const v = act(s, { type: 'OPEN_BRANCH', finance: true })
  assert.equal(v.activeLoans.length, 1)
  assert.equal(v.cash, s.cash + 100000 - 4000 - 50000)
  assert.equal(v.activeLoans[0].dueWeek, 53)
  assert.equal(act(v, { type: 'OPEN_BRANCH', finance: true }).activeLoans.length, 1)
  assertBooks(v)
})

test('原版网页第 3 周实档可还原渠道、余额和库存，并继续跨月结算', () => {
  const v1 = readFileSync(new URL('./fixtures/v1-week3.json', import.meta.url), 'utf8')
  const s = decode(v1)
  assert.equal(s.cash, 112938.92)
  assert.equal(s.totalRevenue, 3847.92)
  assert.equal(s.goal, 'acquisition')
  assert.deepEqual(s.fulfilledOrders, { jd: 159, offline: 131 })
  assert.equal(s.inventory[0].cost, 280)
  assert.equal(s.ledger.length, 0)
  const n = step(step(decode(encode(s))))
  assert.equal(n.absoluteWeek, 5)
  assert.equal(n.gameTime.month, 2)
  assertBooks(n)
  assert.deepEqual(decode(encode(n)), n)
})
