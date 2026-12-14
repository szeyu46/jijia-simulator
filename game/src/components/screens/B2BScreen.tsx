import { useGame } from '../../core/useGame'
import { contractPrice, route } from '../../systems/B2BSystem'
import { ROUTE_COST } from '../../core/constants'
import Button from '../ui/Button'
import { fmtMoney } from '../../utils/format'

const levels = { stranger: '初识', normal: '一般', friendly: '友好', intimate: '亲密', strategic: '战略合作' }
export default function B2BScreen() {
  const { state: s, dispatch } = useGame()
  const pool = s.b2bMerchants.filter(
    (m) => m.unlockWeek <= s.absoluteWeek && !m.discovered && !m.cooldownWeeksLeft,
  )
  const odds = Math.round(30 - Math.max(0, ...s.employees.map((e) => e.skills.speechcraft - 6)) * 2.5)
  return (
    <div>
      <h2 className="screen-title">🏢 B 端客户</h2>
      <div className="card">
        <div className="card-title">
          商户拓展 · 已签 {s.b2bMerchants.filter((m) => m.isActive).length} / 8 家
        </div>
        <p>
          每次走访发现 2–3 位客户，少于两位时全部发现。签约后供货 12 周，每单一份鸡架，同一线路每周共{' '}
          {ROUTE_COST} 元。
        </p>
        <p>
          当前拒签率 {odds}%，加价 0.6 元时为 {odds + 22}%。拒签后 4 周可重谈。口才最高的店员负责洽谈。
        </p>
        <Button
          disabled={!pool.length || s.stamina.current < 2}
          onClick={() => dispatch({ type: 'EXPAND_B2B' })}
        >
          走访商圈 · 2 体力（{pool.length} 家可发现）
        </Button>
      </div>
      {s.merchantResults.length > 0 && (
        <div className="card">
          <div className="card-title">上周分商户结算</div>
          <table className="data-table">
            <thead>
              <tr>
                {['商户', '交付 / 需求', '单价', '营收', '配送', '违约金'].map((t) => (
                  <th key={t}>{t}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {s.merchantResults.map((r) => (
                <tr key={r.merchantId}>
                  <td>{s.b2bMerchants.find((m) => m.type === r.merchantId)?.name}</td>
                  <td>
                    {r.fulfilledOrders} / {r.requestedOrders}
                  </td>
                  <td>{fmtMoney(r.unitPrice)}</td>
                  <td>{fmtMoney(r.revenue)}</td>
                  <td>{fmtMoney(r.deliveryFee)}</td>
                  <td>{fmtMoney(r.breachPenalty)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {s.b2bMerchants
        .filter((m) => m.discovered)
        .map((m) => (
          <div key={m.type} className="card">
            <div className="card-title">
              {m.name} · {route(m)}线 · {m.deliveryHour} 时 · {levels[m.relationLevel]}
            </div>
            <p>
              每周 {m.minWeeklyOrders}–{m.maxWeeklyOrders} 份 · 基础价 {m.unitPrice} 元 · 合作进度{' '}
              {m.fulfilledCount} · 本期违约 {m.breachCount} 次
            </p>
            {m.isActive ? (
              <strong>
                本周 {m.currentWeekOrders} 份 × {fmtMoney(contractPrice(m))} 元，含本周剩{' '}
                {Math.max(0, (m.contractEnd ?? 0) - s.absoluteWeek)} 周
              </strong>
            ) : m.cooldownWeeksLeft ? (
              <span>还需等待 {m.cooldownWeeksLeft} 周</span>
            ) : (
              <div className="choices">
                {[false, true].map((neg) => (
                  <Button
                    key={String(neg)}
                    variant={neg ? 'secondary' : 'primary'}
                    onClick={() =>
                      dispatch({
                        type: 'SIGN_B2B_CONTRACT',
                        payload: { merchantType: m.type, negotiate: neg },
                      })
                    }
                  >
                    {neg ? '议价签约' : '直接签约'} · {fmtMoney(contractPrice({ ...m, negotiated: neg }))} 元
                  </Button>
                ))}
              </div>
            )}
          </div>
        ))}
      <div className="card">
        <strong>合同规则</strong>
        <p>
          完整履约 1、3、8、15 次，单价分别提高 4%、10%、25%、30%。缺交会下调合作进度，按缺交货值的 50%、100%
          依次扣罚。第三次违约支付 2000 元并解约。
        </p>
        <p>
          待开放商圈 ·{' '}
          {s.b2bMerchants
            .filter((m) => m.unlockWeek > s.absoluteWeek)
            .map((m) => m.name + '（第' + m.unlockWeek + '周）')
            .join('、') || '全部开放'}
        </p>
      </div>
    </div>
  )
}
