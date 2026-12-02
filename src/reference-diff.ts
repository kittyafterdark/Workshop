import type { PromptBlockDTO } from 'lumiverse-spindle-types'
import { agentBlockChanges, type AgentBlockChange } from './agent-changes.js'

// Compare only fields exposed by the read-only reference boundary.
export function referenceChanges(reference: PromptBlockDTO[], current: PromptBlockDTO[]): AgentBlockChange[] {
  reference = structuredClone(reference); current = structuredClone(current)
  const keys = ['name', 'content', 'role', 'enabled', 'position', 'depth', 'marker', 'group', 'isLocked', 'color', 'injectionTrigger'] as const
  const pairs = new Map<PromptBlockDTO, string>()
  const remaining = new Set(current)
  reference.forEach((block, index) => pairs.set(block, `reference:${index}`))
  // Reserve all exact identities before considering names, so renamed blocks cannot steal a match.
  for (const byId of [true, false]) for (const block of reference) {
    const key = pairs.get(block)!
    if (current.some(b => pairs.get(b) === key)) continue
    const matches = current.filter(b => byId ? b.id === block.id : b.name === block.name)
    const unique = reference.filter(b => byId ? b.id === block.id : b.name === block.name).length === 1
    if (unique && matches.length === 1 && remaining.has(matches[0])) {
      pairs.set(matches[0], key); remaining.delete(matches[0])
    }
  }
  const project = (blocks: PromptBlockDTO[], side: string) => {
    const ids = new Map(blocks.map((block, index) => [block.id, pairs.get(block) ?? `${side}:${index}`]))
    return blocks.map((block, index) => ({
      ...Object.fromEntries(keys.map(key => [key, block[key]])),
      id: pairs.get(block) ?? `${side}:${index}`,
      group: block.group == null ? block.group : ids.get(block.group) ?? block.group,
    } as unknown as PromptBlockDTO))
  }
  return agentBlockChanges(project(reference, 'reference'), project(current, 'current'))
}
