import type { Change } from './commands'
import { replay } from './commands'
import type { Project } from './types'

export type Step = Change & { label: string; key?: string; at: number }
export type History = { past: Step[]; future: Step[] }

export const emptyHistory = (): History => ({ past: [], future: [] })
const LIMIT = 300

/**
 * Adds a step. Steps with the same key that follow each other quickly become one,
 * so a slider or a run of arrow keys is undone in one go.
 */
export function record(h: History, step: Step): History {
  if (!step.patches.length) return h
  const last = h.past[h.past.length - 1]
  if (last && step.key && last.key === step.key && step.at - last.at < 1200) {
    const joined: Step = { ...step, patches: [...last.patches, ...step.patches], inverse: [...step.inverse, ...last.inverse] }
    return { past: [...h.past.slice(0, -1), joined], future: [] }
  }
  return { past: [...h.past, step].slice(-LIMIT), future: [] }
}

export function undo(project: Project, h: History): { project: Project; history: History; step: Step } | null {
  const step = h.past[h.past.length - 1]
  if (!step) return null
  return { project: replay(project, step.inverse), history: { past: h.past.slice(0, -1), future: [step, ...h.future] }, step }
}

export function redo(project: Project, h: History): { project: Project; history: History; step: Step } | null {
  const [step, ...rest] = h.future
  if (!step) return null
  return { project: replay(project, step.patches), history: { past: [...h.past, { ...step, key: undefined }], future: rest }, step }
}
