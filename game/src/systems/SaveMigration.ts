import { goals, freshSuite, suiteSchema, channels, sameOffer } from '../config/edition'
import { allowed } from './Experiments'
import { z } from 'zod'
import type { GameState } from '../types'
import { getWeekNumber } from '../types'
import {
  CHANNEL_PRIORITY,
  createInitialState,
  FURNITURE_CONFIG_MAP,
  INGREDIENT_CONFIG_MAP,
  PLATFORM_CONFIGS,
  SKU_CONFIG_MAP,
} from '../core/constants'
import { money } from '../core/RandomEngine'
import { assertBooks, cashFlow, debt, resetAudit, stockValue } from './FinanceSystem'
import { validMix, signature } from './RecipeSystem'
import { patentCount, prepareWeek } from '../core/GameEngine'
import { refreshForecasts } from './OrderSystem'

const num = z.number().finite()
const count = z.int().nonnegative()
const text = z.string()
const bool = z.boolean()
const quantities = z.record(text, count)
const skills = z.object({ speechcraft: num, patience: num, stamina_skill: num, carefulness: num, speed: num })
const employee = z.object({
  id: text,
  name: text,
  skills,
  position: z.enum(['kitchen', 'waiter', 'cashier', 'none']),
  salary: num.nonnegative(),
  mood: num,
  isDualRole: bool,
  weekHired: count,
})
const batch = z.object({
  type: text,
  quantity: count.positive(),
  channel: z.enum(['official', 'wholesale']),
  remainingShelfLife: count,
})
const sheet = z.array(z.object({ item: text, amount: num }))
const base = z.object({
  gameTime: z.object({ year: count.positive(), month: count.min(1).max(12), week: count.min(1).max(4) }),
  absoluteWeek: count.positive(),
  gamePhase: z.enum(['playing', 'story', 'victory', 'game_over']),
  cash: num,
  totalRevenue: num,
  totalExpenses: num,
  monthlyRevenue: num,
  monthlyExpenses: num,
  brandAwareness: num,
  storeCount: count.min(1).max(3),
  shop: z.object({
    rent: num,
    maxStaff: count,
    maxCustomers: count,
    floor1Area: num,
    hasFloor2: bool,
    furniture: z.array(z.object({ type: text, count, brokenCount: count.optional() })),
  }),
  stamina: z.object({ current: count.max(10), max: z.literal(10) }),
  employees: z.array(employee),
  pendingHires: z.array(
    z.object({
      id: text,
      name: text,
      skills,
      expectedSalary: num,
      hiddenSkills: z.array(text),
      revealedSkills: z.record(text, num),
    }),
  ),
  recipes: z.array(
    z.object({ id: text, name: text, sauces: z.record(text, count), score: num, isPatented: bool }),
  ),
  platforms: z.array(
    z.object({
      id: text,
      name: text,
      deposit: num,
      isJoined: bool,
      rating: num,
      isSuspended: bool,
      suspensionWeeksLeft: count,
      history: z.array(z.object({ week: count, requested: count, cancelled: count })).optional(),
    }),
  ),
  privateDomains: z.array(
    z.object({ channel: text, followerCount: count, isActive: bool, strategy: text, isDelegated: bool }),
  ),
  b2bMerchants: z.array(
    z.object({
      type: text,
      name: text,
      relationLevel: z.enum(['stranger', 'normal', 'friendly', 'intimate', 'strategic']),
      unitPrice: num,
      isActive: bool,
      fulfilledCount: count,
      breachCount: count,
      currentWeekOrders: count,
      minWeeklyOrders: count,
      maxWeeklyOrders: count,
      cooldownWeeksLeft: count,
    }),
  ),
  marketingEvents: z.array(z.object({ type: text, name: text, isActive: bool })),
  titles: z.array(text),
  notifications: z.array(text),
  shopName: text,
  activeLoans: z.array(z.object({ source: text, amount: num.positive(), dueWeek: count })),
  enabledSkus: z.array(text),
  reviews: z.array(
    z.object({
      channel: text,
      tags: z.object({ taste: text, delivery_speed: text, ingredient_freshness: text }),
      isPositive: bool,
    }),
  ),
  inventory: z.array(batch),
  weeklyRevenue: num,
  weeklyExpenses: num,
  weeklyExpensesDetail: sheet,
  weeklyRevenueDetail: sheet,
  monthlyExpensesDetail: sheet,
  lastWeekSales: z.array(z.object({ channel: text, orders: num, revenue: num })),
  dianpingRanking: z.array(z.object({ name: text, score: num, bonus: text })).nullable(),
  channelOrderForecasts: z.array(z.object({ channel: text, orders: count })),
})
const audit = z.object({
  openingCash: num,
  openingInventory: quantities,
  purchases: quantities,
  consumed: quantities,
  wasted: quantities,
})
const current = base.extend({
  currentTitle: text.nullable(),
  activeRecipeId: text.nullable(),
  pendingBankruptcyStory: text.nullable(),
  watchPartyEvent: text.nullable(),
  dianpingScore: num.nullable(),
  dianpingBonus: text.nullable(),
  dianpingRank: count.nullable(),
  lastFoodIncident: z.object({ occurred: bool, lawsuitTriggered: bool, compensation: num.nonnegative() }),
  lastTrial: z
    .object({
      flavorBalance: num,
      harmony: num,
      classicBonus: num,
      innovation: num,
      randomBonus: num,
      total: num,
    })
    .nullable(),
  goal: z.string().refine((k) => Object.hasOwn(goals, k)),
  ops: suiteSchema,
  acquiredBrand: bool,
  acquiredBrandWeek: count.nullable(),
  brandShare: count.min(10).max(100),
  seed: count,
  actionIndex: count,
  priority: z.enum(['profit', 'contract', 'brand', 'custom', 'platform']),
  customPriority: z.array(text),
  difficulty: z.enum(['normal', 'easy', 'hard']),
  outsourcing: z.record(text, z.enum(['emergency', 'longterm'])),
  ledger: z.array(
    z.object({
      week: count.positive(),
      item: text,
      kind: z.enum([
        'sale',
        'expense',
        'stock',
        'consume',
        'loss',
        'invest',
        'deposit',
        'loan',
        'accrue',
        'pay',
        'capital',
      ]),
      amount: num,
      cash: num,
    }),
  ),
  inventory: z.array(batch.extend({ cost: num.nonnegative(), useExpired: bool.optional() })),
  fixedAssets: num,
  deposits: num,
  payables: num,
  capital: num,
  cashBase: num,
  audit,
  lastAudit: audit.nullable(),
  fulfilledOrders: quantities,
  cancelledOrdersByChannel: quantities,
  pendingEmployees: z.array(employee),
  lastWeekNotes: z.array(text),
  lastCompletedMonthRevenue: num,
  lastCompletedMonthExpenses: num,
  quality: num,
  branchWeeks: z.array(count),
  mainPrice: num,
  weeklyPriceAdjustments: z.record(text, num),
  lastPrivateSales: quantities,
  merchantResults: z.array(
    z.object({
      merchantId: text,
      requestedOrders: count,
      fulfilledOrders: count,
      cancelledOrders: count,
      unitPrice: num,
      revenue: num,
      breachPenalty: num,
      deliveryFee: num,
    }),
  ),
})
function migrateLegacy(raw: GameState): GameState {
  base.parse(raw)
  const s = { ...createInitialState(), ...raw }
  // Some V1 receipts split prices by thirds. Round before calibrating opening equity.
  for (const key of [
    'cash',
    'totalRevenue',
    'totalExpenses',
    'monthlyRevenue',
    'monthlyExpenses',
    'weeklyRevenue',
    'weeklyExpenses',
  ] as const)
    s[key] = money(s[key])
  for (const r of s.lastWeekSales) {
    r.fulfilledOrders ??= r.orders
    r.revenue = money(r.revenue)
  }
  s.goal = 'acquiredBrand' in raw ? 'acquisition' : 'growth'
  if (s.acquiredBrand && !s.acquiredBrandWeek) s.acquiredBrandWeek = s.absoluteWeek
  s.ledger = []
  s.cashBase = s.cash
  s.pendingEmployees = []
  s.fulfilledOrders = Object.fromEntries(
    s.lastWeekSales.map((r) => [r.channel, r.fulfilledOrders ?? r.orders]),
  )
  s.outsourcing = {}
  for (const f of raw.channelOrderForecasts)
    if (f.isOutsourced && f.outsourceType) s.outsourcing[f.channel] = f.outsourceType
  for (const i of s.inventory) {
    const cfg = INGREDIENT_CONFIG_MAP.get(i.type)!
    const range = cfg.otherPriceRange
    const price =
      i.channel === 'wholesale' && range
        ? (range[0] + range[1]) / 2
        : i.type === 'chicken_rack'
          ? 7
          : i.type === 'official_sauce'
            ? 2
            : (cfg.officialPrice ?? 0)
    i.cost = money(i.quantity * (i.type === 'self_sauce' ? 0.1 : price))
  }
  s.deposits = 0
  for (const p of s.platforms) {
    const config = PLATFORM_CONFIGS.find((c) => c.id === p.id)!
    if (p.isJoined && !p.deposit) p.isJoined = false
    p.isSuspended = p.suspensionWeeksLeft > 0
    p.deposit = config.deposit
    if (p.isJoined) s.deposits += p.deposit
    p.marketingActive = p.isJoined && p.marketingActive
    if (p.marketingActive) p.marketingTier = 300
    p.marketingBoost = p.marketingActive ? 0.19 : 0
    p.history = []
    p.cancelledOrders = 0
    p.extraMarketingCost = 0
  }
  s.branchWeeks = Array.from({ length: s.storeCount - 1 }, () => s.absoluteWeek)
  for (const m of s.b2bMerchants)
    if (m.isActive) {
      m.discovered = true
      m.contractEnd = s.absoluteWeek + 12
    }
  s.fixedAssets =
    s.shop.furniture.reduce(
      (v, f) => v + (f.count + (f.brokenCount || 0)) * FURNITURE_CONFIG_MAP.get(f.type)!.price,
      0,
    ) +
    ((s.shop.floor1Area - 40) / 20) * 5000 +
    (s.shop.hasFloor2 ? 25000 : 0)
  if (s.acquiredBrand) s.fixedAssets += 500000
  s.payables = 0
  s.capital = money(
    s.cash + s.fixedAssets + s.deposits + stockValue(s) - debt(s) - s.totalRevenue + s.totalExpenses,
  )
  s.totalCashEarned = s.totalRevenue
  s.leftFranchise = !s.isFranchisePeriod
  const active = s.recipes.find((r) => r.id === s.activeRecipeId)
  s.recipes = [
    ...new Map(
      [...s.recipes]
        .sort((a, b) => Number(a.isPatented) - Number(b.isPatented) || a.score - b.score)
        .map((r) => [signature(r.sauces), r]),
    ).values(),
  ]
  s.activeRecipeId =
    s.recipes.find((r) => active && signature(r.sauces) === signature(active.sauces))?.id ?? null
  if (s.leftFranchise && !s.activeRecipeId) s.activeRecipeId = s.recipes.find((r) => r.score >= 7)?.id ?? null
  if (s.leftFranchise && !s.activeRecipeId) {
    s.leftFranchise = false
    s.isFranchisePeriod = true
  }
  s.patentedRecipeCount = patentCount(s)
  resetAudit(s)
  prepareWeek(s)
  s.notifications.push('旧档已转换，保留原余额，库存按历史参考价估值，现金流从转换时起记录')
  return s
}

export const SAVE_VERSION = 3
export function restore(data: unknown): GameState {
  if (!data || typeof data !== 'object') throw new Error('存档为空')
  let s: GameState
  if ('version' in data) {
    if ((data.version !== 2 && data.version !== SAVE_VERSION) || !('state' in data))
      throw new Error('不支持的存档版本')
    s = data.state as GameState
    if (data.version === 2) {
      if (!s || Object.hasOwn(s, 'ops')) throw new Error('混合版本')
      s = {
        ...s,
        ops: freshSuite(s.seed),
        notifications: [...s.notifications, '已载入 V2.0 账本，商圈与连续盈利记录从本周开始'],
      }
    }
  } else {
    if ('ledger' in data || 'seed' in data) throw new Error('存档缺少版本号')
    s = migrateLegacy(data as GameState)
  }
  current.parse(s)
  const o = s.ops,
    t = o.active
  if (
    (o.lean && s.storeCount !== 1) ||
    (o.manager && s.totalRevenue < 500000) ||
    (o.autoBuy && s.totalRevenue < 300000) ||
    (o.autoAppeal && !o.manager) ||
    (o.template && s.totalRevenue < 100000) ||
    o.lastMarket !== o.lastUnserved + o.lastSold + o.rivals.reduce((a, r) => a + r.sold, 0) ||
    o.profiles.some((p) => p.sold > p.wanted || p.wanted > p.potential) ||
    o.profiles.reduce((n, p) => n + p.sold, 0) !== o.lastSold ||
    o.profiles.reduce((n, p) => n + p.potential, 0) !== o.lastMarket ||
    o.history.some(
      (row, i) => row.week !== s.absoluteWeek - o.history.length + i || row.fulfilled > row.demand,
    ) ||
    o.results.some(
      (t) =>
        !t.elapsed ||
        t.elapsed > t.duration ||
        (!t.stopped && t.elapsed !== t.duration) ||
        t.start + t.elapsed > s.absoluteWeek,
    ) ||
    [...o.results, ...(t ? [t] : [])].some(
      (x) =>
        x.a.views !== x.b.views ||
        x.a.sold > x.a.orders ||
        x.b.sold > x.b.orders ||
        sameOffer(x.a.offer, x.b.offer),
    ) ||
    new Set(o.strategic).size !== o.strategic.length ||
    o.strategic.some((k) => !s.b2bMerchants.some((m) => m.type === k)) ||
    channels.some((c) => !allowed(s, c, o.offers[c])) ||
    (t &&
      (t.elapsed >= t.duration ||
        t.start > s.absoluteWeek ||
        !allowed(s, t.channel, t.a.offer) ||
        !allowed(s, t.channel, t.b.offer) ||
        sameOffer(t.a.offer, t.b.offer)))
  )
    throw new Error('商圈存档校验失败')
  const defaults = createInitialState()
  for (const k of Object.keys(defaults) as (keyof GameState)[]) {
    const v = defaults[k]
    if (
      !(k in s) ||
      (v !== null && (typeof v !== typeof s[k] || Array.isArray(v) !== Array.isArray(s[k]) || s[k] === null))
    )
      throw new Error('状态缺项 ' + k)
  }
  if (
    s.platforms.some(
      (p) => p.deposit < 0 || p.rating < 0 || p.rating > 5 || p.isSuspended !== p.suspensionWeeksLeft > 0,
    ) ||
    s.b2bMerchants.some(
      (m) => m.minWeeklyOrders > m.maxWeeklyOrders || m.maxWeeklyOrders > 100000 || m.unitPrice <= 0,
    ) ||
    s.isFranchisePeriod === s.leftFranchise ||
    (!s.isFranchisePeriod && !s.recipes.some((r) => r.id === s.activeRecipeId)) ||
    s.patentedRecipeCount !== patentCount(s) ||
    s.branchWeeks.length + 1 !== s.storeCount ||
    ![12, 13, 14].includes(s.mainPrice) ||
    s.acquiredBrand !== (s.acquiredBrandWeek !== null) ||
    s.ledger.some((e, i) => i > 0 && e.week < s.ledger[i - 1].week)
  )
    throw new Error('进度不一致')
  const same = (actual: string[], expected: string[]) =>
    actual.length === expected.length && expected.every((id) => actual.includes(id))
  if (
    getWeekNumber(s.gameTime) !== s.absoluteWeek ||
    !same(s.customPriority, CHANNEL_PRIORITY) ||
    !same(
      s.platforms.map((p) => p.id),
      defaults.platforms.map((p) => p.id),
    ) ||
    !same(
      s.privateDomains.map((d) => d.channel),
      defaults.privateDomains.map((d) => d.channel),
    ) ||
    !same(
      s.b2bMerchants.map((m) => m.type),
      defaults.b2bMerchants.map((m) => m.type),
    ) ||
    !same(
      s.marketingEvents.map((e) => e.type),
      defaults.marketingEvents.map((e) => e.type),
    ) ||
    s.shop.furniture.some((f) => !FURNITURE_CONFIG_MAP.has(f.type)) ||
    s.inventory.some((i) => !INGREDIENT_CONFIG_MAP.has(i.type)) ||
    s.enabledSkus.some((id) => !SKU_CONFIG_MAP.has(id)) ||
    s.recipes.some((r) => !validMix(r.sauces) && signature(r.sauces) !== '0000000') ||
    s.ledger.some((e) => e.week > s.absoluteWeek) ||
    money(s.cashBase + cashFlow(s.ledger).net) !== s.cash ||
    s.deposits !== s.platforms.reduce((v, p) => v + (p.isJoined ? p.deposit : 0), 0)
  )
    throw new Error('存档数据不一致')
  assertBooks(s)
  if (s.gamePhase !== 'story') refreshForecasts(s)
  return s
}
