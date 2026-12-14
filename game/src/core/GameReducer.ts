import type { GameState, Employee, Skill } from '../types'
import type { GameAction } from './GameAction'
import {
  createInitialState,
  EXPANSION_PROCEEDS,
  ACQUISITION_COST,
  HIRE_COST,
  BARGAIN_REJECTION_PROBABILITY,
  INTERN_NAMES,
  INTERN_HIRE_COST,
  INTERN_SALARY,
  CHANNEL_PRIORITY,
  SKU_CONFIG_MAP,
  RECIPE_RESEARCH_COST,
  FURNITURE_CONFIG_MAP,
  SHOP_CONFIG,
  DUAL_ROLE_WAGE_BONUS,
} from './constants'
import { configure, rescue } from '../systems/Operations'
import { manageTrial } from '../systems/Experiments'
import { runMonth, advanceWeek, draft, patentCount, prepareWeek } from './GameEngine'
import { random, stream, type Rng } from './RandomEngine'
import { purchase, discard } from '../systems/InventorySystem'
import { refreshForecasts } from '../systems/OrderSystem'
import { clearDelegates, generateCandidates, calculateBargainSalary } from '../systems/PersonnelSystem'
import { generateRecipeName, scoreRecipe, signature, validMix } from '../systems/RecipeSystem'
import { post, repay, borrowForExpansion } from '../systems/FinanceSystem'
import { discover, sign } from '../systems/B2BSystem'
import { setMarketing, inSeason, canWatch, syncEvents } from '../systems/MarketingSystem'
import { appeal, leave } from '../systems/PlatformSystem'
import { independent, openBranch, branchCost } from '../systems/ExpansionSystem'

function start(state: GameState, a: Extract<GameAction, { type: 'START_GAME' }>) {
  const s = createInitialState(a.seed ?? state.seed)
  s.goal = a.goal ?? 'growth'
  s.difficulty = a.difficulty ?? 'normal'
  s.shopName = state.shopName
  s.gamePhase = 'playing'
  const jobs = ['kitchen', 'cashier', 'kitchen', 'waiter'] as const
  s.employees = generateCandidates(4, random(s.seed, 'opening'), 'opening').map((c, i) => ({
    id: c.id,
    name: c.name,
    skills: c.skills,
    position: jobs[i],
    salary: c.expectedSalary,
    baseSalary: c.expectedSalary,
    mood: 70,
    isDualRole: false,
    weekHired: 1,
  }))
  if (a.lean) {
    s.employees = s.employees.slice(0, 1)
    rescue(s, 'community')
    s.ops.plan = ''
    s.notifications = ['社区小店开业 · 老板收银，每周预留 3 点体力']
  }
  prepareWeek(s)
  return s
}

function spend(s: GameState, item: string, cost: number, stamina = 1, investment = false) {
  if (s.stamina.current < stamina || s.cash < cost) {
    s.notifications.push('现金或体力不足')
    return false
  }
  s.stamina.current -= stamina
  post(s, investment ? 'invest' : 'expense', item, cost)
  return true
}
const full = (s: GameState) => s.employees.length + s.pendingEmployees.length >= s.shop.maxStaff
function intern(s: GameState, rng: Rng) {
  const names = INTERN_NAMES.filter((n) => !s.employees.some((e) => e.name === n))
  if (!names.length || full(s) || !spend(s, '实习生招聘费', INTERN_HIRE_COST)) return
  const name = names[Math.floor(rng() * names.length)]
  const low = () => Math.floor(rng() * 3) + 1
  const mid = () => Math.floor(rng() * 5) + 3
  s.employees.push({
    id: 'intern_' + s.actionIndex,
    name,
    salary: INTERN_SALARY,
    position: 'kitchen',
    isIntern: true,
    skills: { speechcraft: low(), patience: low(), carefulness: low(), speed: mid(), stamina_skill: mid() },
    mood: 80,
    isDualRole: false,
    weekHired: s.absoluteWeek,
  })
  s.totalInternsHired++
  s.notifications.push(name + '已到岗，按本周起计薪')
}
function toggleDual(e: Employee) {
  if (e.isIntern) return
  e.baseSalary ??= e.isDualRole ? Math.round(e.salary / (1 + DUAL_ROLE_WAGE_BONUS)) : e.salary
  e.isDualRole = !e.isDualRole
  e.salary = e.isDualRole ? Math.round(e.baseSalary * (1 + DUAL_ROLE_WAGE_BONUS)) : e.baseSalary
}
const skillNames: Record<keyof Skill, string> = {
  speechcraft: '口才',
  patience: '耐心',
  stamina_skill: '体力',
  carefulness: '细心',
  speed: '速度',
}

function apply(s: GameState, a: GameAction, rng: Rng) {
  switch (a.type) {
    case 'RESCUE':
      return rescue(s, a.payload)
    case 'CONFIGURE_TOOLS':
      return configure(s, a.payload)
    case 'SET_OFFER':
    case 'BEGIN_EXPERIMENT':
    case 'END_EXPERIMENT':
      return manageTrial(s, a)
    case 'PURCHASE_INGREDIENTS':
      return purchase(s, [a.payload])
    case 'BATCH_PURCHASE_INGREDIENTS':
      return purchase(s, a.payload.items)
    case 'DISCARD_EXPIRED':
    case 'USE_EXPIRED': {
      const i = s.inventory[a.payload.inventoryIndex]
      if (!i || i.remainingShelfLife > 0) return
      if (a.type === 'USE_EXPIRED') {
        i.useExpired = true
        s.notifications.push('模拟风险已开启，实际售出后有 80% 概率发生顾客不适')
      } else {
        discard(s, i)
        s.inventory.splice(a.payload.inventoryIndex, 1)
      }
      return
    }
    case 'RECRUIT_EMPLOYEES':
      if (full(s) || s.pendingHires.length || !spend(s, '招聘费', HIRE_COST)) return
      s.pendingHires = generateCandidates(3 + Math.floor(rng() * 3), rng, 'hire_' + s.actionIndex)
      s.notifications.push('已招募 ' + s.pendingHires.length + ' 名候选人，本周内确认录用')
      return
    case 'HIRE_EMPLOYEE': {
      const c = s.pendingHires.find((c) => c.id === a.payload.candidateId)
      if (!c || full(s)) return
      s.pendingHires = s.pendingHires.filter((v) => v !== c)
      if (a.payload.bargain && rng() < BARGAIN_REJECTION_PROBABILITY) {
        s.notifications.push(c.name + '拒绝降薪，已退出本轮招聘')
        return
      }
      const salary = a.payload.bargain ? calculateBargainSalary(c.expectedSalary) : c.expectedSalary
      s.pendingEmployees.push({
        id: c.id,
        name: c.name,
        skills: c.skills,
        salary,
        baseSalary: salary,
        position: 'none',
        mood: 70,
        isDualRole: false,
        weekHired: s.absoluteWeek + 1,
      })
      s.notifications.push(c.name + '下周到岗，月薪 ' + salary + ' 元')
      return
    }
    case 'HIRE_INTERN':
      return intern(s, rng)
    case 'FIRE_EMPLOYEE':
    case 'TOGGLE_DUAL_ROLE':
    case 'ASSIGN_POSITION':
    case 'TALK_TO_EMPLOYEE':
    case 'PUSH_EMPLOYEE': {
      const e = s.employees.find((e) => e.id === a.payload.employeeId)
      if (!e) return
      if (a.type === 'ASSIGN_POSITION') e.position = a.payload.position
      if (a.type === 'TOGGLE_DUAL_ROLE') toggleDual(e)
      if (a.type === 'FIRE_EMPLOYEE' && (e.isIntern || spend(s, '遣散费', e.salary, 0))) {
        s.employees = s.employees.filter((v) => v !== e)
        clearDelegates(s)
        s.notifications.push(e.name + '已离职')
      }
      if (a.type === 'TALK_TO_EMPLOYEE' && s.stamina.current) {
        s.stamina.current--
        const success = rng() < 0.5
        if (success) e.mood = Math.min(100, e.mood + 10)
        s.notifications.push(e.name + (success ? '心情好转' : '暂时想静一静'))
      }
      if (a.type === 'PUSH_EMPLOYEE' && s.stamina.current) {
        const keys = (Object.keys(skillNames) as (keyof Skill)[]).filter((k) => e.skills[k] < 10)
        if (!keys.length) return
        s.stamina.current--
        if (rng() < 0.5) {
          const key = keys[Math.floor(rng() * keys.length)]
          e.skills[key]++
          s.notifications.push(e.name + skillNames[key] + '提升 1 点')
        } else {
          e.mood = Math.max(0, e.mood - 10)
          s.notifications.push(e.name + '心情下降 10 点')
        }
      }
      return
    }
    case 'RESEARCH_RECIPE': {
      if (!validMix(a.payload)) return
      const key = signature(a.payload)
      if (s.recipes.some((r) => signature(r.sauces) === key)) {
        s.notifications.push('该配方已研发')
        return
      }
      if (!spend(s, '配方研发', RECIPE_RESEARCH_COST, 2)) return
      const trial = scoreRecipe(a.payload, random(s.seed, 'recipe/' + key))
      s.lastTrial = trial
      const name = generateRecipeName(a.payload)
      s.recipes.push({
        id: 'recipe_' + key,
        name,
        sauces: { ...a.payload },
        score: trial.total,
        isPatented: false,
      })
      s.notifications.push(name + '研发完成，评分 ' + trial.total)
      return
    }
    case 'PATENT_RECIPE':
    case 'SET_ACTIVE_RECIPE': {
      const r = s.recipes.find((r) => r.id === a.payload.recipeId)
      if (!r || r.score < 7) return
      if (a.type === 'SET_ACTIVE_RECIPE') {
        s.activeRecipeId = r.id
        return
      }
      if (r.score < 8 || s.recipes.some((v) => v.isPatented && signature(v.sauces) === signature(r.sauces)))
        return
      r.isPatented = true
      s.patentedRecipeCount = patentCount(s)
      s.brandAwareness = Math.min(100, s.brandAwareness + 5)
      s.notifications.push('专利已登记，品牌知名度 +5')
      return
    }
    case 'JOIN_PLATFORM':
    case 'LEAVE_PLATFORM':
    case 'SET_DELIVERY_METHOD':
    case 'TOGGLE_PLATFORM_MARKETING':
    case 'SET_MARKETING_TIER':
    case 'TOGGLE_PLATFORM_DELEGATION':
    case 'PLATFORM_OPERATION': {
      const p = s.platforms.find((p) => p.id === a.payload.platformId)
      if (!p) return
      if (a.type === 'JOIN_PLATFORM') {
        if (p.isJoined || s.cash < p.deposit || !s.stamina.current) return
        post(s, 'deposit', p.name + '保证金', p.deposit)
        p.isJoined = true
        p.weekJoined = s.absoluteWeek
        s.stamina.current--
        s.notifications.push('已入驻' + p.name + '，备货预测已更新')
        return
      }
      if (!p.isJoined) return
      if (a.type === 'LEAVE_PLATFORM') leave(s, p)
      if (a.type === 'SET_DELIVERY_METHOD') p.deliveryMethod = a.payload.method
      if (a.type === 'TOGGLE_PLATFORM_DELEGATION' && s.isFranchisePeriod) p.isDelegated = !p.isDelegated
      if (a.type === 'SET_MARKETING_TIER') setMarketing(s, p, a.payload.tier)
      if (a.type === 'TOGGLE_PLATFORM_MARKETING') setMarketing(s, p, p.marketingActive ? undefined : 300)
      if (
        a.type === 'PLATFORM_OPERATION' &&
        !p.isDelegated &&
        !s.platformOperationStaminaUsed &&
        s.stamina.current
      ) {
        s.stamina.current--
        s.platformOperationStaminaUsed = true
      }
      return
    }
    case 'ACTIVATE_PRIVATE_DOMAIN':
    case 'DELEGATE_PRIVATE_DOMAIN':
    case 'SET_PRIVATE_DOMAIN_STRATEGY':
    case 'PRIVATE_DOMAIN_OPERATION': {
      const d = s.privateDomains.find((d) => d.channel === a.payload.channel)
      if (!d) return
      if (a.type === 'ACTIVATE_PRIVATE_DOMAIN') {
        if (!d.isActive && !s.stamina.current) return
        if (!d.isActive) s.stamina.current--
        d.isActive = !d.isActive
        if (!d.isActive) {
          d.isDelegated = false
          d.delegatedEmployeeId = null
        }
      }
      if (a.type === 'DELEGATE_PRIVATE_DOMAIN') {
        const id = a.payload.employeeId
        if (
          id &&
          (!s.employees.some((e) => e.id === id) ||
            s.privateDomains.some((v) => v !== d && v.isActive && v.delegatedEmployeeId === id))
        )
          return
        d.delegatedEmployeeId = id
        d.isDelegated = !!id
      }
      if (a.type === 'SET_PRIVATE_DOMAIN_STRATEGY') d.strategy = a.payload.strategy
      if (
        a.type === 'PRIVATE_DOMAIN_OPERATION' &&
        !d.isDelegated &&
        !s.privateDomainOperationStaminaUsed &&
        s.stamina.current
      ) {
        s.stamina.current--
        s.privateDomainOperationStaminaUsed = true
      }
      return
    }
    case 'EXPAND_B2B':
      return discover(s, rng)
    case 'SIGN_B2B_CONTRACT': {
      const m = s.b2bMerchants.find((m) => m.type === a.payload.merchantType)
      if (m) sign(s, m, !!a.payload.negotiate, rng)
      return
    }
    case 'BUY_FURNITURE':
    case 'REPAIR_FURNITURE': {
      const type = a.payload.furnitureType
      const cfg = FURNITURE_CONFIG_MAP.get(type)
      if (!cfg) return
      const f = s.shop.furniture.find((f) => f.type === type)
      if (a.type === 'REPAIR_FURNITURE') {
        if (!f?.brokenCount || !spend(s, '维修费', f.brokenCount * cfg.repairCost, 0)) return
        f.count += f.brokenCount
        f.brokenCount = 0
      } else if (spend(s, cfg.name, cfg.price, 1, true)) {
        if (f) f.count++
        else s.shop.furniture.push({ type, count: 1 })
      }
      return
    }
    case 'EXPAND_SHOP':
    case 'BUILD_FLOOR2': {
      const floor = a.type === 'BUILD_FLOOR2'
      const cfg = SHOP_CONFIG
      if (s.shop.hasFloor2 || floor !== s.shop.floor1Area >= cfg.maxFloor1Area) return
      if (!spend(s, floor ? '二层建设' : '扩建店铺', floor ? cfg.floor2Cost : cfg.expansionCost, 1, true))
        return
      if (floor) s.shop.hasFloor2 = true
      else s.shop.floor1Area += cfg.expansionAreaIncrement
      s.shop.maxCustomers += floor ? cfg.floor2CustomerCapacity : cfg.expansionCustomerIncrement
      s.shop.maxStaff += floor ? cfg.floor2StaffCapacity : cfg.expansionStaffIncrement
      s.shop.rent += floor ? cfg.floor2RentIncrement : cfg.expansionRentIncrement
      return
    }
    case 'ACQUIRE_BRAND':
      if (s.goal !== 'acquisition' || !s.leftFranchise || s.acquiredBrand || s.cash < ACQUISITION_COST) return
      post(s, 'invest', '收购总部', ACQUISITION_COST)
      s.acquiredBrand = true
      s.acquiredBrandWeek = s.absoluteWeek
      s.notifications.push('总部收购完成，已开放 10% 的品牌客流，可在周报调整。')
      return
    case 'SET_BRAND_SHARE':
      if (s.acquiredBrand && Number.isInteger(a.payload) && a.payload >= 10 && a.payload <= 100)
        s.brandShare = a.payload
      return
    case 'OPEN_BRANCH':
      if (s.ops.lean) return
      if (a.finance) {
        if (
          s.activeLoans.length ||
          s.stamina.current < 2 ||
          s.absoluteWeek < 5 ||
          s.cash + EXPANSION_PROCEEDS < (branchCost(s) ?? Infinity)
        )
          return
        borrowForExpansion(s)
      }
      return openBranch(s)
    case 'GET_BEER_LICENSE':
      if (!s.hasBeerLicense && s.stamina.current) {
        s.stamina.current--
        s.hasBeerLicense = true
      }
      return
    case 'PLAN_MARKETING': {
      const events = s.marketingEvents.filter((e) => !e.isActive && inSeason(s, e.type))
      if (!events.length || !s.stamina.current) return
      s.stamina.current--
      events.forEach((e) => {
        e.isActive = true
      })
      s.notifications.push('本周已激活 ' + events.map((e) => e.name).join('、'))
      return
    }
    case 'STOP_MARKETING':
    case 'TOGGLE_WATCH_PARTY': {
      const event = s.marketingEvents.find((e) => e.isActive && e.type === a.payload.eventType)
      if (!event) return
      if (a.type === 'STOP_MARKETING') event.isActive = false
      else if (canWatch(s)) {
        s.watchPartyActive = s.watchPartyEvent !== event.type
        s.watchPartyEvent = s.watchPartyActive ? event.type : null
      }
      syncEvents(s)
      return
    }
    case 'APPEAL_REVIEW':
      return appeal(s, a.payload.reviewIndex)
    case 'APPEAL_ALL_REVIEWS':
      return appeal(s)
    case 'COMMUNICATE_HQ':
      if (s.isFranchisePeriod && s.stamina.current) {
        s.stamina.current--
        s.notifications.push(rng() < 0.6 ? '总部已收到建议' : '总部未回应')
      }
      return
    case 'TOGGLE_SKU_FRANCHISE':
    case 'TOGGLE_SKU_INDEPENDENT': {
      const id = a.payload.skuId
      if (!SKU_CONFIG_MAP.has(id) || (a.type === 'TOGGLE_SKU_FRANCHISE') !== s.isFranchisePeriod) return
      if (s.isFranchisePeriod) {
        if (!s.stamina.current) return
        s.stamina.current--
        if (rng() < 0.5) {
          s.notifications.push('总部未批准此次调整')
          return
        }
      }
      s.enabledSkus = s.enabledSkus.includes(id)
        ? s.enabledSkus.filter((v) => v !== id)
        : [...s.enabledSkus, id]
      return
    }
    case 'SET_PRICE':
      if (!s.isFranchisePeriod && [12, 13, 14].includes(a.payload)) s.mainPrice = a.payload
      return
    case 'DECLARE_INDEPENDENCE':
    case 'LEAVE_FRANCHISE':
      return independent(s)
    case 'REPAY_LOAN':
      if (!repay(s, a.payload.loanIndex)) s.notifications.push('现金不足，无法还款')
      return
    case 'SET_PRIORITY': {
      const { strategy, channels } = a.payload
      if (channels) {
        if (
          channels.length !== CHANNEL_PRIORITY.length ||
          CHANNEL_PRIORITY.some((c) => !channels.includes(c))
        )
          return
        s.customPriority = [...channels]
      }
      s.priority = strategy
      return
    }
    case 'OUTSOURCE_CHANNEL': {
      const { channel, outsourceType } = a.payload
      if (s.outsourcing[channel] || !s.channelOrderForecasts.some((f) => f.channel === channel && f.orders))
        return
      if (outsourceType === 'longterm' && s.absoluteWeek < 5) return
      s.outsourcing[channel] = outsourceType
      return
    }
    case 'STOP_OUTSOURCE':
      delete s.outsourcing[a.payload.channel]
      return
  }
}

export function gameReducer(state: GameState, a: GameAction): GameState {
  switch (a.type) {
    case 'START_GAME':
      return start(state, a)
    case 'SET_SHOP_NAME':
      return { ...state, shopName: a.payload.name }
    case 'LOAD_STATE':
      return a.payload
    case 'MESSAGE':
      return { ...state, notifications: [...state.notifications, a.payload] }
    case 'RUN_MONTH':
      return runMonth(state)
    case 'CONTINUE_GAME':
      return state.gamePhase === 'victory'
        ? { ...state, gamePhase: 'playing', ops: { ...state.ops, won: true } }
        : state
    case 'ADVANCE_WEEK':
      return advanceWeek(state)
    case 'DISMISS_BANKRUPTCY_STORY':
      return { ...state, pendingBankruptcyStory: null }
    case 'DISMISS_TUTORIAL':
      return { ...state, tutorialDismissed: true }
    case 'DISMISS_TALENT_SUBSIDY':
      return { ...state, talentSubsidyShown: true }
    case 'DISMISS_NOTIFICATION':
      return { ...state, notifications: state.notifications.filter((_, i) => i !== a.payload.index) }
    case 'SET_WEEK_PHASE':
      return { ...state, weekPhase: a.payload }
    case 'COMPLETE_TUTORIAL_STEP':
      return {
        ...state,
        tutorialSteps: state.tutorialSteps.map((t) =>
          t.week === a.payload.week ? { ...t, isCompleted: true } : t,
        ),
      }
    case 'CYCLE_TITLE':
      return {
        ...state,
        currentTitle:
          state.titles[(state.titles.indexOf(state.currentTitle ?? '') + 1) % state.titles.length] ?? null,
      }
    case 'LOAD_SAVE':
    case 'SAVE_GAME':
      return state
  }
  if (state.gamePhase !== 'playing') return state
  const s = draft(state)
  const rng = stream(s, a.type + '/' + ++s.actionIndex)
  apply(s, a, rng)
  if (
    ![
      'PURCHASE_INGREDIENTS',
      'BATCH_PURCHASE_INGREDIENTS',
      'DISCARD_EXPIRED',
      'USE_EXPIRED',
      'REPAY_LOAN',
    ].includes(a.type)
  )
    refreshForecasts(s)
  return s
}
