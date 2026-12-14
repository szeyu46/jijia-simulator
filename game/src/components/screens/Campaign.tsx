import { useGame } from '../../core/useGame'
import { MARKETING_SETUP, MARKETING_TIERS } from '../../core/constants'
import type { Platform } from '../../types'

export default function Campaign({ p }: { p: Platform }) {
  const { state: s, dispatch } = useGame()
  return (
    <label>
      平台投放{' '}
      <select
        aria-label={p.name + '投放'}
        value={p.marketingTier ?? 0}
        disabled={!p.marketingActive && (s.cash < MARKETING_SETUP || p.isSuspended)}
        onChange={(e) =>
          dispatch({
            type: 'SET_MARKETING_TIER',
            payload: {
              platformId: p.id,
              tier: (Number(e.target.value) || undefined) as Platform['marketingTier'],
            },
          })
        }
      >
        <option value={0}>关闭</option>
        {Object.entries(MARKETING_TIERS).map(([v, t]) => (
          <option key={v} value={v}>
            ¥{v}/周 · +{Math.round(t * 100)}%
          </option>
        ))}
      </select>
      <span className="text-sm"> 每次启动 ¥{MARKETING_SETUP}，换档免费，停业免周费</span>
    </label>
  )
}
