import { encode, decode } from '../src/systems/SaveManager'
import { pathToFileURL } from 'node:url'
import { createInitialState } from '../src/core/constants'
import type { GameAction } from '../src/core/GameAction'
import { gameReducer } from '../src/core/GameReducer'
import type { IngredientType, Recipe, GameState } from '../src/types'
import { calculateTotalNeededIngredients } from '../src/systems/OrderSystem'
import { unitPrice, usable } from '../src/systems/InventorySystem'
import { capacities, kitchenCapacity } from '../src/systems/PersonnelSystem'
import { INGREDIENT_CONFIG_MAP } from '../src/core/constants'
import { money } from '../src/core/RandomEngine'
import { writeFileSync } from 'node:fs'

const policies = ['保守经营', '外卖规模化', 'B2B优先', '私域优先', '外包轻资产', '激进扩张']
const mixes = [
  '2200200',
  '2011200',
  '2000022',
  '2200210',
  '2022000',
  '2220200',
  '2020200',
  '2220000',
  '0220200',
  '2000220',
  '2200020',
  '2020020',
]
function recipe(str: string) {
  const [soy_sauce, chili_oil, vinegar, sugar, garlic, sesame, cumin] = Array.from(str, Number)
  return { soy_sauce, chili_oil, vinegar, sugar, garlic, sesame, cumin } as Recipe['sauces']
}
function cart(s: GameState, buffer: number) {
  const needs = calculateTotalNeededIngredients(s.channelOrderForecasts)
  return (Object.keys(needs) as IngredientType[])
    .map((t) => {
      const have = s.inventory.reduce((v, i) => v + (i.type === t && usable(i) ? i.quantity : 0), 0)
      const quantity = Math.max(0, Math.ceil(needs[t]! * buffer) - have)
      const channel = INGREDIENT_CONFIG_MAP.get(t)?.officialPrice
        ? ('official' as const)
        : ('wholesale' as const)
      return { ingredientType: t, channel, quantity, unitPrice: unitPrice(s, t, channel) }
    })
    .filter((i) => i.quantity)
}
export function simulate(
  seed: number,
  policy: number,
  max = 144,
  trace = false,
  goal: GameState['goal'] = 'growth',
) {
  let s = createInitialState(seed)
  const act = (a: GameAction) => {
    s = gameReducer(s, a)
  }
  act({ type: 'START_GAME', goal })
  const conservative = policy === 0,
    contract = policy === 2,
    social = policy === 3,
    light = policy === 4,
    fast = policy === 5
  act({
    type: 'SET_PRIORITY',
    payload: { strategy: contract ? 'contract' : social ? 'brand' : conservative ? 'profit' : 'platform' },
  })
  let near = 0,
    lastWait = 0
  let minCash = s.cash,
    purchased = 0,
    loss = 0,
    demand = 0,
    sold = 0,
    recovery = 0,
    peak = 0
  const months: number[][] = []
  for (let w = 1; w <= max && s.gamePhase === 'playing'; w++) {
    if (s.consecutiveLossMonths >= 3) act({ type: 'RESCUE', payload: 'monitor' })
    if (w === 1) {
      for (const platformId of ['sg', 'mt', 'jd'] as const)
        act({ type: 'JOIN_PLATFORM', payload: { platformId } })
      act({ type: 'GET_BEER_LICENSE' })
      if (light || conservative) act({ type: 'FIRE_EMPLOYEE', payload: { employeeId: s.employees[3].id } })
      if (social || fast) act({ type: 'EXPAND_SHOP' })
    }
    if (social || (w >= 5 && !conservative)) {
      for (const d of s.privateDomains)
        if (!d.isActive && s.stamina.current > 2) {
          act({ type: 'ACTIVATE_PRIVATE_DOMAIN', payload: { channel: d.channel } })
          act({
            type: 'SET_PRIVATE_DOMAIN_STRATEGY',
            payload: { channel: d.channel, strategy: social ? 'membership' : 'feedback' },
          })
          const best = [...s.employees]
            .filter((e) => !s.privateDomains.some((v) => v.delegatedEmployeeId === e.id))
            .sort((a, b) => b.skills.speechcraft - a.skills.speechcraft)[0]
          if (social && best?.skills.speechcraft > 5)
            act({ type: 'DELEGATE_PRIVATE_DOMAIN', payload: { channel: d.channel, employeeId: best.id } })
        }
    }
    if (w === 2 || w === 3) {
      const furnitureType = w === 2 ? 'ac_store' : 'ac_kitchen'
      act({ type: 'BUY_FURNITURE', payload: { furnitureType } })
    }
    if (w === 6 && !conservative && !fast) act({ type: 'EXPAND_SHOP' })
    if (w === 8 && social) act({ type: 'EXPAND_SHOP' })
    if (w === 5 && light) {
      act({ type: 'OUTSOURCE_CHANNEL', payload: { channel: 'mt', outsourceType: 'longterm' } })
      act({
        type: 'FIRE_EMPLOYEE',
        payload: {
          employeeId: s.employees
            .filter((e) => e.position === 'kitchen')
            .sort((a, b) => a.skills.speed - b.skills.speed)[0].id,
        },
      })
    }
    if ((contract || (w > 18 && !conservative && !light)) && s.stamina.current >= 3) {
      if (s.b2bMerchants.some((m) => !m.discovered && !m.cooldownWeeksLeft && m.unlockWeek <= w))
        act({ type: 'EXPAND_B2B' })
      for (const m of s.b2bMerchants)
        if (m.discovered && !m.isActive && !m.cooldownWeeksLeft && (contract || m.unitPrice >= 11))
          act({ type: 'SIGN_B2B_CONTRACT', payload: { merchantType: m.type, negotiate: contract } })
    }
    if ((w === 9 && policy === 1) || (w === 4 && fast))
      act({ type: 'SET_MARKETING_TIER', payload: { platformId: 'sg', tier: fast ? 800 : 300 } })
    if (s.reviews.some((r) => r.canAppeal) && s.stamina.current > 1) act({ type: 'APPEAL_ALL_REVIEWS' })
    if (s.stamina.current >= 2 && (social || (!conservative && w % 4 === 1))) act({ type: 'PLAN_MARKETING' })
    if (w === 3 && social) act({ type: 'BUY_FURNITURE', payload: { furnitureType: 'tv' } })
    if (social && s.marketingEvents.some((e) => e.isActive) && !s.watchPartyActive)
      act({
        type: 'TOGGLE_WATCH_PARTY',
        payload: { eventType: s.marketingEvents.find((e) => e.isActive)!.type },
      })
    for (const f of s.shop.furniture)
      if (f.brokenCount && s.cash > 20000)
        act({ type: 'REPAIR_FURNITURE', payload: { furnitureType: f.type } })
    // Act only on current forecasts and staff, without observing realized demand.
    const volume = s.channelOrderForecasts.reduce(
      (v, f) => v + f.orders - (f.channel === 'offline' ? 0 : f.outsourced),
      0,
    )
    peak = Math.max(peak, volume)
    for (const e of s.employees) {
      if (e.position === 'none')
        act({ type: 'ASSIGN_POSITION', payload: { employeeId: e.id, position: 'kitchen' } })
      if (e.mood < 52 && s.stamina.current > 2)
        act({ type: 'TALK_TO_EMPLOYEE', payload: { employeeId: e.id } })
    }
    const offline = s.channelOrderForecasts.find((f) => f.channel === 'offline')!.orders
    const front = capacities(s).service
    if (front < offline && front < s.shop.maxCustomers * 84 && s.stamina.current > 1 && s.cash > 18000) {
      const before = s.employees.length
      act({ type: 'HIRE_INTERN' })
      if (s.employees.length > before)
        act({ type: 'ASSIGN_POSITION', payload: { employeeId: s.employees.at(-1)!.id, position: 'cashier' } })
    }
    if (
      volume > 1850 &&
      s.shop.furniture.find((f) => f.type === 'packaging_table')!.count === 1 &&
      s.stamina.current >= 2
    )
      act({ type: 'BUY_FURNITURE', payload: { furnitureType: 'packaging_table' } })
    if (
      volume > 2020 &&
      s.shop.furniture.find((f) => f.type === 'prep_table')!.count === 1 &&
      s.stamina.current >= 3
    ) {
      act({ type: 'BUY_FURNITURE', payload: { furnitureType: 'prep_table' } })
      act({ type: 'BUY_FURNITURE', payload: { furnitureType: 'mix_table' } })
    }
    if (
      volume > kitchenCapacity(s.employees).standard * (light ? 1.29 : 1.12) &&
      s.stamina.current >= 2 &&
      s.cash > 18000
    )
      act({ type: 'HIRE_INTERN' })
    const canExpand = fast
      ? w >= 5 && s.cash > (s.storeCount === 1 ? 30000 : 180000) && (s.storeCount === 1 || w >= 18)
      : w >= 48 && s.cash > (s.storeCount === 1 ? 142000 : 245000)
    if (s.storeCount < 3 && canExpand && s.stamina.current >= 3 && (!conservative || w > 80)) {
      act({ type: 'OPEN_BRANCH', finance: fast && s.storeCount === 1 })
      if (s.stamina.current > 1) act({ type: 'HIRE_INTERN' })
    }
    if (
      w >= (fast ? 16 : 24) &&
      w % 8 === 0 &&
      s.patentedRecipeCount < 3 &&
      s.recipes.length < mixes.length &&
      s.stamina.current >= 3 &&
      s.cash > (conservative ? 145000 : 65000)
    ) {
      act({ type: 'RESEARCH_RECIPE', payload: recipe(mixes[s.recipes.length]) })
      const r = s.recipes.at(-1)
      if (r && r.score >= 8) act({ type: 'PATENT_RECIPE', payload: { recipeId: r.id } })
    }
    if (social && s.isFranchisePeriod && s.patentedRecipeCount >= 3 && w >= 65 && s.stamina.current >= 5) {
      const r = s.recipes.filter((r) => r.isPatented).sort((a, b) => b.score - a.score)[0]
      act({ type: 'SET_ACTIVE_RECIPE', payload: { recipeId: r.id } })
      act({ type: 'LEAVE_FRANCHISE' })
      for (const platformId of ['sg', 'mt', 'jd'] as const)
        act({ type: 'JOIN_PLATFORM', payload: { platformId } })
      act({ type: 'SET_PRICE', payload: 14 })
    }
    if (goal === 'acquisition' && s.leftFranchise && !s.acquiredBrand && s.cash >= 650000)
      act({ type: 'ACQUIRE_BRAND' })
    const items = cart(s, conservative ? 1.01 : 1.055)
    if (items.length) act({ type: 'BATCH_PURCHASE_INGREDIENTS', payload: { items } })
    minCash = Math.min(minCash, s.cash)
    act({ type: 'ADVANCE_WEEK' })
    minCash = Math.min(minCash, s.cash)
    if (max > 144 && (w % 48 === 0 || (s.gamePhase as string) === 'victory')) s = decode(encode(s))
    if (s.absoluteWeek !== w + 1) throw new Error('未完成结算 ' + s.absoluteWeek)
    const reached =
      s.totalRevenue >= 500000 &&
      s.storeCount === 3 &&
      s.lastCompletedMonthRevenue >= 100000 &&
      s.patentedRecipeCount >= 3
    if (!s.ops.winWeek) near = reached ? near + 1 : 0
    lastWait = near
    if (!recovery && s.totalRevenue - s.totalExpenses >= 150000) recovery = w
    for (const i of Object.values(s.lastAudit!.purchases)) purchased += i
    for (const i of Object.values(s.lastAudit!.wasted)) loss += i
    for (const r of s.lastWeekSales) {
      demand += r.actualOrders!
      sold += r.orders
    }
    if (w % 4 === 0) {
      const profit = money(s.lastCompletedMonthRevenue - s.lastCompletedMonthExpenses)
      months.push([s.lastCompletedMonthRevenue, profit])
      if (trace)
        console.log(
          w,
          Math.round(s.cash),
          s.storeCount,
          s.employees.length,
          s.brandAwareness,
          s.patentedRecipeCount,
          Math.round(s.lastCompletedMonthRevenue),
          Math.round(profit),
          Math.round((sold * 100) / demand),
        )
    }
  }
  return {
    policy: policies[policy],
    seed,
    goal,
    lastWait,
    acquired: s.acquiredBrandWeek,
    weeks: s.absoluteWeek - 1,
    result: s.gamePhase,
    reason: s.endReason,
    profit: money(s.totalRevenue - s.totalExpenses),
    minCash,
    recovery,
    purchased,
    loss,
    demand,
    sold,
    peak,
    brand: s.brandAwareness,
    independent: s.leftFranchise,
    stores: s.storeCount,
    patents: s.patentedRecipeCount,
    rescues: s.bankruptcyCount,
    months,
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const n = Number(process.argv[2] || 100)
  const first = Number(process.argv[3] || 1)
  const out = process.argv[4] || 'results.json'
  const runs = []
  const acquisition = process.argv[5] === 'acquisition'
  for (let seed = first; seed < first + n; seed++) {
    if (acquisition) runs.push(simulate(seed, 3, 144, false, 'acquisition'))
    else
      for (let i = 0; i < policies.length; i++) runs.push(simulate(seed, i, 144, process.argv[5] === 'trace'))
  }
  writeFileSync(out, JSON.stringify(runs))
}
