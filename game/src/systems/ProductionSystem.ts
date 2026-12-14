import type { GameState, MerchantFulfillment } from '../types'
import { CHANNEL_LABELS, OUTSOURCE, OVERTIME_RATE, SHOP_CONFIG } from '../core/constants'
import { money } from '../core/RandomEngine'
import { baskets, delivery, orderedChannels, prepNeeds } from './OrderSystem'
import { capacities } from './PersonnelSystem'
import { stockRoom } from './InventorySystem'
import { post } from './FinanceSystem'
import { isRetail } from '../config/edition'
import { startLots } from './Experiments'
import { capture } from './MarketSystem'
import { finishContracts } from './B2BSystem'

export function produce(s: GameState) {
  const plans = capture(s)
  const lots = startLots(s, plans)
  const cap = capacities(s)
  const reserve = stockRoom(s)
  const left = { emergency: OUTSOURCE.emergency.capacity, longterm: OUTSOURCE.longterm.capacity }
  const merchants: MerchantFulfillment[] = []
  const performance: Record<string, { freshness: number; quality: number; unsafe: number }> = {}
  let cooked = 0,
    prepped = 0,
    packed = 0,
    served = 0,
    demand = 0,
    sold = 0
  let exposure = 0,
    exposedSales = 0,
    risky = false
  s.lastWeekSales = []
  s.fulfilledOrders = {}
  s.cancelledOrdersByChannel = {}
  s.lastPrivateSales = {}
  s.lastWeekEventMerchSold = s.lastMerchBonus = 0
  for (const channel of orderedChannels(s)) {
    const rows = baskets(s, channel, true)
    if (!rows.length) continue
    const products: Record<string, number> = {}
    const offline = channel === 'offline'
    const type = s.outsourcing[channel]
    const vendor = type && OUTSOURCE[type]
    const allowed = s.enabledSkus.includes('main_chicken_rack')
    let requested = 0,
      fulfilled = 0,
      outsourced = 0,
      revenue = 0,
      cost = 0,
      fresh = 0,
      unsafe = 0
    const startCooked = cooked
    for (const row of rows) {
      requested += row.count
      const offered = allowed && type ? Math.min(row.count, left[type]) : 0
      // Takeout contractors supply complete baskets. Dine-in contractors only prep chicken.
      const prepared = offline
        ? reserve(prepNeeds(row.ingredients), Math.min(offered, cap.cook - cooked, cap.service - served))
        : { count: offered, cost: 0, freshness: 1, unsafe: 0, risky: false }
      const ext = prepared.count
      if (type) left[type] -= ext
      if (offline) {
        served += ext
        cooked += ext
      }
      const internalLimit = Math.min(
        cap.prep - prepped,
        cap.cook - cooked,
        offline ? cap.service - served : cap.pack - packed,
      )
      const local = reserve(row.ingredients, allowed ? Math.min(row.count - ext, internalLimit) : 0)
      const qty = local.count + ext
      if (isRetail(channel)) {
        const arm = lots[channel]![row.arm === 'b' ? 1 : 0]
        arm.orders += row.count
        arm.sold += qty
        arm.gmv += qty * (row.gmv ?? 0)
        arm.discount += qty * (row.discount ?? 0)
        arm.net += row.unitPrice * qty
        const made = local.count + (offline ? ext : 0)
        const additional =
          Math.max(0, cooked + local.count - cap.standard) -
          Math.max(0, cooked - (offline ? ext : 0) - cap.standard)
        arm.contribution +=
          row.unitPrice * qty -
          prepared.cost -
          local.cost -
          delivery(s, channel) * qty -
          (vendor ? (offline ? vendor.prep : vendor.price) * ext : 0) -
          additional * OVERTIME_RATE -
          made * SHOP_CONFIG.utilitiesCostPerChickenRack
      }
      cooked += local.count
      prepped += local.count
      if (offline) served += local.count
      else packed += local.count
      cost += local.cost + prepared.cost
      outsourced += ext
      fulfilled += qty
      revenue += row.unitPrice * qty
      fresh += local.freshness * local.count + ext * (offline ? prepared.freshness : (vendor?.quality ?? 1))
      const contaminated = local.unsafe + prepared.unsafe
      unsafe += contaminated
      exposedSales += contaminated * row.unitPrice
      risky ||= local.risky || prepared.risky
      for (const id of row.products) if (qty) products[id] = (products[id] || 0) + qty
      s.lastWeekEventMerchSold += (row.ingredients.event_merch ?? 0) * qty
      s.lastMerchBonus += row.merchBonus * qty
      if (channel === 'b2b')
        merchants.push({
          merchantId: row.source!,
          requestedOrders: row.count,
          fulfilledOrders: qty,
          cancelledOrders: row.count - qty,
          unitPrice: row.unitPrice,
          revenue: money(row.unitPrice * qty),
          breachPenalty: 0,
          deliveryFee: 0,
        })
      if (channel === 'private_domain')
        s.lastPrivateSales[row.source!] = (s.lastPrivateSales[row.source!] || 0) + qty
    }
    const shipping = delivery(s, channel) * fulfilled
    const outsourceFee = vendor ? (offline ? vendor.prep : vendor.price) * outsourced : 0
    const overtime =
      (Math.max(0, cooked - cap.standard) - Math.max(0, startCooked - cap.standard)) * OVERTIME_RATE
    const contribution = money(
      revenue -
        cost -
        shipping -
        outsourceFee -
        overtime -
        (cooked - startCooked) * SHOP_CONFIG.utilitiesCostPerChickenRack,
    )
    const predictedOrders = s.channelOrderForecasts.find((f) => f.channel === channel)?.orders ?? 0
    s.lastWeekSales.push({
      channel,
      orders: fulfilled,
      predictedOrders,
      actualOrders: requested,
      fulfilledOrders: fulfilled,
      revenue: money(revenue),
      contribution,
      products,
      outsourced,
    })
    s.fulfilledOrders[channel] = fulfilled
    s.cancelledOrdersByChannel[channel] = requested - fulfilled
    post(s, 'sale', CHANNEL_LABELS[channel], revenue)
    post(s, 'consume', '已售原料成本', cost)
    post(s, 'expense', '配送费', shipping)
    post(s, 'expense', offline ? '半成品加工' : '外包履约', outsourceFee)
    post(s, 'expense', '加班费', overtime)
    performance[channel] = {
      freshness: fulfilled ? fresh / fulfilled : 0,
      quality: 1 - ((1 - (vendor?.quality ?? 1)) * outsourced) / Math.max(1, fulfilled),
      unsafe,
    }
    exposure += unsafe
    demand += requested
    sold += fulfilled
  }
  s.totalOutsourceCount += s.lastWeekSales.filter((r) => r.outsourced).length
  finishContracts(s, merchants)
  s.lastChickenSales = sold
  return {
    plans,
    lots,
    cooked,
    packed,
    served,
    sold,
    demand,
    exposure,
    exposedSales,
    risky,
    performance,
    cap,
  }
}
export type Production = ReturnType<typeof produce>
