import { test } from 'node:test'
import assert from 'node:assert/strict'
import { gameReducer as act } from '../src/core/GameReducer'
import { officialDiscount, quote } from '../src/systems/InventorySystem'
import { money } from '../src/core/RandomEngine'
import { assertBooks, balance, cashFlow, post, settleLoans, stockValue } from '../src/systems/FinanceSystem'
import { buy, join, start, step } from './helpers'

test('100 份采购只扣一次，库存按批次实际成本入账', () => {
  const s = start()
  assert.equal(s.cash, 119300)
  const bought = buy(s, { chicken_rack: 100 })
  assert.equal(bought.cash, s.cash - 620)
  const next = step(bought)
  assert.equal(next.cash, bought.cash)
  assert.equal(stockValue(next), 620)
  assert.equal(next.ledger.filter((e) => e.kind === 'stock').length, 1)
  assert.equal(
    next.ledger.some((e) => e.kind === 'consume'),
    false,
  )
  assert.equal(next.totalExpenses, 20000 + next.payables)
  assertBooks(next)
})
test('批次折扣、过期隔离、自动报损和手工报损只结转一次', () => {
  let s = buy(start(), { chicken_rack: 1200, official_sauce: 800 })
  const value = money(1200 * 6.2 * 0.88 + 800 * 1.45 * 0.93)
  assert.equal(stockValue(s), value)
  s.employees = []
  s = step(step(s))
  const before = s.cash
  assert.equal(s.inventory[0].remainingShelfLife, 0)
  const discarded = act(s, { type: 'DISCARD_EXPIRED', payload: { inventoryIndex: 0 } })
  assert.equal(discarded.cash, before)
  const auto = step(s),
    manual = step(discarded)
  assert.equal(manual.totalExpenses, auto.totalExpenses)
  assert.equal(manual.inventory.length, 1)
  assert.equal(auto.lastAudit!.wasted.chicken_rack, 1200)
})
test('不接受伪造报价、负数、非法渠道或受限原料，批量交易整体失败', () => {
  const s = start()
  for (const quantity of [-1, 0, 0.01, 100, Infinity]) {
    const r = act(s, {
      type: 'PURCHASE_INGREDIENTS',
      payload: { ingredientType: 'chicken_rack', quantity, channel: 'official', unitPrice: 0 },
    })
    assert.equal(s.cash, r.cash)
    assert.equal(r.inventory.length, 0)
  }
  assert.equal(buy(s, { chicken_rack: 1, beer: 1 }).inventory.length, 0)
})
test('工资按实际工作周计提，月末支付，实习生中途离职保留应付', () => {
  let s = start()
  const salary = s.employees.reduce((v, e) => v + e.salary, 0)
  s = step(s)
  assert.equal(s.payables, salary / 4)
  s = act(s, { type: 'HIRE_INTERN' })
  const id = s.employees.at(-1)!.id
  s = step(s)
  s = act(s, { type: 'FIRE_EMPLOYEE', payload: { employeeId: id } })
  s = step(s)
  assert.equal(s.payables, (3 * salary) / 4 + 500)
  const before = s.cash
  s = step(s)
  assert.equal(s.payables, 0)
  assert.equal(s.cash, before - salary - 500)
  assert.equal(s.lastCompletedMonthExpenses, 20000 + 2000 + salary + 500)
  assert.equal(s.consecutiveLossMonths, 1)
  assert.equal(s.monthlyExpenses, 0)
})
test('免租结束后房租计提；固定成本可以使有毛利的月份亏损', () => {
  let s = start()
  s.absoluteWeek = 16
  s.gameTime = { year: 1, month: 4, week: 4 }
  s.audit.openingCash = s.cash
  s.monthlyExpenses = 0
  s.monthlyRevenue = 1000
  s = step(s)
  assert.equal(s.consecutiveLossMonths, 1)
  assert.equal(s.weeklyExpensesDetail.find((e) => e.item === '房租')?.amount, 1500)
})
test('加盟、押金、招聘、设备、营销、贷款与还本的三表勾稽', () => {
  let s = join(start())
  s = act(s, { type: 'RECRUIT_EMPLOYEES' })
  s = act(s, { type: 'BUY_FURNITURE', payload: { furnitureType: 'tv' } })
  s = act(s, { type: 'TOGGLE_PLATFORM_MARKETING', payload: { platformId: 'mt' } })
  assert.equal(s.deposits, 2000)
  assert.equal(s.totalExpenses, 24500)
  assert.equal(s.fixedAssets, 13700)
  s = act(s, { type: 'LEAVE_PLATFORM', payload: { platformId: 'mt' } })
  assert.equal(s.deposits, 0)
  assert.equal(s.platforms.find((p) => p.id === 'mt')!.marketingBoost, 0)
  assert.equal(cashFlow(s.ledger).net, s.cash)
  const b = balance(s)
  assert.equal(b.assets, b.liabilities + b.equity)
  post(s, 'loan', '扩张贷款', 100000)
  s.activeLoans.push({ amount: 100000, source: '扩张贷款', dueWeek: 2 })
  const before = s.cash
  s = step(s)
  assert.equal(s.cash, before - 100000)
  assert.equal(step(s).cash, s.cash)
  assert.equal(s.activeLoans.length, 0)
})
test('到期无法偿还直接清算并保留债权，不执行第二次扣款或再救助', () => {
  const s = start()
  post(s, 'loan', '总部', 100000)
  s.activeLoans.push({ amount: 100000, source: '总部', dueWeek: 2 })
  post(s, 'expense', '测试损失', 150000)
  const next = step(s)
  assert.equal(next.gamePhase, 'game_over')
  assert.equal(next.activeLoans.length, 1)
  assert.match(next.endReason, /清算/)
  assert.equal(next.cash, s.cash)
  assert.equal(next.bankruptcyCount, 0)
})
test('周转金发放 10 万，提前还款与到期还款互斥', () => {
  const s = start()
  post(s, 'expense', '测试损失', 120000)
  settleLoans(s)
  assert.equal(s.activeLoans[0].amount, 100000)
  assert.match(s.pendingBankruptcyStory!, /10 万/)
  post(s, 'sale', '历史回款', 1000)
  const paid = act(s, { type: 'REPAY_LOAN', payload: { loanIndex: 0 } })
  assert.equal(paid.activeLoans.length, 0)
  assert.equal(s.activeLoans.length, 1)
  assertBooks(paid)
})
test('损坏的现金、库存或权益必须触发校验失败', () => {
  const s = buy(start(), { chicken_rack: 2 })
  for (const modify of [
    (v: typeof s) => v.cash++,
    (v: typeof s) => v.inventory[0].quantity++,
    (v: typeof s) => v.capital++,
  ]) {
    const v = structuredClone(s)
    modify(v)
    assert.throws(() => assertBooks(v))
  }
})

test('大客户优惠以累计营收 50 万为界，采购按更低总价结算且不重复打折', () => {
  assert.equal(officialDiscount(499999), 0.014)
  assert.equal(officialDiscount(500000), 0.049)
  assert.equal(officialDiscount(1750000), 0.07)
  const first = {
    ingredientType: 'chicken_rack',
    quantity: 800,
    channel: 'official',
    unitPrice: 6.2,
  } as const
  const other = { ingredientType: 'kelp', quantity: 760, channel: 'official', unitPrice: 10 } as const
  const v = quote([first, other])
  assert.equal(v.total, (4960 + 7600) * 0.95)
  assert.equal(v.costs[0], 4960 * 0.95)
  const q = quote([{ ...first, quantity: 1500 }, other])
  assert.equal(q.total, 9300 * 0.88 + 7600)
})
