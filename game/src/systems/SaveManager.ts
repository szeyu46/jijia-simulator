import type { GameState } from '../types'
import { restore, SAVE_VERSION } from './SaveMigration'

const prefix = 'chicken_rack_sim_save_'
const slots = 5
const valid = (slot: number) => Number.isInteger(slot) && slot >= 0 && slot < slots
export function encode(state: GameState) {
  return JSON.stringify({ version: SAVE_VERSION, state })
}
export function decode(json: string) {
  return restore(JSON.parse(json))
}
export function saveGame(slot: number, state: GameState): boolean {
  if (!valid(slot)) return false
  try {
    const payload = encode(state)
    decode(payload)
    localStorage.setItem(prefix + slot, payload)
    return true
  } catch {
    return false
  }
}
export function loadGame(slot: number): GameState | null {
  if (!valid(slot)) return null
  try {
    const data = localStorage.getItem(prefix + slot)
    return data ? decode(data) : null
  } catch {
    return null
  }
}
export const getSaveSlots = () => Array.from({ length: slots }, (_, i) => loadGame(i))
export function deleteSave(slot: number) {
  if (!valid(slot)) return false
  try {
    localStorage.removeItem(prefix + slot)
    return true
  } catch {
    return false
  }
}
