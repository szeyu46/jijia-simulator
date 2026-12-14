import { useState } from 'react'
import { useGame } from '../../core/useGame'
import StatCard from '../ui/StatCard'
import StatusBadge from '../ui/StatusBadge'
import { CHANNEL_LABELS } from '../../core/constants'
import { balance, cashFlow, weekEntries } from '../../systems/FinanceSystem'
import { fmtMoney } from '../../utils/format'

import ControlBoard, { GoalProgress, type Navigation } from './ControlBoard'
export default function WeeklyReportScreen({ go }: Navigation) {
  const { state, dispatch } = useGame()
  const {
    lastWeekSales,
    weeklyRevenue,
    weeklyExpenses,
    reviews,
    lastWeekNotes: notifications,
    totalRevenue,
    totalExpenses,
    cash,
    activeLoans,
    weeklyExpensesDetail,
    monthlyExpensesDetail,
    absoluteWeek,
  } = state
  const netProfit = weeklyRevenue - weeklyExpenses
  const totalNetProfit = totalRevenue - totalExpenses

  const [showRevenueDetail, setShowRevenueDetail] = useState(false)
  const [showExpenseDetail, setShowExpenseDetail] = useState(false)
  const [showBalanceSheet, setShowBalanceSheet] = useState(false)
  const [showCashFlow, setShowCashFlow] = useState(false)
  const [showIncomeStatement, setShowIncomeStatement] = useState(false)

  const totalOrders = lastWeekSales.reduce((s, c) => s + (c.fulfilledOrders || 0), 0)
  const avgOrderValue = totalOrders > 0 ? weeklyRevenue / totalOrders : 0

  const badReviewByChannel: Record<string, { total: number; bad: number }> = {}
  for (const review of reviews) {
    if (!badReviewByChannel[review.channel]) {
      badReviewByChannel[review.channel] = { total: 0, bad: 0 }
    }
    badReviewByChannel[review.channel].total += 1
    if (!review.isPositive) {
      badReviewByChannel[review.channel].bad += 1
    }
  }

  const {
    stock: inventoryValue,
    loans,
    assets: totalAssets,
    liabilities: totalLiabilities,
    equity: ownerEquity,
  } = balance(state)
  const fixedAssetsValue = state.fixedAssets
  const flow = cashFlow(state.ledger)
  const closed = absoluteWeek - 1
  const weekFlow = cashFlow(weekEntries(state, closed))
  const [ledgerWeek, setLedgerWeek] = useState(absoluteWeek)
  const rows = weekEntries(state, ledgerWeek)
  return (
    <div>
      <h2 className="screen-title">📊 经营周报 · 第 {absoluteWeek} 周</h2>
      <ControlBoard go={go} />
      <div className="card">
        {state.goal !== 'acquisition' || state.ops.won ? (
          <GoalProgress />
        ) : (
          <>
            <div className="card-title">收购总部 · 独立经营后支付 50 万元，继续经营 12 周</div>
            {state.acquiredBrand ? (
              <>
                <p>
                  收购后已经营 {absoluteWeek - state.acquiredBrandWeek!} / 12 周。到店、外卖的潜在需求为原来的
                  10 倍。可按产能逐步接入，合同与私域独立计算。
                </p>
                <label>
                  接入客流 {state.brandShare}%{' '}
                  <input
                    type="range"
                    min={10}
                    max={100}
                    step={5}
                    value={state.brandShare}
                    onChange={(e) => dispatch({ type: 'SET_BRAND_SHARE', payload: Number(e.target.value) })}
                  />
                </label>
              </>
            ) : (
              <button
                className="btn btn-primary"
                disabled={!state.leftFranchise || cash < 500000}
                onClick={() => {
                  if (confirm('确认使用 50 万元现金收购品牌总部？')) dispatch({ type: 'ACQUIRE_BRAND' })
                }}
              >
                收购总部 · 50 万元
              </button>
            )}
          </>
        )}
        <p className="text-sm">
          {state.isFranchisePeriod ? '加盟经营' : '独立经营'} · 种子 {state.seed} ·{' '}
          {state.titles.join(' · ') || '尚未获得称号'}
        </p>
      </div>

      <div className="card">
        <div className="card-title" style={{ fontSize: '14px', color: 'var(--color-gold)' }}>
          {closed ? '第 ' + closed + ' 周结算' : '等待首次结算'}
        </div>
        {closed > 0 && (
          <p>
            实售鸡架 {state.lastChickenSales} 份 · 现金净变动 ¥{fmtMoney(weekFlow.net)} · 周末现金 ¥
            {fmtMoney(state.audit.openingCash)}
          </p>
        )}
        <div className="stat-grid mb-12">
          <StatCard icon="💰" label="上周营收" value={`${fmtMoney(weeklyRevenue)}元`} />
          <StatCard icon="💸" label="上周费用" value={`${fmtMoney(weeklyExpenses)}元`} />
          <StatCard
            icon={netProfit >= 0 ? '📈' : '📉'}
            label="上周净利润"
            value={`${fmtMoney(netProfit)}元`}
            subtitle={netProfit >= 0 ? '盈利' : '亏损'}
          />
          <StatCard icon="📦" label="完成订单" value={`${totalOrders}份`} />
          <StatCard icon="💵" label="客单价" value={`${fmtMoney(avgOrderValue)}元`} />
        </div>

        <div
          className="card-title"
          style={{ cursor: 'pointer', fontSize: '12px' }}
          onClick={() => setShowRevenueDetail(!showRevenueDetail)}
        >
          💰 上周收入明细 {showRevenueDetail ? '▼' : '▶'}
        </div>
        {showRevenueDetail &&
          (lastWeekSales.length === 0 ? (
            <p className="text-gray text-sm">暂无数据</p>
          ) : (
            <table className="data-table">
              <thead>
                <tr>
                  <th>渠道</th>
                  <th>完成单量</th>
                  <th>总收入</th>
                  <th>单均价格</th>
                  <th>差评率</th>
                </tr>
              </thead>
              <tbody>
                {lastWeekSales.map((sale, i) => {
                  const channelLabel = CHANNEL_LABELS[sale.channel] || sale.channel
                  const fulfilled = sale.fulfilledOrders || 0
                  const avgRev = fulfilled > 0 ? sale.revenue / fulfilled : 0
                  const reviewInfo = badReviewByChannel[sale.channel]
                  const badRate =
                    reviewInfo && reviewInfo.total > 0
                      ? Math.round((reviewInfo.bad / reviewInfo.total) * 100)
                      : 0

                  return (
                    <tr key={i}>
                      <td>{channelLabel}</td>
                      <td>{fulfilled}份</td>
                      <td>{fmtMoney(sale.revenue)}元</td>
                      <td>{fmtMoney(avgRev)}元</td>
                      <td>
                        {!reviewInfo ? (
                          <span className="text-gray">-</span>
                        ) : (
                          <StatusBadge
                            status={badRate > 30 ? 'danger' : badRate > 15 ? 'warning' : 'success'}
                            text={`${badRate}%`}
                          />
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          ))}

        <div
          className="card-title"
          style={{ cursor: 'pointer', fontSize: '12px', marginTop: '12px' }}
          onClick={() => setShowExpenseDetail(!showExpenseDetail)}
        >
          💸 上周费用明细 {showExpenseDetail ? '▼' : '▶'}
        </div>
        {showExpenseDetail &&
          (weeklyExpensesDetail.length === 0 && monthlyExpensesDetail.length === 0 ? (
            <p className="text-gray text-sm">暂无数据</p>
          ) : (
            <>
              {weeklyExpensesDetail.length > 0 && (
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>上周费用</th>
                      <th>金额</th>
                    </tr>
                  </thead>
                  <tbody>
                    {weeklyExpensesDetail.map((item, i) => (
                      <tr key={`w${i}`}>
                        <td>{item.item}</td>
                        <td>{fmtMoney(item.amount)}元</td>
                      </tr>
                    ))}
                    <tr style={{ fontWeight: 'bold' }}>
                      <td>上周小计</td>
                      <td>{fmtMoney(weeklyExpensesDetail.reduce((s, i) => s + i.amount, 0))}元</td>
                    </tr>
                  </tbody>
                </table>
              )}
              {monthlyExpensesDetail.length > 0 && (
                <table className="data-table" style={{ marginTop: '8px' }}>
                  <thead>
                    <tr>
                      <th>月末付款（已按周计费）</th>
                      <th>金额</th>
                    </tr>
                  </thead>
                  <tbody>
                    {monthlyExpensesDetail.map((item, i) => (
                      <tr key={`m${i}`}>
                        <td>{item.item}</td>
                        <td>{fmtMoney(item.amount)}元</td>
                      </tr>
                    ))}
                    <tr style={{ fontWeight: 'bold' }}>
                      <td>付款小计</td>
                      <td>{fmtMoney(monthlyExpensesDetail.reduce((s, i) => s + i.amount, 0))}元</td>
                    </tr>
                  </tbody>
                </table>
              )}
              <table className="data-table" style={{ marginTop: '8px' }}>
                <tbody>
                  <tr style={{ fontWeight: 'bold' }}>
                    <td>合计</td>
                    <td>{fmtMoney(weeklyExpenses)}元</td>
                  </tr>
                </tbody>
              </table>
            </>
          ))}
      </div>

      <div className="card">
        <div className="card-title" style={{ fontSize: '14px', color: 'var(--color-gold)' }}>
          累计数据
        </div>
        <div className="stat-grid">
          <StatCard icon="📊" label="累计营收" value={`${fmtMoney(totalRevenue)}元`} />
          <StatCard icon="📉" label="累计费用" value={`${fmtMoney(totalExpenses)}元`} />
          <StatCard
            icon={totalNetProfit >= 0 ? '✅' : '⚠️'}
            label="累计净利润"
            value={`${fmtMoney(totalNetProfit)}元`}
          />
          <StatCard icon="🏦" label="当前余额" value={`${fmtMoney(cash)}元`} />
        </div>

        {activeLoans.length > 0 && (
          <div style={{ marginTop: '12px' }}>
            <div className="card-title" style={{ fontSize: '12px' }}>
              待还借款
            </div>
            <table className="data-table">
              <thead>
                <tr>
                  <th>来源</th>
                  <th>金额</th>
                  <th>到期周</th>
                  <th>还款</th>
                </tr>
              </thead>
              <tbody>
                {activeLoans.map((loan, i) => (
                  <tr key={i}>
                    <td>{loan.source}</td>
                    <td>{fmtMoney(loan.amount)}元</td>
                    <td>第{loan.dueWeek}周</td>
                    <td>
                      <button
                        className="btn btn-secondary btn-sm"
                        disabled={cash < loan.amount}
                        onClick={() => dispatch({ type: 'REPAY_LOAN', payload: { loanIndex: i } })}
                      >
                        提前还款
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="card">
        <div
          className="card-title"
          style={{ cursor: 'pointer', fontSize: '14px', color: 'var(--color-gold)' }}
          onClick={() => setShowBalanceSheet(!showBalanceSheet)}
        >
          📋 资产负债表 {showBalanceSheet ? '▼' : '▶'}
        </div>
        {showBalanceSheet && (
          <table className="data-table">
            <thead>
              <tr>
                <th>项目</th>
                <th>金额</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>现金</td>
                <td>{fmtMoney(cash)}元</td>
              </tr>
              <tr>
                <td>存货价值</td>
                <td>{fmtMoney(inventoryValue)}元</td>
              </tr>
              <tr>
                <td>平台保证金</td>
                <td>{fmtMoney(state.deposits)}元</td>
              </tr>
              <tr>
                <td>固定资产</td>
                <td>{fmtMoney(fixedAssetsValue)}元</td>
              </tr>
              <tr style={{ fontWeight: 'bold' }}>
                <td>资产合计</td>
                <td>{fmtMoney(totalAssets)}元</td>
              </tr>
              <tr>
                <td colSpan={2} style={{ height: '8px' }}></td>
              </tr>
              <tr>
                <td>借款负债</td>
                <td>{fmtMoney(loans)}元</td>
              </tr>
              <tr>
                <td>应付工资、房租及水电</td>
                <td>{fmtMoney(state.payables)}元</td>
              </tr>
              <tr style={{ fontWeight: 'bold' }}>
                <td>负债合计</td>
                <td>{fmtMoney(totalLiabilities)}元</td>
              </tr>
              <tr>
                <td colSpan={2} style={{ height: '8px' }}></td>
              </tr>
              <tr style={{ fontWeight: 'bold' }}>
                <td>所有者权益</td>
                <td>{fmtMoney(ownerEquity)}元</td>
              </tr>
            </tbody>
          </table>
        )}
      </div>

      <div className="card">
        <div
          className="card-title"
          style={{ cursor: 'pointer', fontSize: '14px', color: 'var(--color-gold)' }}
          onClick={() => setShowCashFlow(!showCashFlow)}
        >
          💰 现金流量表 {showCashFlow ? '▼' : '▶'}
        </div>
        {showCashFlow && (
          <table className="data-table">
            <thead>
              <tr>
                <th>项目</th>
                <th>金额</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>期初余额（旧档按迁移时点）</td>
                <td>{fmtMoney(state.cashBase)}元</td>
              </tr>
              <tr>
                <td>经营净现金流（含保证金）</td>
                <td>{fmtMoney(flow.operating)}元</td>
              </tr>
              <tr>
                <td>投资净现金流</td>
                <td>{fmtMoney(flow.investing)}元</td>
              </tr>
              <tr>
                <td>筹资净现金流（含开业投入）</td>
                <td>{fmtMoney(flow.financing)}元</td>
              </tr>
              <tr style={{ fontWeight: 'bold' }}>
                <td>期末现金余额</td>
                <td>{fmtMoney(cash)}元</td>
              </tr>
            </tbody>
          </table>
        )}
      </div>

      <div className="card">
        <div
          className="card-title"
          style={{ cursor: 'pointer', fontSize: '14px', color: 'var(--color-gold)' }}
          onClick={() => setShowIncomeStatement(!showIncomeStatement)}
        >
          📈 利润表 {showIncomeStatement ? '▼' : '▶'}
        </div>
        {showIncomeStatement && (
          <table className="data-table">
            <thead>
              <tr>
                <th>项目</th>
                <th>金额</th>
              </tr>
            </thead>
            <tbody>
              <tr style={{ fontWeight: 'bold' }}>
                <td>累计营业收入</td>
                <td>{fmtMoney(totalRevenue)}元</td>
              </tr>
              <tr>
                <td>减：累计成本及费用</td>
                <td>{fmtMoney(totalExpenses)}元</td>
              </tr>
              <tr style={{ fontWeight: 'bold', color: totalNetProfit >= 0 ? 'green' : 'red' }}>
                <td>累计净利润</td>
                <td>{fmtMoney(totalNetProfit)}元</td>
              </tr>
              <tr>
                <td colSpan={2} style={{ height: '8px' }}></td>
              </tr>
              <tr>
                <td>上周营业收入</td>
                <td>{fmtMoney(weeklyRevenue)}元</td>
              </tr>
              <tr>
                <td>减：上周成本及费用</td>
                <td>{fmtMoney(weeklyExpenses)}元</td>
              </tr>
              <tr style={{ fontWeight: 'bold', color: netProfit >= 0 ? 'green' : 'red' }}>
                <td>上周净利润</td>
                <td>{fmtMoney(netProfit)}元</td>
              </tr>
            </tbody>
          </table>
        )}
      </div>

      <details className="card">
        <summary>账务流水 · 按经营周查看</summary>
        <select
          aria-label="账务周次"
          value={ledgerWeek}
          onChange={(e) => setLedgerWeek(Number(e.target.value))}
        >
          {Array.from({ length: absoluteWeek }, (_, i) => (
            <option value={absoluteWeek - i} key={i}>
              第 {absoluteWeek - i} 周
            </option>
          ))}
        </select>
        <table className="data-table">
          <thead>
            <tr>
              <th>项目</th>
              <th>发生额</th>
              <th>现金变动</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i}>
                <td>{r.item}</td>
                <td>{fmtMoney(Math.abs(r.amount))}</td>
                <td>{fmtMoney(r.cash)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!rows.length && <p>本期暂无流水。</p>}
      </details>
      {notifications.length > 0 && (
        <div className="card">
          <div className="card-title">上周事件</div>
          <ul style={{ listStyle: 'none', padding: 0 }}>
            {notifications.map((msg, i) => (
              <li key={i} style={{ padding: '4px 0', fontFamily: 'var(--pixel-font)', fontSize: '12px' }}>
                📢 {msg}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}
