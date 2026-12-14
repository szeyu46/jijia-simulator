import { clamp, random, shuffle, stream, type Rng } from '../core/RandomEngine'
import type { Candidate, Employee, Shop, Skill, GameState } from '../types'
import {
  EMPLOYEE_NAMES,
  SALARY_RANGE,
  SKILL_RANGE,
  REVEALED_SKILL_COUNT,
  BARGAIN_DISCOUNT_RATE,
  MOOD_RESIGN_THRESHOLD,
  MOOD_RESIGN_PROBABILITY,
  DUAL_ROLE_EFFICIENCY_PENALTY,
  OVERTIME_RATE,
  SUMMER_MONTHS,
} from '../core/constants'

const ALL_NAMES = [...EMPLOYEE_NAMES.wulin, ...EMPLOYEE_NAMES.zhenhuan, ...EMPLOYEE_NAMES.sanguo]

const SKILL_KEYS: (keyof Skill)[] = ['speechcraft', 'patience', 'stamina_skill', 'carefulness', 'speed']

const FAN_AREA_COVERAGE = 10
const AC_AREA_COVERAGE = 60
const KITCHEN_AREA = 20

export function generateCandidates(
  count: number,
  rng = random(1, 'hire'),
  prefix = 'candidate',
): Candidate[] {
  const randInt = (min: number, max: number) => Math.floor(rng() * (max - min + 1)) + min
  const generateSkills = () => ({
    speechcraft: randInt(...SKILL_RANGE),
    patience: randInt(...SKILL_RANGE),
    stamina_skill: randInt(...SKILL_RANGE),
    carefulness: randInt(...SKILL_RANGE),
    speed: randInt(...SKILL_RANGE),
  })
  const usedNames = new Set<string>()
  const candidates: Candidate[] = []

  for (let i = 0; i < Math.min(count, ALL_NAMES.length); i++) {
    let name: string
    do {
      name = ALL_NAMES[randInt(0, ALL_NAMES.length - 1)]
    } while (usedNames.has(name))
    usedNames.add(name)

    const skills = generateSkills()
    const shuffled = shuffle(SKILL_KEYS, rng)
    const revealedKeys = shuffled.slice(0, REVEALED_SKILL_COUNT)
    const hiddenKeys = shuffled.slice(REVEALED_SKILL_COUNT)

    const revealedSkills: Partial<Skill> = {}
    for (const key of revealedKeys) {
      revealedSkills[key] = skills[key]
    }

    const expectedSalary = randInt(SALARY_RANGE[0], SALARY_RANGE[1])

    candidates.push({
      id: `${prefix}_${i}`,
      name,
      revealedSkills,
      hiddenSkills: hiddenKeys,
      expectedSalary,
      skills,
    })
  }

  return candidates
}

export function calculateBargainSalary(salary: number): number {
  return Math.round(salary * (1 - BARGAIN_DISCOUNT_RATE))
}

export function kitchenCapacity(employees: Employee[], orders = 0) {
  const standard = Math.round(
    employees
      .filter((e) => e.position === 'kitchen')
      .reduce((v, e) => {
        const speed = 0.6 * e.skills.speed + 0.4 * e.skills.stamina_skill
        return (
          v +
          (370 + speed * 52) *
            (e.isIntern ? 0.58 : 1) *
            (e.isDualRole ? 1 - DUAL_ROLE_EFFICIENCY_PENALTY : 1) *
            (e.mood < 40 ? 0.9 : 1)
        )
      }, 0),
  )
  const totalCapacity = Math.floor(standard * 1.4)
  return {
    standard,
    totalCapacity,
    overtimeCost: Math.max(0, Math.min(orders, totalCapacity) - standard) * OVERTIME_RATE,
  }
}
export function skill(s: GameState, key: keyof Skill, kitchen = false) {
  const staff = s.employees.filter((e) =>
    kitchen ? e.position === 'kitchen' : e.position === 'cashier' || e.position === 'waiter',
  )
  const owner = Number(!kitchen && s.ops.lean)
  return (owner * 7 + staff.reduce((a, e) => a + e.skills[key], 0)) / Math.max(1, staff.length + owner)
}
export function capacities(s: GameState) {
  const kitchen = kitchenCapacity(s.employees)
  const staff = s.employees
  const machines = (type: string) => s.shop.furniture.find((f) => f.type === type)?.count ?? 0
  const cashiers = staff.filter((e) => e.position === 'cashier' || (e.isDualRole && e.position !== 'none'))
  const prep = machines('prep_table') * 2200
  const cook = Math.min(machines('mix_table') * 2200, kitchen.totalCapacity)
  const front = staff.filter((e) => e.position === 'waiter' || e.position === 'cashier')
  const pack = Math.min(
    machines('packaging_table') * 1900,
    staff
      .filter((e) => e.position !== 'none')
      .reduce((v, e) => v + (260 + 60 * e.skills.speed) * (e.isDualRole ? 0.85 : 1), 0),
  )
  const service =
    machines('cashier') && (cashiers.length || s.ops.lean)
      ? Math.min(
          s.shop.maxCustomers * 84,
          (s.ops.lean ? 520 : 0) +
            cashiers.reduce((v, e) => v + (290 + e.skills.speed * 40) * (e.isDualRole ? 0.5 : 1), 0) +
            front
              .filter((e) => e.position === 'waiter')
              .reduce((v, e) => v + 180 + 30 * e.skills.patience, 0),
        )
      : 0
  return { ...kitchen, prep, cook, pack: Math.floor(pack), service: Math.floor(service) }
}

export function finishStaff(s: GameState, cooked: number, served: number, packed: number) {
  const cap = capacities(s)
  const rng = stream(s, 'staff')
  const temp = calculateTemperatureControlPenalty(s.shop, s.gameTime.month, rng)
  s.employees = s.employees.filter((e) => {
    const load =
      e.position === 'kitchen'
        ? cooked / Math.max(1, cap.standard)
        : e.position === 'none'
          ? 0
          : Math.max(served / Math.max(cap.service, 1), (packed / Math.max(1, cap.pack)) * 0.85)
    const overtime = Math.max(0, load - 1)
    const fatigue = (load * 2.5 + overtime * 14) * (1.3 - e.skills.stamina_skill * 0.055)
    e.workload = Math.round(load * 100)
    e.mood = clamp(
      e.mood + Math.round(2.5 + 2 * (rng() - 0.5) - temp / 2 - fatigue - Number(e.isDualRole)),
      0,
      100,
    )
    if (e.mood < MOOD_RESIGN_THRESHOLD && rng() < MOOD_RESIGN_PROBABILITY + overtime * 0.5) {
      s.notifications.push(e.name + '因心情低落离职')
      return false
    }
    return true
  })
  s.employees.push(...s.pendingEmployees)
  s.pendingEmployees = []
  s.pendingHires = []
  clearDelegates(s)
}
export function clearDelegates(s: GameState) {
  for (const d of s.privateDomains)
    if (d.isDelegated && !s.employees.some((e) => e.id === d.delegatedEmployeeId)) {
      d.isDelegated = false
      d.delegatedEmployeeId = null
    }
}

export function calculateTemperatureControlPenalty(shop: Shop, month: number, rng: Rng): number {
  const randInt = (a: number, b: number) => Math.floor(rng() * (b - a + 1)) + a
  const isHotMonth = SUMMER_MONTHS.includes(month)
  if (!isHotMonth) return 0

  // Calculate actual area coverage for storefront
  const fanStore = shop.furniture.find((f) => f.type === 'fan_store')
  const acStore = shop.furniture.find((f) => f.type === 'ac_store')
  const storefrontCoverage =
    (fanStore ? fanStore.count * FAN_AREA_COVERAGE : 0) + (acStore ? acStore.count * AC_AREA_COVERAGE : 0)

  // Calculate actual area coverage for kitchen
  const fanKitchen = shop.furniture.find((f) => f.type === 'fan_kitchen')
  const acKitchen = shop.furniture.find((f) => f.type === 'ac_kitchen')
  const kitchenCoverage =
    (fanKitchen ? fanKitchen.count * FAN_AREA_COVERAGE : 0) +
    (acKitchen ? acKitchen.count * AC_AREA_COVERAGE : 0)

  const storefrontArea = shop.floor1Area
  const kitchenArea = KITCHEN_AREA

  // Determine penalty based on coverage levels
  let storePenalty: number
  if (storefrontCoverage >= storefrontArea) {
    storePenalty = 0
  } else if (storefrontCoverage >= storefrontArea / 2) {
    storePenalty = randInt(1, 3)
  } else {
    storePenalty = randInt(3, 5)
  }

  let kitchenPenalty: number
  if (kitchenCoverage >= kitchenArea) {
    kitchenPenalty = 0
  } else if (kitchenCoverage >= kitchenArea / 2) {
    kitchenPenalty = randInt(1, 3)
  } else {
    kitchenPenalty = randInt(3, 5)
  }

  return storePenalty + kitchenPenalty
}
