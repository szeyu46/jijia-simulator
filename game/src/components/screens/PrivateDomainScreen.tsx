import { useGame } from '../../core/useGame'
import { PRIVATE_DOMAIN_CHANNEL_NAMES } from '../../core/constants'
import type { PrivateDomainStrategy } from '../../types'
import Button from '../ui/Button'
import StatusBadge from '../ui/StatusBadge'

const STRATEGY_OPTIONS: { value: PrivateDomainStrategy; label: string; description: string }[] = [
  { value: 'new_product', label: '新品推广', description: '选定配方后提升转化' },
  { value: 'discount', label: '折扣促销', description: '订单+20%，单笔收入-10%' },
  { value: 'membership', label: '会员运营', description: '拉新提高 10%，降低流失' },
  { value: 'feedback', label: '反馈收集', description: '成交后帮助积累品牌' },
]

export default function PrivateDomainScreen() {
  const { state, dispatch } = useGame()
  const { privateDomains, employees } = state

  const forecast = state.channelOrderForecasts.find((f) => f.channel === 'private_domain')

  return (
    <div>
      <h2 className="screen-title">💬 私域运营</h2>

      {privateDomains.map((pd) => {
        const channelName = PRIVATE_DOMAIN_CHANNEL_NAMES[pd.channel]
        const estimatedOrders =
          forecast?.baskets.filter((r) => r.source === pd.channel).reduce((n, r) => n + r.count, 0) ?? 0
        const speechEmployees = employees.filter(
          (e) => !privateDomains.some((d) => d !== pd && d.isActive && d.delegatedEmployeeId === e.id),
        )

        return (
          <div key={pd.channel} className="platform-card">
            <div className="platform-header">
              <span className="platform-name">{channelName}</span>
              <StatusBadge
                status={pd.isActive ? 'success' : 'normal'}
                text={pd.isActive ? '运营中' : '未开启'}
              />
            </div>

            <div className="platform-detail">
              粉丝 {pd.followerCount} 人 · 上周新增 {pd.acquired ?? 0}，流失 {pd.lost ?? 0}，成交{' '}
              {state.lastPrivateSales[pd.channel] ?? 0} 单 · 获客成本 1.5 元/人
            </div>
            {pd.isActive && <div className="platform-detail">预估周订单：{estimatedOrders}份</div>}

            <div className="platform-actions">
              <Button
                variant={pd.isActive ? 'danger' : 'primary'}
                size="sm"
                onClick={() =>
                  dispatch({ type: 'ACTIVATE_PRIVATE_DOMAIN', payload: { channel: pd.channel } })
                }
              >
                {pd.isActive ? '暂停运营' : '开启运营'}
              </Button>
              {!pd.isActive && (
                <span className="cost-hint" style={{ fontSize: '11px', marginLeft: '8px' }}>
                  消耗体力：1点
                </span>
              )}

              {pd.isActive && (
                <div
                  className="form-group"
                  style={{ margin: 0, display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                >
                  <label style={{ margin: 0, fontSize: '11px' }}>委托员工：</label>
                  <select
                    value={pd.delegatedEmployeeId ?? ''}
                    onChange={(e) =>
                      dispatch({
                        type: 'DELEGATE_PRIVATE_DOMAIN',
                        payload: { channel: pd.channel, employeeId: e.target.value || null },
                      })
                    }
                    style={{ width: 'auto', padding: '3px 6px', fontSize: '11px' }}
                  >
                    <option value="">自行管理</option>
                    {speechEmployees.map((emp) => (
                      <option key={emp.id} value={emp.id}>
                        {emp.name}（口才{emp.skills.speechcraft}）
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {pd.isActive && (
                <div
                  className="form-group"
                  style={{ margin: '8px 0 0', display: 'flex', alignItems: 'center', gap: '6px' }}
                >
                  <label style={{ margin: 0, fontSize: '11px' }}>运营策略：</label>
                  <select
                    value={pd.strategy}
                    onChange={(e) =>
                      dispatch({
                        type: 'SET_PRIVATE_DOMAIN_STRATEGY',
                        payload: { channel: pd.channel, strategy: e.target.value as PrivateDomainStrategy },
                      })
                    }
                    style={{ width: 'auto', padding: '3px 6px', fontSize: '11px' }}
                  >
                    {STRATEGY_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label} — {opt.description}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            {pd.isDelegated && pd.delegatedEmployeeId && (
              <div className="text-sm mt-8">
                已委托给：{employees.find((e) => e.id === pd.delegatedEmployeeId)?.name ?? '未知'}
                <div className="text-gray text-sm">
                  员工口才影响本渠道转化和拉新，每人可管理一个活跃渠道。
                </div>
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}
