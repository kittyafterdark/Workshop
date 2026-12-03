import type { AssemblyBreakdownEntryDTO, PromptBlockDTO } from 'lumiverse-spindle-types'
import { computePromptGroups } from './workshop-core.js'

export interface TokenReading { count: number; identity: string; description: string }
/** Support both the published SDK result and the current host transport result. */
export function readTokenCount(value: unknown): TokenReading {
  const result = value as Record<string, unknown> | null
  const count = result?.total_tokens ?? result?.token_count
  if (typeof count !== 'number' || !Number.isSafeInteger(count) || count < 0) throw Error('The host tokenizer returned no usable count. Check the configured model and tokenizer.')
  return { count, identity: JSON.stringify([result?.model, result?.tokenizer_id, result?.tokenizer_name, result?.approximate]),
    description: [result?.model, result?.tokenizer_name, result?.approximate === true ? 'Approximate' : ''].filter(Boolean).join(' · ') || 'Host configured tokenizer (precision metadata unavailable)' }
}
export interface TokenNode { key: string; name: string; tokens: number; blockId?: string; header?: boolean; children?: TokenNode[] }
export function tokenGroups(blocks: readonly PromptBlockDTO[], entries: readonly AssemblyBreakdownEntryDTO[], counts: readonly number[]): TokenNode[] {
  if (entries.length !== counts.length) throw Error('Incomplete token attribution.')
  if (new Set(blocks.map(b => b.id)).size !== blocks.length) throw Error('Duplicate prompt IDs prevent reliable token attribution.')
  const byBlock = new Map<string, number>()
  const runtime: TokenNode[] = []
  const ids = new Set(blocks.map(b => b.id))
  entries.forEach((entry, index) => {
    if (entry.excludeFromTotal) return
    if (entry.blockId && ids.has(entry.blockId)) byBlock.set(entry.blockId, (byBlock.get(entry.blockId) ?? 0) + counts[index])
    else runtime.push({ key: `runtime:${index}`, name: entry.name || entry.type, tokens: counts[index] })
  })
  const node = (b: PromptBlockDTO): TokenNode => ({ key: b.id, blockId: b.id, name: b.name || 'Untitled prompt', tokens: byBlock.get(b.id) ?? 0 })
  const groups = computePromptGroups(blocks).map((group, index): TokenNode => {
    const children = [...(group.categoryBlock ? [{ ...node(group.categoryBlock), header: true, name: 'Header · ' + (group.categoryBlock.name || 'Untitled category') }] : []), ...group.children.map(node)]
    return { key: `group:${group.categoryBlock?.id ?? index}`, name: group.categoryBlock?.name || 'Ungrouped', tokens: children.reduce((sum, n) => sum + n.tokens, 0), children }
  })
  if (runtime.length) groups.push({ key: 'runtime', name: 'Runtime / other sources', tokens: runtime.reduce((sum, n) => sum + n.tokens, 0), children: runtime })
  return groups
}
