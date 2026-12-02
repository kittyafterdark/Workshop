import type { SpindleFrontendContext, SpindleSettingsTabHandle } from 'lumiverse-spindle-types'
import { UPDATE_NOTICE, type UpdateNoticeResult } from './update-notice.js'

const paths: Record<string, string> = {
  sparkle: '<path d="m12 3 2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5Z"/>',
  compare: '<path d="M8 3v18m8-18v18M3 7h10M11 17h10"/>',
  agent: '<rect x="4" y="7" width="16" height="13" rx="4"/><path d="M12 3v4m-4 6h.01M16 13h.01M9 17h6"/>',
  activity: '<path d="M3 12h4l3-7 4 14 3-7h4"/>',
  layout: '<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M8 4v16m6-16v16"/>',
}
const icon = (name: string) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name]}</svg>`
export const UPDATE_NOTICE_ICON = icon('sparkle')
export const UPDATE_NOTICE_CSS = `
.workshop-update-dialog {box-sizing:border-box;position:fixed;inset:0;margin:auto;width:min(690px,calc(100vw - 32px));max-width:none;max-height:calc(100dvh - 32px);padding:0;border:1px solid var(--lumiverse-border,rgba(255,255,255,.12));border-radius:18px;background:var(--lumiverse-bg,#222127);color:var(--lumiverse-text,#eee);overflow:hidden;font-family:inherit;box-shadow:0 24px 80px rgba(0,0,0,.3)}
.workshop-update-dialog[open] {display:grid;grid-template-rows:auto minmax(0,1fr) auto}
.workshop-update-body {min-height:0;overflow:auto;padding:0 24px;overscroll-behavior:contain}
.workshop-update-dialog::backdrop {background:rgba(0,0,0,.55)}
.workshop-update-header {display:flex;align-items:center;gap:12px;padding:24px 24px 26px}
.workshop-update-icon {flex:0 0 36px;width:36px;height:36px;display:grid;place-items:center;border-radius:10px;background:var(--lumiverse-fill-subtle,rgba(128,128,128,.1));color:var(--lumiverse-text-muted,#bbb)}
.workshop-update-icon svg {width:20px;height:20px}
.workshop-update-brand {flex:1;min-width:0}
.workshop-update-brand>span {font-size:11px;color:var(--lumiverse-text-muted,#bbb);text-transform:uppercase;letter-spacing:.04em}
.workshop-update-dialog h2 {font-size:18px;margin:3px 0 0;line-height:1.3}
.workshop-update-version {font-size:11px;background:var(--lumiverse-fill-subtle,rgba(128,128,128,.15));padding:3px 8px;border-radius:20px;white-space:nowrap}
.workshop-update-dialog button {font:inherit;cursor:pointer}
.workshop-update-close {display:grid;place-items:center;width:28px;height:28px;flex-shrink:0;border:0;border-radius:7px;color:var(--lumiverse-text-muted,#bbb);background:transparent;font-size:22px!important}
.workshop-update-close:hover {background:var(--lumiverse-fill-subtle,rgba(128,128,128,.15))}
.workshop-update-dialog h3 {font-size:16px;line-height:1.4;margin:0 0 12px}
.workshop-update-dialog p {font-size:13px;line-height:1.6;color:var(--lumiverse-text-muted,#bbb);margin:0;overflow-wrap:anywhere}
.workshop-update-sections {display:flex;flex-direction:column;gap:18px;margin:22px 0 24px;padding:0;list-style:none}
.workshop-update-sections li {display:flex;align-items:flex-start;gap:12px}
.workshop-update-sections .workshop-update-icon {flex-basis:32px;width:32px;height:32px}
.workshop-update-sections h4 {font-size:13px;line-height:1.5;margin:0 0 4px}
.workshop-update-footer {border-top:1px solid var(--lumiverse-border,rgba(255,255,255,.1));padding:18px 24px 22px;display:flex;flex-direction:column;gap:12px}
.workshop-update-ack {width:100%;border:0;border-radius:24px;padding:10px 18px;background:var(--lumiverse-text,#eee);color:var(--lumiverse-bg,#222127);font-size:13px!important}
.workshop-update-ack:disabled {opacity:.6;cursor:wait}
.workshop-update-footer .workshop-update-hint {text-align:center;font-size:11px}
.workshop-update-footer .workshop-update-error {color:var(--lumiverse-text);font-size:12px}
.workshop-update-dialog button:focus-visible,.workshop-update-settings button:focus-visible {outline:2px solid var(--lumiverse-primary,#aaa3f3);outline-offset:3px}
.workshop-update-settings {box-sizing:border-box;max-width:680px;padding:24px;color:var(--lumiverse-text);font-family:inherit}
.workshop-update-settings h2 {font-size:20px;margin:0 0 10px}.workshop-update-settings p {font-size:13px;line-height:1.6;color:var(--lumiverse-text-muted)}
.workshop-update-settings button {font:inherit;padding:10px 16px;border:1px solid var(--lumiverse-border);border-radius:10px;color:var(--lumiverse-text);background:var(--lumiverse-bg);cursor:pointer}
@media(max-width:600px){.workshop-update-dialog {border-radius:14px;max-height:calc(100dvh - var(--app-interactive-safe-top,0px) - 24px)}.workshop-update-header {gap:8px;padding:18px 18px 22px}.workshop-update-body {padding:0 18px}.workshop-update-footer {padding:16px 18px 18px}.workshop-update-sections {gap:16px}.workshop-update-dialog h3 {font-size:15px}}
`

export class UpdateNotices {
  private disposed = false
  private shownThisSession = false
  private dialog: HTMLDialogElement | null = null
  private closeDialog: (() => void) | null = null
  private settings: SpindleSettingsTabHandle | undefined
  private pending = new Map<string, { resolve: (result: UpdateNoticeResult) => void; reject: (error: Error) => void; timer: ReturnType<typeof setTimeout> }>()
  private unsubscribe: () => void
  constructor(private readonly ctx: SpindleFrontendContext) {
    this.unsubscribe = ctx.onBackendMessage(payload => {
      if (!payload || typeof payload !== 'object') return
      const result = payload as UpdateNoticeResult
      if (result.type !== 'workshop:update-notice-result') return
      const pending = this.pending.get(result.requestId)
      if (!pending) return
      clearTimeout(pending.timer); this.pending.delete(result.requestId)
      if (result.error) pending.reject(Error(result.error)); else pending.resolve(result)
    })
    try {
      this.settings = ctx.ui.registerSettingsTab?.({ id: 'workshop', title: 'Workshop', shortName: 'Workshop', iconSvg: UPDATE_NOTICE_ICON, description: 'Workshop release notes', keywords: ["What's new", 'release notes', 'updates'] })
    } catch { /* Older hosts can still reopen notes from the Workshop header. */ }
    if (this.settings) {
      const content = document.createElement('section'); content.className = 'workshop-update-settings'
      const title = document.createElement('h2'); title.textContent = "What's new"
      const text = document.createElement('p'); text.textContent = `Workshop ${UPDATE_NOTICE.version} · ${UPDATE_NOTICE.title}`
      const button = document.createElement('button'); button.type = 'button'; button.textContent = "What's new"
      button.addEventListener('click', () => this.show(this.settings!.root))
      content.append(title, text, button); this.settings.root.append(content)
    }
  }
  private request(type: 'status' | 'ack'): Promise<UpdateNoticeResult> {
    // Pinned types predate uuid-v1. Shape verified against the staging frontend UUID contract.
    const ctx = this.ctx as SpindleFrontendContext & { uuid?: { v4(): string } }
    if (!ctx.uuid || (ctx.host?.capabilities['frontend-uuid-v1'] ?? 0) < 1) return Promise.reject(Error('This host lacks frontend-uuid-v1. Update Lumiverse to save announcement acknowledgements.'))
    let requestId: string
    try { requestId = ctx.uuid.v4() } catch { return Promise.reject(Error('The host UUID helper is unavailable. Update Lumiverse to save announcement acknowledgements.')) }
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => { this.pending.delete(requestId); reject(Error('Announcement storage did not respond. Close to continue, or try again.')) }, 10000)
      this.pending.set(requestId, { resolve, reject, timer })
      try { ctx.sendToBackend({ type: `workshop:update-notice-${type}`, requestId, revision: UPDATE_NOTICE.revision }) }
      catch { clearTimeout(timer); this.pending.delete(requestId); reject(Error('Announcement storage is unavailable. Close to continue.')) }
    })
  }
  enter(root: HTMLElement): () => void {
    let active = true
    const button = root.querySelector('[data-action="whats-new"]')!
    const open = () => this.show(root)
    button.addEventListener('click', open)
    if (UPDATE_NOTICE.enabled && !this.shownThisSession) {
      void this.request('status').then(result => {
        if (active && !this.disposed && !this.shownThisSession && result.lastSeenUpdateNotice !== UPDATE_NOTICE.revision) this.show(root)
      }, error => {
        if (active && !this.disposed && !this.shownThisSession) this.show(root, error instanceof Error ? error.message : 'Announcement preferences unavailable.')
      })
    }
    return () => { active = false; button.removeEventListener('click', open); if (this.dialog && root.contains(this.dialog)) this.closeDialog?.() }
  }
  show(parent: HTMLElement, error = ''): void {
    if (this.disposed || !parent.isConnected) return
    if (this.dialog) { this.dialog.focus(); return }
    this.shownThisSession = true
    const previous = document.activeElement as HTMLElement | null
    const dialog = document.createElement('dialog'); this.dialog = dialog
    dialog.className = 'workshop-update-dialog'; dialog.setAttribute('aria-label', "What's new"); dialog.tabIndex = -1
    dialog.innerHTML = `<header class="workshop-update-header"><span class="workshop-update-icon">${UPDATE_NOTICE_ICON}</span><div class="workshop-update-brand"><span>Workshop</span><h2>What's new</h2></div><span class="workshop-update-version"></span><button class="workshop-update-close" type="button" aria-label="Close What's new" title="Close">×</button></header><div class="workshop-update-body" tabindex="0" role="region" aria-label="Release highlights"><h3></h3><p class="workshop-update-intro"></p><ul class="workshop-update-sections"></ul></div><footer class="workshop-update-footer"><p class="workshop-update-error" role="status"></p><button class="workshop-update-ack" type="button" autofocus>Got it!</button><p class="workshop-update-hint"></p></footer>`
    dialog.querySelector('.workshop-update-version')!.textContent = UPDATE_NOTICE.version
    dialog.querySelector('h3')!.textContent = UPDATE_NOTICE.title
    dialog.querySelector('.workshop-update-intro')!.textContent = UPDATE_NOTICE.introduction
    dialog.querySelector('.workshop-update-hint')!.textContent = this.settings ? "Revisit release notes anytime in Settings → Workshop → What's new." : "Revisit release notes anytime using What's new in Workshop's header."
    const status = dialog.querySelector<HTMLElement>('[role="status"]')!; status.textContent = error; status.hidden = !error
    for (const section of UPDATE_NOTICE.sections) {
      const li = document.createElement('li'), badge = document.createElement('span'), body = document.createElement('div'), title = document.createElement('h4'), text = document.createElement('p')
      badge.className = 'workshop-update-icon'; badge.innerHTML = icon(section.icon)
      title.textContent = section.title; text.textContent = section.description; body.append(title, text); li.append(badge, body)
      dialog.querySelector('ul')!.append(li)
    }
    const close = () => {
      if (this.dialog !== dialog) return
      dialog.close(); dialog.remove(); this.dialog = null; this.closeDialog = null
      if (previous?.isConnected) previous.focus({ preventScroll: true })
    }
    this.closeDialog = close
    dialog.querySelector('.workshop-update-close')!.addEventListener('click', close)
    dialog.addEventListener('cancel', event => { event.preventDefault(); close() })
    dialog.querySelector<HTMLButtonElement>('.workshop-update-ack')!.addEventListener('click', async event => {
      const button = event.currentTarget as HTMLButtonElement
      button.disabled = true; button.textContent = 'Saving…'; status.hidden = true
      try { await this.request('ack'); close() }
      catch (error) { if (this.dialog === dialog) { status.hidden = false; status.textContent = error instanceof Error ? error.message : 'Could not save acknowledgement.' } }
      finally { button.disabled = false; button.textContent = 'Got it!' }
    })
    parent.append(dialog); dialog.showModal()
  }
  destroy(): void {
    this.disposed = true; this.closeDialog?.(); this.unsubscribe(); this.settings?.destroy()
    for (const pending of this.pending.values()) { clearTimeout(pending.timer); pending.reject(Error('Workshop was closed.')) }
    this.pending.clear()
  }
}
