import type { GameState } from '../types'

// Derive streams by purpose. Reopening a panel or buying stock cannot reroll demand.
export function random(seed: number, key: string) {
  let x = seed >>> 0
  for (let i = 0; i < key.length; i++) x = Math.imul(x ^ key.charCodeAt(i), 16777619)
  return () => {
    x = (x + 0x6d2b79f5) | 0
    let t = Math.imul(x ^ (x >>> 15), 1 | x)
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
export type Rng = ReturnType<typeof random>
export const stream = (s: GameState, key: string) => random(s.seed, s.absoluteWeek + '/' + key)
export const clamp = (x: number, min = 0, max = 1) => Math.max(min, Math.min(max, x))
export const money = (x: number) => Math.round(x * 100) / 100
export function shuffle<T>(input: T[], rng: Rng) {
  const arr = input.slice()
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    const tmp = arr[i]
    arr[i] = arr[j]
    arr[j] = tmp
  }
  return arr
}
