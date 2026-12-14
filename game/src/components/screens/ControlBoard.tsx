import { useGame } from '../../core/useGame'
import { goals, type Suite } from '../../config/edition'
import { CHANNEL_LABELS } from '../../core/constants'
import { financialView, freeCash, lossPlanDue, replenishment, unlocks } from '../../systems/Operations'
import { capacities } from '../../systems/PersonnelSystem'
import { rent } from '../../systems/FinanceSystem'
import { fmtMoney } from '../../utils/format'
import type { GameAction } from '../../core/GameAction'

export type Jump = 'market' | 'lab' | 'procurement' | 'marketing' | 'personnel' | 'production' | 'furniture'
export type Navigation = { go: (dest: Jump) => void }
const yuan = (n: number) => '¥' + fmtMoney(n)
const short = (n: number) => Math.round(n).toLocaleString('zh-CN')
const sign = (n: number) => (n > 0 ? '+' : '') + fmtMoney(n)
const color = (n: number) => (n < 0 ? 'minus' : 'plus')
export function GoalProgress() {
  const { state: s } = useGame()
  const o = s.ops,
    rev = s.lastCompletedMonthRevenue
  const stats = {
    growth:
      '门店 ' +
      s.storeCount +
      '/3 · 高分专利 ' +
      s.patentedRecipeCount +
      '/3 · 品牌 ' +
      s.brandAwareness.toFixed(1) +
      ' · 连盈 ' +
      o.streak +
      ' 月 · 累计营收 ' +
      yuan(s.totalRevenue) +
      ' · 完整月营收 ' +
      yuan(rev),
    local:
      '门店 ' +
      s.storeCount +
      ' 家 · 连盈 ' +
      o.streak +
      '/12 月 · 社区回头客 ' +
      (o.profiles[2].loyalty * 100).toFixed(1) +
      '%',
    delivery:
      '上月交付 ' +
      o.lastDelivery +
      ' 单 · 上月利润 ' +
      yuan(rev - s.lastCompletedMonthExpenses) +
      ' · 累计利润 ' +
      yuan(s.totalRevenue - s.totalExpenses) +
      ' · ' +
      s.platforms
        .map((p) => p.name + ' ' + (!p.isJoined ? '未入驻' : p.isSuspended ? '暂停' : p.rating.toFixed(2)))
        .join(' / '),
    supply:
      '战略合作 ' +
      o.strategic.length +
      ' 家 · 上月合同收入占比 ' +
      (rev ? (100 * o.lastContract) / rev : 0).toFixed(1) +
      '% · 上月利润 ' +
      yuan(rev - s.lastCompletedMonthExpenses),
    famous:
      '品牌 ' +
      s.brandAwareness.toFixed(1) +
      ' · 粉丝 ' +
      s.privateDomains.reduce((a, d) => a + d.followerCount, 0) +
      ' 人 · 高分专利 ' +
      s.patentedRecipeCount +
      ' 项',
    legacy: '已营业 ' + (s.absoluteWeek - 1) + ' 周 · 连盈 ' + o.streak + ' 月',
    freedom: '累计净利润 ' + yuan(s.totalRevenue - s.totalExpenses) + ' · 净现金 ' + yuan(freeCash(s)),
    acquisition: '收购后已营业 ' + (s.acquiredBrandWeek ? s.absoluteWeek - s.acquiredBrandWeek : 0) + ' 周',
  }
  return (
    <div className="edition">
      <div className="card-title">
        {goals[s.goal][0]} · {o.won ? '已于第 ' + o.winWeek + ' 周达成' : '通关进度'}
      </div>
      <p>{stats[s.goal]}</p>
      <p className="note">目标 {goals[s.goal][1]}</p>
    </div>
  )
}

export function ToolSettings({ buffer }: { buffer: Suite['buffer'] }) {
  const { state: s, dispatch } = useGame()
  const o = s.ops
  const update = (payload: Extract<GameAction, { type: 'CONFIGURE_TOOLS' }>['payload']) =>
    dispatch({ type: 'CONFIGURE_TOOLS', payload })
  const quote = replenishment(s)
  const canBuy = s.totalRevenue >= unlocks.buy,
    canHire = s.totalRevenue >= unlocks.manager
  return (
    <div className="card edition panel">
      <details open={o.autoBuy || !!o.lastNotice}>
        <summary>采购模板与店长委托 · {(s.totalRevenue / 10000).toFixed(1)} 万累计营收</summary>
        <p className="note">
          累计营收达到 10 万可保存备货比例，30 万解锁自动采购，50 万可聘请店长。三家店可委托经营到月末。
        </p>
        <div className="choices">
          <button
            className="btn btn-secondary btn-sm"
            disabled={s.totalRevenue < unlocks.template}
            onClick={() => update({ template: true, buffer })}
          >
            保存下方 {buffer}% 备货模板
          </button>
          {o.template && (
            <button className="btn btn-secondary btn-sm" onClick={() => update({ template: false })}>
              移除 {o.buffer}% 模板
            </button>
          )}
        </div>
        <div className="choices">
          <label>
            <input
              type="checkbox"
              disabled={!canBuy}
              checked={o.autoBuy}
              onChange={(e) => update({ autoBuy: e.target.checked })}
            />{' '}
            推进时自动采购
          </label>
          <label>
            自动多备{' '}
            <select
              aria-label="自动多备"
              value={o.buffer}
              disabled={!canBuy}
              onChange={(e) => update({ buffer: Number(e.target.value) as Suite['buffer'] })}
            >
              {[0, 5, 10, 18].map((v) => (
                <option value={v} key={v}>
                  {v}%
                </option>
              ))}
            </select>
          </label>
          <label>
            每周自动采购上限{' '}
            <input
              type="number"
              min={0}
              max={1000000}
              step={1000}
              disabled={!canBuy}
              value={o.limit || ''}
              placeholder="0"
              onChange={(e) => update({ limit: Number(e.target.value) })}
            />{' '}
            元
          </label>
        </div>
        {canBuy && (
          <p className={quote.block ? 'minus' : 'note'}>
            预计补齐 {quote.items.length} 种 · {yuan(quote.total)}。
            {quote.block || '只补库存缺口，有采购时扣 1 点体力。'}{' '}
            {o.template ? '自动备货与模板共用比例。' : ''}
          </p>
        )}
        <div className="choices">
          <label>
            <input
              type="checkbox"
              disabled={!canHire}
              checked={o.manager}
              onChange={(e) => update({ manager: e.target.checked })}
            />{' '}
            聘请店长 · 每周 550 元
          </label>
          <label>
            <input
              type="checkbox"
              disabled={!o.manager}
              checked={o.autoAppeal}
              onChange={(e) => update({ autoAppeal: e.target.checked })}
            />{' '}
            店长代申诉
          </label>
        </div>
        <p className="note">
          到月末的托管按钮位于周报，需启用店长和自动采购。遇到试卖、亏损、设备损坏等事项会暂停。
        </p>
      </details>
    </div>
  )
}

function History() {
  const { state: s } = useGame()
  const o = s.ops,
    h = o.history,
    last = h.at(-1),
    prev = h.at(-2)
  if (!last) return null
  const scale = Math.max(1, ...h.map((x) => Math.abs(x.profit)))
  const deltas = prev
    ? [
        { key: '营收', value: last.sales - prev.sales },
        ...Array.from(new Set([...Object.keys(o.lastCosts), ...Object.keys(o.previousCosts)])).map((key) => ({
          key,
          value: (o.previousCosts[key] ?? 0) - (o.lastCosts[key] ?? 0),
        })),
      ]
        .filter((x) => Math.abs(x.value) >= 0.005)
        .sort((a, b) => Math.abs(b.value) - Math.abs(a.value))
    : []
  return (
    <div className="card panel">
      <div className="duo">
        <div className="card-title">第 {last.week} 周 · 利润复盘</div>
        <b className={color(last.profit)}>{yuan(last.profit)}</b>
      </div>
      <div className="numbers">
        <div>
          <small>交付 / 需求</small>
          <strong>
            {last.fulfilled} / {last.demand}
          </strong>
        </div>
        <div>
          <small>后厨常规产能利用率</small>
          <strong>{Math.round(last.load * 100)}%</strong>
        </div>
        <div>
          <small>零售商圈份额</small>
          <strong>{(last.share * 100).toFixed(1)}%</strong>
        </div>
        <div>
          <small>库存报损</small>
          <strong>¥{short(last.spoilage)}</strong>
        </div>
      </div>
      {prev && (
        <>
          <div className="hchart" role="img" aria-label="近期每周净利润，绿柱盈利，红柱亏损">
            {h.map((x) => (
              <span key={x.week} title={'第 ' + x.week + ' 周 ' + yuan(x.profit)}>
                <i
                  className={x.profit < 0 ? 'lossbar' : ''}
                  style={{ height: (Math.abs(x.profit) * 47) / scale + '%' }}
                />
              </span>
            ))}
          </div>
          <div className="duo note">
            <span>第 {h[0].week} 周</span>
            <span>周利润走势</span>
            <span>第 {last.week} 周</span>
          </div>
          <p>
            利润环比 <b className={color(last.profit - prev.profit)}>{sign(last.profit - prev.profit)}</b>{' '}
            元。
            {deltas.length
              ? '影响最大的是' +
                deltas
                  .slice(0, 3)
                  .map((x) => x.key + ' ' + sign(x.value) + ' 元')
                  .join('、') +
                '。'
              : ''}
          </p>
          <details>
            <summary>展开全部变动及历史数据</summary>
            <p className="note">按对利润的影响展示。成本下降计为正贡献。</p>
            {deltas.map((x) => (
              <div className="duo" key={x.key}>
                <span>{x.key}</span>
                <b className={color(x.value)}>{sign(x.value)}</b>
              </div>
            ))}
            <div className="scrolltable">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>周</th>
                    <th>营收</th>
                    <th>利润</th>
                    <th>现金</th>
                    <th>品牌</th>
                    <th>交付</th>
                  </tr>
                </thead>
                <tbody>
                  {h
                    .slice()
                    .reverse()
                    .map((x) => (
                      <tr key={x.week}>
                        <td>{x.week}</td>
                        <td>{short(x.sales)}</td>
                        <td>{short(x.profit)}</td>
                        <td>{short(x.cash)}</td>
                        <td>{x.brand.toFixed(1)}</td>
                        <td>{x.fulfilled}</td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </details>
        </>
      )}
    </div>
  )
}

export default function ControlBoard({ go }: Navigation) {
  const { state: s, dispatch } = useGame()
  const o = s.ops,
    v = financialView(s),
    last = o.history.at(-1)
  const cap = capacities(s),
    due = lossPlanDue(s),
    loss = s.consecutiveLossMonths
  const missing = s.platforms.filter((p) => !p.isJoined),
    deposit = missing.reduce((n, p) => n + p.deposit, 0)
  const rescue = (payload: Extract<GameAction, { type: 'RESCUE' }>['payload']) =>
    dispatch({ type: 'RESCUE', payload })
  const quote = replenishment(s, o.autoBuy ? o.buffer : 0)
  const gap = v.breakeven === null ? 0 : v.breakeven - v.orders
  const offline = s.channelOrderForecasts.find((f) => f.channel === 'offline')?.orders || 0
  const risk =
    !cap.cook || !cap.prep
      ? '后厨暂无可用产能，请检查人手和设备。'
      : offline > 0 && !cap.service
        ? '收银岗位或设备缺失，到店订单将无法交付。'
        : v.orders > Math.min(cap.cook, cap.prep) || offline > cap.service || v.orders - offline > cap.pack
          ? '预测需求超过部分工序的产能，请检查排班与外包。'
          : ''
  const advice =
    risk ||
    (!v.orders
      ? '请先上架主餐或开通渠道。'
      : !v.breakeven
        ? '当前组合单均贡献为零或负值，请降低让利或调整售价。'
        : gap > 0
          ? '预计还差 ' +
            gap +
            ' 单保本。' +
            (missing.length && !o.lean
              ? '可开通外卖，或缩减门店固定开销。'
              : '可试调售价，优先保住每单利润。')
          : last && last.fulfilled < last.demand * 0.93
            ? '上周有 ' + (last.demand - last.fulfilled) + ' 单未交付，请检查原料与产能。'
            : last && last.spoilage > 250
              ? '上周报损 ' + yuan(last.spoilage) + '，可以降低额外备货比例。'
              : '按当前组合预计高于保本线 ' + -gap + ' 单，先备齐原料再推进。')
  return (
    <div className="edition">
      {o.lastNotice && (
        <p role="alert" className="warning">
          {o.lastNotice}
        </p>
      )}
      {(due || loss > 0 || o.plan) && (
        <div className={'card panel ' + (loss >= 2 ? 'rescue' : '')}>
          <div className="card-title">
            {loss ? '连续亏损 ' + loss + ' 个经营月' : '当前经营安排'}
            {due ? ' · 推进前请选择本月整改方案' : ''}
          </div>
          {loss > 0 && (
            <p>
              {loss === 1
                ? '检查工资和单均利润，连续亏损两个月后可申请周转。'
                : '连续亏损满三个经营月需每月选择整改方案，资金充足时仍可营业。到期借款无力偿还或资金救助不足会触发清算。'}{' '}
              {loss >= 2 && o.assisted ? '已使用总部周转金。' : ''}
            </p>
          )}
          {o.plan && !due && <p>{o.plan}</p>}
          <div className="choices">
            {due && (
              <button className="btn btn-primary btn-sm" onClick={() => rescue('monitor')}>
                自主整改，继续营业
              </button>
            )}
            {loss >= 2 && !o.assisted && s.isFranchisePeriod && (
              <button className="btn btn-secondary btn-sm" onClick={() => rescue('aid')}>
                申请总部周转金 3 万 · 24 周后还款
              </button>
            )}
            {loss > 0 && !!missing.length && (
              <button
                className="btn btn-secondary btn-sm"
                disabled={s.cash < deposit || s.stamina.current < missing.length}
                onClick={() => rescue('platforms')}
              >
                开通剩余 {missing.length} 个平台 · 保证金 {short(deposit)} 元 / {missing.length} 体力
              </button>
            )}
          </div>
          {due && s.storeCount === 1 && <p className="note">也可在下方切换店型完成整改。</p>}
        </div>
      )}
      <div className="card panel lead">
        <div className="duo">
          <span className="kicker">
            {o.lean ? '社区小店' : '标准门店'} · {s.storeCount} 店
          </span>
          <span className="tag">连续盈利 {o.streak} 月</span>
        </div>
        <div className="news">{o.trend}</div>
        <div className="numbers">
          <div>
            <small>本周预计</small>
            <strong>{short(v.orders)} 单</strong>
          </div>
          <div>
            <small>预计保本</small>
            <strong>{v.breakeven === null ? '—' : short(v.breakeven) + ' 单'}</strong>
          </div>
          <div>
            <small>本周利润预估</small>
            <strong className={color(v.expected)}>¥{short(v.expected)}</strong>
          </div>
          <div>
            <small>扣债后净现金</small>
            <strong className={color(freeCash(s))}>¥{short(freeCash(s))}</strong>
          </div>
        </div>
        <p>
          {s.channelOrderForecasts
            .filter((f) => f.orders)
            .map((f) => f.channelLabel + ' ' + f.orders)
            .join(' · ')}
        </p>
        <p className="insight">{advice}</p>
        {o.active && (
          <p>
            {CHANNEL_LABELS[o.active.channel]} A/B 试卖 · 已完成 {o.active.elapsed}/{o.active.duration} 周
          </p>
        )}
        {o.results[0] && o.results[0].start + o.results[0].elapsed === s.absoluteWeek && (
          <p className="plus">上期试卖已结束，可前往定价实验室查看结果。</p>
        )}
        <p className={o.autoBuy && quote.block ? 'minus' : 'note'}>
          {o.autoBuy ? '自动采购已开 · 多备 ' + o.buffer + '% · ' : '按预测补货 · '}
          {quote.items.length
            ? quote.items.length + ' 种待补，约 ' + yuan(quote.total) + '，留 1 点体力。'
            : '已备齐。'}
          {o.autoBuy && quote.block}
        </p>
        <div className="choices">
          <button className="btn btn-primary btn-sm" onClick={() => go('procurement')}>
            {o.autoBuy ? '调整采购委托' : '去采购原料'}
          </button>
          {risk && (
            <button className="btn btn-secondary btn-sm" onClick={() => go('production')}>
              检查产能
            </button>
          )}
          {missing.length > 0 && (
            <button className="btn btn-secondary btn-sm" onClick={() => go('marketing')}>
              选择外卖平台
            </button>
          )}
          <button className="btn btn-secondary btn-sm" onClick={() => go('market')}>
            看商圈
          </button>
          <button className="btn btn-secondary btn-sm" onClick={() => go('lab')}>
            定价试卖
          </button>
          {s.storeCount >= 3 && o.manager && o.autoBuy && (
            <button
              className="btn btn-primary btn-sm"
              disabled={due || !!o.active}
              onClick={() => dispatch({ type: 'RUN_MONTH' })}
            >
              托管至月末 · 最多 {5 - s.gameTime.week} 周
            </button>
          )}
        </div>
        <details>
          <summary>查看保本假设与本月收支</summary>
          <p>
            按预测订单组合全部自制、足额交付估算。固定开支每周约 {yuan(v.fixed)}
            ，含租金、工资、店长及推广。加班、外包、实际采购折扣、报损和突发事件会改变结果。
          </p>
          <p>
            本月已计利润 {yuan(s.monthlyRevenue - s.monthlyExpenses)} · 待付 {yuan(s.payables)} ·
            净现金按现金扣除应付款和全部未还借款计算。
          </p>
          {s.absoluteWeek > 4 && (
            <p>
              上月营收 {yuan(s.lastCompletedMonthRevenue)} · 利润{' '}
              {yuan(s.lastCompletedMonthRevenue - s.lastCompletedMonthExpenses)} · 点评 {s.dianpingScore} 分 ·{' '}
              {s.dianpingBonus || '未上榜'}
            </p>
          )}
        </details>
        {s.storeCount === 1 && (
          <details open={due}>
            <summary>店型调整 · 本月计租标准 {yuan(rent(s))}</summary>
            <p>
              开业前 12 周免基础租金。社区店基础月租 2,400 元，老板每周用 3
              点体力收银，到店客流增加，外卖减少，回到标准店后可开分店。切换会保留全体员工和工资，每周限一次。
            </p>
            <div className="choices">
              <button
                className="btn btn-secondary btn-sm"
                disabled={o.scaledWeek === s.absoluteWeek || (!o.lean && s.stamina.current < 3)}
                onClick={() => rescue(o.lean ? 'normal' : 'community')}
              >
                {o.lean ? '切回标准店 · 需安排收银' : '转为社区小店 · 3 体力'}
              </button>
              <button className="btn btn-secondary btn-sm" onClick={() => go('personnel')}>
                调整人员
              </button>
            </div>
          </details>
        )}
      </div>
      <History />
    </div>
  )
}
