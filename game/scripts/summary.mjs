import { readFileSync } from 'node:fs'
import { argv } from 'node:process'
import { log } from 'node:console'
const runs = JSON.parse(readFileSync(argv[2] ?? 'benchmarks/results.json', 'utf8'))
const total = (a, key) => a.reduce((n, r) => n + r[key], 0)
const pct = (n, d) => (d ? ((100 * n) / d).toFixed(2) + '%' : '—')
const median = (xs) => {
  const s = xs.slice().sort((a, b) => a - b)
  return s.length ? (s[(s.length - 1) >> 1] + s[s.length >> 1]) / 2 : null
}
const groups = Array.from(new Set(runs.map((r) => r.policy)), (p) => [p, runs.filter((r) => r.policy === p)])
const row = (arr) => log('| ' + arr.join(' | ') + ' |')
function head(...headers) {
  row(['策略', ...headers])
  row(['---', ...headers.map(() => '---:')])
}
log('样本共 ' + runs.length + ' 局，合计 ' + total(runs, 'weeks') + ' 个经营周。')
log()
head('通关率', '停业率', '到期仍在经营', '触发资金救助', '通关平均周次', '平均累计净利润（元）')
for (const [p, a] of groups) {
  const won = a.filter((r) => r.result === 'victory')
  row([
    p,
    pct(won.length, a.length),
    pct(a.filter((r) => r.result === 'game_over').length, a.length),
    a.filter((r) => r.result === 'playing').length,
    pct(a.filter((r) => r.rescues).length, a.length),
    won.length ? (total(won, 'weeks') / won.length).toFixed(1) : '—',
    Math.round(total(a, 'profit') / a.length).toLocaleString('en-US'),
  ])
}
log()
head('回本局数', '回本周次中位数', '库存损耗率', '履约率', '最低现金中位数（元）', '最小现金采样（元）')
for (const [p, a] of groups) {
  const weeks = a.map((r) => r.recovery).filter(Boolean)
  const cash = a.map((r) => r.minCash)
  row([
    p,
    weeks.length,
    median(weeks) ?? '—',
    pct(total(a, 'loss'), total(a, 'purchased')),
    pct(total(a, 'sold'), total(a, 'demand')),
    Math.round(median(cash)).toLocaleString('en-US'),
    Math.min(...cash).toLocaleString('en-US', { minimumFractionDigits: 2 }),
  ])
}
log()
head('首月', '第 2～3 月', '第 4～6 月', '第 7～12 月', '第 2 年', '第 3 年')
for (const [p, a] of [...groups, ['合计', runs]]) {
  const periods = [
    [0, 1],
    [1, 3],
    [3, 6],
    [6, 12],
    [12, 24],
    [24, 36],
  ]
  row([
    p,
    ...periods.map(([lo, hi]) => {
      const ms = a.flatMap((r) => r.months.slice(lo, hi))
      return pct(total(ms, 1), total(ms, 0))
    }),
  ])
}
