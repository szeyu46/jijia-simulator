import { useGame } from '../../core/useGame'
import { CANCELLATION_LIMIT, MIN_PLATFORM_ORDERS, SKU_CONFIGS } from '../../core/constants'
import { fmtMoney } from '../../utils/format'
import Button from '../ui/Button'
import { stats } from '../../systems/PlatformSystem'
import { retailPrice } from '../../systems/OrderSystem'
import Campaign from './Campaign'
import StatusBadge from '../ui/StatusBadge'

export default function PlatformScreen() {
  const { state, dispatch } = useGame()
  const { platforms, cash, stamina, isFranchisePeriod, enabledSkus } = state

  const visibleSkus = SKU_CONFIGS.filter((s) => !s.requiresLicense || state.hasBeerLicense)

  return (
    <div>
      <h2 className="screen-title">📱 外卖平台</h2>

      <div className="platform-card" style={{ marginBottom: '12px' }}>
        <div className="platform-header">
          <span className="platform-name">📦 SKU管理</span>
          <StatusBadge
            status={isFranchisePeriod ? 'normal' : 'success'}
            text={isFranchisePeriod ? '加盟期（需总部审批）' : '独立经营（自由管理）'}
          />
        </div>
        <p className="text-sm">
          主食下架将停止零售并影响合同交付。活动套餐仅在赛期出售。啤酒许可可在店铺装潢中办理。
        </p>
        {!isFranchisePeriod && (
          <label>
            主食定价（套餐同步浮动）
            <select
              value={state.mainPrice}
              onChange={(e) => dispatch({ type: 'SET_PRICE', payload: Number(e.target.value) })}
            >
              {[12, 13, 14].map((v) => (
                <option key={v} value={v}>
                  {v} 元
                </option>
              ))}
            </select>
          </label>
        )}
        {isFranchisePeriod && (
          <div className="text-sm text-gray" style={{ marginBottom: '8px' }}>
            加盟期间调整SKU需与总部沟通，消耗体力1点，总部有50%概率不理睬
          </div>
        )}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
          {visibleSkus.map((sku) => {
            const isEnabled = enabledSkus.includes(sku.id)
            const typeLabel: Record<string, string> = {
              main: '主食',
              side: '配菜',
              drink: '饮品',
              combo: '套餐',
              event_combo: '活动限定',
            }
            return (
              <Button
                key={sku.id}
                variant={isEnabled ? 'primary' : 'secondary'}
                size="sm"
                onClick={() =>
                  dispatch({
                    type: isFranchisePeriod ? 'TOGGLE_SKU_FRANCHISE' : 'TOGGLE_SKU_INDEPENDENT',
                    payload: { skuId: sku.id },
                  })
                }
              >
                {isEnabled ? '✅' : '❌'} {sku.name}({typeLabel[sku.type] || sku.type}) ¥
                {retailPrice(state, sku)}
              </Button>
            )
          })}
        </div>
      </div>

      {platforms.map((platform) => {
        const activity = stats(platform)
        const canJoin = cash >= platform.deposit && stamina.current >= 1

        return (
          <div key={platform.id} className="platform-card">
            <div className="platform-header">
              <span className="platform-name">{platform.name}</span>
              {platform.isJoined ? (
                <StatusBadge
                  status={platform.isSuspended ? 'danger' : 'success'}
                  text={platform.isSuspended ? '已暂停' : '已入驻'}
                />
              ) : (
                <StatusBadge status="normal" text="未入驻" />
              )}
            </div>

            <div className="platform-detail">保证金：{fmtMoney(platform.deposit)}元</div>
            <div className="platform-detail">当前评分：{platform.rating.toFixed(1)}</div>

            {platform.isJoined && (
              <>
                <div className="platform-detail">
                  近 4 周取消 {activity.cancelled} / {activity.total} 单（{(activity.rate * 100).toFixed(1)}
                  %）
                  <br />
                  累计需求至少 {MIN_PLATFORM_ORDERS} 单且取消率达到 {CANCELLATION_LIMIT * 100}%
                  时，随后停业两周。
                </div>
                {platform.isSuspended && (
                  <div className="text-red text-sm mt-8">⚠️ 已暂停，剩余{platform.suspensionWeeksLeft}周</div>
                )}
                <Campaign p={platform} />
                <p className="text-sm">
                  本周每单平台优惠 {Math.abs(state.weeklyPriceAdjustments[platform.id])}{' '}
                  元，品牌积累可减免最多 6 个百分点的佣金。
                </p>
              </>
            )}

            <div className="platform-actions">
              <div className="text-sm text-gray mb-8">
                入驻消耗 1 体力，退出退还保证金。总部托管可能增加促销费用。
              </div>
              {!platform.isJoined ? (
                <Button
                  variant="primary"
                  size="sm"
                  disabled={!canJoin}
                  onClick={() => dispatch({ type: 'JOIN_PLATFORM', payload: { platformId: platform.id } })}
                >
                  入驻（{fmtMoney(platform.deposit)}元）
                </Button>
              ) : (
                <>
                  <Button
                    variant="danger"
                    size="sm"
                    onClick={() => dispatch({ type: 'LEAVE_PLATFORM', payload: { platformId: platform.id } })}
                  >
                    退出平台
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() =>
                      dispatch({
                        type: 'SET_DELIVERY_METHOD',
                        payload: {
                          platformId: platform.id,
                          method:
                            platform.deliveryMethod === 'platform_rider' ? 'self_delivery' : 'platform_rider',
                        },
                      })
                    }
                  >
                    {platform.deliveryMethod === 'platform_rider' ? '切换自配送' : '切换平台骑手'}
                  </Button>
                  <Button
                    disabled={!state.isFranchisePeriod}
                    variant={platform.isDelegated ? 'danger' : 'secondary'}
                    size="sm"
                    onClick={() =>
                      dispatch({ type: 'TOGGLE_PLATFORM_DELEGATION', payload: { platformId: platform.id } })
                    }
                  >
                    {platform.isDelegated ? '取消托管' : '托管总部'}
                  </Button>
                </>
              )}
            </div>
          </div>
        )
      })}
    </div>
  )
}
