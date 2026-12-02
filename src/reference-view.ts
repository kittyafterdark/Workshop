import { referenceChanges } from './reference-diff.js'
import { diffPromptLines, type AgentBlockChange, type PromptDiffLine } from './agent-changes.js'
import type { PromptBlockDTO, SpindleFrontendContext } from 'lumiverse-spindle-types'
import { uuid } from './uuid.js'
import type { ReferencePreset, ReferenceResult } from './reference-backend.js'
import { computePromptGroups } from './workshop-core.js'

const svg = (path: string) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${path}</svg>`
const PREVIOUS = svg('<path d="m14 6-6 6 6 6"/>')
const NEXT = svg('<path d="m10 6 6 6-6 6"/>')
const COPY = svg('<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V4H4v12h4"/>')

export const REFERENCE_CSS = `
.workshop-reference,.workshop-reference * {box-sizing:border-box}
.workshop-reference[hidden],.workshop-reference [hidden] {display:none}
.workshop-reference {min-height:0;min-width:0;display:flex;flex-direction:column;overflow:hidden;padding:12px;gap:10px}
.workshop-reference-toolbar {flex:none;display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:10px}
.workshop-reference-field {min-width:0;display:block}
.workshop-reference-sr-only {position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap;border:0}
.workshop-reference select,.workshop-reference input {display:block;box-sizing:border-box;width:100%;min-width:0;max-width:100%;height:36px;padding:7px 10px;border:1px solid var(--lumiverse-border);border-radius:8px;background:var(--lumiverse-input-bg,var(--lumiverse-bg));color:var(--lumiverse-text);font:inherit;text-overflow:ellipsis}
.workshop-reference select {font-size:12px}
.workshop-reference input {font-size:12px;flex:none}
.workshop-reference-modes {display:flex;align-items:center;gap:2px;padding:3px;border:1px solid var(--lumiverse-border);border-radius:9px;background:var(--lumiverse-fill-subtle,rgba(128,128,128,.06))}
.workshop-reference-modes button {border:0;border-radius:6px;padding:6px 11px;min-height:28px;background:transparent;color:var(--lumiverse-text-muted);font:inherit;font-size:12px;cursor:pointer}
.workshop-reference-modes button[aria-pressed=true] {background:var(--lumiverse-primary-015,rgba(150,140,220,.18));color:var(--lumiverse-text)}
.workshop-reference-status {flex:none;font-size:11px;line-height:1.5;color:var(--lumiverse-text-muted);margin:0;overflow-wrap:anywhere}
.workshop-reference-body {display:grid;grid-template-columns:minmax(135px,27%) minmax(0,1fr);gap:12px;min-height:0;min-width:0;flex:1}
.workshop-reference-nav {overflow:auto;min-height:0;min-width:0;border-inline-end:1px solid var(--lumiverse-border);padding-inline-end:10px;overscroll-behavior:contain}
.workshop-reference-nav summary {cursor:pointer;padding:9px 6px;font-size:11px;font-weight:600;color:var(--lumiverse-text-muted);overflow-wrap:anywhere}
.workshop-reference-prompt {display:block;width:100%;text-align:left;border:0;border-radius:6px;background:transparent;color:var(--lumiverse-text);font:inherit;font-size:12px;line-height:1.5;padding:9px 8px;margin:2px 0;white-space:normal;overflow-wrap:anywhere;cursor:pointer}
.workshop-reference-prompt:hover {background:var(--lumiverse-fill-subtle,rgba(128,128,128,.08))}
.workshop-reference-prompt[aria-current=true] {background:var(--lumiverse-primary-015,rgba(150,140,220,.18));color:var(--lumiverse-text)}
.workshop-reference-document {display:flex;flex-direction:column;min-width:0;min-height:0;gap:8px}
.workshop-reference-document-header {display:flex;align-items:flex-start;gap:8px;flex:none}
.workshop-reference-document-heading {flex:1;min-width:0}
.workshop-reference-document h3 {font-size:13px;line-height:1.5;margin:0;overflow-wrap:anywhere}
.workshop-reference-document-heading p {font-size:11px;color:var(--lumiverse-text-muted);margin:4px 0 0}
.workshop-reference-text {flex:1;display:flex;min-height:0}
.workshop-reference-document textarea {flex:1;min-height:80px;min-width:0;width:100%;resize:none;border:1px solid var(--lumiverse-border);border-radius:8px;padding:12px;background:var(--lumiverse-input-bg,var(--lumiverse-bg));color:var(--lumiverse-text);font:12px/1.7 var(--lumiverse-font-mono,monospace);white-space:pre-wrap;overflow-wrap:anywhere}
.workshop-reference-icon-button {display:grid;place-items:center;flex:none;width:34px;height:34px;padding:6px;border:1px solid var(--lumiverse-border);border-radius:7px;background:transparent;color:var(--lumiverse-text-muted);cursor:pointer}
.workshop-reference-icon-button svg {width:16px;height:16px}
.workshop-reference-icon-button:hover:not(:disabled) {color:var(--lumiverse-text);background:var(--lumiverse-fill-subtle,rgba(128,128,128,.1))}
.workshop-reference-icon-button:disabled {opacity:.35;cursor:default}
.workshop-reference-diff {display:flex;flex-direction:column;min-width:0;min-height:0;gap:8px;flex:1}
.workshop-reference-diff-toolbar {display:grid;grid-template-columns:34px minmax(0,1fr) 34px auto;align-items:center;gap:6px;flex:none}
.workshop-reference-count {padding-inline-start:4px;white-space:nowrap;font-size:11px;font-variant-numeric:tabular-nums;color:var(--lumiverse-text-muted)}
.workshop-reference-diff-summary {display:flex;align-items:center;flex-wrap:wrap;gap:10px;flex:none;font-size:11px;line-height:1.5;color:var(--lumiverse-text-muted)}
.workshop-reference-kind {font-weight:600;color:var(--lumiverse-text);text-transform:capitalize}
.workshop-reference-diff-content {min-height:0;min-width:0;overflow:auto;overscroll-behavior:contain;flex:1;border:1px solid var(--lumiverse-border);border-radius:8px}
.workshop-reference-diff-table {table-layout:fixed;border-collapse:collapse;width:100%;font:12px/1.7 var(--lumiverse-font-mono,monospace)}
.workshop-reference-diff-table .line-number {width:3.5em}.workshop-reference-diff-table .line-sign {width:1.8em}
.workshop-reference-diff-table th {position:sticky;top:0;z-index:1;text-align:left;padding:7px 5px;background:var(--lumiverse-bg);border-bottom:1px solid var(--lumiverse-border);font:10px/1.5 var(--lumiverse-font-mono,monospace);color:var(--lumiverse-text-muted)}
.workshop-reference-diff-table td {padding:2px 5px;vertical-align:top}
.workshop-reference-diff-table td:not(:last-child) {color:var(--lumiverse-text-muted);text-align:right;font-size:10px;user-select:none}
.workshop-reference-diff-table td:last-child {white-space:pre-wrap;overflow-wrap:anywhere;word-break:normal;padding-inline-end:12px}
.workshop-reference-diff-table .diff-add {background:rgba(70,180,120,.13)}
.workshop-reference-diff-table .diff-remove {background:rgba(220,80,105,.13)}
.workshop-reference-diff-table .diff-gap {color:var(--lumiverse-text-muted);background:var(--lumiverse-fill-subtle,rgba(128,128,128,.05));font-size:11px}
.workshop-reference-metadata-toggle,.workshop-reference-more {background:transparent;border:0;color:var(--lumiverse-text-muted);font:inherit;font-size:11px;padding:3px 0;cursor:pointer;text-align:left}
.workshop-reference-metadata {flex:none;margin:0;padding:8px 10px;max-height:140px;overflow:auto;border-inline-start:2px solid var(--lumiverse-border);font-size:11px;line-height:1.6}
.workshop-reference-metadata>div {display:grid;grid-template-columns:90px minmax(0,1fr);gap:8px}
.workshop-reference-metadata dt {color:var(--lumiverse-text-muted)}.workshop-reference-metadata dd {margin:0;white-space:pre-wrap;overflow-wrap:anywhere}
.workshop-reference-empty {margin:0;padding:20px 12px;color:var(--lumiverse-text-muted);font-size:12px;line-height:1.6}
.workshop-reference button:focus-visible,.workshop-reference select:focus-visible,.workshop-reference input:focus-visible,.workshop-reference textarea:focus-visible,.workshop-reference summary:focus-visible,.workshop-reference table:focus-visible {outline:2px solid var(--lumiverse-primary,#aaa3f3);outline-offset:2px}
@media(max-width:900px){.workshop-shell.reference-mode:not(.preview-collapsed) .workshop-center,.workshop-shell.reference-mode.preview-split:not(.preview-collapsed) .workshop-center {grid-template-rows:minmax(0,1fr) 5px min(60vh,max(360px,var(--wk-preview-height)))}.workshop-preview-label {display:none}}
@media(max-width:600px){.workshop-reference {padding:8px;gap:8px}.workshop-reference-toolbar {gap:6px}.workshop-reference-modes button {padding-inline:9px}.workshop-reference-body {grid-template-columns:minmax(0,1fr);grid-template-rows:minmax(60px,30%) minmax(0,1fr);gap:8px}.workshop-reference-nav {border-inline-end:0;border-bottom:1px solid var(--lumiverse-border);padding:0 0 6px}.workshop-reference-diff-table {font-size:11px}.workshop-reference-diff-table .line-number {width:3em}.workshop-reference-count {font-size:10px}}
@media(pointer:coarse){.workshop-reference-icon-button {height:40px;min-width:40px}.workshop-reference-diff-toolbar {grid-template-columns:40px minmax(0,1fr) 40px auto}.workshop-reference-modes button {min-height:34px}.workshop-reference-prompt {min-height:40px}}
`

export class ReferenceView {
  readonly element = document.createElement('div')
  private comparing = false
  private changeIndex = 0
  private diff: HTMLElement
  private disposed = false
  private started = false
  private sequence = 0
  private preset: ReferencePreset | null = null
  private selected: string | null = null
  private collapsed = new Set<string>()
  private pending = new Map<string, { resolve: (result: ReferenceResult) => void; reject: (error: Error) => void; timer: ReturnType<typeof setTimeout> }>()
  private unsubscribe: () => void
  private picker: HTMLSelectElement
  private search: HTMLInputElement
  private nav: HTMLElement
  private text: HTMLTextAreaElement
  private title: HTMLElement
  private status: HTMLElement
  private copy: HTMLButtonElement
  private changes: AgentBlockChange[] = []
  private comparedCurrent: PromptBlockDTO[] | null = null
  private comparedReference: PromptBlockDTO[] | null = null
  constructor(private readonly ctx: SpindleFrontendContext, private readonly mountedId: string, private readonly currentBlocks: () => PromptBlockDTO[]) {
    this.element.className = 'workshop-reference'; this.element.hidden = true
    this.element.setAttribute('role', 'region'); this.element.setAttribute('aria-label', 'Reference preset')
    this.element.innerHTML = `<div class="workshop-reference-toolbar"><label class="workshop-reference-field"><span class="workshop-reference-sr-only">Reference preset</span><select aria-label="Reference preset"><option value="">Choose a second preset</option></select></label><div class="workshop-reference-modes" role="group" aria-label="Reference mode"><button type="button" data-reference-mode="read" aria-label="Read reference" aria-pressed="true">Read</button><button type="button" data-reference-mode="compare" aria-label="Compare with current draft" aria-pressed="false" title="Compare prompt content, order and exposed metadata. Matched by ID, then unique exact name; preset settings and variable definitions are excluded.">Compare</button></div></div><p class="workshop-reference-status" role="status"></p><input type="search" placeholder="Find a reference prompt…" aria-label="Search reference prompts"><div class="workshop-reference-body"><nav class="workshop-reference-nav" aria-label="Reference prompts"></nav><section class="workshop-reference-document" aria-label="Reference prompt"><div class="workshop-reference-document-header"><div class="workshop-reference-document-heading"><h3>Select a reference prompt</h3><p data-reference-meta>Saved reference · read only</p></div><button class="workshop-reference-icon-button" type="button" aria-label="Copy reference prompt" title="Copy reference prompt" data-reference-copy disabled>${COPY}</button></div><label class="workshop-reference-text"><span class="workshop-reference-sr-only">Read-only prompt content</span><textarea aria-label="Read-only prompt content" wrap="soft" readonly spellcheck="false"></textarea></label></section></div><section class="workshop-reference-diff" aria-label="Preset differences" hidden></section>`
    this.picker = this.element.querySelector('select')!; this.search = this.element.querySelector('input')!
    this.nav = this.element.querySelector('nav')!; this.text = this.element.querySelector('textarea')!
    this.title = this.element.querySelector('h3')!; this.status = this.element.querySelector('[role=status]')!
    this.copy = this.element.querySelector('[data-reference-copy]')!; this.diff = this.element.querySelector('.workshop-reference-diff')!
    this.unsubscribe = ctx.onBackendMessage(payload => {
      if (!payload || typeof payload !== 'object') return
      const p = payload as ReferenceResult
      if (p.type !== 'workshop:reference-result') return
      const pending = this.pending.get(p.requestId)
      if (!pending) return
      clearTimeout(pending.timer); this.pending.delete(p.requestId)
      if (p.error) pending.reject(Error(p.error)); else pending.resolve(p)
    })
    this.picker.addEventListener('change', () => { this.search.value = ''; this.selected = null; this.changeIndex = 0; this.collapsed.clear(); void this.loadSelected() })
    this.search.addEventListener('input', () => this.renderNav())
    for (const button of this.element.querySelectorAll<HTMLButtonElement>('[data-reference-mode]')) button.addEventListener('click', () => {
      this.comparing = button.dataset.referenceMode === 'compare'
      for (const mode of this.element.querySelectorAll('[data-reference-mode]')) mode.setAttribute('aria-pressed', String(mode === button))
      this.search.hidden = this.comparing
      ;(this.element.querySelector('.workshop-reference-body') as HTMLElement).hidden = this.comparing
      this.diff.hidden = !this.comparing
      if (this.comparing) this.refreshComparison(true)
      else if (this.preset) this.status.textContent = 'Saved snapshot · unsynced reference edits are excluded.'
    })
    this.copy.addEventListener('click', () => {
      const content = this.text.value
      void Promise.resolve().then(() => navigator.clipboard.writeText(content)).then(() => { if (!this.disposed) this.status.textContent = 'Reference prompt copied.' }, () => {
        if (this.disposed) return
        this.text.focus(); this.text.select(); this.status.textContent = 'Clipboard unavailable. Copy the selected text with your keyboard or selection menu.'
      })
    })
  }
  activate(): void { if (!this.started) { this.started = true; void this.refresh() } else this.refreshComparison() }
  private request(type: 'list' | 'get', presetId?: string): Promise<ReferenceResult> {
    const requestId = uuid()
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => { this.pending.delete(requestId); reject(Error('Reference read timed out. Refresh to retry.')) }, 10000)
      this.pending.set(requestId, { resolve, reject, timer })
      try { this.ctx.sendToBackend({ type: `workshop:reference-${type}`, requestId, presetId }) }
      catch { clearTimeout(timer); this.pending.delete(requestId); reject(Error('Could not request reference presets.')) }
    })
  }
  async refresh(): Promise<void> {
    const sequence = ++this.sequence
    const selected = this.picker.value
    this.status.textContent = 'Loading reference presets…'
    try {
      const result = await this.request('list')
      if (this.disposed || sequence !== this.sequence) return
      const entries = (result.presets ?? []).filter(p => p.id !== this.mountedId)
      this.picker.replaceChildren(new Option(entries.length ? 'Choose a second preset' : 'No other presets available', ''), ...entries.map(p => new Option(p.name, p.id)))
      this.picker.value = entries.some(p => p.id === selected) ? selected : ''
      await this.loadSelected()
    } catch (error) { if (!this.disposed && sequence === this.sequence) this.status.textContent = error instanceof Error ? error.message : 'Could not load presets.' }
  }
  private async loadSelected(): Promise<void> {
    const sequence = ++this.sequence, presetId = this.picker.value
    this.picker.title = this.picker.selectedOptions[0]?.text ?? ''
    const previous = this.selected
    this.preset = null; this.selected = null; this.renderNav(); this.renderDocument()
    if (!presetId) { this.status.textContent = 'Choose a second preset. Saved reference snapshots are read-only.'; return }
    this.status.textContent = 'Loading reference preset…'
    try {
      const result = await this.request('get', presetId)
      if (this.disposed || sequence !== this.sequence) return
      if (!result.preset || result.preset.id !== presetId) throw Error('Reference preset unavailable.')
      this.preset = result.preset
      this.selected = this.preset.blocks.some(b => b.id === previous) ? previous : null
      this.status.textContent = 'Saved snapshot · unsynced reference edits are excluded.'
      this.renderNav(); this.renderDocument()
    } catch (error) { if (!this.disposed && sequence === this.sequence) this.status.textContent = error instanceof Error ? error.message : 'Could not read preset.' }
  }
  private renderNav(): void {
    const scroll = this.nav.scrollTop
    this.nav.replaceChildren()
    const query = this.search.value.trim().toLowerCase()
    for (const [index, group] of computePromptGroups(this.preset?.blocks ?? []).entries()) {
      const category = group.categoryBlock?.name ?? 'Ungrouped'
      const blocks = [group.categoryBlock, ...group.children].filter(b => b && (!query || `${category}\n${b.name}\n${b.content}`.toLowerCase().includes(query)))
      if (!blocks.length) continue
      const details = document.createElement('details'), summary = document.createElement('summary')
      const key = `${group.categoryBlock?.id ?? 'ungrouped'}-${index}`
      details.open = !!query || !this.collapsed.has(key)
      summary.textContent = category; details.append(summary)
      details.addEventListener('toggle', () => { if (details.open) this.collapsed.delete(key); else this.collapsed.add(key) })
      for (const block of blocks) {
        if (!block) continue
        const button = document.createElement('button')
        button.type = 'button'; button.className = 'workshop-reference-prompt'
        button.textContent = block.name || 'Untitled prompt'
        if (block.id === this.selected) button.setAttribute('aria-current', 'true')
        button.addEventListener('click', () => {
          this.selected = block.id
          for (const other of this.nav.querySelectorAll('[aria-current]')) other.removeAttribute('aria-current')
          button.setAttribute('aria-current', 'true'); this.renderDocument()
        })
        details.append(button)
      }
      this.nav.append(details)
    }
    if (this.preset && !this.nav.children.length) this.nav.textContent = query ? 'No matching reference prompts.' : 'This preset has no prompt blocks.'
    this.nav.scrollTop = scroll
  }
  private renderDocument(): void {
    const block = this.preset?.blocks.find(b => b.id === this.selected)
    this.title.textContent = block ? block.name || 'Untitled prompt' : 'Select a reference prompt'
    this.element.querySelector('[data-reference-meta]')!.textContent = block ? `${block.role} · ${block.enabled ? 'Enabled' : 'Disabled'}` : 'Saved reference · read only'
    this.refreshComparison()
    this.text.value = block?.content ?? ''; this.copy.disabled = !block
  }
  refreshComparison(force = false): void {
    if (!this.comparing || this.disposed) return
    const current = this.currentBlocks(), reference = this.preset?.blocks ?? null
    if (!force && current === this.comparedCurrent && reference === this.comparedReference) return
    const previous = this.changes[this.changeIndex]?.id
    this.comparedCurrent = current; this.comparedReference = reference
    this.changes = reference ? referenceChanges(reference, current) : []
    const retained = this.changes.findIndex(change => change.id === previous)
    if (this.changes.length) this.changeIndex = retained >= 0 ? retained : Math.min(this.changeIndex, this.changes.length - 1)
    this.renderComparison()
  }
  private renderComparison(): void {
    this.diff.replaceChildren()
    this.status.textContent = !this.preset ? 'Choose a reference preset to compare.' : `${this.changes.length} changed prompts · − Reference / + Draft`
    this.status.title = 'Reference is the saved snapshot; draft includes unsynced Workshop edits. Preset settings and variable definitions are excluded.'
    if (!this.changes.length) {
      const empty = document.createElement('p'); empty.className = 'workshop-reference-empty'
      empty.textContent = this.preset ? 'No prompt differences. Preset settings and variable definitions are excluded.' : 'Choose a saved preset above. Comparison is read-only.'
      this.diff.append(empty); return
    }
    const change = this.changes[this.changeIndex], controls = document.createElement('div')
    controls.className = 'workshop-reference-diff-toolbar'
    const picker = document.createElement('select'); picker.setAttribute('aria-label', 'Changed prompt')
    this.changes.forEach((change, index) => picker.add(new Option(`${change.name || 'Untitled prompt'}`, String(index))))
    picker.value = String(this.changeIndex); picker.title = change.name
    picker.addEventListener('change', () => { this.changeIndex = Number(picker.value); this.renderComparison(); this.diff.querySelector('select')?.focus() })
    const navigate = (step: number, label: string, markup: string) => {
      const button = document.createElement('button'); button.type = 'button'; button.className = 'workshop-reference-icon-button'
      button.setAttribute('aria-label', label); button.title = label; button.innerHTML = markup
      button.disabled = this.changeIndex + step < 0 || this.changeIndex + step >= this.changes.length
      button.addEventListener('click', () => { this.changeIndex += step; this.renderComparison(); this.diff.querySelector('select')?.focus() })
      return button
    }
    const count = document.createElement('span'); count.className = 'workshop-reference-count'; count.textContent = `${this.changeIndex + 1} / ${this.changes.length}`
    controls.append(navigate(-1, 'Previous change', PREVIOUS), picker, navigate(1, 'Next change', NEXT), count)
    const before = change.before?.content ?? '', after = change.after?.content ?? ''
    const lines = diffPromptLines(before, after), added = lines.filter(line => line.kind === 'add').length, removed = lines.filter(line => line.kind === 'remove').length
    const summary = document.createElement('div'); summary.className = 'workshop-reference-diff-summary'
    const kind = document.createElement('span'); kind.className = 'workshop-reference-kind'; kind.textContent = change.kind
    const totals = document.createElement('span'); totals.textContent = `−${removed} removed · +${added} added`
    summary.append(kind, totals)
    this.diff.append(controls, summary)
    if (change.fields.length) {
      const button = document.createElement('button'), fields = document.createElement('dl')
      button.type = 'button'; button.className = 'workshop-reference-metadata-toggle'; button.textContent = `Metadata (${change.fields.length})`
      fields.className = 'workshop-reference-metadata'; fields.hidden = before !== after
      button.setAttribute('aria-expanded', String(!fields.hidden))
      for (const field of change.fields) {
        const row = document.createElement('div'), name = document.createElement('dt'), value = document.createElement('dd')
        name.textContent = field.name; value.textContent = `${field.before} → ${field.after}`; row.append(name, value); fields.append(row)
      }
      button.addEventListener('click', () => { fields.hidden = !fields.hidden; button.setAttribute('aria-expanded', String(!fields.hidden)) })
      this.diff.append(button, fields)
    }
    const content = document.createElement('div'); content.className = 'workshop-reference-diff-content'; this.diff.append(content)
    if (before === after) {
      const empty = document.createElement('p'); empty.className = 'workshop-reference-empty'; empty.textContent = before ? 'Content unchanged. Review the metadata above.' : 'This prompt has no content.'
      content.append(empty); return
    }
    const table = document.createElement('table'), caption = document.createElement('caption'), cols = document.createElement('colgroup'), head = document.createElement('thead'), body = document.createElement('tbody'), header = document.createElement('tr')
    table.className = 'workshop-reference-diff-table'; table.tabIndex = 0
    caption.textContent = `Content changes for ${change.name}`; caption.className = 'workshop-reference-sr-only'
    for (const className of ['line-number', 'line-number', 'line-sign', 'line-content']) { const col = document.createElement('col'); col.className = className; cols.append(col) }
    for (const label of ['Ref', 'Draft', '±', 'Content']) { const th = document.createElement('th'); th.scope = 'col'; th.textContent = label; header.append(th) }
    head.append(header); table.append(caption, cols, head, body); content.append(table)
    const visible: Array<PromptDiffLine | number> = []
    for (let i = 0; i < lines.length;) {
      if (lines[i].kind !== 'equal') { visible.push(lines[i++]); continue }
      let end = i; while (end < lines.length && lines[end].kind === 'equal') end++
      if (end - i > 8) {
        const left = i === 0 ? 0 : 3, right = end === lines.length ? 0 : 3
        visible.push(...lines.slice(i, i + left), end - i - left - right, ...lines.slice(end - right, end))
      } else visible.push(...lines.slice(i, end))
      i = end
    }
    let shown = 0
    const more = document.createElement('button'); more.type = 'button'; more.className = 'workshop-reference-more'
    const append = (all = false) => {
      const end = all ? visible.length : Math.min(500, visible.length)
      for (; shown < end; shown++) {
        const line = visible[shown], row = document.createElement('tr')
        if (typeof line === 'number') { const cell = document.createElement('td'); cell.colSpan = 4; cell.textContent = `${line} unchanged lines`; row.className = 'diff-gap'; row.append(cell) }
        else {
          row.className = `diff-${line.kind}`
          for (const value of [line.before ?? '', line.after ?? '', line.kind === 'add' ? '+' : line.kind === 'remove' ? '−' : ' ', line.text]) { const cell = document.createElement('td'); cell.textContent = String(value); row.append(cell) }
        }
        body.append(row)
      }
      more.hidden = shown === visible.length; more.textContent = `Show remaining ${visible.length - shown} lines`
    }
    append(); more.addEventListener('click', () => { append(true); table.focus() }); this.diff.append(more)
  }
  destroy(): void {
    this.disposed = true; this.unsubscribe()
    for (const pending of this.pending.values()) { clearTimeout(pending.timer); pending.reject(Error('Reference view closed.')) }
    this.pending.clear(); this.element.remove()
  }
}
