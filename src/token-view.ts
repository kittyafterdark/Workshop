import type { AssemblyBreakdownEntryDTO, LlmMessageDTO, PromptBlockDTO, SpindleFrontendContext } from 'lumiverse-spindle-types'
import { readTokenCount, tokenGroups, type TokenNode, type TokenReading } from './token-analysis.js'

export const TOKEN_CSS = `
.workshop-tokens { display:grid; gap:12px; min-width:0; padding:4px; font-size:12px; }
.workshop-token-tools { display:flex; flex-wrap:wrap; align-items:center; gap:8px; }
.workshop-token-tools label { display:flex; flex-wrap:wrap; align-items:center; gap:6px; min-width:0; }
.workshop-token-tools input { min-width:0; width:180px; max-width:100%; padding:7px; color:inherit; background:var(--lumiverse-bg-deep,#101014); border:1px solid var(--lumiverse-border,#444); border-radius:6px; font:inherit; }
.workshop-tokens button { font:inherit; color:inherit; border:1px solid var(--lumiverse-border,#444); border-radius:6px; background:var(--lumiverse-bg-deep,#101014); padding:8px; min-height:36px; cursor:pointer; }
.workshop-tokens button:disabled { opacity:.5; cursor:default; }
.workshop-tokens :focus-visible { outline:2px solid var(--lumiverse-primary,#aa88ef); outline-offset:2px; }
.workshop-token-note { color:var(--lumiverse-text-muted,#aaa); line-height:1.5; margin:0; overflow-wrap:anywhere; }
.workshop-token-chart { display:grid; gap:10px; border-inline-start:2px solid var(--lumiverse-border,#444); padding-inline-start:10px; }
.workshop-token-chart .workshop-token-node { display:grid; gap:6px; text-align:start; min-width:0; width:100%; }
.workshop-token-label { display:flex; flex-wrap:wrap; justify-content:space-between; gap:4px 12px; overflow-wrap:anywhere; }
.workshop-token-label strong { min-width:0; }
.workshop-token-label span { font-variant-numeric:tabular-nums; color:var(--lumiverse-text-muted,#aaa); }
.workshop-token-bar { display:flex; height:12px; background:var(--lumiverse-fill-subtle,rgba(255,255,255,.05)); border-radius:3px; overflow:hidden; }
.workshop-token-bar i { display:block; height:100%; background:var(--lumiverse-primary,#aa88ef); }
.workshop-token-bar i.header { background:var(--lumiverse-text-muted,#aaa); }
.workshop-token-bar i.child { opacity:.8; }
@media(max-width:600px) { .workshop-tokens button { min-height:44px; } .workshop-token-tools label { width:100%; } }
`
interface Snapshot { total: TokenReading; groups: TokenNode[]; model: string }
export class TokenView {
  private generation = 0
  private current: Snapshot | null = null
  private baseline: Snapshot | null = null
  private focus: string | null = null
  private model = ''
  private status = 'Assemble a preview to count tokens.'
  private input: { blocks: PromptBlockDTO[]; messages: LlmMessageDTO[]; breakdown: AssemblyBreakdownEntryDTO[] } | null = null
  private pending = true
  constructor(private ctx: SpindleFrontendContext, private changed: () => void, private select: (id: string) => void) {}
  invalidate(): void { ++this.generation; this.pending = true; this.current = null; this.status = 'Waiting for the latest assembly…' }
  destroy(): void { this.invalidate(); this.input = null; this.baseline = null }
  async update(blocks: PromptBlockDTO[], result: { messages: LlmMessageDTO[]; breakdown: AssemblyBreakdownEntryDTO[] }): Promise<void> {
    this.input = structuredClone({ blocks, ...result })
    const input = this.input, generation = ++this.generation, model = this.model
    const alive = () => generation === this.generation
    this.current = null; this.pending = true; this.status = 'Counting assembled output…'; this.changed()
    try {
      const tokens = this.ctx.tokens
      if (!tokens?.countText || !tokens?.countMessages) throw Error('This Lumiverse host does not provide the tokenizer API required by Workshop.')
      const options = model ? { model } : undefined
      const total = readTokenCount(await tokens.countMessages(input.messages, options))
      const counts = new Array<number>(input.breakdown.length).fill(0)
      let cursor = 0
      // Bound requests and stop scheduling work when a newer assembly arrives.
      await Promise.all(Array.from({ length: Math.min(4, counts.length) }, async () => {
        while (alive() && cursor < counts.length) {
          const index = cursor++, entry = input.breakdown[index]
          if (entry.excludeFromTotal) continue
          if (entry.type === 'chat_history' && (entry.messageCount ?? 0) > 0 && entry.firstMessageIndex !== undefined) {
            const start = entry.firstMessageIndex, length = entry.messageCount!
            if (!Number.isInteger(start) || start < 0 || !Number.isInteger(length) || start + length > input.messages.length) throw Error('The host returned invalid history bounds.')
            const reading = readTokenCount(await tokens.countMessages(input.messages.slice(start, start + length), options))
            if (reading.identity !== total.identity) throw Error('The host tokenizer changed during counting. Refresh the preview.')
            counts[index] = reading.count; continue
          }
          if (entry.preCountedTokens != null && !model) {
            if (!Number.isSafeInteger(entry.preCountedTokens) || entry.preCountedTokens < 0) throw Error('The host returned an invalid pre-counted token value.')
            counts[index] = entry.preCountedTokens; continue
          }
          if (!entry.content && (entry.messageCount ?? 0) > 0) throw Error('The host did not expose message bounds for a source. Source attribution is unavailable; use Resolved to inspect output.')
          if (!entry.content) continue
          const reading = readTokenCount(await tokens.countText(entry.content, options))
          if (reading.identity !== total.identity) throw Error('The host tokenizer changed during counting. Refresh the preview.')
          counts[index] = reading.count
        }
      }))
      if (!alive()) return
      this.current = { total, groups: tokenGroups(input.blocks, input.breakdown, counts), model }
      this.status = total.description
    } catch (error) {
      if (alive()) {
        this.status = error instanceof Error ? error.message : String(error)
        ++this.generation; this.pending = false; this.changed()
      }
      return
    }
    if (alive()) { this.pending = false; this.changed() }
  }
  render(target: HTMLElement, query: string): void {
    const surface = document.createElement('section'); surface.className = 'workshop-tokens'; surface.setAttribute('aria-label', 'Token usage graph')
    const tools = document.createElement('form'); tools.className = 'workshop-token-tools'
    const label = document.createElement('label'); label.textContent = 'Tokenizer model'
    const model = document.createElement('input'); model.value = this.model; model.placeholder = 'Configured main model'; model.disabled = this.pending; label.append(model)
    const action = (text: string, fn: () => void) => { const button = document.createElement('button'); button.type = 'button'; button.textContent = text; button.onclick = fn; return button }
    const recount = document.createElement('button'); recount.type = 'submit'; recount.textContent = 'Count tokens'; recount.disabled = this.pending
    tools.onsubmit = event => { event.preventDefault(); if (this.pending) return; this.model = model.value.trim(); if (this.input) void this.update(this.input.blocks, this.input) }
    const pin = action('Pin configuration', () => { this.baseline = structuredClone(this.current); this.changed() }); pin.disabled = !this.current || this.pending
    tools.append(pin)
    if (this.baseline) tools.append(action('Clear comparison', () => { this.baseline = null; this.changed() }))
    const status = document.createElement('p'); status.className = 'workshop-token-note'; status.setAttribute('role', 'status'); status.textContent = this.status
    surface.append(tools, status)
    const current = this.current
    if (current) {
      const compatible = this.baseline?.model === current.model && this.baseline.total.identity === current.total.identity
      const delta = (value: number, previous: number) => { const d = value - previous; return ` · ${d >= 0 ? '+' : ''}${d.toLocaleString()} vs pinned` }
      const heading = document.createElement('strong'); heading.textContent = `${current.total.count.toLocaleString()} tokens · resolved messages${compatible ? delta(current.total.count, this.baseline!.total.count) : ''}`; surface.append(heading)
      const note = document.createElement('p'); note.className = 'workshop-token-note'
      note.textContent = 'Category bars = header (gray) + children (accent). Select a category to inspect prompts; select a prompt to edit. Counts use the current mock values. Zero means no attributed output. Source counts are independent and can differ from the resolved total at message boundaries; images and provider overhead are not measured.'
      if (current.total.description.includes('metadata unavailable')) note.textContent += ' Keep the configured tokenizer unchanged when comparing, or enter an explicit model below.'
      if (this.baseline && !compatible) note.textContent += ' Comparison unavailable: tokenizer/model changed.'
      const group = current.groups.find(n => n.key === this.focus)
      if (this.focus && !group) this.focus = null
      if (group) surface.append(action('All categories', () => { this.focus = null; this.changed() }))
      const title = document.createElement('strong'); title.textContent = group ? group.name : 'Categories'; surface.append(title)
      const nodes = (group?.children ?? current.groups).filter(n => !query || n.name.toLowerCase().includes(query) || n.children?.some(c => c.name.toLowerCase().includes(query)))
      const chart = document.createElement('div'); chart.className = 'workshop-token-chart'
      const max = Math.max(1, ...nodes.map(n => n.tokens))
      const previousNodes = this.baseline?.groups.flatMap(n => [n, ...(n.children ?? [])]) ?? []
      for (const node of nodes) {
        const row = action('', () => { if (node.children) { this.focus = node.key; this.changed() } else if (node.blockId) this.select(node.blockId) }); row.className = 'workshop-token-node'
        const label = document.createElement('span'); label.className = 'workshop-token-label'
        const name = document.createElement('strong'); name.textContent = node.name
        const amount = document.createElement('span'); amount.textContent = `${node.tokens.toLocaleString()} tokens${compatible ? delta(node.tokens, previousNodes.find(n => n.key === node.key)?.tokens ?? 0) : ''}`
        label.append(name, amount)
        const bar = document.createElement('span'); bar.className = 'workshop-token-bar'; bar.setAttribute('aria-hidden', 'true')
        const segments = node.children ? [node.children.filter(n => n.header).reduce((s,n) => s+n.tokens,0), node.children.filter(n => !n.header).reduce((s,n) => s+n.tokens,0)] : [node.tokens]
        segments.forEach((count,index) => { const segment = document.createElement('i'); segment.className = node.children ? (index ? 'child' : 'header') : 'child'; segment.style.width = `${100 * count / max}%`; bar.append(segment) })
        row.append(label, bar); if (!node.children && !node.blockId) row.disabled = true
        chart.append(row)
      }
      if (!nodes.length) { const empty = document.createElement('p'); empty.textContent = 'No token sources match this view.'; chart.append(empty) }
      surface.append(chart)
      surface.append(note)
    }
    // Keep the graph visible first; model settings follow the visualization.
    const settings = document.createElement('form'); settings.className = 'workshop-token-tools'
    settings.onsubmit = tools.onsubmit
    settings.append(label, recount)
    surface.append(settings)
    target.replaceChildren(surface)
  }
}
