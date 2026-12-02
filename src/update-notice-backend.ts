import type { SpindleAPI } from 'lumiverse-spindle-types'
import { UPDATE_NOTICE, UPDATE_NOTICE_PATH, type UpdateNoticeResult } from './update-notice.js'

/** The authenticated callback supplies account scope; frontend user IDs are never trusted. */
export class UpdateNoticeStore {
  constructor(private readonly storage: Pick<SpindleAPI['userStorage'], 'exists' | 'read' | 'write'>) {}
  async handle(payload: unknown, userId?: string): Promise<UpdateNoticeResult | null> {
    if (!payload || typeof payload !== 'object') return null
    const p = payload as Record<string, unknown>
    if (!['workshop:update-notice-status', 'workshop:update-notice-ack'].includes(String(p.type))
      || typeof p.requestId !== 'string' || !p.requestId || p.requestId.length > 200) return null
    const result: UpdateNoticeResult = { type: 'workshop:update-notice-result', requestId: p.requestId }
    try {
      if (p.type === 'workshop:update-notice-ack') {
        if (p.revision !== UPDATE_NOTICE.revision) throw Error('Outdated announcement.')
        await this.storage.write(UPDATE_NOTICE_PATH, JSON.stringify({ lastSeenUpdateNotice: UPDATE_NOTICE.revision }), userId)
        result.lastSeenUpdateNotice = UPDATE_NOTICE.revision
      } else if (await this.storage.exists(UPDATE_NOTICE_PATH, userId)) {
        const saved: unknown = JSON.parse(await this.storage.read(UPDATE_NOTICE_PATH, userId))
        if (!saved || typeof saved !== 'object' || typeof (saved as Record<string, unknown>).lastSeenUpdateNotice !== 'string') throw Error('Invalid announcement preferences.')
        result.lastSeenUpdateNotice = (saved as { lastSeenUpdateNotice: string }).lastSeenUpdateNotice
      }
    } catch {
      result.error = p.type === 'workshop:update-notice-ack'
        ? 'Could not save your acknowledgement. Try again, or Close to continue; the notice may return next session.'
        : 'Could not check your saved acknowledgement. You can still use Workshop.'
    }
    return result
  }
}
