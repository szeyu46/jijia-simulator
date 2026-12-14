import { useGame } from '../../core/useGame'
import { CHANNEL_LABELS, OUTSOURCE } from '../../core/constants'
import { capacities } from '../../systems/PersonnelSystem'
import { calculateTotalNeededIngredients, orderedChannels } from '../../systems/OrderSystem'
import { usable } from '../../systems/InventorySystem'
import { INGREDIENT_CONFIG_MAP } from '../../core/constants'
import type { IngredientType, Priority } from '../../types'
import { fmtMoney } from '../../utils/format'
import Button from '../ui/Button'

const strategies = {
  contract: '合同优先',
  profit: '利润优先',
  platform: '平台保供',
  brand: '品牌优先',
  custom: '自定义',
}
export default function ProductionScreen() {
  const { state: s, dispatch } = useGame()
  const channels = orderedChannels(s)
  const cap = capacities(s)
  const needs = calculateTotalNeededIngredients(s.channelOrderForecasts)
  const gaps = (Object.keys(needs) as IngredientType[])
    .map((t) => {
      const qty =
        needs[t]! - s.inventory.filter((i) => i.type === t && usable(i)).reduce((v, i) => v + i.quantity, 0)
      return qty > 0 ? INGREDIENT_CONFIG_MAP.get(t)!.name + '缺' + qty + '份' : ''
    })
    .filter(Boolean)
  const move = (i: number) => {
    const list = [...channels]
    list.splice(i - 1, 0, ...list.splice(i, 1))
    dispatch({ type: 'SET_PRIORITY', payload: { strategy: 'custom', channels: list } })
  }
  return (
    <div>
      <h2 className="screen-title">📋 生产计划</h2>
      <div className="card">
        <div className="card-title">履约顺序</div>
        <div className="choices">
          {(Object.keys(strategies) as Priority[]).map((strategy) => (
            <Button
              key={strategy}
              size="sm"
              variant={s.priority === strategy ? 'primary' : 'secondary'}
              onClick={() => dispatch({ type: 'SET_PRIORITY', payload: { strategy } })}
            >
              {strategies[strategy]}
            </Button>
          ))}
        </div>
        <p>{channels.map((c) => CHANNEL_LABELS[c]).join(' → ')}</p>
        {s.priority === 'custom' && (
          <div className="choices">
            {channels.map((c, i) => (
              <Button key={c} size="sm" disabled={i === 0} onClick={() => move(i)}>
                ↑ {CHANNEL_LABELS[c]}
              </Button>
            ))}
          </div>
        )}
        <p className="text-sm">
          利润优先按自营单均贡献排序，估值按当前报价、平台结算价、配送和水电计算，采购折扣与加班按实际结算。
        </p>
      </div>
      <div className="card">
        <div className="card-title">本周生产能力 · 份</div>
        <p>
          备料 {cap.prep} 制作 {cap.cook}（常规 {Math.min(cap.standard, cap.cook)}） 打包 {cap.pack} 到店接待{' '}
          {cap.service}
        </p>
        <p>
          每份超额制作加班费 1 元。
          {s.ops.lean
            ? '社区小店已由老板收银，每周占用 3 点体力。'
            : '到店需要收银员，后厨或服务员可兼职收银。'}
        </p>
        <p className={gaps.length ? 'text-red' : ''}>预计原料缺口 {gaps.join('、') || '已备齐'}</p>
      </div>
      <div className="card">
        <div className="card-title">各渠道订单预测</div>
        <p>外卖波动 ±18%，到店及私域 ±12%。B 端按合同交货。点击渠道展开商品和外包选项。</p>
        <p className="text-sm">
          紧急外包仅本周，合计上限 250 单。长期合作从第 5 周开放，合计上限 600
          单。到店仅外包鸡架预处理，仍需拌料、配菜、制作和接待。超额转自营，缺货取消。
        </p>
        {channels.map((c) => {
          const f = s.channelOrderForecasts.find((f) => f.channel === c)!
          if (!f.orders && !f.isOutsourced) return null
          return (
            <details key={c}>
              <summary>
                {f.channelLabel} · {f.orders} 单（{f.minOrders}–{f.maxOrders}） · 预计结算 ¥
                {fmtMoney(f.estimatedRevenue)} · 自营每单 ¥{fmtMoney(f.margin)}{' '}
                {f.isOutsourced ? ' · 已外包' : ''}
              </summary>
              <div className="choices">
                {f.isOutsourced ? (
                  <>
                    <span>
                      {f.outsourceType === 'emergency' ? '紧急' : '长期'}外包预计承接 {f.outsourced} 单
                    </span>
                    <Button
                      size="sm"
                      variant="danger"
                      onClick={() => dispatch({ type: 'STOP_OUTSOURCE', payload: { channel: c } })}
                    >
                      终止外包
                    </Button>
                  </>
                ) : (
                  (['emergency', 'longterm'] as const).map((type) => (
                    <Button
                      size="sm"
                      key={type}
                      disabled={type === 'longterm' && s.absoluteWeek < 5}
                      variant="secondary"
                      onClick={() =>
                        dispatch({ type: 'OUTSOURCE_CHANNEL', payload: { channel: c, outsourceType: type } })
                      }
                    >
                      {type === 'emergency' ? '紧急' : '长期'}
                      {c === 'offline' ? '预处理' : '外包'} · ¥
                      {c === 'offline' ? OUTSOURCE[type].prep : OUTSOURCE[type].price}/单
                    </Button>
                  ))
                )}
              </div>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>商品组合</th>
                    <th>单量</th>
                    <th>单均结算</th>
                    <th>完整原料</th>
                  </tr>
                </thead>
                <tbody>
                  {f.skuDetails.map((v, i) => (
                    <tr key={i}>
                      <td>{v.name}</td>
                      <td>{v.count}</td>
                      <td>{fmtMoney(v.price)}</td>
                      <td>{v.ingredients.map((ing) => ing.name + '×' + ing.count).join('、')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </details>
          )
        })}
        {!s.channelOrderForecasts.some((f) => f.orders) && <p>暂无需求，请检查主食上架状态和渠道。</p>}
      </div>
    </div>
  )
}
