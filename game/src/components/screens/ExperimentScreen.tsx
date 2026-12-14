import { useState } from 'react'
import { useGame } from '../../core/useGame'
import { CHANNEL_LABELS } from '../../core/constants'
import {
  campaigns,
  channels,
  describeOffer,
  sameOffer,
  type Offer,
  type Channel,
  type Experiment,
  type Arm,
} from '../../config/edition'
import { allowed } from '../../systems/Experiments'
import { allocation, isOpen } from '../../systems/MarketSystem'
import { fmtMoney } from '../../utils/format'

const cash = (v: number) => '¥' + fmtMoney(v)
const conversion = (a: Arm) => (a.views ? ((a.sold * 100) / a.views).toFixed(2) + '%' : '—')
const perK = (a: Arm) => (a.views ? (1000 * a.contribution) / a.views : 0)
function Report({ trial: t, live = false }: { trial: Experiment; live?: boolean }) {
  const { state: s, dispatch } = useGame()
  const { a, b } = t
  const thin = Math.min(a.sold, b.sold) < 100
  const limited = a.sold < a.orders || b.sold < b.orders
  const better = perK(a) > perK(b) ? 'A' : 'B'
  const delta = Math.abs(perK(a) - perK(b))
  const rows: [string, (r: Arm) => string | number][] = [
    ['模拟曝光', (r) => r.views],
    ['意向单', (r) => r.orders],
    ['实际交付', (r) => r.sold],
    ['曝光成交率', conversion],
    ['成交标价', (r) => cash(r.gmv)],
    ['活动让利', (r) => cash(r.discount)],
    ['结算收入', (r) => cash(r.net)],
    ['探店费', (r) => cash(r.expense)],
    ['贡献利润', (r) => cash(r.contribution)],
    ['每单贡献', (r) => (r.sold ? cash(r.contribution / r.sold) : '—')],
    ['每千曝光贡献', (r) => cash(perK(r))],
  ]
  return (
    <section className="mini report">
      <div className="duo">
        <b>
          第 {t.start} 周起 · {CHANNEL_LABELS[t.channel]}
        </b>
        <span className="tag">
          {live ? '进行中' : t.stopped ? '提前结束' : '已完成'} {t.elapsed}/{t.duration} 周
        </span>
      </div>
      <p>
        A {describeOffer(a.offer)}
        <br />B {describeOffer(b.offer)}
      </p>
      {t.elapsed > 0 && (
        <>
          <table className="data-table">
            <thead>
              <tr>
                <th>累计表现</th>
                <th>A 组</th>
                <th>B 组</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(([k, fn]) => (
                <tr key={k}>
                  <td>{k}</td>
                  <td>{fn(a)}</td>
                  <td>{fn(b)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="insight">
            {delta < 0.01 ? '两组每千曝光贡献持平' : better + ' 组每千曝光多贡献 ' + cash(delta)}。
            {Math.max(a.contribution, b.contribution) < 0 && '两组贡献均为负，建议先调整毛利。'}
            {limited && '存在缺货或产能限制，先补足供给再复测。'}
            {thin && '至少一组交付不足 100 单，建议再积累样本。'}
            {!limited && !thin && '结果仅代表这段试卖期。'}
          </p>
        </>
      )}
      <div className="choices">
        {live ? (
          <button className="btn btn-secondary btn-sm" onClick={() => dispatch({ type: 'END_EXPERIMENT' })}>
            结束试卖并恢复常驻
          </button>
        ) : (
          [a, b].map((arm, i) => {
            const current = sameOffer(arm.offer, s.ops.offers[t.channel])
            return (
              <button
                key={i}
                className="btn btn-secondary btn-sm"
                disabled={current || s.ops.active?.channel === t.channel || !allowed(s, t.channel, arm.offer)}
                onClick={() => dispatch({ type: 'SET_OFFER', channel: t.channel, offer: arm.offer })}
              >
                {current ? '常驻已用' : '应用'} {i ? 'B' : 'A'} 组
              </button>
            )
          })
        )}
      </div>
    </section>
  )
}

function Setup({ channel: c }: { channel: Channel }) {
  const { state: s, dispatch } = useGame()
  const o = s.ops,
    regular = o.offers[c]
  const [a, setA] = useState<Offer>(regular)
  const [b, setB] = useState<Offer>({
    delta: regular.delta,
    campaign: regular.campaign === 'meal' ? 'none' : 'meal',
  })
  const [duration, setDuration] = useState<1 | 2 | 4>(2)
  const opened = isOpen(s, c)
  const locked = o.active?.channel === c
  const duplicate = sameOffer(a, b)
  function form(label: string, offer: Offer, change: (x: Offer) => void) {
    const preview = { ...s, ops: { ...o, active: null, offers: { ...o.offers, [c]: offer } } }
    return (
      <div className="mini">
        <div className="duo">
          <b>{label} 组</b>
          <span className="tag">主餐 {cash(s.mainPrice + offer.delta)}</span>
        </div>
        <label>
          渠道调价
          <select
            aria-label={label + '组调价'}
            value={offer.delta}
            onChange={(e) => change({ ...offer, delta: Number(e.target.value) })}
          >
            {[-2, -1, 0, 1, 2]
              .filter((x) => !s.isFranchisePeriod || Math.abs(x) <= 1)
              .map((x) => (
                <option key={x} value={x}>
                  {x ? (x > 0 ? '+' : '') + x + ' 元' : '维持原价'}
                </option>
              ))}
          </select>
        </label>
        <label>
          营销方案
          <select
            aria-label={label + '组营销'}
            value={offer.campaign}
            onChange={(e) => change({ ...offer, campaign: e.target.value as Offer['campaign'] })}
          >
            {Object.entries(campaigns)
              .filter(([k]) => k !== 'shipping' || c !== 'offline')
              .map(([key, row]) => (
                <option key={key} value={key}>
                  {row.title}
                </option>
              ))}
          </select>
        </label>
        <p className="note">{campaigns[offer.campaign].desc}</p>
        <p>{opened ? '单独启用预计 ' + allocation(preview, c).exp + ' 单 / 周' : '渠道暂未营业'}</p>
        <button
          className="btn btn-secondary btn-sm"
          disabled={locked || sameOffer(regular, offer)}
          onClick={() => dispatch({ type: 'SET_OFFER', channel: c, offer })}
        >
          {sameOffer(regular, offer) ? '当前常驻方案' : '将 ' + label + ' 组设为常驻'}
        </button>
      </div>
    )
  }
  return (
    <section>
      <p>
        常驻方案 · <b>{describeOffer(regular)}</b>
        {locked ? '（试卖期间暂停）' : ''}
      </p>
      <div className="profiles setup">
        {form('A', a, setA)}
        {form('B', b, setB)}
      </div>
      <div className="choices">
        <label>
          试卖周期{' '}
          <select
            aria-label="试卖周期"
            value={duration}
            onChange={(e) => setDuration(Number(e.target.value) as 1 | 2 | 4)}
          >
            {[1, 2, 4].map((n) => (
              <option key={n} value={n}>
                {n} 周
              </option>
            ))}
          </select>
        </label>
        <button
          className="btn btn-primary btn-sm"
          disabled={!!o.active || !opened || duplicate}
          onClick={() => dispatch({ type: 'BEGIN_EXPERIMENT', channel: c, a, b, duration })}
        >
          开始 A/B 试卖
        </button>
      </div>
      <p className="note">
        {o.active
          ? '同一时间限一个试卖，完成后可开下一轮。'
          : !opened
            ? '请上架主餐并开通该渠道，再开始试卖。'
            : duplicate
              ? '请至少调一项价格或活动，区分两组。'
              : '建议每次只改一个条件。试卖当周即生效，记得核对采购单。'}
      </p>
    </section>
  )
}
export default function ExperimentScreen() {
  const { state: s } = useGame()
  const o = s.ops
  const [channel, setChannel] = useState<Channel>(o.active?.channel ?? 'offline')
  return (
    <div className="edition">
      <h2 className="screen-title">定价实验室 · 第 {s.absoluteWeek} 周</h2>
      {o.active && (
        <div className="card panel">
          <div className="card-title">本期试卖</div>
          {!isOpen(s, o.active.channel) && <p>该渠道已暂停，恢复营业后继续计时。</p>}
          <Report trial={o.active} live />
        </div>
      )}
      <div className="card panel">
        <div className="card-title">分渠道定价</div>
        <p className="note">
          基础主餐 ¥{s.mainPrice}，{s.isFranchisePeriod ? '加盟期可上下调 1 元' : '独立后可上下调 2 元'}
          。每笔订单调价一次，店内活动让利与平台当周优惠叠加。
        </p>
        <div className="tabs">
          {channels.map((c) => (
            <button aria-pressed={channel === c} key={c} onClick={() => setChannel(c)}>
              {CHANNEL_LABELS[c]}
            </button>
          ))}
        </div>
        <Setup key={channel} channel={channel} />
        <details>
          <summary>流量与利润怎么算？</summary>
          <p>
            每周按渠道潜在需求的两倍模拟曝光，两组各占一半，探店费也按半价收取。两组共用库存、产能，供给受限会影响比较。到期或停止后恢复常驻，至少结算一周才留档。
          </p>
          <p>
            结算收入已计入优惠、抽佣和商品加成。贡献利润再扣除实际原料、配送、外包、加班、水电和对应推广支出。店租、固定薪酬、平台常规投放和报损等共同费用计入整店周报。
          </p>
        </details>
      </div>
      {o.results.length > 0 && (
        <div className="card panel">
          <div className="card-title">试卖记录 · 最近 6 期</div>
          {o.results.map((t, i) =>
            i === 0 ? (
              <Report key={i} trial={t} />
            ) : (
              <details key={i}>
                <summary>
                  第 {t.start} 周 · {CHANNEL_LABELS[t.channel]} · {t.elapsed} 周
                </summary>
                <Report trial={t} />
              </details>
            ),
          )}
        </div>
      )}
      {o.ledgerOffers.length > 0 && (
        <div className="card panel">
          <div className="card-title">上周常驻表现</div>
          {o.ledgerOffers.map(({ channel: c, data: r }) => (
            <div key={c} className="mini">
              <b>{CHANNEL_LABELS[c]}</b> · {describeOffer(r.offer)}
              <p>
                交付 {r.sold}/{r.orders} 单 · 让利 {cash(r.discount)} · 贡献 {cash(r.contribution)}
              </p>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
