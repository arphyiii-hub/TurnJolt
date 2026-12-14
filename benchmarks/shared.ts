import { expect } from 'vitest'
import { normal, type Scenario, type Outcome } from './apps.js'
export type Exercise = (url: string) => Promise<void>
export type Driver = (s: Scenario, run: Exercise) => Promise<void>
export function check(outcome: Outcome, s: Scenario) {
  expect(outcome.observed).toBe(s)
  expect(outcome.commits).toBe(normal(s) ? 1 : 0)
}
