import { goals, type Goal } from '../../config/edition'
import { useState } from 'react'
import { useGame } from '../../core/useGame'
import { getSaveSlots, decode } from '../../systems/SaveManager'
import type { GameState } from '../../types'
import { fmtMoney, shopLabel } from '../../utils/format'
import Button from '../ui/Button'

export default function StoryScreen() {
  const { state, dispatch } = useGame()
  const [shopName, setShopName] = useState('')
  const [showSaves, setShowSaves] = useState(false)
  const [saves, setSaves] = useState<(GameState | null)[]>([])
  const [readError, setReadError] = useState(false)
  const [showVersion, setShowVersion] = useState(false)

  const [difficulty, setDifficulty] = useState<GameState['difficulty']>('normal')
  const [goal, setGoal] = useState<GameState['goal']>('growth')
  const [lean, setLean] = useState(false)
  const [seed, setSeed] = useState('')

  const handleStart = () => {
    const name = shopName.trim() || '鸡架'
    dispatch({ type: 'SET_SHOP_NAME', payload: { name } })
    dispatch({
      type: 'START_GAME',
      goal,
      lean,
      difficulty,
      seed: seed ? Number(seed) >>> 0 : crypto.getRandomValues(new Uint32Array(1))[0],
    })
  }

  return (
    <div className="story-screen" style={{ position: 'relative' }}>
      <button
        onClick={() => setShowVersion(true)}
        style={{
          position: 'absolute',
          top: '12px',
          right: '12px',
          fontFamily: 'var(--pixel-font)',
          fontSize: '11px',
          color: 'var(--color-gold)',
          background: 'rgba(0,0,0,0.3)',
          border: '1px solid var(--color-gold)',
          borderRadius: '4px',
          padding: '2px 8px',
          cursor: 'pointer',
          zIndex: 10,
        }}
      >
        V2.2
      </button>

      {showVersion && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 1000,
            background: 'var(--color-cream, #fdf6e3)',
            display: 'flex',
            flexDirection: 'column',
            padding: '40px 32px 32px',
            overflowY: 'auto',
            alignItems: 'center',
            gap: '12px',
          }}
        >
          <div style={{ textAlign: 'center', marginBottom: '32px' }}>
            <div
              style={{
                fontFamily: 'var(--pixel-font)',
                fontSize: '24px',
                fontWeight: 'bold',
                color: 'var(--color-gold)',
              }}
            >
              V2.2 · 街坊生意
            </div>
          </div>
          <div
            style={{
              fontFamily: 'var(--pixel-font)',
              fontSize: '14px',
              lineHeight: '2.2',
              color: '#333',
              maxWidth: '480px',
            }}
          >
            <div style={{ marginBottom: '12px' }}>
              <strong>核心玩法</strong>
            </div>
            <div>1. 采购原料、管理店员、研发配方，经营你的鸡架店</div>
            <div>2. 拓展外卖平台与B端客户，打造商业版图</div>
            <div>
              3.
              观察五家同行与顾客画像，通过分渠道试卖找到合适的价格。八种经营目标任选其一，达成后可继续经营。
            </div>
          </div>
          <div style={{ flex: 1 }} />
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end' }}>
            <div
              style={{ fontFamily: 'var(--pixel-font)', fontSize: '11px', lineHeight: '2', color: '#666' }}
            >
              PM Owner：鼠
              <br />
              RD Owner：Trae Solo x glm5.1
              <br />
              设计：Trae Solo x glm5.1
              <br />
              QA：鼠 & Trae Solo x glm5.1
            </div>
            <button className="btn btn-primary" onClick={() => setShowVersion(false)}>
              关闭
            </button>
          </div>
        </div>
      )}

      <div className="storefront">
        <div className="story-brand">
          <div className="shop-stamp">东北 · 手拌</div>
          <h1>鸡架老板模拟器</h1>
          <div className="shop-sub">第 01 年 / 开店日记</div>
        </div>
        <div className="awning" aria-hidden="true" />
        <div className="opening">
          <p className="opening-line">
            昨晚还在工位点鸡架外卖，今天你接过了店铺钥匙。第一锅冒着热气，街对面的同行已经挂出了特价牌。
          </p>
          <div className="opening-fields">
            <label>
              店铺名字
              <input
                type="text"
                value={shopName}
                onChange={(e) => setShopName(e.target.value.slice(0, 10))}
                maxLength={10}
                placeholder="给鸡架店起个名"
              />
            </label>
            <label>
              通关目标
              <select
                aria-label="通关目标"
                value={goal}
                onChange={(e) => {
                  const next = e.target.value as Goal
                  setGoal(next)
                  if (next === 'local') setLean(true)
                  if (next === 'growth' || next === 'delivery') setLean(false)
                }}
              >
                {Object.entries(goals).map(([id, v]) => (
                  <option value={id} key={id}>
                    {v[0]}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <p className="route">{goals[goal][1]}</p>
          <div className="opening-fields shoptypes" role="group" aria-label="开局店型">
            <button type="button" aria-pressed={lean} onClick={() => setLean(true)}>
              <b>社区小店</b>
              <small>新手推荐</small>
              <span>1 名后厨，老板收银</span>
              <span>基础月租 2,400 元 · 7 体力</span>
            </button>
            <button type="button" aria-pressed={!lean} onClick={() => setLean(false)}>
              <b>标准门店</b>
              <small>多渠道</small>
              <span>4 名员工，适合做外卖</span>
              <span>基础月租 6,000 元 · 10 体力</span>
            </button>
          </div>
          <p className="route">
            {lean
              ? '可从到店生意起步。扩店前要转为标准店并安排收银员。'
              : '人工成本较高，建议开业前先试算两个外卖平台的收支。'}
            前 12 周免基础租金。
          </p>
          <div className="opening-fields">
            <label>
              市场需求
              <select
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value as GameState['difficulty'])}
              >
                <option value="easy">轻松 +12%</option>
                <option value="normal">标准</option>
                <option value="hard">挑战 −10%</option>
              </select>
            </label>
            <label>
              随机种子
              <input
                aria-label="随机种子"
                inputMode="numeric"
                value={seed}
                placeholder="随机"
                onChange={(e) => setSeed(e.target.value.replace(/[^0-9]/g, '').slice(0, 10))}
              />
            </label>
          </div>
          <div className="opening-actions">
            <Button variant="primary" size="lg" onClick={handleStart}>
              开始游戏
            </Button>
            <button
              className="btn btn-secondary"
              onClick={() => {
                setSaves(getSaveSlots())
                setShowSaves(!showSaves)
              }}
            >
              读取存档
            </button>
          </div>
        </div>
      </div>
      {state.notifications.at(-1)?.includes('无法读取') && <p>存档校验未通过，请检查版本。</p>}
      {showSaves && (
        <div style={{ marginTop: '12px', width: '100%', maxWidth: '400px' }}>
          <label>
            导入存档文件{' '}
            <input
              type="file"
              accept=".json"
              onChange={async (e) => {
                const file = e.target.files?.[0]
                if (!file) return
                try {
                  const data = decode(await file.text())
                  dispatch({ type: 'LOAD_STATE', payload: data })
                } catch {
                  setReadError(true)
                }
              }}
            />
          </label>
          {readError && <p role="alert">文件已损坏或版本不兼容，当前进度保持不变。</p>}
          {saves.every((s) => s === null) ? (
            <p className="text-gray text-sm" style={{ textAlign: 'center' }}>
              暂无可读取的存档
            </p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              {saves.map((save, i) => (
                <div
                  key={i}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    color: 'var(--color-brown-dark)',
                    padding: '8px 12px',
                    background: 'var(--color-cream)',
                    borderRadius: '6px',
                    fontFamily: 'var(--pixel-font)',
                    fontSize: '12px',
                  }}
                >
                  <span>
                    存档{i + 1}：
                    {save
                      ? `${shopLabel(save.shopName)} - 第${save.absoluteWeek}周 - 💰${fmtMoney(save.cash)}元`
                      : '空'}
                  </span>
                  {save && (
                    <button
                      className="btn btn-primary btn-sm"
                      onClick={() => dispatch({ type: 'LOAD_SAVE', payload: { slot: i } })}
                    >
                      读取
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
