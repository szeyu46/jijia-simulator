import { z } from 'zod'
import { random } from '../core/RandomEngine'

export const goals = {
  growth: [
    '连锁经营',
    '3 家店 · 3 项高分专利 · 累计营收 50 万 · 完整月营收 10 万 · 品牌 80 或连续盈利 3 个月且品牌 40',
  ],
  local: ['社区鸡架王', '保持单店，连续盈利 12 个月，社区回头客占比达到 35%'],
  delivery: ['外卖霸主', '完整月交付外卖 5,000 单且该月盈利，累计净利润为正，三平台营业且评分均达 4.8'],
  supply: ['供应链大亨', '累计与 8 家商户达成战略合作，最近完整月合同收入占比至少 50%，该月盈利'],
  famous: ['人气招牌', '品牌 90，私域合计 1,200 位粉丝，至少一项高分专利'],
  acquisition: ['收购总部', '独立后支付 50 万元，完成包含收购当周的 12 个经营周'],
  freedom: ['财务自由', '累计净利润与扣除应付和借款后的现金都达到 300 万元'],
  legacy: ['十年老店', '经营满 480 周，最近连续 6 个月盈利'],
} as const
export type Goal = keyof typeof goals
export const channels = ['offline', 'mt', 'sg', 'jd'] as const
export type Channel = (typeof channels)[number]
export const segments = [
  {
    name: '大学生',
    price: 1.7,
    quality: 0.65,
    loyalty: 0.48,
    desc: '重价格和饱腹感，寒暑假离校',
    favorite: '配菜',
  },
  {
    name: '写字楼白领',
    price: 0.85,
    quality: 1.35,
    loyalty: 0.6,
    desc: '在意配送、口碑与出餐稳定',
    favorite: '工作餐',
  },
  {
    name: '周边居民',
    price: 1.05,
    quality: 1.05,
    loyalty: 0.93,
    desc: '回购频繁，关注新鲜与熟客福利',
    favorite: '家常味',
  },
  {
    name: '观赛球迷',
    price: 0.56,
    quality: 0.8,
    loyalty: 0.38,
    desc: '赛事周集中到店，喜欢饮料与观赛',
    favorite: '观赛套餐',
  },
  {
    name: '到访游客',
    price: 0.47,
    quality: 1.45,
    loyalty: 0.1,
    desc: '节假日集中到访，偏好达人推荐',
    favorite: '招牌菜',
  },
]
export const rivals = [
  { name: '老张鸡架', style: '低价走量', price: 11.5, quality: 0.72, bias: [1.5, 0.78, 1.08, 0.8, 0.6] },
  { name: '北街手撕鸡', style: '品质溢价', price: 15, quality: 0.96, bias: [0.6, 1.34, 0.9, 0.75, 1.39] },
  { name: '九十分钟', style: '球迷夜宵', price: 13.5, quality: 0.84, bias: [0.91, 0.8, 0.88, 1.7, 0.7] },
  { name: '联营直营店', style: '规模扩店', price: 13, quality: 0.85, bias: [0.8, 1.15, 1.25, 0.86, 0.93] },
  { name: '红炉炸鸡', style: '社媒拉新', price: 14, quality: 0.8, bias: [1.03, 0.87, 0.7, 0.87, 1.52] },
]
export const campaigns = {
  none: { title: '日常价', cost: 0, desc: '无额外投放' },
  meal: { title: '满 15 减 2', cost: 0, desc: '按菜品标价满减，吸引学生凑单' },
  feast: { title: '满 17 减 3', cost: 0, desc: '饮品和高价套餐更受欢迎' },
  trial: { title: '新客减 2', cost: 0, desc: '首次购买的顾客每单补贴 2 元' },
  return: { title: '熟客减 1', cost: 0, desc: '模拟回头客专享，提升复购' },
  influencer: { title: '达人探店', cost: 480, desc: '按渠道每周 480 元，吸引学生和游客' },
  evening: { title: '晚市减 2', cost: 0, desc: '按晚市订单减 2 元，观赛周晚市占比提高' },
  referral: { title: '老带新', cost: 0, desc: '由熟客转介绍的订单减 2 元' },
  shipping: { title: '满 16 包邮', cost: 0, desc: '仅限外卖，满 16 元商家再补贴 1 元运费' },
  extra: { title: '加 1 元配菜', cost: 0, desc: '单点主食加购一份配菜仅收 1 元' },
}
const count = z.int().nonnegative(),
  num = z.number().finite(),
  rate = num.min(0).max(1)
export const offerSchema = z.object({
  delta: z.int().min(-2).max(2),
  campaign: z.enum(Object.keys(campaigns) as [keyof typeof campaigns, ...(keyof typeof campaigns)[]]),
})
export type Offer = z.infer<typeof offerSchema>
export const sameOffer = (a: Offer, b: Offer) => a.delta === b.delta && a.campaign === b.campaign
export const neutral = (): Offer => ({ delta: 0, campaign: 'none' })
export const armSchema = z.object({
  offer: offerSchema,
  views: count,
  orders: count,
  sold: count,
  gmv: num,
  discount: num,
  net: num,
  expense: num,
  contribution: num,
})
export type Arm = z.infer<typeof armSchema>
export const emptyArm = (offer: Offer): Arm => ({
  offer: { ...offer },
  views: 0,
  orders: 0,
  sold: 0,
  gmv: 0,
  discount: 0,
  net: 0,
  expense: 0,
  contribution: 0,
})
const experiment = z.object({
  channel: z.enum(channels),
  a: armSchema,
  b: armSchema,
  start: count,
  duration: z.union([z.literal(1), z.literal(2), z.literal(4)]),
  elapsed: count.max(4),
  stopped: z.boolean(),
})
export type Experiment = z.infer<typeof experiment>
const rivalSchema = z.object({
  price: num.min(8).max(20),
  quality: rate,
  cash: num,
  profit: num,
  sold: count,
  shops: count.min(1).max(4),
  pause: count,
  promo: rate,
  action: z.string(),
  losses: count,
})
const profile = z.object({ potential: count, wanted: count, sold: count, loyalty: rate })
const history = z.object({
  week: count,
  profit: num,
  sales: num,
  fulfilled: count,
  demand: count,
  cash: num,
  load: num,
  brand: num,
  share: rate,
  spoilage: num.min(0),
})
export const suiteSchema = z.object({
  lean: z.boolean(),
  scaledWeek: count,
  assisted: z.boolean(),
  plan: z.string(),
  planMonth: count,
  template: z.boolean(),
  buffer: z.union([z.literal(0), z.literal(5), z.literal(10), z.literal(18)]),
  limit: count.max(1000000),
  autoBuy: z.boolean(),
  manager: z.boolean(),
  autoAppeal: z.boolean(),
  won: z.boolean(),
  winWeek: count,
  streak: count,
  monthDelivery: count,
  monthContract: num,
  lastDelivery: count,
  lastContract: num,
  strategic: z.array(z.string()),
  rivals: z.array(rivalSchema).length(5),
  profiles: z.array(profile).length(5),
  offers: z.object({ offline: offerSchema, mt: offerSchema, sg: offerSchema, jd: offerSchema }),
  ledgerOffers: z.array(z.object({ channel: z.enum(channels), data: armSchema })).max(4),
  active: experiment.nullable(),
  results: z.array(experiment).max(6),
  history: z.array(history).max(16),
  lastCosts: z.record(z.string(), num),
  previousCosts: z.record(z.string(), num),
  lastNotice: z.string(),
  trend: z.string(),
  event: z.enum(['none', 'blog', 'referral', 'festival', 'cut', 'supply']),
  lastMarket: count,
  lastSold: count,
  lastUnserved: count,
})
export type Suite = z.infer<typeof suiteSchema>
export function freshSuite(seed: number): Suite {
  const rng = random(seed, 'world')
  return {
    lean: false,
    scaledWeek: 0,
    assisted: false,
    plan: '',
    planMonth: 0,
    template: false,
    buffer: 5,
    limit: 30000,
    autoBuy: false,
    autoAppeal: false,
    manager: false,
    won: false,
    winWeek: 0,
    streak: 0,
    monthDelivery: 0,
    monthContract: 0,
    lastDelivery: 0,
    lastContract: 0,
    strategic: [],
    rivals: rivals.map((r) => ({
      price: r.price,
      quality: r.quality,
      cash: Math.round(12000 + rng() * 22000),
      profit: 0,
      sold: 0,
      shops: 1,
      pause: 0,
      promo: 0,
      action: '开门迎客',
      losses: 0,
    })),
    profiles: segments.map(() => ({ potential: 0, wanted: 0, sold: 0, loyalty: 0.12 })),
    offers: { offline: neutral(), mt: neutral(), sg: neutral(), jd: neutral() },
    ledgerOffers: [],
    active: null,
    results: [],
    history: [],
    lastCosts: {},
    previousCosts: {},
    lastNotice: '',
    trend: '本周商圈平稳',
    event: 'none',
    lastMarket: 0,
    lastSold: 0,
    lastUnserved: 0,
  }
}
export const isRetail = (id: string): id is Channel => (channels as readonly string[]).includes(id)
export function describeOffer(o: Offer) {
  return (
    (o.delta ? '标价' + (o.delta > 0 ? '+' : '') + o.delta + ' 元' : '原标价') +
    ' · ' +
    campaigns[o.campaign].title
  )
}
