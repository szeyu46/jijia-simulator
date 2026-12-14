import { freshSuite } from '../config/edition'
import type {
  B2BMerchantType,
  EventType,
  FurnitureType,
  GameState,
  PrivateDomain,
  PrivateDomainChannel,
  Recipe,
  StoryEvent,
  Title,
  TutorialStep,
} from '../types'
import { INITIAL_CASH, FRANCHISE_FEE } from '../config/economy'
export * from '../config/economy'

import { PLATFORM_CONFIGS, B2B_MERCHANT_CONFIGS } from '../config/channels'
export * from '../config/channels'
export * from '../config/products'

import type { IngredientType } from '../types'
import { INGREDIENT_CONFIG_MAP, SKU_CONFIGS } from '../config/products'

export const CHANNEL_PRIORITY: string[] = ['b2b', 'mt', 'sg', 'jd', 'offline', 'private_domain']

export const DIRECT_STORE_WEEK = 69

export const MOOD_RESIGN_PROBABILITY = 0.6

export const CHANNEL_LABELS: Record<string, string> = {
  b2b: 'B端供货',
  mt: 'MT外卖',
  sg: 'SG外卖',
  jd: 'JD外卖',
  offline: '线下到店',
  private_domain: '私域运营',
}

export type FurnitureConfig = {
  type: FurnitureType
  name: string
  price: number
  isRequired: boolean
  area: number
  breakRate: number
  repairCost: number
  isStorefront: boolean
}

export const FURNITURE_CONFIGS: FurnitureConfig[] = [
  {
    type: 'cashier',
    name: '收银台',
    price: 1500,
    isRequired: true,
    area: 0,
    breakRate: 0,
    repairCost: 0,
    isStorefront: true,
  },
  {
    type: 'table_chair',
    name: '桌椅(每套)',
    price: 200,
    isRequired: true,
    area: 0,
    breakRate: 0,
    repairCost: 0,
    isStorefront: true,
  },
  {
    type: 'fan_store',
    name: '风扇(店面)',
    price: 300,
    isRequired: false,
    area: 10,
    breakRate: 0.2,
    repairCost: 200,
    isStorefront: true,
  },
  {
    type: 'ac_store',
    name: '空调(店面)',
    price: 5000,
    isRequired: false,
    area: 60,
    breakRate: 0.05,
    repairCost: 300,
    isStorefront: true,
  },
  {
    type: 'packaging_table',
    name: '外卖打包台',
    price: 1000,
    isRequired: true,
    area: 0,
    breakRate: 0,
    repairCost: 0,
    isStorefront: true,
  },
  {
    type: 'tv',
    name: '小电视',
    price: 3000,
    isRequired: false,
    area: 0,
    breakRate: 0,
    repairCost: 0,
    isStorefront: true,
  },
  {
    type: 'projector',
    name: '投影仪',
    price: 8000,
    isRequired: false,
    area: 0,
    breakRate: 0,
    repairCost: 0,
    isStorefront: true,
  },
  {
    type: 'ad_screen',
    name: '临街广告屏',
    price: 2000,
    isRequired: false,
    area: 0,
    breakRate: 0,
    repairCost: 0,
    isStorefront: true,
  },
  {
    type: 'prep_table',
    name: '处理鸡架操作台',
    price: 1000,
    isRequired: true,
    area: 0,
    breakRate: 0,
    repairCost: 0,
    isStorefront: false,
  },
  {
    type: 'mix_table',
    name: '拌鸡架操作台',
    price: 2000,
    isRequired: true,
    area: 0,
    breakRate: 0,
    repairCost: 0,
    isStorefront: false,
  },
  {
    type: 'fridge',
    name: '冰箱',
    price: 5000,
    isRequired: true,
    area: 0,
    breakRate: 0,
    repairCost: 0,
    isStorefront: false,
  },
  {
    type: 'fan_kitchen',
    name: '风扇(后厨)',
    price: 300,
    isRequired: false,
    area: 10,
    breakRate: 0.2,
    repairCost: 200,
    isStorefront: false,
  },
  {
    type: 'ac_kitchen',
    name: '空调(后厨)',
    price: 5000,
    isRequired: false,
    area: 60,
    breakRate: 0.05,
    repairCost: 300,
    isStorefront: false,
  },
]

export const FURNITURE_CONFIG_MAP = new Map(FURNITURE_CONFIGS.map((c) => [c.type, c]))

export const REQUIRED_FURNITURE_TYPES = FURNITURE_CONFIGS.filter((c) => c.isRequired).map((c) => c.type)

export const REQUIRED_FURNITURE_COST = FURNITURE_CONFIGS.filter((c) => c.isRequired).reduce(
  (sum, c) => sum + c.price,
  0,
)

export const TITLE_THRESHOLDS: Title[] = [
  { name: '小有名气', cashThreshold: 100000 },
  { name: '口口相传', cashThreshold: 200000 },
  { name: '当地网红', cashThreshold: 400000 },
  { name: '小众点评必吃榜', cashThreshold: 600000 },
]

export const CLASSIC_RECIPES: Recipe[] = [
  {
    id: 'classic_spicy',
    name: '经典麻辣',
    sauces: { soy_sauce: 2, chili_oil: 2, vinegar: 0, sugar: 0, garlic: 2, sesame: 0, cumin: 0 },
    score: 0,
    isPatented: false,
  },
  {
    id: 'garlic_mild_spicy',
    name: '蒜香微辣',
    sauces: { soy_sauce: 2, chili_oil: 1, vinegar: 0, sugar: 0, garlic: 3, sesame: 0, cumin: 0 },
    score: 0,
    isPatented: false,
  },
  {
    id: 'sweet_sour_appetizer',
    name: '酸甜开胃',
    sauces: { soy_sauce: 2, chili_oil: 0, vinegar: 2, sugar: 2, garlic: 0, sesame: 0, cumin: 0 },
    score: 0,
    isPatented: false,
  },
  {
    id: 'bbq_flavor',
    name: '烧烤风味',
    sauces: { soy_sauce: 2, chili_oil: 0, vinegar: 0, sugar: 0, garlic: 0, sesame: 2, cumin: 3 },
    score: 0,
    isPatented: false,
  },
  {
    id: 'legendary_delicious',
    name: '绝世美味',
    sauces: { soy_sauce: 2, chili_oil: 2, vinegar: 0, sugar: 0, garlic: 2, sesame: 1, cumin: 0 },
    score: 0,
    isPatented: false,
  },
]

export const RECIPE_SCORE_WEIGHTS = {
  flavorBalance: 0.3,
  harmony: 0.25,
  classicBonus: 0.25,
  innovation: 0.1,
  randomBonus: 0.1,
}

export type EventScheduleConfig = {
  type: EventType
  name: string
  periodMonths: number[] | null
  periodYears: number | null
  specificWeek: number | null
  frequencyPerWeek: number
  effect: 'massive' | 'stable' | 'peak'
}

export const EVENT_SCHEDULES: EventScheduleConfig[] = [
  {
    type: 'world_cup',
    name: '世界杯',
    periodMonths: [6, 7],
    periodYears: 4,
    specificWeek: null,
    frequencyPerWeek: 2,
    effect: 'massive',
  },
  {
    type: 'euro_cup',
    name: '欧洲杯',
    periodMonths: [6, 7],
    periodYears: 4,
    specificWeek: null,
    frequencyPerWeek: 2,
    effect: 'massive',
  },
  {
    type: 'champions_league',
    name: '欧冠决赛',
    periodMonths: [5],
    periodYears: 1,
    specificWeek: 3,
    frequencyPerWeek: 1,
    effect: 'peak',
  },
  {
    type: 'lol_regular',
    name: 'LOL常规赛',
    periodMonths: [3, 4, 5, 6, 7, 8, 9],
    periodYears: 1,
    specificWeek: null,
    frequencyPerWeek: 1,
    effect: 'stable',
  },
  {
    type: 'lol_worlds',
    name: 'LOL S赛',
    periodMonths: [11],
    periodYears: 1,
    specificWeek: null,
    frequencyPerWeek: 3,
    effect: 'massive',
  },
  {
    type: 'king_of_glory',
    name: '王者荣耀',
    periodMonths: [1, 2, 3, 4, 5, 6, 7, 8, 9],
    periodYears: 1,
    specificWeek: null,
    frequencyPerWeek: 1,
    effect: 'stable',
  },
  {
    type: 'village_super',
    name: '村超',
    periodMonths: [4, 5, 6, 7, 8, 9, 10, 11],
    periodYears: 1,
    specificWeek: null,
    frequencyPerWeek: 1,
    effect: 'stable',
  },
]

export const SHOP_CONFIG = {
  initialArea: 40,
  initialRent: 6000,
  initialMaxStaff: 6,
  initialMaxCustomers: 6,
  expansionAreaIncrement: 20,
  expansionCost: 5000,
  expansionRentIncrement: 1150,
  expansionStaffIncrement: 3,
  expansionCustomerIncrement: 3,
  maxFloor1Area: 100,
  floor2Cost: 25000,
  floor2RentIncrement: 5750,
  floor2StaffCapacity: 15,
  floor2CustomerCapacity: 15,
  utilitiesCostPerChickenRack: 0.22,
}

export const EMPLOYEE_NAMES = {
  wulin: ['佟湘玉', '白展堂', '郭芙蓉', '吕秀才', '李大嘴', '祝无双', '莫小贝', '邢捕头', '燕小六'],
  zhenhuan: [
    '甄嬛',
    '沈眉庄',
    '安陵容',
    '华妃',
    '皇后',
    '端妃',
    '敬妃',
    '齐妃',
    '曹贵人',
    '苏培盛',
    '流朱',
    '浣碧',
  ],
  sanguo: ['刘备', '关羽', '张飞', '赵云', '诸葛亮', '曹操', '孙权', '周瑜', '吕布', '貂蝉', '典韦', '许褚'],
}

export const INTERN_NAMES = [
  '小明',
  '小红',
  '小华',
  '小李',
  '小张',
  '小王',
  '小赵',
  '小陈',
  '小刘',
  '小杨',
  '小周',
  '小吴',
  '小孙',
  '小朱',
  '小郑',
]

export const SALARY_RANGE: [number, number] = [3500, 4500]

export const SKILL_RANGE: [number, number] = [1, 10]

export const REVEALED_SKILL_COUNT = 2

export const STORY_EVENTS: StoryEvent[] = [
  {
    id: 'game_start',
    triggerWeek: 1,
    title: '游戏开始',
    description: '离职，开鸡架店，支付加盟费',
    type: 'main',
  },
  {
    id: 'first_inspection',
    triggerWeek: 0,
    title: '第一次飞行检查',
    description: '总部随机抽查',
    type: 'main',
  },
  {
    id: 'second_inspection',
    triggerWeek: 0,
    title: '第二次飞行检查',
    description: '总部随机抽查',
    type: 'main',
  },
  {
    id: 'direct_store_opening',
    triggerWeek: 69,
    title: '直营店开业',
    description: '总部开直营店抢客',
    type: 'main',
  },
  {
    id: 'independence',
    triggerWeek: 0,
    title: '独立宣言',
    description: '脱离品牌，启用自研配方',
    type: 'main',
  },
]

export const RANDOM_POSITIVE_EVENTS: Omit<StoryEvent, 'triggerWeek'>[] = [
  {
    id: 'food_blogger',
    title: '美食博主探店',
    description: '一位美食博主来店探店并发布好评',
    type: 'random_positive',
  },
  {
    id: 'regular_bring_new',
    title: '老客带新客',
    description: '老顾客带来了一批新顾客',
    type: 'random_positive',
  },
  {
    id: 'nearby_event',
    title: '周边活动引流',
    description: '附近举办活动带来额外客流',
    type: 'random_positive',
  },
]

export const RANDOM_NEGATIVE_EVENTS: Omit<StoryEvent, 'triggerWeek'>[] = [
  {
    id: 'competitor_price_cut',
    title: '竞争对手降价',
    description: '附近竞争对手推出降价促销',
    type: 'random_negative',
  },
  {
    id: 'supplier_price_hike',
    title: '供应商涨价',
    description: '原料供应商临时涨价',
    type: 'random_negative',
  },
  {
    id: 'equipment_failure',
    title: '设备故障',
    description: '店内设备突然故障需要维修',
    type: 'random_negative',
  },
  { id: 'bad_review_attack', title: '差评攻击', description: '收到恶意差评', type: 'random_negative' },
]

export const TUTORIAL_STEPS: TutorialStep[] = [
  { week: 1, system: '基础采购、制作', task: '完成首次采购，制作第一份鸡架', isCompleted: false },
  { week: 2, system: '人员管理', task: '招聘第一位店员，分配岗位', isCompleted: false },
  { week: 3, system: '外卖平台', task: '查看平台数据，参与一次活动', isCompleted: false },
  { week: 4, system: '私域运营、配方研发', task: '发布一条朋友圈，尝试研发配方', isCompleted: false },
]

export const INITIAL_PRIVATE_DOMAINS: PrivateDomain[] = [
  {
    channel: 'wechat_group',
    followerCount: 50,
    isActive: false,
    isDelegated: false,
    delegatedEmployeeId: null,
    strategy: 'new_product',
  },
  {
    channel: 'moments',
    followerCount: 30,
    isActive: false,
    isDelegated: false,
    delegatedEmployeeId: null,
    strategy: 'new_product',
  },
  {
    channel: 'xiaohongshu',
    followerCount: 20,
    isActive: false,
    isDelegated: false,
    delegatedEmployeeId: null,
    strategy: 'new_product',
  },
]

export const PRIVATE_DOMAIN_CHANNEL_NAMES: Record<PrivateDomainChannel, string> = {
  wechat_group: '微信群',
  moments: '朋友圈',
  xiaohongshu: '小红书',
}

export const B2B_MERCHANT_TYPE_NAMES: Record<B2BMerchantType, string> = {
  night_stall: '夜宵摊',
  chess_room: '棋牌室',
  foot_massage: '足浴店',
  internet_cafe: '网吧',
  board_game: '桌游吧',
  convenience_store: '便利店',
  ktv: 'KTV',
  gym: '健身房',
}

export const STORE_EXPANSION_COSTS = [50000, 120000]

export const SUMMER_MONTHS = [6, 7, 8]

export function isSummer(month: number): boolean {
  return SUMMER_MONTHS.includes(month)
}

export function getShelfLife(ingredientType: IngredientType, month: number): number {
  const config = INGREDIENT_CONFIG_MAP.get(ingredientType)
  if (!config) return 0
  return isSummer(month) ? config.summerShelfLife : config.shelfLife
}

export function createInitialState(seed = 20261212): GameState {
  return {
    seed: seed >>> 0,
    ops: freshSuite(seed),
    actionIndex: 0,
    goal: 'growth',
    acquiredBrand: false,
    acquiredBrandWeek: null,
    brandShare: 10,
    difficulty: 'normal',
    priority: 'contract',
    customPriority: [...CHANNEL_PRIORITY],
    outsourcing: {},
    pendingEmployees: [],
    merchantResults: [],
    branchWeeks: [],
    mainPrice: 13,
    lastCompletedMonthRevenue: 0,
    lastCompletedMonthExpenses: 0,
    monthDemand: 0,
    monthReviews: 0,
    monthQuality: 0,
    quality: 0.82,
    lastMerchBonus: 0,
    lastWeekNotes: [],
    endReason: '',
    lastTrial: null,
    lastPrivateSales: {},
    lastChickenSales: 0,
    lastFoodIncident: { occurred: false, compensation: 0, lawsuitTriggered: false },
    cashBase: 0,
    capital: INITIAL_CASH,
    fixedAssets: REQUIRED_FURNITURE_COST,
    deposits: 0,
    payables: 0,
    audit: { openingCash: 0, openingInventory: {}, purchases: {}, consumed: {}, wasted: {} },
    lastAudit: null,
    ledger: [
      { week: 1, kind: 'capital', item: '开业投入', amount: INITIAL_CASH, cash: INITIAL_CASH },
      { week: 1, kind: 'expense', item: '加盟费', amount: FRANCHISE_FEE, cash: -FRANCHISE_FEE },
      {
        week: 1,
        kind: 'invest',
        item: '开业设备',
        amount: REQUIRED_FURNITURE_COST,
        cash: -REQUIRED_FURNITURE_COST,
      },
    ],
    gameTime: { year: 1, month: 1, week: 1 },
    absoluteWeek: 1,
    cash: INITIAL_CASH - FRANCHISE_FEE - REQUIRED_FURNITURE_COST,
    totalCashEarned: 0,
    totalRevenue: 0,
    totalExpenses: FRANCHISE_FEE,
    stamina: { current: 10, max: 10 },
    shop: {
      floor1Area: SHOP_CONFIG.initialArea,
      hasFloor2: false,
      rent: SHOP_CONFIG.initialRent,
      maxStaff: SHOP_CONFIG.initialMaxStaff,
      maxCustomers: SHOP_CONFIG.initialMaxCustomers,
      furniture: REQUIRED_FURNITURE_TYPES.map((type) => ({ type, count: 1 })),
      utilitiesCost: 0,
    },
    inventory: [],
    employees: [],
    recipes: [],
    activeRecipeId: null,
    platforms: PLATFORM_CONFIGS.map((p) => ({ ...p })),
    privateDomains: INITIAL_PRIVATE_DOMAINS.map((p) => ({ ...p })),
    b2bMerchants: B2B_MERCHANT_CONFIGS.map((m) => ({ ...m })),
    marketingEvents: EVENT_SCHEDULES.map((e) => ({
      type: e.type,
      name: e.name,
      isActive: false,
    })),
    reviews: [],
    cancelledOrdersByChannel: {},
    titles: [],
    currentTitle: null,
    storyEvents: STORY_EVENTS.map((e) => ({ ...e })),
    tutorialSteps: TUTORIAL_STEPS.map((s) => ({ ...s })),
    isFranchisePeriod: true,
    leftFranchise: false,
    brandAwareness: 0,
    hasBeerLicense: false,
    weeklyRevenue: 0,
    weeklyExpenses: 0,
    weeklyRevenueDetail: [],
    weeklyExpensesDetail: [],
    monthlyExpensesDetail: [],
    monthlyRevenue: 0,
    monthlyExpenses: FRANCHISE_FEE,
    storeCount: 1,
    patentedRecipeCount: 0,
    lastWeekSales: [],
    pendingProcurement: [],
    pendingHires: [],
    gamePhase: 'story',
    weekPhase: 'review',
    notifications: [],
    channelOrderForecasts: [],
    fulfilledOrders: {},
    lastMonthChickenRackSales: 0,
    platformOperationStaminaUsed: false,
    privateDomainOperationStaminaUsed: false,
    consecutiveLossMonths: 0,
    weeklyPriceAdjustments: {},
    weeklyProcurementCost: 0,
    bankruptcyCount: 0,
    activeLoans: [],
    pendingBankruptcyStory: null,
    tutorialDismissed: false,
    shopName: '',
    lastMonthOrders: 0,
    lastMonthOnlineOrders: 0,
    lastMonthOfflineOrders: 0,
    lastMonthBadReviews: 0,
    lastMonthMarketingActive: false,
    dianpingScore: null,
    dianpingRank: null,
    dianpingBonus: null,
    dianpingRanking: null,
    talentSubsidyShown: false,
    enabledSkus: SKU_CONFIGS.map((s) => s.id),
    lastWeekEventMerchSold: 0,
    totalInternsHired: 0,
    totalOutsourceCount: 0,
    watchPartyActive: false,
    watchPartyEvent: null,
  }
}
