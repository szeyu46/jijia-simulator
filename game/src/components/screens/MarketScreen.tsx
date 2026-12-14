import { useGame } from '../../core/useGame'
import { channels, rivals, segments } from '../../config/edition'
import { allocation } from '../../systems/MarketSystem'
import { fmtMoney } from '../../utils/format'
import { CHANNEL_LABELS } from '../../core/constants'

const pct = (n: number) => (n * 100).toFixed(1) + '%'
export default function MarketScreen({ toLab }: { toLab: () => void }) {
  const { state: s } = useGame()
  const o = s.ops
  const plans = channels.map((c) => allocation(s, c))
  const total = o.lastMarket || 1
  const rows = [
    { name: '我的店', n: o.lastSold },
    ...rivals.map((r, i) => ({ name: r.name, n: o.rivals[i].sold })),
    { name: '未成交', n: o.lastUnserved },
  ]
  const shares = rows.map((r, i) => ({ ...r, i })).sort((a, b) => b.n - a.n)
  return (
    <div className="edition">
      <h2 className="screen-title">商圈观察 · 第 {s.absoluteWeek} 周</h2>
      <div className="card panel">
        <div className="kicker">本周商圈消息</div>
        <div className="news">{o.trend}</div>
        <div className="numbers">
          {plans.map((p, i) => (
            <div key={i}>
              <small>{CHANNEL_LABELS[channels[i]]}</small>
              <strong>{p.exp} 单</strong>
              <small>商圈 {p.potential} 单</small>
            </div>
          ))}
        </div>
        <p className="note">上方为本周到店及外卖的预测，包含尚未入驻的商圈机会。私域和商户合同单独结算。</p>
        <button className="btn btn-primary btn-sm" onClick={toLab}>
          试试分渠道定价 →
        </button>
      </div>
      <div className="card panel">
        <div className="card-title">
          上周商圈份额 {o.lastMarket > 0 ? '· ' + o.lastMarket.toLocaleString() + ' 单需求' : ''}
        </div>
        {!o.lastMarket ? (
          <p>完成一周营业后，查看你与五家同行各自接住了多少生意。</p>
        ) : (
          <>
            <div className="marketbar" aria-hidden>
              {shares.map((x) => (
                <span key={x.i} className={'c' + x.i} style={{ width: pct(x.n / total) }} />
              ))}
            </div>
            <div className="legend">
              {shares.map((x) => (
                <div key={x.i}>
                  <i className={'c' + x.i} />
                  <b>{x.name}</b> {pct(x.n / total)} · {x.n} 单
                </div>
              ))}
            </div>
            <p className="note">
              份额按交付量占全部潜在需求计算。未履约的订单中，约 65%
              会转向同行，超出同行产能的部分计入未成交。
            </p>
          </>
        )}
      </div>
      <div className="card panel">
        <div className="card-title">顾客画像 · 五类散客</div>
        <p className="note">
          每组展示本周预计下单与商圈总需求。回头客比例是依据服务、质量和促销变化的模型估计。
        </p>
        <div className="profiles">
          {segments.map((v, i) => {
            const p = o.profiles[i]
            const count = plans.reduce((a, w) => a + w.requested[i], 0),
              pool = plans.reduce((a, w) => a + w.pool[i], 0)
            return (
              <div key={v.name} className="mini">
                <div className="duo">
                  <b>{v.name}</b>
                  <span className="tag">{v.favorite}</span>
                </div>
                <p>{v.desc}</p>
                <div className="duo">
                  <span>
                    预计 {count} / {pool} 单
                  </span>
                  <b>{pct(count / Math.max(1, pool))}</b>
                </div>
                <div className="track">
                  <i style={{ width: pct(count / Math.max(1, pool)) }} />
                </div>
                <small>
                  上周交付 {p.sold} / {p.wanted} · 回头客 {pct(p.loyalty)}
                </small>
              </div>
            )
          })}
          <div className="mini">
            <b>合同商户</b>
            <p>固定预约，按签约数量履约。可在 B 端客户页跟进续约和关系。</p>
            <p>
              在约 {s.b2bMerchants.filter((x) => x.isActive).length} 家 · 累计战略合作 {o.strategic.length} 家
            </p>
            <small>上月合同收入 ¥{fmtMoney(o.lastContract)}</small>
          </div>
        </div>
      </div>
      <div className="card panel">
        <div className="card-title">同行动态</div>
        <p className="note">
          同行依据盈利、客流和现金调整经营，现金耗尽后停业重整 6 周。售价与动作对应本周，销量与利润对应上周。
        </p>
        <div className="profiles">
          {rivals.map((r, i) => {
            const v = o.rivals[i]
            return (
              <div className="mini" key={r.name}>
                <div className="duo">
                  <b>
                    <i className={'dot c' + (i + 1)} />
                    {r.name}
                  </b>
                  <span className="tag">{r.style}</span>
                </div>
                <p>
                  {v.pause ? '停业中 · 剩余 ' + v.pause + ' 周' : v.action} · {v.shops} 店
                </p>
                <div className="duo">
                  <span>主餐 ¥{fmtMoney(v.price - (o.event === 'cut' ? 1 : 0))}</span>
                  <span>品质 {Math.round(v.quality * 100)}</span>
                </div>
                <p>
                  交付 {v.sold} 单 · 利润{' '}
                  <b className={v.profit < 0 ? 'minus' : 'plus'}>¥{fmtMoney(v.profit)}</b>
                </p>
                <small>可用现金 ¥{fmtMoney(v.cash)}</small>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}
