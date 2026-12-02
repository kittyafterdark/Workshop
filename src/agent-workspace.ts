import { agentResizer } from './agent-resizer.js'
import { uuid } from './uuid.js'
import { renderAgentMarkdown } from './agent-markdown.js'
import { agentBlockChanges } from './agent-changes.js'
import { renderAgentChanges } from './agent-change-view.js'
import type { PromptBlockDTO, SpindleFrontendContext, SpindlePresetEditorDraft } from 'lumiverse-spindle-types'
import type { AgentContext } from './agent-core.js'
import { loadMacroCatalogue } from './agent-macros.js'
import type { AgentRequest, AgentResponse } from './agent-backend.js'
import { presetFingerprint } from './backup-core.js'

/** Native dialogs avoid consuming Lumi's last extension-modal slot. */
export function confirmAgentApply(parent: HTMLElement): Promise<boolean> {
  if (parent.querySelector('.workshop-agent-apply')) return Promise.resolve(false)
  const dialog = document.createElement('dialog'), titleId = `agent-apply-${uuid()}`
  const previous = document.activeElement as HTMLElement | null
  dialog.className = 'workshop-agent-exit workshop-agent-apply'
  dialog.setAttribute('aria-labelledby', titleId)
  dialog.innerHTML = `<h2 id="${titleId}">Apply local agent drafts?</h2><p>Apply all unsynced Workshop changes to the mounted preset? A backup will be created first.</p><button type="button" class="workshop-text-button" data-confirm>Apply drafts</button><button type="button" class="workshop-text-button" data-cancel autofocus>Keep editing</button>`
  parent.append(dialog)
  return new Promise(resolve => {
    const finish = (confirmed: boolean) => {
      observer.disconnect(); dialog.close(); dialog.remove()
      if (previous?.isConnected) previous.focus({ preventScroll: true })
      resolve(confirmed)
    }
    const observer = new MutationObserver(() => { if (!dialog.isConnected) finish(false) })
    observer.observe(document.body, { childList: true, subtree: true })
    dialog.querySelector('[data-confirm]')!.addEventListener('click', () => finish(true))
    dialog.querySelector('[data-cancel]')!.addEventListener('click', () => finish(false))
    dialog.addEventListener('cancel', e => { e.preventDefault(); finish(false) })
    dialog.showModal()
  })
}

export const AGENT_CSS = `
.workshop-shell .workshop-header {grid-template-columns:auto minmax(0,1fr) auto}
.workshop-shell.agent-mode .workshop-body {display:none!important}
.workshop-shell.agent-mode .workshop-mobile-only,.workshop-shell.agent-mode [data-action="backups"],.workshop-shell.agent-mode [data-action="preview-layout"] {display:none!important}
.workshop-agent {min-height:0;min-width:0;display:grid;grid-template-rows:minmax(0,1fr) 5px minmax(80px,min(60%,var(--wk-preview-height,260px)));overflow:hidden;grid-row:2}
.has-draft-error .workshop-agent {grid-row:3}
.workshop-shell.agent-mode .workshop-preview {grid-column:1;grid-row:3;border-left:0;min-height:0}
.workshop-shell.agent-mode.preview-collapsed .workshop-agent {grid-template-rows:minmax(0,1fr) 0 38px}
.workshop-agent-columns {display:grid;grid-template-columns:minmax(0,1fr) 5px minmax(320px,min(65%,var(--wk-agent-chat,42%)));min-height:0;min-width:0}
.workshop-agent-prompt {position:relative;display:grid;grid-template-columns:minmax(0,1fr);min-width:0;min-height:0;overflow:hidden}
.workshop-agent-prompt.navigation-open {grid-template-columns:minmax(150px,min(50%,var(--wk-agent-nav,240px))) 5px minmax(0,1fr)}
.workshop-shell.agent-mode .workshop-agent .workshop-rail.left {position:static;grid-column:1;grid-row:1;width:auto!important;transform:none;box-shadow:none;visibility:visible!important}
.workshop-shell.agent-mode .workshop-agent .workshop-rail.left[hidden] {display:none!important}
.workshop-shell.agent-mode .workshop-agent .workshop-rail.left .workshop-rail-title,
.workshop-shell.agent-mode .workshop-agent .workshop-rail.left .workshop-count,
.workshop-shell.agent-mode .workshop-agent .workshop-rail.left .workshop-search-wrap,
.workshop-shell.agent-mode .workshop-agent .workshop-rail.left .workshop-scroll,
.workshop-shell.agent-mode .workshop-agent .workshop-rail.left .workshop-rail-note {display:block}
.workshop-shell.agent-mode .workshop-agent .workshop-rail.left .workshop-scroll {flex:1}
.workshop-shell.agent-mode .workshop-agent .workshop-rail-header {justify-content:initial;padding:7px 7px 5px 11px}
.workshop-shell.agent-mode .workshop-agent .workshop-rail-tools {display:inline-flex}
.workshop-shell.agent-mode .workshop-agent .workshop-rail-collapse {display:inline-flex}
.workshop-agent-editor,.workshop-agent-chat {min-width:0;min-height:0;display:flex;flex-direction:column}
.workshop-agent-editor {gap:14px;padding:18px;overflow:auto;grid-column:-2 / -1}
.workshop-agent-chat {border-left:1px solid var(--lumiverse-border);background:var(--lumiverse-fill-subtle,rgba(255,255,255,.025));overflow:hidden}
.workshop-agent-editor-heading {display:flex;gap:10px;align-items:center}
.workshop-agent h2 {font-size:15px;margin:0}.workshop-agent p {font-size:12px;color:var(--lumiverse-text-muted);margin:0;line-height:1.5}
.workshop-agent .workshop-agent-block-name {font-size:14px;font-weight:650;color:var(--lumiverse-text);overflow-wrap:anywhere;padding-bottom:12px;border-bottom:1px solid var(--lumiverse-border)}
.workshop-agent label {display:flex;flex-direction:column;gap:7px;font-size:12px;font-weight:600;min-width:0}
.workshop-agent select,.workshop-agent input,.workshop-agent textarea {box-sizing:border-box;width:100%;border:1px solid var(--lumiverse-border);border-radius:10px;background:var(--lumiverse-bg);color:var(--lumiverse-text);padding:11px;font:inherit}
.workshop-agent textarea {line-height:1.6}.workshop-agent [data-agent="content"] {font-family:var(--lumiverse-font-mono,monospace);font-size:12px;min-height:180px;flex:1;resize:none;padding:16px;border-radius:12px}
.workshop-agent .workshop-agent-content {flex:1;min-height:180px}
.workshop-agent-settings>div {display:flex;flex-direction:column;gap:7px;min-width:0}
.workshop-agent-settings {display:grid;grid-template-columns:1fr 1fr;gap:12px;padding:18px;border-bottom:1px solid var(--lumiverse-border)}
.workshop-agent-model-control {display:flex;gap:7px;min-width:0}
.workshop-agent-model-control input {flex:1;min-width:0}
.workshop-agent-model-control button {flex:0 0 38px;display:grid;place-items:center}
.workshop-agent-model-control svg {width:16px;height:16px}
.workshop-agent-log>* {flex:0 0 auto}
.workshop-agent-model-status {font-size:11px;line-height:1.4;color:var(--lumiverse-text-muted)}
.workshop-agent-settings>p {grid-column:1 / -1;font-size:11px}
.workshop-agent-log {flex:1;min-height:60px;overflow:auto;display:flex;flex-direction:column;gap:14px;padding:18px;scrollbar-gutter:stable}
.workshop-agent-message {white-space:pre-wrap;overflow-wrap:anywhere;font-size:13px;line-height:1.6;padding:14px;border:1px solid var(--lumiverse-border);border-radius:12px;background:var(--lumiverse-bg)}
.workshop-agent-message>strong {display:block;margin-bottom:7px;font-size:11px;color:var(--lumiverse-text-muted)}
.workshop-agent-message-body {white-space:normal}
.workshop-agent-message-body p {font-size:inherit;color:inherit;margin:8px 0;line-height:inherit}
.workshop-agent-message-body h1,.workshop-agent-message-body h2,.workshop-agent-message-body h3 {margin:16px 0 8px;line-height:1.4;font-size:15px}
.workshop-agent-message-body ul,.workshop-agent-message-body ol {padding-left:22px;margin:8px 0}
.workshop-agent-message-body li {margin:5px 0}
.workshop-agent-message-body code {font-family:var(--lumiverse-font-mono,monospace);background:var(--lumiverse-fill-subtle,rgba(128,128,128,.12));border-radius:4px;padding:2px 4px;font-size:.92em}
.workshop-agent-message-body pre {white-space:pre;overflow:auto;overflow-wrap:normal;max-height:350px;padding:12px;border:1px solid var(--lumiverse-border);border-radius:8px;font-size:12px}
.workshop-agent-message-body pre code {padding:0;background:none}
.workshop-agent-message-body blockquote {margin:12px 0;padding-left:12px;border-left:3px solid var(--lumiverse-border)}
.workshop-agent-message-body table {display:block;max-width:100%;overflow:auto;border-collapse:collapse;margin:12px 0}
.workshop-agent-message-body th,.workshop-agent-message-body td {border:1px solid var(--lumiverse-border);padding:7px 10px;text-align:left}
.workshop-agent-message-body a {color:var(--lumiverse-primary,#a3a0e5)}
.workshop-agent-message-body a:focus-visible {outline:2px solid currentColor;outline-offset:2px}
.workshop-agent-changes {padding:14px;border:1px solid var(--lumiverse-primary,#a3a0e5);border-radius:12px;background:var(--lumiverse-bg);font-size:12px}
.workshop-agent-changes h3 {font-size:14px;margin:0 0 7px}
.workshop-agent-changes>details {margin-top:10px;border:1px solid var(--lumiverse-border);border-radius:8px;overflow:hidden}
.workshop-agent-changes summary {cursor:pointer;padding:11px 12px;overflow-wrap:anywhere;font-weight:600}
.workshop-agent-changes details>dl,.workshop-agent-changes details>button,.workshop-agent-changes details>div {margin:10px 12px}
.workshop-agent-change-settings {margin:8px 12px;border:1px solid var(--lumiverse-border);border-radius:6px}
.workshop-agent-changes .workshop-agent-change-settings summary {font-size:11px;font-weight:400;padding:8px 10px}
.workshop-agent-changes .workshop-agent-change-placement {margin:8px 12px;font-size:11px;overflow-wrap:anywhere}
.workshop-agent-changes dl {display:flex;flex-direction:column;gap:6px}
.workshop-agent-changes dl>div {display:grid;grid-template-columns:85px minmax(0,1fr);gap:10px}
.workshop-agent-changes dt {color:var(--lumiverse-text-muted)}.workshop-agent-changes dd {margin:0;overflow-wrap:anywhere}
.workshop-agent-diff-scroll {overflow:auto;max-height:300px;margin-top:10px;overscroll-behavior:contain;border:1px solid var(--lumiverse-border);border-radius:6px}
.workshop-agent-diff {border-collapse:collapse;min-width:100%;font:11px var(--lumiverse-font-mono,monospace);line-height:1.6}
.workshop-agent-diff caption {text-align:left;padding:8px;font:11px sans-serif;color:var(--lumiverse-text-muted)}
.workshop-agent-diff th {text-align:left;padding:5px 7px;border-bottom:1px solid var(--lumiverse-border);font:10px sans-serif}
.workshop-agent-diff td {padding:1px 7px;vertical-align:top;white-space:pre}
.workshop-agent-diff td:not(:last-child) {width:1%;color:var(--lumiverse-text-muted)}
.workshop-agent-diff .diff-add {background:rgba(70,180,120,.13)}
.workshop-agent-diff .diff-remove {background:rgba(220,80,105,.13)}
.workshop-agent-diff .diff-gap {color:var(--lumiverse-text-muted);background:var(--lumiverse-fill-subtle,rgba(128,128,128,.08))}
.workshop-agent-thinking {padding:12px 14px;border:1px solid var(--lumiverse-border);border-radius:10px;color:var(--lumiverse-text-muted)}
.workshop-agent-thinking[hidden] {display:none}
.workshop-agent details {font-size:12px}.workshop-agent pre {white-space:pre-wrap;overflow-wrap:anywhere;max-height:180px;overflow:auto;font-size:11px}
.workshop-agent-chat-footer {flex:0 0 auto;padding:0 18px 18px;display:flex;flex-direction:column;gap:10px}
.workshop-agent-chat-footer details {padding:0 3px}
.workshop-agent-chat-footer .workshop-agent-tools {padding:0;border:1px solid var(--lumiverse-border);border-radius:12px;background:var(--lumiverse-bg);overflow:hidden}
.workshop-agent-tools>summary {padding:12px 14px;cursor:pointer;font-weight:600;line-height:1.5;list-style-position:inside}
.workshop-agent-tools[open]>summary {border-bottom:1px solid var(--lumiverse-border)}
.workshop-agent-tools-body {padding:14px;max-height:140px;overflow:auto;display:flex;flex-direction:column;gap:10px;overscroll-behavior:contain}
.workshop-agent-compatibility {border-top:1px solid var(--lumiverse-border)}
.workshop-agent-compatibility summary {padding:8px 0;cursor:pointer;color:var(--lumiverse-text-muted)}
.workshop-agent-compatibility label {margin:5px 0 7px}
.workshop-agent-tools-body label {font-size:11px;color:var(--lumiverse-text-muted)}
.workshop-agent-tools-body pre {margin:2px 0 0;padding:10px;min-height:38px;max-height:120px;line-height:1.7;border:1px solid var(--lumiverse-border);border-radius:8px;background:var(--lumiverse-fill-subtle,rgba(128,128,128,.07))}
.workshop-agent-tools-body pre:empty:before {content:'No tool calls yet.';color:var(--lumiverse-text-muted)}.workshop-agent-status {font-size:11px;line-height:1.5;color:var(--lumiverse-text-muted);padding:0 3px}
.workshop-agent-composer {display:flex;gap:10px;align-items:flex-end;padding:12px;border:1px solid var(--lumiverse-border);border-radius:18px;background:var(--lumiverse-bg);box-shadow:0 6px 20px rgba(0,0,0,.12)}
.workshop-agent-composer:focus-within {border-color:var(--lumiverse-primary,var(--lumiverse-text-muted))}
.workshop-agent-composer textarea {flex:1;min-width:0;min-height:48px;max-height:180px;resize:none;border:0!important;border-radius:0;background:transparent;padding:4px;outline:none;font-size:13px;box-shadow:none}
.workshop-agent-send {flex:0 0 auto;width:36px;height:36px;display:grid;place-items:center;border:0;border-radius:50%;background:var(--lumiverse-primary,#a3a0e5);color:var(--lumiverse-primary-text,#111);cursor:pointer}
.workshop-agent-send:disabled {opacity:.4;cursor:default}.workshop-agent-send svg,.workshop-agent-nav-toggle svg {width:18px;height:18px;display:block}
.workshop-agent-nav-toggle {flex:0 0 auto;width:32px;height:32px;display:grid;place-items:center}
.workshop-agent button:focus-visible,.workshop-agent summary:focus-visible {outline:2px solid var(--lumiverse-primary,#a3a0e5);outline-offset:3px}
.workshop-agent-sr-only {position:absolute;width:1px;height:1px;padding:0;overflow:hidden;clip-path:inset(50%);white-space:nowrap;border:0}
.workshop-agent-exit {position:fixed;inset:0;margin:auto;max-height:calc(100dvh - 32px);overflow:auto;max-width:min(440px,calc(100vw - 32px));border:1px solid var(--lumiverse-border);border-radius:12px;padding:22px;background:var(--lumiverse-bg,#17171e);color:var(--lumiverse-text,#eee)}
.workshop-agent-exit::backdrop {background:rgba(0,0,0,.65)}.workshop-agent-exit h2 {font-size:17px}.workshop-agent-exit p {font-size:13px;line-height:1.5}.workshop-agent-exit button {margin:6px 5px 0 0}
.workshop-agent-resizer {position:relative;min-width:5px;cursor:col-resize;touch-action:none;z-index:3;background:transparent}
.workshop-agent-resizer:hover,.workshop-agent-resizer.is-dragging,.workshop-agent-resizer:focus-visible {background:var(--lumiverse-primary-025,rgba(255,255,255,.18));outline:0}
.workshop-agent-nav-resizer {display:none;grid-column:2;grid-row:1}
.workshop-agent-prompt.navigation-open .workshop-agent-nav-resizer {display:block}
.workshop-shell.agent-mode:not(.preview-collapsed) .workshop-preview-resizer {grid-column:1;grid-row:2;cursor:row-resize}
.workshop-shell.agent-mode:not(.preview-collapsed) .workshop-preview-resizer::after {inset:2px 0}
.workshop-agent-metrics {font:11px/1.5 var(--lumiverse-font-mono,monospace);color:var(--lumiverse-text-muted);overflow-wrap:anywhere}
@media(max-width:1100px){.workshop-agent-prompt.navigation-open .workshop-agent-nav-resizer {display:none}.workshop-agent-prompt.navigation-open {grid-template-columns:minmax(0,1fr)}.workshop-shell.agent-mode .workshop-agent-prompt.navigation-open .workshop-rail.left {position:absolute;inset:0 auto 0 0;width:min(85%,300px)!important;z-index:2;box-shadow:8px 0 24px rgba(0,0,0,.3)}}
@media(max-width:900px){
 .workshop-agent-chat-resizer {display:none}
 .workshop-agent-columns {grid-template-columns:minmax(0,1fr);grid-auto-rows:max-content;align-content:start;overflow:auto}
 .workshop-agent .workshop-agent-content {flex:none;min-height:0}
 .workshop-agent .workshop-preview-label,.workshop-agent .workshop-preview-status,.workshop-agent [data-action="preview-entries-collapse"] {display:none}
 .workshop-agent-editor {overflow:visible;padding:14px}
 .workshop-agent-chat {border-left:0;border-top:1px solid var(--lumiverse-border);min-height:480px}
 .workshop-agent-log {max-height:300px;min-height:70px}
 .workshop-agent [data-agent="content"] {height:230px;flex:none}
 .workshop-agent-settings {grid-template-columns:1fr;padding:14px}
 .workshop-agent-chat-footer {padding:0 14px 14px}
 .workshop-agent {grid-template-rows:minmax(0,1fr) 5px minmax(80px,min(50%,var(--wk-preview-height,150px)))}
 .workshop-shell.agent-mode .workshop-header-brand {display:none}
}
`

const AGENT_ICONS = {
  refresh: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 7v5h-5 M4 17v-5h5 M6 6a8 8 0 0 1 13 3 M18 18A8 8 0 0 1 5 15"/></svg>',
  send: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 19V5m-6 6 6-6 6 6"/></svg>',
  stop: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="2"/></svg>',
  sidebar: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16"/></svg>',
}

export class AgentWorkspace {
  readonly element = document.createElement('section')
  busy = false
  private failedInstruction: string | null = null
  private thinking: HTMLPreElement | null = null
  private request: { id: string; fingerprint: string; instruction: string; before: PromptBlockDTO[]; history: Array<{ role: 'user' | 'assistant'; content: string }> } | null = null
  private history: Array<{ role: 'user' | 'assistant'; content: string }> = []
  private unsubscribe: () => void
  private timer: ReturnType<typeof setInterval> | null = null
  private startedAt = 0
  private usage: AgentResponse['usage']
  private resizeCleanups: Array<() => void> = []
  private configId = uuid()
  private disposed = false
  private modelFetch: AbortController | null = null
  private connections: NonNullable<AgentResponse['connections']> = []
  private selectedId: string | null = null
  private navigationOpen = false
  private navigationHome: { parent: Node; next: ChildNode | null; id: string; label: string | null; hidden: boolean; buttonLabel: string | null }
  private exitDialog: HTMLDialogElement | null = null
  private finishExit: ((choice: 'keep' | 'discard' | null) => void) | null = null
  constructor(private readonly ctx: SpindleFrontendContext, private readonly options: {
    snapshot: () => SpindlePresetEditorDraft
    blocks: () => PromptBlockDTO[]
    editContent: (id: string, content: string) => void
    context: () => AgentContext
    stage: (preset: SpindlePresetEditorDraft, baseline: string) => void
    navigation: HTMLElement
    initialBlockId: string | null
    onSelection: (id: string | null, reveal?: boolean) => void
  }) {
    this.element.className = 'workshop-agent'
    this.element.setAttribute('aria-label', 'Agent workspace')
    const fieldId = uuid()
    this.element.innerHTML = `<div class="workshop-agent-columns"><div class="workshop-agent-prompt"><section class="workshop-agent-editor" aria-label="Draft prompt editor"><div class="workshop-agent-editor-heading"><button class="workshop-text-button workshop-agent-nav-toggle" type="button" data-agent="prompts" aria-controls="${fieldId}-prompts" aria-expanded="false" aria-label="Open agent prompts">${AGENT_ICONS.sidebar}</button><h2>Prompt draft</h2></div><p>All edits stay local until Apply.</p><p class="workshop-agent-block-name" data-agent="block-name"></p><label class="workshop-agent-content">Draft content<textarea data-agent="content" spellcheck="false"></textarea></label><details><summary>Inspect mounted context</summary><p>Includes current values, preview mocks, diagnostics, settings and regex metadata. Only this mounted preset is available to the agent.</p><pre data-agent="context"></pre></details></section><div class="workshop-agent-resizer workshop-agent-nav-resizer" role="separator" aria-label="Resize agent prompt navigation" aria-orientation="vertical" tabindex="0"></div></div><div class="workshop-agent-resizer workshop-agent-chat-resizer" role="separator" aria-label="Resize agent editor and assistant" aria-orientation="vertical" tabindex="0"></div><section class="workshop-agent-chat" aria-label="Preset assistant"><div class="workshop-agent-settings"><div><label for="${fieldId}-connection">Lumi connection</label><select id="${fieldId}-connection" data-agent="connection"><option value="">Loading connections…</option></select></div><div><label for="${fieldId}-model">Model</label><div class="workshop-agent-model-control"><input id="${fieldId}-model" data-agent="model" list="${fieldId}-models" placeholder="Connection default" maxlength="500" autocomplete="off"><datalist id="${fieldId}-models" data-agent="models"></datalist><button type="button" class="workshop-text-button" data-agent="refresh-models" aria-label="Refresh models" title="Refresh models">${AGENT_ICONS.refresh}</button></div><span class="workshop-agent-model-status" data-agent="model-status" role="status"></span></div><p>Use the connection default, or enter a model ID. Edits stay local until Apply.</p></div><div class="workshop-agent-log" data-agent="log" aria-label="Conversation"></div><div class="workshop-agent-chat-footer"><details class="workshop-agent-tools"><summary>Tool activity</summary><div class="workshop-agent-tools-body"><pre data-agent="activity"></pre><details class="workshop-agent-compatibility"><summary>PresetTools compatibility</summary><label for="${fieldId}-server">PresetTools compatibility</label><select id="${fieldId}-server" data-agent="server"><option value="">Built-in tools</option></select></details></div></details><div class="workshop-agent-metrics" data-agent="metrics" aria-label="Agent run elapsed time and token usage">No run yet</div><div class="workshop-agent-status" data-agent="status" role="status"></div><button type="button" class="workshop-text-button" data-agent="retry" hidden>Retry last request</button><form class="workshop-agent-composer"><label class="workshop-agent-sr-only" for="${fieldId}-instruction">Ask the preset assistant</label><textarea id="${fieldId}-instruction" data-agent="instruction" rows="2" placeholder="Review diagnostics, or describe an edit…" required maxlength="30000"></textarea><button class="workshop-agent-send" type="submit" data-agent="send" aria-label="Send" title="Send" disabled>${AGENT_ICONS.send}</button></form></div></section></div>`
    const columns = this.element.querySelector<HTMLElement>('.workshop-agent-columns')!
    const prompt = this.element.querySelector<HTMLElement>('.workshop-agent-prompt')!
    const chatHandle = this.element.querySelector<HTMLElement>('.workshop-agent-chat-resizer')!
    const navHandle = this.element.querySelector<HTMLElement>('.workshop-agent-nav-resizer')!
    const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value))
    this.resizeCleanups.push(agentResizer(chatHandle, {
      read: () => prompt.getBoundingClientRect().width,
      write: value => {
        const width = columns.clientWidth, editor = clamp(value, 260, width - 325)
        this.element.style.setProperty('--wk-agent-chat', `${width - editor - 5}px`)
        chatHandle.setAttribute('aria-valuenow', String(Math.round(editor)))
      }, enabled: () => window.innerWidth > 900,
    }), agentResizer(navHandle, {
      read: () => options.navigation.getBoundingClientRect().width,
      write: value => {
        const size = clamp(value, 150, prompt.clientWidth / 2)
        this.element.style.setProperty('--wk-agent-nav', `${size}px`)
        navHandle.setAttribute('aria-valuenow', String(Math.round(size)))
      }, enabled: () => this.navigationOpen && window.innerWidth > 1100,
    }))
    const navigation = options.navigation
    this.navigationHome = { parent: navigation.parentNode!, next: navigation.nextSibling, id: navigation.id, label: navigation.getAttribute('aria-label'), hidden: navigation.hidden, buttonLabel: navigation.querySelector('[data-action="left"]')!.getAttribute('aria-label') }
    navigation.id = `${fieldId}-prompts`
    navigation.setAttribute('aria-label', 'Agent prompts')
    navigation.querySelector('[data-action="left"]')!.setAttribute('aria-label', 'Collapse agent prompt sidebar')
    const initiallyCollapsed = !!navigation.closest('.left-collapsed')
    this.element.querySelector('.workshop-agent-prompt')!.prepend(navigation)
    this.selectedId = options.initialBlockId
    this.setNavigation(window.innerWidth > 1100 && !initiallyCollapsed)
    this.button('prompts').addEventListener('click', () => this.toggleNavigation())
    this.button('send').addEventListener('click', e => { if (this.busy) { e.preventDefault(); this.cancel() } })
    this.unsubscribe = ctx.onBackendMessage(payload => this.receive(payload))
    this.select('connection').addEventListener('change', () => { this.resetModel(); void this.loadModels(); this.updateControls() })
    this.button('refresh-models').addEventListener('click', () => { void this.loadModels() })
    this.button('retry').addEventListener('click', () => { if (this.failedInstruction) this.run(this.failedInstruction) })
    this.area('content').addEventListener('input', () => {
      try {
        if (!this.selectedId) throw Error('Choose a prompt first.')
        options.editContent(this.selectedId, this.area('content').value)
      } catch (error) { this.status(error instanceof Error ? error.message : 'Could not stage this edit.') }
    })
    this.element.querySelector('form')!.addEventListener('submit', e => { e.preventDefault(); if (this.busy) this.cancel(); else this.run() })
    this.area('instruction').addEventListener('input', () => { this.resizeComposer(); this.updateControls() })
    this.area('instruction').addEventListener('keydown', e => {
      if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && !this.busy) { e.preventDefault(); this.run() }
    })
    this.element.querySelector('[data-agent="context"]')!.closest('details')!.addEventListener('toggle', () => this.refreshContext())
    this.refresh()
    ctx.sendToBackend({ type: 'workshop:agent-config', requestId: this.configId })
  }
  private select(name: string): HTMLSelectElement { return this.element.querySelector(`[data-agent="${name}"]`)! }
  private modelInput(): HTMLInputElement { return this.element.querySelector('[data-agent="model"]')! }
  private resetModel(): void {
    const model = this.connections.find(c => c.id === this.select('connection').value)?.model ?? ''
    this.modelInput().value = ''
    this.modelInput().placeholder = model ? `Connection default · ${model}` : 'Enter a model ID'
    this.element.querySelector('[data-agent="models"]')!.replaceChildren(...(model ? [new Option(model, model)] : []))
  }
  private async loadModels(): Promise<void> {
    this.modelFetch?.abort()
    const connectionId = this.select('connection').value
    this.modelFetch = null
    const status = this.element.querySelector<HTMLElement>('[data-agent="model-status"]')!
    if (!connectionId) { status.textContent = ''; return }
    const controller = new AbortController()
    this.modelFetch = controller
    const timeout = setTimeout(() => controller.abort(), 30000)
    status.textContent = 'Loading models…'; this.updateControls()
    try {
      // Public authenticated Lumi endpoint. Provider credentials stay on the host.
      const response = await fetch(`/api/v1/connections/${encodeURIComponent(connectionId)}/models`, { credentials: 'same-origin', headers: { Accept: 'application/json' }, signal: controller.signal })
      if (!response.ok) throw Error('Model catalogue unavailable.')
      const result: unknown = await response.json()
      if (!result || typeof result !== 'object') throw Error('Invalid model catalogue.')
      const data = result as { models?: unknown; error?: unknown; model_labels?: Record<string, unknown> }
      if (data.error || !Array.isArray(data.models) || !data.models.every(model => typeof model === 'string')) throw Error('Model catalogue unavailable.')
      if (this.disposed || this.modelFetch !== controller || this.select('connection').value !== connectionId) return
      const configured = this.connections.find(c => c.id === connectionId)?.model ?? ''
      const models = [...new Set([configured, ...data.models].filter(Boolean))]
      this.element.querySelector('[data-agent="models"]')!.replaceChildren(...models.map(id => { const option = new Option(typeof data.model_labels?.[id] === 'string' ? data.model_labels[id] as string : id, id); return option }))
      status.textContent = `${data.models.length} models loaded. You can also enter a model ID.`
    } catch {
      if (!this.disposed && this.modelFetch === controller) status.textContent = 'Could not load models. Use the connection default or enter a model ID; Refresh models retries.'
    } finally {
      clearTimeout(timeout)
      if (this.modelFetch === controller) { this.modelFetch = null; if (!this.disposed) this.updateControls() }
    }
  }
  private area(name: string): HTMLTextAreaElement { return this.element.querySelector(`[data-agent="${name}"]`)! }
  private button(name: string): HTMLButtonElement { return this.element.querySelector(`[data-agent="${name}"]`)! }
  private status(text: string): void { this.element.querySelector('[data-agent="status"]')!.textContent = text }
  private updateControls(): void {
    const send = this.button('send')
    send.disabled = !this.busy && (!this.select('connection').value || !this.area('instruction').value.trim())
    send.type = this.busy ? 'button' : 'submit'
    send.setAttribute('aria-label', this.busy ? 'Stop' : 'Send')
    send.title = this.busy ? 'Stop' : 'Send'
    send.innerHTML = this.busy ? AGENT_ICONS.stop : AGENT_ICONS.send
    this.area('content').readOnly = this.busy || !!this.options.blocks().find(b => b.id === this.selectedId)?.isLocked
    this.button('refresh-models').disabled = this.busy || !!this.modelFetch || !this.select('connection').value
    this.modelInput().disabled = this.busy || !this.select('connection').value
    this.select('connection').disabled = this.busy
    this.select('server').disabled = this.busy
    this.button('retry').hidden = !this.failedInstruction
    this.button('retry').disabled = this.busy || !this.select('connection').value
  }
  private message(role: 'user' | 'assistant', text: string): void {
    const node = document.createElement('div'), label = document.createElement('strong')
    node.className = 'workshop-agent-message'; label.textContent = role === 'user' ? 'You' : 'Assistant'
    node.append(label, ...(role === 'assistant' ? [renderAgentMarkdown(text)] : [document.createTextNode(text)]))
    const log = this.element.querySelector('[data-agent="log"]')!
    log.append(node); log.scrollTop = log.scrollHeight
  }
  refresh(): void {
    if (this.disposed) return
    const blocks = this.options.blocks()
    if (!blocks.some(b => b.id === this.selectedId)) {
      this.selectedId = (blocks.find(b => b.marker !== 'category') ?? blocks[0])?.id ?? null
      if (this.element.isConnected) this.options.onSelection(this.selectedId)
    }
    this.renderContent()
    this.refreshContext()
  }
  private refreshContext(): void {
    const context = this.element.querySelector<HTMLElement>('[data-agent="context"]')!
    if (!(context.closest('details') as HTMLDetailsElement).open) {
      if (context.textContent) context.textContent = ''
      return
    }
    context.textContent = JSON.stringify({ preset: this.options.snapshot(), ...this.options.context() }, null, 2)
  }

  private renderContent(): void {
    const block = this.options.blocks().find(b => b.id === this.selectedId)
    if (this.area('content').value !== (block?.content ?? '')) this.area('content').value = block?.content ?? ''
    this.area('content').disabled = !block
    this.element.querySelector('[data-agent="block-name"]')!.textContent = block ? `${block.name}${block.isLocked ? ' · Locked' : ''}` : 'Choose a prompt from the sidebar'
    this.updateControls()
  }
  get selectedBlockId(): string | null { return this.selectedId }
  selectBlock(id: string | null, reveal = false, focus = true): void {
    if (id && !this.options.blocks().some(b => b.id === id)) return
    this.selectedId = id
    this.renderContent()
    this.options.onSelection(id, reveal)
    if (window.innerWidth <= 1100) this.setNavigation(false)
    if (focus) this.area('content').focus({ preventScroll: true })
  }
  toggleNavigation(): void { this.setNavigation(!this.navigationOpen); if (!this.navigationOpen) this.button('prompts').focus({ preventScroll: true }) }
  closeNavigation(): boolean {
    if (!this.navigationOpen || window.innerWidth > 1100) return false
    this.setNavigation(false); this.button('prompts').focus({ preventScroll: true }); return true
  }
  private setNavigation(open: boolean): void {
    this.navigationOpen = open
    this.options.navigation.hidden = !open
    this.element.querySelector('.workshop-agent-prompt')!.classList.toggle('navigation-open', open)
    this.button('prompts').setAttribute('aria-expanded', String(open))
    this.button('prompts').setAttribute('aria-label', open ? 'Close agent prompts' : 'Open agent prompts')
    this.button('prompts').title = open ? 'Close prompts' : 'Open prompts'
    if (open && this.element.isConnected) this.options.onSelection(this.selectedId)
  }
  private resizeComposer(): void {
    const input = this.area('instruction')
    input.style.height = 'auto'
    input.style.height = `${Math.min(180, Math.max(48, input.scrollHeight))}px`
  }
  private run(retryInstruction?: string): void {
    if (this.busy || !this.select('connection').value || !(retryInstruction ?? this.area('instruction').value).trim()) return
    try {
      const preset = this.options.snapshot(), instruction = (retryInstruction ?? this.area('instruction').value).trim()
      this.request = { id: uuid(), fingerprint: presetFingerprint(preset), instruction, before: structuredClone(preset.blocks), history: [...this.history, { role: 'user', content: instruction }] }
      this.failedInstruction = null
      this.busy = true; this.startedAt = Date.now(); this.usage = undefined
      this.renderMetrics(); this.timer = setInterval(() => this.renderMetrics(), 1000)
      this.updateControls(); this.status('Working in a detached draft…')
      if (!retryInstruction) this.message('user', instruction)
      // A retry replaces only this failed attempt's reasoning; earlier requests remain visible.
      if (retryInstruction) this.thinking?.parentElement?.remove()
      const thinking = document.createElement('details'), summary = document.createElement('summary')
      thinking.className = 'workshop-agent-thinking'; thinking.open = true; summary.textContent = 'Thinking'
      this.thinking = document.createElement('pre'); this.thinking.textContent = 'Waiting for thinking text from the connection…'; thinking.append(summary, this.thinking)
      const log = this.element.querySelector('[data-agent="log"]')!
      log.append(thinking); log.scrollTop = log.scrollHeight
      this.element.querySelector('[data-agent="activity"]')!.textContent = ''
      void this.dispatch({ type: 'workshop:agent-run', requestId: this.request.id, connectionId: this.select('connection').value, model: this.modelInput().value.trim(), serverId: this.select('server').value, instruction, history: this.history, preset, context: this.options.context() })
      if (!retryInstruction) this.area('instruction').value = ''
      this.resizeComposer()
    } catch (error) { this.cancel(error instanceof Error ? error.message : 'Could not start agent.') }
  }
  private async dispatch(payload: AgentRequest): Promise<void> {
    const macroCatalogue = await loadMacroCatalogue()
    // Closing/stopping or starting a newer run while documentation loads must not dispatch it.
    if (this.disposed || this.request?.id !== payload.requestId) return
    try { this.ctx.sendToBackend({ ...payload, macroCatalogue }) }
    catch (error) { this.cancel(error instanceof Error ? error.message : 'Could not start agent.') }
  }
  private receive(payload: unknown): void {
    if (this.disposed || !payload || typeof payload !== 'object') return
    const p = payload as AgentResponse
    if (p.type === 'workshop:agent-config' && p.requestId === this.configId) {
      this.connections = p.connections ?? []
      this.select('connection').replaceChildren(new Option('Choose a connection', ''), ...this.connections.map(c => new Option(`${c.name}${c.model ? ` · ${c.model}` : ''}`, c.id)))
      if (p.connections?.length === 1) this.select('connection').value = p.connections[0].id
      this.resetModel(); void this.loadModels()
      this.select('server').replaceChildren(new Option('Built-in tools', ''), ...(p.servers ?? []).map(s => new Option(s.name, s.id)))
      this.status(p.error ?? 'Ready. Sending shares this preset context with the selected connection.'); this.updateControls(); return
    }
    if (!this.request || p.requestId !== this.request.id) return
    if (p.type === 'workshop:agent-thinking') {
      if (this.thinking && p.content) {
        if (this.thinking.dataset.received !== 'true') { this.thinking.textContent = ''; this.thinking.dataset.received = 'true' }
        const follow = this.thinking.scrollTop + this.thinking.clientHeight >= this.thinking.scrollHeight - 24
        this.thinking.textContent += p.content
        if (follow) this.thinking.scrollTop = this.thinking.scrollHeight
      }
      return
    }
    if (p.type === 'workshop:agent-usage') { this.usage = p.usage; this.renderMetrics(); return }
    if (p.type === 'workshop:agent-progress') {
      this.element.querySelector('[data-agent="activity"]')!.textContent += `${p.content ?? ''}\n`; return
    }
    if (p.type !== 'workshop:agent-result') return
    const request = this.request
    this.request = null; this.busy = false
    this.finishMetrics()
    try {
      if (p.error) throw Error(p.error)
      const changes = p.preset ? agentBlockChanges(request.before, p.preset.blocks) : []
      if (p.preset && presetFingerprint(p.preset) !== request.fingerprint) this.options.stage(p.preset, request.fingerprint)
      this.history = [...request.history, { role: 'assistant', content: p.content ?? '' }]
      this.message('assistant', p.content ?? 'Finished.'); this.status(changes.length ? `Finished. ${changes.length} prompt${changes.length === 1 ? '' : 's'} changed locally. Review changes and preview before Apply.` : 'Finished. No prompt changes in this run.')
      if (changes.length) {
        const primary = changes.find(change => change.kind === 'added') ?? changes.find(change => change.after) ?? changes[0]
        if (primary.after) this.selectBlock(primary.id, true, false)
        const card = renderAgentChanges(changes, primary.id, id => {
          if (!this.options.blocks().some(block => block.id === id)) { this.status('This prompt is no longer in the current draft.'); return }
          this.selectBlock(id, true)
          this.area('content').scrollIntoView({ block: 'nearest' })
        })
        const log = this.element.querySelector('[data-agent="log"]')!
        log.append(card)
        log.scrollTop += card.getBoundingClientRect().top - log.getBoundingClientRect().top - 12
      }
    } catch (error) {
      if (p.error) this.failedInstruction = request.instruction
      if (p.content) this.message('assistant', p.content)
      this.status(error instanceof Error ? error.message : 'Could not stage agent result.')
    }
    this.refresh(); this.area('instruction').focus({ preventScroll: true })
  }
  private renderMetrics(): void {
    const elapsed = Math.max(0, Math.floor((Date.now() - this.startedAt) / 1000))
    const u = this.usage
    this.element.querySelector('[data-agent="metrics"]')!.textContent = `${Math.floor(elapsed / 60)}:${String(elapsed % 60).padStart(2, '0')} elapsed · ${u ? `${u.total.toLocaleString()} tokens${u.incomplete ? ' reported (partial; some usage unavailable)' : ''} · ${u.rounds} rounds · ${u.calls} tool calls` : 'Tokens unavailable until reported by connection'}`
  }
  private finishMetrics(): void {
    if (this.timer) { clearInterval(this.timer); this.timer = null; this.renderMetrics() }
    if (this.thinking && this.thinking.dataset.received !== 'true') this.thinking.textContent = 'No thinking text was returned by the connection.'
  }
  cancel(message = 'Stopped. No generated changes were staged.', retry = false): void {
    this.failedInstruction = retry ? this.request?.instruction ?? null : null
    if (this.request) {
      try { this.ctx.sendToBackend({ type: 'workshop:agent-cancel', requestId: this.request.id }) } catch { /* Still release local timers and controls if the host disconnects. */ }
    }
    this.request = null; this.busy = false
    this.finishMetrics()
    this.status(message); this.updateControls()
  }
  confirmLeave(): Promise<'keep' | 'discard' | null> {
    if (this.exitDialog) return Promise.resolve(null)
    const dialog = document.createElement('dialog'), titleId = `agent-exit-${uuid()}`
    dialog.className = 'workshop-agent-exit'; dialog.setAttribute('aria-labelledby', titleId)
    dialog.innerHTML = `<h2 id="${titleId}">Leave agent mode?</h2><p>Keep drafts returns to Workshop with all local edits intact. Discard removes all unsynced Workshop edits. A running agent will be stopped. Neither option applies changes.</p><button class="workshop-text-button" data-choice="keep">Keep drafts and leave</button><button class="workshop-text-button" data-choice="discard">Discard drafts and leave</button><button class="workshop-text-button" data-choice="stay" autofocus>Stay</button>`
    const previous = document.activeElement as HTMLElement | null
    this.element.append(dialog); this.exitDialog = dialog
    return new Promise(resolve => {
      this.finishExit = choice => { dialog.close(); dialog.remove(); this.exitDialog = null; this.finishExit = null; if (previous?.isConnected) previous.focus({ preventScroll: true }); resolve(choice) }
      dialog.addEventListener('cancel', e => { e.preventDefault(); this.finishExit?.(null) })
      dialog.addEventListener('click', e => {
        const choice = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-choice]')?.dataset.choice
        if (choice) this.finishExit?.(choice === 'stay' ? null : choice as 'keep' | 'discard')
      })
      dialog.showModal()
    })
  }
  destroy(): void {
    for (const cleanup of this.resizeCleanups) cleanup()
    this.resizeCleanups = []
    this.modelFetch?.abort(); this.modelFetch = null
    this.cancel(); this.disposed = true; this.finishExit?.(null); this.unsubscribe()
    const nav = this.options.navigation, home = this.navigationHome
    home.parent.insertBefore(nav, home.next)
    nav.id = home.id; nav.hidden = home.hidden
    if (home.label === null) nav.removeAttribute('aria-label'); else nav.setAttribute('aria-label', home.label)
    const close = nav.querySelector('[data-action="left"]')!
    if (home.buttonLabel === null) close.removeAttribute('aria-label'); else close.setAttribute('aria-label', home.buttonLabel)
    this.element.remove()
  }
}
