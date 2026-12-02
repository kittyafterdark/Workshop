import { expect, test } from 'bun:test'
import { UpdateNoticeStore } from '../src/update-notice-backend.js'
import { UPDATE_NOTICE, UPDATE_NOTICE_PATH } from '../src/update-notice.js'

function fixture() {
  const saved = new Map<string, string>(), reads: unknown[] = [], writes: unknown[] = []
  let failure = false
  const disk = {
    async exists(path: string, userId?: string) { if (failure) throw Error('Offline'); reads.push([path, userId]); return saved.has(`${userId}:${path}`) },
    async read(path: string, userId?: string) { return saved.get(`${userId}:${path}`)! },
    async write(path: string, data: string, userId?: string) { if (failure) throw Error('Offline'); writes.push([path, userId]); saved.set(`${userId}:${path}`, data) },
  }
  const store = new UpdateNoticeStore(disk)
  const status = (userId = 'alice') => store.handle({ type: 'workshop:update-notice-status', requestId: 'status', userId: 'forged-account' }, userId)
  const ack = (revision: string = UPDATE_NOTICE.revision, userId = 'alice') => store.handle({ type: 'workshop:update-notice-ack', revision, requestId: 'ack', userId: 'forged-account' }, userId)
  return { saved, reads, writes, disk, store, status, ack, fail: (value: boolean) => { failure = value } }
}
test('acknowledgement survives store restart and is scoped to the authenticated account', async () => {
  const f = fixture()
  expect((await f.status())?.lastSeenUpdateNotice).toBeUndefined()
  expect((await f.ack())?.lastSeenUpdateNotice).toBe(UPDATE_NOTICE.revision)
  const restarted = new UpdateNoticeStore(f.disk)
  expect((await restarted.handle({ type: 'workshop:update-notice-status', requestId: 'reopened' }, 'alice'))?.lastSeenUpdateNotice).toBe(UPDATE_NOTICE.revision)
  expect((await f.status('bob'))?.lastSeenUpdateNotice).toBeUndefined()
  expect(f.writes).toEqual([[UPDATE_NOTICE_PATH, 'alice']])
  expect(f.saved.get(`alice:${UPDATE_NOTICE_PATH}`)).toBe(JSON.stringify({ lastSeenUpdateNotice: UPDATE_NOTICE.revision }))
})
test('a previous revision is returned as unread for the current curated announcement', async () => {
  const f = fixture(); f.saved.set(`alice:${UPDATE_NOTICE_PATH}`, JSON.stringify({ lastSeenUpdateNotice: 'previous-release' }))
  expect((await f.status())?.lastSeenUpdateNotice).toBe('previous-release')
  expect((await f.ack('stale-or-invented-revision'))?.error).toBeTruthy()
  expect(f.writes).toEqual([])
})
test('read/write failure and corrupt preferences are recoverable without false acknowledgement', async () => {
  const f = fixture(); f.fail(true)
  expect((await f.status())?.error).toContain('Could not check')
  expect((await f.ack())?.error).toContain('Could not save')
  expect(f.saved.size).toBe(0)
  f.fail(false); f.saved.set(`alice:${UPDATE_NOTICE_PATH}`, 'invalid json')
  expect((await f.status())?.error).toBeTruthy()
  expect((await f.ack())?.error).toBeUndefined()
  expect((await f.status())?.lastSeenUpdateNotice).toBe(UPDATE_NOTICE.revision)
})
test('invalid messages never read or write preferences', async () => {
  const f = fixture()
  for (const p of [null, {}, { type: 'workshop:update-notice-status', requestId: '' }, { type: 'workshop:update-notice-delete', requestId: 'r' }, { type: 'workshop:update-notice-ack', requestId: 4 }]) expect(await f.store.handle(p, 'alice')).toBeNull()
  expect(f.reads).toEqual([]); expect(f.writes).toEqual([])
})
