import type {
  Basket,
  ChannelOrderForecast,
  GameState,
  IngredientType,
  PrivateDomain,
  Quantities,
  SKU,
} from '../types'
import {
  CHANNEL_LABELS,
  CHANNEL_PRIORITY,
  INGREDIENT_CONFIG_MAP,
  OUTSOURCE,
  PRIVATE_DOMAIN_CHANNEL_NAMES,
  ROUTE_COST,
  SHOP_CONFIG,
  SKU_CONFIGS,
} from '../core/constants'
import { money } from '../core/RandomEngine'
import { contractPrice, route } from './B2BSystem'
import { allocation } from './MarketSystem'
import { isRetail, neutral, type Offer } from '../config/edition'
import { commissions, isPlatform, realized, rawDemand, variance } from './DemandSystem'
import { eventImpact } from './MarketingSystem'
import { unitPrice } from './InventorySystem'

export function addNeeds(target: Quantities, source: Quantities, count: number) {
  if (!count) return target
  for (const t of Object.keys(source) as IngredientType[]) {
    target[t] = (target[t] || 0) + source[t]! * count
  }
  return target
}
export const sauce = (s: GameState) => (s.isFranchisePeriod ? 'official_sauce' : 'self_sauce')
export function calculateTotalNeededIngredients(forecasts: ChannelOrderForecast[]) {
  return forecasts.reduce((acc, f) => addNeeds(acc, f.skuBreakdown, 1), {} as Quantities)
}
export function delivery(s: GameState, channel: string) {
  if (!isPlatform(channel)) return 0
  return s.platforms.find((p) => p.id === channel)?.deliveryMethod === 'self_delivery' ? 0.75 : 1
}
export const split = (n: number, i: number, parts: number) => Math.floor(n / parts) + Number(i < n % parts)
export function retailPrice(s: GameState, product: SKU) {
  return product.price + (product.ingredients.chicken_rack ? s.mainPrice - 13 : 0)
}

// A row represents identical complete baskets. A combo occupies the main slot.
function retail(
  s: GameState,
  channel: string,
  count: number,
  d?: PrivateDomain,
  offer: Offer = neutral(),
  repeat = 0,
  arm?: 'a' | 'b',
) {
  const rows: Basket[] = []
  if (!count) return rows
  const { merch, party } = eventImpact(s)
  const available = SKU_CONFIGS.filter(
    (p) =>
      s.enabledSkus.includes(p.id) &&
      (!p.requiresLicense || s.hasBeerLicense) &&
      (!p.isEventOnly || merch > 0),
  )
  const main = available.find((p) => p.type === 'main')
  if (!main) return rows
  const combos = available.filter((p) => p.type === 'combo')
  const specials = available.filter((p) => p.type === 'event_combo')
  const sides = available.filter((p) => p.type === 'side')
  const drinks = available.filter((p) => p.type === 'drink')
  // Regular customers reduce effective platform fees, capped at six percentage points.
  const rebate = Math.min(0.06, s.brandAwareness * 0.0015)
  const factor =
    (isPlatform(channel) ? 1 - commissions[channel] + rebate : 1) * (d?.strategy === 'discount' ? 0.9 : 1)
  const priceAdjustment = s.weeklyPriceAdjustments[channel] ?? 0
  const push = (n: number, items: SKU[]) => {
    if (!n) return
    const ingredients: Quantities = {}
    let price = offer.delta
    for (const item of items) {
      addNeeds(ingredients, item.ingredients, 1)
      price += retailPrice(s, item)
    }
    if (!s.isFranchisePeriod) {
      ingredients.self_sauce = ingredients.official_sauce!
      delete ingredients.official_sauce
    }
    const merchBonus = merch * (ingredients.event_merch || 0)
    const campaign = offer.campaign
    const discount =
      campaign === 'meal' && price >= 15
        ? 2
        : campaign === 'feast' && price >= 17
          ? 3
          : campaign === 'extra' && items[1]?.type === 'side'
            ? Math.max(0, items[1].price - 1)
            : campaign === 'shipping' && isPlatform(channel) && price >= 16
              ? 1
              : 0
    const eligible =
      campaign === 'trial'
        ? 1 - repeat
        : campaign === 'return'
          ? repeat
          : campaign === 'referral'
            ? repeat * 0.6
            : campaign === 'evening'
              ? party
                ? 0.62
                : 0.32
              : 0
    const targeted = Math.round(n * eligible)
    const record = (qty: number, cut: number) => {
      if (!qty) return
      rows.push({
        ...(arm ? { arm } : {}),
        gmv: price,
        discount: cut,
        name:
          (d ? PRIVATE_DOMAIN_CHANNEL_NAMES[d.channel] + ' · ' : '') + items.map((i) => i.name).join(' + '),
        products: items.map((i) => i.id),
        count: qty,
        ingredients,
        unitPrice: money((price + priceAdjustment - cut) * factor + merchBonus),
        merchBonus,
        ...(d && { source: d.channel }),
      })
    }
    record(n - targeted, discount)
    record(targeted, campaign === 'return' ? 1 : 2)
  }
  const isParty = channel === 'offline' && !!party
  const numSpecial = specials.length ? Math.round(count * (isParty ? 0.17 : 0.055)) : 0
  const numCombo = combos.length ? Math.min(count - numSpecial, Math.round(count * 0.19)) : 0
  specials.forEach((p, i) => push(split(numSpecial, i, specials.length), [p]))
  combos.forEach((p, i) => push(split(numCombo, i, combos.length), [p]))
  const plain = count - numCombo - numSpecial
  const withSide = sides.length
    ? Math.round(
        plain *
          (offer.campaign === 'extra' ? 0.68 : offer.campaign === 'meal' ? 0.6 : 0.41 + 0.105 * s.quality),
      )
    : 0
  const withDrink = drinks.length
    ? Math.min(
        plain - withSide,
        Math.round(
          plain *
            (offer.campaign === 'feast' ? 0.38 : isParty ? 0.25 : 0.21 + (s.hasBeerLicense ? 0.035 : 0)),
        ),
      )
    : 0
  sides.forEach((p, i) => push(split(withSide, i, sides.length), [main, p]))
  drinks.forEach((p, i) => push(split(withDrink, i, drinks.length), [main, p]))
  push(plain - withSide - withDrink, [main])
  return rows
}

export function baskets(s: GameState, channel: string, actual = false) {
  if (channel === 'b2b')
    return s.b2bMerchants
      .filter((m) => m.isActive && m.currentWeekOrders > 0)
      .map((m): Basket => ({
        name: m.name + ' · 合同鸡架',
        products: ['main_chicken_rack'],
        count: m.currentWeekOrders,
        ingredients: { chicken_rack: 1, [sauce(s)]: 1 },
        unitPrice: contractPrice(m),
        source: m.type,
        merchBonus: 0,
      }))
  if (isRetail(channel)) {
    const plan = allocation(s, channel, actual)
    const arms = plan.offers.map((offer, i) =>
      retail(s, channel, plan.orders[i], undefined, offer, plan.repeat[i], i ? 'b' : 'a'),
    )
    if (arms.length === 1) return arms[0]
    if (!actual) return arms.flat()
    // Alternate the first batch and interleave small lots to avoid giving an entire arm first claim on inventory.
    const paired: Basket[] = []
    const cursor = [0, 0]
    let first = s.absoluteWeek % 2
    while (cursor[0] < arms[0].length || cursor[1] < arms[1].length) {
      const r = arms[first][cursor[first]]
      if (r) {
        const size = Math.min(6, r.count)
        paired.push({ ...r, count: size })
        r.count -= size
        if (!r.count) cursor[first]++
      }
      first = 1 - first
    }
    return paired
  }
  const expected =
    channel === 'private_domain'
      ? s.privateDomains.map((d) => rawDemand(s, channel, d))
      : [rawDemand(s, channel)]
  const total = expected.reduce((a, b) => a + b, 0)
  if (!total) return []
  const n = actual ? realized(s, channel, total) : total
  if (channel !== 'private_domain') return retail(s, channel, n)
  let before = 0
  return s.privateDomains.flatMap((d, i) => {
    const after = before + expected[i]
    const qty = Math.round((after * n) / total) - Math.round((before * n) / total)
    before = after
    return retail(s, channel, qty, d)
  })
}
function estimateCost(s: GameState, items: Quantities) {
  let cost = 0
  for (const type of Object.keys(items) as IngredientType[]) {
    const cfg = INGREDIENT_CONFIG_MAP.get(type)!
    cost += items[type]! * unitPrice(s, type, cfg.officialPrice ? 'official' : 'wholesale')
  }
  return cost
}
export function orderedChannels(s: GameState) {
  switch (s.priority) {
    case 'platform':
      return ['mt', 'sg', 'jd', 'b2b', 'offline', 'private_domain']
    case 'brand':
      return ['offline', 'private_domain', 'b2b', 'mt', 'sg', 'jd']
    case 'custom':
      return s.customPriority
    case 'profit':
      return [...s.channelOrderForecasts].sort((a, b) => b.margin - a.margin).map((f) => f.channel)
    default:
      return CHANNEL_PRIORITY
  }
}
export function prepNeeds(ingredients: Quantities): Quantities {
  const needs = { ...ingredients }
  delete needs.chicken_rack
  return needs
}

export function refreshForecasts(s: GameState) {
  const routes = new Set(s.b2bMerchants.filter((m) => m.isActive).map(route))
  s.channelOrderForecasts = CHANNEL_PRIORITY.map((channel) => {
    const rows = baskets(s, channel)
    const orders = rows.reduce((v, r) => v + r.count, 0)
    const estimatedRevenue = money(rows.reduce((v, r) => v + r.count * r.unitPrice, 0))
    const type = s.outsourcing[channel]
    const margin = orders
      ? money(
          (estimatedRevenue -
            rows.reduce((a, r) => a + estimateCost(s, r.ingredients) * r.count, 0) -
            (channel === 'b2b' ? routes.size * ROUTE_COST : 0)) /
            orders -
            delivery(s, channel) -
            SHOP_CONFIG.utilitiesCostPerChickenRack,
        )
      : 0
    return {
      channel,
      channelLabel: CHANNEL_LABELS[channel],
      orders,
      baskets: rows,
      estimatedRevenue,
      margin,
      outsourced: 0,
      minOrders: Math.round(orders * (1 - variance(channel))),
      maxOrders: Math.round(orders * (1 + variance(channel))),
      skuBreakdown: {},
      isCancelled: false,
      isOutsourced: !!type,
      ...(type && { outsourceType: type }),
      skuProducts: rows.map((r) => ({ name: r.name, count: r.count })),
      skuDetails: rows.map((r) => ({
        name: r.name,
        description: '单均结算',
        price: r.unitPrice,
        count: r.count,
        ingredients: (Object.keys(r.ingredients) as IngredientType[]).map((t) => ({
          name: INGREDIENT_CONFIG_MAP.get(t)!.name,
          count: r.ingredients[t]! * r.count,
        })),
      })),
    }
  })
  const left = { emergency: OUTSOURCE.emergency.capacity, longterm: OUTSOURCE.longterm.capacity }
  for (const channel of orderedChannels(s)) {
    const f = s.channelOrderForecasts.find((f) => f.channel === channel)!
    const type = f.outsourceType
    for (const r of f.baskets) {
      const outsourced = type ? Math.min(r.count, left[type]) : 0
      if (type) left[type] -= outsourced
      f.outsourced += outsourced
      addNeeds(f.skuBreakdown, r.ingredients, r.count - outsourced)
      if (channel === 'offline') addNeeds(f.skuBreakdown, prepNeeds(r.ingredients), outsourced)
    }
  }
}
