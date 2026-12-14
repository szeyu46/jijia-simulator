import { useState, useEffect, useMemo } from 'react'
import { useGame } from '../../core/useGame'
import type { WeekPhase } from '../../types'
import { encode } from '../../systems/SaveManager'
import { usable } from '../../systems/InventorySystem'
import { calculateTotalNeededIngredients } from '../../systems/OrderSystem'
import ProgressBar from '../ui/ProgressBar'
import MarketScreen from './MarketScreen'
import ExperimentScreen from './ExperimentScreen'
import { lossPlanDue, replenishment } from '../../systems/Operations'
import WeeklyReportScreen from './WeeklyReportScreen'
import ProcurementScreen from './ProcurementScreen'
import PersonnelScreen from './PersonnelScreen'
import PlatformScreen from './PlatformScreen'
import PrivateDomainScreen from './PrivateDomainScreen'
import RecipeScreen from './RecipeScreen'
import FurnitureScreen from './FurnitureScreen'
import OrderScreen from './OrderScreen'
import B2BScreen from './B2BScreen'
import MarketingScreen from './MarketingScreen'
import ProductionScreen from './ProductionScreen'
import { fmtMoney, shopLabel } from '../../utils/format'

type SubScreenKey =
  | 'review'
  | 'market'
  | 'lab'
  | 'procurement'
  | 'personnel'
  | 'marketing'
  | 'research'
  | 'furniture'
  | 'production'
  | 'orders'
  | 'private_domain'
  | 'b2b'
  | 'marketing_events'

type MenuItem = {
  key: SubScreenKey
  phase: WeekPhase
  label: string
  icon: string
}

const MENU_ITEMS: MenuItem[] = [
  { key: 'review', phase: 'review', label: '经营周报', icon: '📊' },
  { key: 'procurement', phase: 'procurement', label: '采购原料', icon: '🛒' },
  { key: 'market', phase: 'review', label: '商圈观察', icon: '🏘️' },
  { key: 'lab', phase: 'review', label: '定价实验室', icon: '🧪' },
  { key: 'personnel', phase: 'personnel', label: '店员管理', icon: '👥' },
  { key: 'marketing', phase: 'marketing', label: '外卖平台', icon: '📱' },
  { key: 'research', phase: 'research', label: '自研拌料', icon: '🔬' },
  { key: 'furniture', phase: 'furniture', label: '店铺装潢', icon: '🪑' },
  { key: 'production', phase: 'advance', label: '生产计划', icon: '📋' },
  { key: 'orders', phase: 'advance', label: '订单系统', icon: '📋' },
]

const EXTRA_ITEMS: { key: SubScreenKey; label: string; icon: string }[] = [
  { key: 'private_domain', label: '私域运营', icon: '💬' },
  { key: 'b2b', label: 'B端客户', icon: '🏢' },
  { key: 'marketing_events', label: '营销活动', icon: '🎉' },
]

function renderSubScreen(key: SubScreenKey, go: (dest: SubScreenKey) => void) {
  switch (key) {
    case 'market':
      return <MarketScreen toLab={() => go('lab')} />
    case 'lab':
      return <ExperimentScreen />
    case 'review':
      return <WeeklyReportScreen go={go} />
    case 'procurement':
      return <ProcurementScreen />
    case 'personnel':
      return <PersonnelScreen />
    case 'marketing':
      return <PlatformScreen />
    case 'research':
      return <RecipeScreen />
    case 'furniture':
      return <FurnitureScreen />
    case 'production':
      return <ProductionScreen />
    case 'orders':
      return <OrderScreen />
    case 'private_domain':
      return <PrivateDomainScreen />
    case 'b2b':
      return <B2BScreen />
    case 'marketing_events':
      return <MarketingScreen />
    default:
      return <WeeklyReportScreen go={go} />
  }
}

function TutorialGuide({ onDismiss }: { onDismiss: () => void }) {
  const steps = [
    {
      title: '👋 欢迎来到鸡架老板模拟器！',
      desc: '周报会估算保本单量。社区小店可以先做到店，标准店建议先对比外卖渠道，再安排进货。',
    },
    { title: '📱 第一步 · 选择渠道', desc: '在外卖平台页决定是否入驻。每个渠道的订单预测会随你的选择更新。' },
    {
      title: '👥 第二步 · 安排人手',
      desc: '社区店由老板收银，标准店需要另设收银员。新招的正式员工下周到岗，到岗后记得分配岗位。',
    },
    {
      title: '📋 第三步 · 查看生产计划',
      desc: '核对各渠道的需求和产能。资源紧张时，可以调整履约顺序或选择外包。',
    },
    {
      title: '🛒 第四步 · 采购原料',
      desc: '打开采购原料页，一键生成采购单，确认数量后付款。每周记得留 1 点体力采购。',
    },
    { title: '▶️ 推进下周', desc: '完成本周操作后，点击右上角"推进下周"按钮，进入下一周经营。' },
  ]
  const [current, setCurrent] = useState(0)

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 1000,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: 'rgba(0,0,0,0.7)',
        padding: '16px',
      }}
    >
      <div
        style={{
          maxWidth: '420px',
          width: '100%',
          background: 'var(--color-cream, #fdf6e3)',
          borderRadius: '12px',
          padding: '24px',
          textAlign: 'center',
        }}
      >
        <div
          style={{
            fontFamily: 'var(--pixel-font)',
            fontSize: '16px',
            fontWeight: 'bold',
            color: 'var(--color-gold)',
            marginBottom: '12px',
          }}
        >
          {steps[current].title}
        </div>
        <div
          style={{
            fontFamily: 'var(--pixel-font)',
            fontSize: '12px',
            lineHeight: '1.8',
            color: '#333',
            marginBottom: '16px',
          }}
        >
          {steps[current].desc}
        </div>
        <div
          style={{ fontFamily: 'var(--pixel-font)', fontSize: '10px', color: '#999', marginBottom: '12px' }}
        >
          {current + 1} / {steps.length}
        </div>
        <div style={{ display: 'flex', gap: '8px', justifyContent: 'center' }}>
          <button className="btn btn-secondary btn-sm" onClick={onDismiss}>
            跳过
          </button>
          {current < steps.length - 1 ? (
            <button className="btn btn-primary btn-sm" onClick={() => setCurrent(current + 1)}>
              下一步
            </button>
          ) : (
            <button className="btn btn-primary btn-sm" onClick={onDismiss}>
              开始经营！
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

function DianpingPopup({
  ranking,
  playerRank,
  onConfirm,
}: {
  ranking: { name: string; score: number; bonus: string }[]
  playerRank: number | null
  onConfirm: () => void
}) {
  const playerEntry = ranking.find((r) => r.name.includes('鸡架店'))
  const isOnList = playerRank !== null && playerRank <= 10
  const topList = isOnList ? ranking : ranking.slice(0, 10)

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 1000,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: 'rgba(0,0,0,0.7)',
        padding: '16px',
      }}
    >
      <div
        style={{
          maxWidth: '500px',
          width: '100%',
          background: 'var(--color-cream, #fdf6e3)',
          borderRadius: '12px',
          padding: '20px',
          maxHeight: '80vh',
          overflowY: 'auto',
        }}
      >
        <div
          style={{
            fontFamily: 'var(--pixel-font)',
            fontSize: '18px',
            fontWeight: 'bold',
            color: 'var(--color-gold)',
            textAlign: 'center',
            marginBottom: '16px',
          }}
        >
          🏆 大众点评 · 本地必吃榜
        </div>
        <table className="data-table">
          <thead>
            <tr>
              <th>排名</th>
              <th>店铺</th>
              <th>评分</th>
              <th>奖励</th>
            </tr>
          </thead>
          <tbody>
            {topList.map((shop, i) => (
              <tr
                key={i}
                style={{
                  fontWeight: shop.name.includes('鸡架店') ? 'bold' : 'normal',
                  background: shop.name.includes('鸡架店') ? 'rgba(255,215,0,0.15)' : undefined,
                }}
              >
                <td>{i + 1 <= 3 ? ['🥇', '🥈', '🥉'][i] : i + 1}</td>
                <td>{shop.name}</td>
                <td>{shop.score}分</td>
                <td style={{ fontSize: '10px' }}>{shop.bonus}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!isOnList && playerEntry && (
          <div
            style={{
              marginTop: '12px',
              padding: '10px',
              background: 'rgba(200,200,200,0.2)',
              borderRadius: '8px',
              textAlign: 'center',
              fontFamily: 'var(--pixel-font)',
              fontSize: '12px',
              color: '#666',
            }}
          >
            你的店铺：{playerEntry.score}分 — 未上榜
          </div>
        )}
        <div style={{ textAlign: 'center', marginTop: '16px' }}>
          <button className="btn btn-primary btn-sm" onClick={onConfirm}>
            确认
          </button>
        </div>
      </div>
    </div>
  )
}

function TalentSubsidyPopup({ onConfirm }: { onConfirm: () => void }) {
  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 1000,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: 'rgba(0,0,0,0.7)',
        padding: '16px',
      }}
    >
      <div
        style={{
          maxWidth: '420px',
          width: '100%',
          background: 'var(--color-cream, #fdf6e3)',
          borderRadius: '12px',
          padding: '24px',
          textAlign: 'center',
        }}
      >
        <div
          style={{
            fontFamily: 'var(--pixel-font)',
            fontSize: '18px',
            fontWeight: 'bold',
            color: 'var(--color-gold)',
            marginBottom: '16px',
          }}
        >
          🎉 好消息！
        </div>
        <div
          style={{
            fontFamily: 'var(--pixel-font)',
            fontSize: '13px',
            lineHeight: '2',
            color: '#333',
            marginBottom: '16px',
          }}
        >
          开业补贴已生效。前 12 周免总店基础租金，扩建和分店租金仍按周计提。
        </div>
        <div style={{ textAlign: 'center' }}>
          <button className="btn btn-primary btn-sm" onClick={onConfirm}>
            确认
          </button>
        </div>
      </div>
    </div>
  )
}

export default function MainGameScreen() {
  const { state, dispatch, slot, setSlot } = useGame()
  const {
    gameTime,
    cash,
    stamina,
    currentTitle,
    notifications,
    absoluteWeek,
    inventory,
    employees,
    reviews,
    channelOrderForecasts,
    shop,
    shopName,
    dianpingRanking,
    dianpingRank,
  } = state
  const [activeScreen, setActiveScreen] = useState<SubScreenKey>('review')
  const [shortage, setShortage] = useState(false)
  function advance() {
    setShortage(false)
    setActiveScreen('review')
    if (!lossPlanDue(state) && (!state.ops.autoBuy || !replenishment(state).block)) setDismissedRanking(false)
    dispatch({ type: 'ADVANCE_WEEK' })
    document.querySelector('.main-content')?.scrollTo(0, 0)
  }
  const [dismissedRanking, setDismissedRanking] = useState(false)
  const showDianping = gameTime.week === 1 && !dismissedRanking

  const badges = useMemo(() => {
    const b: Record<string, boolean> = {}
    const totalNeeded = calculateTotalNeededIngredients(channelOrderForecasts)
    for (const [type, needed] of Object.entries(totalNeeded)) {
      if (!needed || needed <= 0) continue
      const have = inventory.filter((i) => i.type === type && usable(i)).reduce((s, i) => s + i.quantity, 0)
      if (have < needed) {
        b.procurement = true
        break
      }
    }
    const lowMoodEmp = employees.find((e) => e.mood <= 30)
    if (lowMoodEmp) b.personnel = true
    const hasAppealable = reviews.find((r) => !r.isPositive && r.canAppeal && !r.isAppealed)
    if (hasAppealable) b.orders = true
    if (shop.furniture.some((f) => f.brokenCount)) b.furniture = true
    return b
  }, [channelOrderForecasts, inventory, employees, reviews, shop.furniture])

  useEffect(() => {
    if (!notifications.length) return
    const id = setTimeout(() => dispatch({ type: 'DISMISS_NOTIFICATION', payload: { index: 0 } }), 3000)
    return () => clearTimeout(id)
  }, [notifications, dispatch])

  return (
    <div className="game-layout">
      <div className="status-bar">
        <span className="shop-name">🍗 {shopLabel(shopName)}</span>
        <div className="stat-group">
          <span className="stat-item">
            <span className="stat-label">💰</span>
            <span className="stat-value">{fmtMoney(cash)}元</span>
          </span>
          <span className="stat-item">
            <span className="stat-label">📅</span>
            <span className="stat-value">
              第{gameTime.year}年{gameTime.month}月第{gameTime.week}周
            </span>
          </span>
          <span className="stat-item" style={{ minWidth: 120 }}>
            <span className="stat-label">⚡{stamina.current}</span>
            <ProgressBar
              value={stamina.current}
              max={stamina.max}
              color={stamina.current <= 2 ? 'red' : 'green'}
            />
          </span>
          {currentTitle && (
            <span
              className="stat-item"
              style={{ cursor: 'pointer' }}
              onClick={() => dispatch({ type: 'CYCLE_TITLE' })}
            >
              <span className="status-badge success">{currentTitle}</span>
            </span>
          )}
        </div>
        <div style={{ display: 'flex', gap: '4px' }}>
          <button
            className="btn btn-secondary btn-sm"
            onClick={() => {
              if (!state.ops.autoBuy && badges.procurement && !lossPlanDue(state)) setShortage(true)
              else advance()
            }}
          >
            推进下周 ▶
          </button>
          <select aria-label="存档位置" value={slot} onChange={(e) => setSlot(Number(e.target.value))}>
            {[0, 1, 2, 3, 4].map((i) => (
              <option key={i} value={i}>
                档 {i + 1}
              </option>
            ))}
          </select>
          <button
            className="btn btn-secondary btn-sm"
            onClick={() => dispatch({ type: 'SAVE_GAME', payload: { slot } })}
          >
            💾 存档
          </button>
        </div>
      </div>

      {shortage && (
        <div className="stock-overlay">
          <section className="edition" role="dialog" aria-modal="true" aria-label="备货提醒">
            <h3>原料还没备齐</h3>
            <p>
              按全部自制的预测量，还有 {replenishment(state, 0).items.length}{' '}
              种原料待补。若已安排外包或打算限量营业，可以直接结算。
            </p>
            <div className="choices">
              <button
                className="btn btn-primary btn-sm"
                onClick={() => {
                  setShortage(false)
                  setActiveScreen('procurement')
                }}
              >
                返回采购
              </button>
              <button className="btn btn-secondary btn-sm" onClick={advance}>
                仍然推进
              </button>
              <button className="btn btn-secondary btn-sm" onClick={() => setShortage(false)}>
                取消
              </button>
            </div>
          </section>
        </div>
      )}
      <div className="game-body">
        <nav className="sidebar">
          <ul className="sidebar-menu">
            {MENU_ITEMS.map((item) => (
              <li
                key={item.key}
                className={activeScreen === item.key ? 'active' : ''}
                onClick={() => {
                  setActiveScreen(item.key)
                  dispatch({ type: 'SET_WEEK_PHASE', payload: item.phase })
                }}
                style={{ position: 'relative' }}
              >
                <span>{item.icon}</span>
                <span>{item.label}</span>
                {badges[item.key] && (
                  <span
                    style={{
                      position: 'absolute',
                      top: '4px',
                      right: '4px',
                      width: '8px',
                      height: '8px',
                      borderRadius: '50%',
                      background: '#e74c3c',
                    }}
                  />
                )}
              </li>
            ))}
            {EXTRA_ITEMS.map((item) => (
              <li
                key={item.key}
                className={activeScreen === item.key ? 'active' : ''}
                style={
                  item.key === 'private_domain'
                    ? { borderTop: '2px solid var(--color-gold-dark)', marginTop: '4px', paddingTop: '10px' }
                    : undefined
                }
                onClick={() => {
                  setActiveScreen(item.key)
                  dispatch({ type: 'SET_WEEK_PHASE', payload: 'advance' })
                }}
              >
                <span>{item.icon}</span>
                <span>{item.label}</span>
              </li>
            ))}
          </ul>
        </nav>

        <main className="main-content" key={absoluteWeek + activeScreen}>
          {badges[activeScreen] && (
            <div
              style={{
                marginBottom: '12px',
                padding: '10px 14px',
                background: 'linear-gradient(135deg, #fff3cd, #ffeaa7)',
                borderRadius: '8px',
                border: '1px solid #f0c040',
                fontFamily: 'var(--pixel-font)',
                fontSize: '12px',
                color: '#856404',
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
              }}
            >
              <span>💡</span>
              <span>
                {activeScreen === 'procurement' && '库存不足以满足本周订单需求，请及时采购原料！'}
                {activeScreen === 'personnel' && '有员工心情低落，建议进行谈心沟通，避免员工离职！'}
                {activeScreen === 'orders' && '有待申诉的差评，及时申诉可挽回店铺评分！'}
                {activeScreen === 'furniture' && '有设备损坏，请及时维修以免影响经营！'}
              </span>
            </div>
          )}
          {renderSubScreen(activeScreen, setActiveScreen)}
          {activeScreen === 'review' && (
            <button
              className="btn btn-secondary btn-sm"
              onClick={() => {
                const url = URL.createObjectURL(new Blob([encode(state)], { type: 'application/json' }))
                const link = document.createElement('a')
                link.href = url
                link.download = 'jijia-week-' + absoluteWeek + '.json'
                link.click()
                setTimeout(() => URL.revokeObjectURL(url), 1000)
              }}
            >
              导出存档文件
            </button>
          )}
        </main>
      </div>

      {notifications.length > 0 && (
        <div className="notification-container">
          {notifications.slice(-4).map((msg, i) => (
            <div key={i} className="notification-toast">
              <span>{msg}</span>
              <button
                className="dismiss-btn"
                onClick={() =>
                  dispatch({
                    type: 'DISMISS_NOTIFICATION',
                    payload: { index: Math.max(0, notifications.length - 4) + i },
                  })
                }
              >
                ✕
              </button>
            </div>
          ))}
        </div>
      )}

      {!state.tutorialDismissed && absoluteWeek <= 2 && (
        <TutorialGuide onDismiss={() => dispatch({ type: 'DISMISS_TUTORIAL' })} />
      )}

      {showDianping && dianpingRanking && (
        <DianpingPopup
          ranking={dianpingRanking}
          playerRank={dianpingRank}
          onConfirm={() => setDismissedRanking(true)}
        />
      )}

      {!state.talentSubsidyShown && absoluteWeek >= 2 && (
        <TalentSubsidyPopup onConfirm={() => dispatch({ type: 'DISMISS_TALENT_SUBSIDY' })} />
      )}
    </div>
  )
}
