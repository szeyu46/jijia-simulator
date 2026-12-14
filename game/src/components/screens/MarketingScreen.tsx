import { useGame } from '../../core/useGame'
import { EVENT_SCHEDULES } from '../../core/constants'
import { fmtMoney } from '../../utils/format'
import Button from '../ui/Button'
import StatusBadge from '../ui/StatusBadge'

import Campaign from './Campaign'
import { canWatch, eventImpact, inSeason } from '../../systems/MarketingSystem'

export default function MarketingScreen() {
  const { state, dispatch } = useGame()
  const { marketingEvents, stamina, platforms, lastWeekEventMerchSold } = state

  const canPlan = stamina.current >= 1 && marketingEvents.some((e) => !e.isActive && inSeason(state, e.type))
  const activeEvents = marketingEvents.filter((e) => e.isActive)
  const bonusMultiplier = eventImpact(state).merch
  const hasMajorEvent = bonusMultiplier === 5
  const lastWeekBonus = state.lastMerchBonus

  return (
    <div>
      <h2 className="screen-title">🎉 营销活动</h2>

      <div className="card mb-12">
        <div className="card-title">策划营销</div>
        <div className="cost-hint mb-8">
          在有效赛期内持续生效。电视或投影仪可开启观赛，到店需求提升 35% 或 80%。消耗体力{' '}
          <span className="cost-value">1点</span>
        </div>
        <Button variant="primary" disabled={!canPlan} onClick={() => dispatch({ type: 'PLAN_MARKETING' })}>
          激活本周可用赛事
        </Button>
      </div>

      {activeEvents.length > 0 && (
        <div className="card mb-12">
          <div className="card-title">当前活动</div>
          {activeEvents.map((event) => (
            <div key={event.type} className="employee-card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span className="employee-name">{event.name}</span>
                <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                  <StatusBadge status="success" text="进行中" />
                  <Button
                    variant="danger"
                    size="sm"
                    onClick={() => dispatch({ type: 'STOP_MARKETING', payload: { eventType: event.type } })}
                  >
                    终止营销
                  </Button>
                  {canWatch(state) && (
                    <Button
                      variant={
                        state.watchPartyActive && state.watchPartyEvent === event.type
                          ? 'danger'
                          : 'secondary'
                      }
                      size="sm"
                      onClick={() =>
                        dispatch({ type: 'TOGGLE_WATCH_PARTY', payload: { eventType: event.type } })
                      }
                    >
                      {state.watchPartyActive && state.watchPartyEvent === event.type
                        ? '关闭观赛'
                        : '到店观赛'}
                    </Button>
                  )}
                </div>
              </div>
            </div>
          ))}
          <div
            style={{
              marginTop: '8px',
              padding: '8px',
              background: 'var(--color-gray-100, #f5f5f5)',
              borderRadius: '4px',
              fontSize: '13px',
            }}
          >
            <div style={{ marginBottom: '4px' }}>
              <strong>活动营销增益公式：</strong>
              售出活动周边 × {bonusMultiplier}元
              {hasMajorEvent && <span style={{ color: 'var(--color-danger, #e53e3e)' }}>（大赛加成）</span>}
            </div>
            <div style={{ color: 'var(--color-gray-500, #999)', fontSize: '12px' }}>
              自营活动套餐需采购周边，补贴已包含在订单营收内。
            </div>
          </div>
        </div>
      )}

      {lastWeekEventMerchSold > 0 && (
        <div className="card mb-12">
          <div className="card-title">上周活动营销收益</div>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              padding: '6px 0',
            }}
          >
            <span style={{ fontSize: '13px' }}>售出活动周边</span>
            <span style={{ fontFamily: 'var(--pixel-font)', fontSize: '13px' }}>
              ×{lastWeekEventMerchSold}
            </span>
          </div>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              padding: '6px 0',
            }}
          >
            <span style={{ fontSize: '13px' }}>单份补贴</span>
            <span style={{ fontFamily: 'var(--pixel-font)', fontSize: '13px' }}>
              {lastWeekBonus / lastWeekEventMerchSold} 元
            </span>
          </div>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              padding: '6px 0',
              borderTop: '1px solid var(--color-gray-200)',
              marginTop: '4px',
              paddingTop: '8px',
            }}
          >
            <span style={{ fontSize: '13px', fontWeight: 'bold' }}>额外收入</span>
            <span
              style={{
                fontFamily: 'var(--pixel-font)',
                fontSize: '14px',
                color: 'var(--color-success, #38a169)',
              }}
            >
              +{fmtMoney(lastWeekBonus)}元
            </span>
          </div>
        </div>
      )}

      <div className="card mb-12">
        <div className="card-title">赛事日历</div>
        <table className="data-table">
          <thead>
            <tr>
              <th>赛事</th>
              <th>月份</th>
              <th>频率</th>
              <th>效果</th>
            </tr>
          </thead>
          <tbody>
            {EVENT_SCHEDULES.map((event) => {
              const effectLabel =
                event.effect === 'massive' ? '爆发' : event.effect === 'peak' ? '高峰' : '稳定'
              const effectStatus =
                event.effect === 'massive' ? 'danger' : event.effect === 'peak' ? 'warning' : 'normal'
              const monthStr = event.periodMonths ? `${event.periodMonths.join('、')}月` : '-'
              return (
                <tr key={event.type}>
                  <td>{event.name}</td>
                  <td>
                    {monthStr}
                    {event.specificWeek ? '第' + event.specificWeek + '周' : ''}
                    {event.periodYears === 4
                      ? event.type === 'world_cup'
                        ? ' · 第1年起每4年'
                        : ' · 第3年起每4年'
                      : ''}
                  </td>
                  <td>每周{event.frequencyPerWeek}次</td>
                  <td>
                    <StatusBadge status={effectStatus} text={effectLabel} />
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      <div className="card">
        <div className="card-title">平台投放</div>
        {platforms
          .filter((p) => p.isJoined)
          .map((platform) => (
            <div
              key={platform.id}
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                padding: '6px 0',
                borderBottom: '1px solid var(--color-gray-200)',
              }}
            >
              <span style={{ fontFamily: 'var(--pixel-font)', fontSize: '13px' }}>{platform.name}</span>
              <Campaign p={platform} />
            </div>
          ))}
        {platforms.filter((p) => p.isJoined).length === 0 && (
          <p className="text-gray text-sm">请先入驻外卖平台</p>
        )}
      </div>
    </div>
  )
}
