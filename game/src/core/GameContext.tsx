import { useCallback, useReducer, useState, type ReactNode } from 'react'
import { gameReducer } from './GameReducer'
import type { GameAction } from './GameAction'
import { createInitialState } from './constants'
import { GameContext } from './useGame'
import { loadGame, saveGame } from '../systems/SaveManager'

export function GameProvider({ children }: { children: ReactNode }) {
  const [slot, setSlot] = useState(0)
  const [state, reduce] = useReducer(gameReducer, null, () => createInitialState())
  const dispatch = useCallback(
    (action: GameAction) => {
      if (action.type === 'SAVE_GAME') {
        const ok = saveGame(action.payload.slot, state)
        reduce({
          type: 'MESSAGE',
          payload: ok
            ? '已保存至存档 ' + (action.payload.slot + 1)
            : '保存失败，请检查浏览器存储权限及可用空间',
        })
      } else if (action.type === 'LOAD_SAVE') {
        const saved = loadGame(action.payload.slot)
        if (saved) {
          setSlot(action.payload.slot)
          reduce({ type: 'LOAD_STATE', payload: saved })
        } else reduce({ type: 'MESSAGE', payload: '无法读取存档，请检查存档内容和版本' })
      } else reduce(action)
    },
    [state],
  )
  return <GameContext.Provider value={{ state, dispatch, slot, setSlot }}>{children}</GameContext.Provider>
}
