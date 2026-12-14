import { createContext, useContext, type Dispatch } from 'react'
import type { GameState } from '../types'
import type { GameAction } from './GameAction'

export const GameContext = createContext<{
  state: GameState
  dispatch: Dispatch<GameAction>
  slot: number
  setSlot: Dispatch<number>
} | null>(null)
export function useGame() {
  const value = useContext(GameContext)
  if (!value) throw new Error('useGame must be inside GameProvider')
  return value
}
