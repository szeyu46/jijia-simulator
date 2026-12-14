import { useGame } from '../../core/useGame'
import { SKU_CONFIG_MAP } from '../../core/constants'
import { fmtMoney } from '../../utils/format'
import Button from '../ui/Button'

const CHANNEL_DISPLAY_NAMES: Record<string, string> = {
  b2b: 'B端供货',
  mt: 'MT外卖',
  sg: 'SG外卖',
  jd: 'JD外卖',
  offline: '线下到店',
  private_domain: '私域运营',
}

export default function OrderScreen() {
  const { state, dispatch } = useGame()
  const { lastWeekSales, reviews, cancelledOrdersByChannel, stamina } = state

  const appealableReviews = reviews.filter((r) => !r.isPositive && r.canAppeal && !r.isAppealed)

  return (
    <div>
      <h2 className="screen-title">📋 订单系统</h2>

      <div className="card">
        <div className="card-title">上周订单统计</div>
        {lastWeekSales.length === 0 ? (
          <p className="text-gray text-sm">暂无订单数据</p>
        ) : (
          <table className="data-table">
            <thead>
              <tr>
                <th>渠道</th>
                <th>预测</th>
                <th>实需</th>
                <th>完成</th>
                <th>外包</th>
                <th>贡献</th>
                <th>营收</th>
              </tr>
            </thead>
            <tbody>
              {lastWeekSales.map((sale, i) => (
                <tr key={i}>
                  <td>{CHANNEL_DISPLAY_NAMES[sale.channel] ?? sale.channel}</td>
                  <td>{sale.predictedOrders}</td>
                  <td>{sale.actualOrders}</td>
                  <td>{sale.fulfilledOrders}</td>
                  <td>{sale.outsourced || 0}</td>
                  <td>{sale.contribution == null ? '—' : fmtMoney(sale.contribution) + '元'}</td>
                  <td>{fmtMoney(sale.revenue)}元</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <div className="card">
        <div className="card-title">上周取消与实售商品</div>
        <p className="text-sm">
          贡献已扣原料、制作水电、配送、加班、外包、托管促销、达人探店和合同违约金。房租、工资、平台投放及报损见周报。
        </p>
        {lastWeekSales.map((r) => (
          <details key={r.channel}>
            <summary>
              {CHANNEL_DISPLAY_NAMES[r.channel]} · 取消 {cancelledOrdersByChannel[r.channel] || 0} 单
            </summary>
            <p>
              {Object.entries(r.products ?? {})
                .map(([id, q]) => (SKU_CONFIG_MAP.get(id)?.name || id) + ' × ' + q)
                .join('、') || '暂无实售商品'}
            </p>
          </details>
        ))}
      </div>
      <div className="card">
        <div className="card-title">差评申诉</div>
        {appealableReviews.length === 0 ? (
          <p className="text-gray text-sm">暂无可申诉的差评</p>
        ) : (
          <>
            <div style={{ marginBottom: '12px' }}>
              <Button
                variant="primary"
                size="sm"
                disabled={stamina.current < 1}
                onClick={() => dispatch({ type: 'APPEAL_ALL_REVIEWS' })}
              >
                一键申诉（1体力）
              </Button>
            </div>
            <table className="data-table">
              <thead>
                <tr>
                  <th>渠道</th>
                  <th>配送速度</th>
                  <th>食材新鲜</th>
                  <th>口味</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody>
                {appealableReviews.map((review, i) => {
                  const originalIndex = reviews.indexOf(review)
                  return (
                    <tr key={i}>
                      <td>{review.channel}</td>
                      <td>{review.tags.delivery_speed === 'good' ? '✅' : '❌'}</td>
                      <td>{review.tags.ingredient_freshness === 'good' ? '✅' : '❌'}</td>
                      <td>{review.tags.taste === 'good' ? '✅' : '❌'}</td>
                      <td>
                        <Button
                          variant="secondary"
                          size="sm"
                          disabled={stamina.current < 1}
                          onClick={() =>
                            dispatch({ type: 'APPEAL_REVIEW', payload: { reviewIndex: originalIndex } })
                          }
                        >
                          申诉（1体力）
                        </Button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </>
        )}
      </div>
    </div>
  )
}
