import { expect, test } from 'bun:test'
import type { PromptBlockDTO } from 'lumiverse-spindle-types'
import { referenceChanges } from '../src/reference-diff.js'
const block = (id: string, name: string, content = 'same', extra = {}) => ({ id, name, content, role: 'system', enabled: true, ...extra } as PromptBlockDTO)

test('different IDs match unique names and remap category membership without false edits', () => {
  const a = [block('cat-a', 'Category', '', { marker: 'category' }), block('a', 'Prompt', 'same', { group: 'cat-a' })]
  const b = [block('cat-b', 'Category', '', { marker: 'category' }), block('b', 'Prompt', 'same', { group: 'cat-b', variables: [{ name: 'ignored' }] })]
  expect(referenceChanges(a, b)).toEqual([])
})
test('exact IDs win over name collisions and preserve rename/content edits', () => {
  const changes = referenceChanges([block('a', 'First'), block('b', 'Second')], [block('b', 'First', 'edited')])
  expect(changes.map(c => c.kind).sort()).toEqual(['edited', 'removed'])
  expect(changes.find(c => c.kind === 'edited')?.before?.name).toBe('Second')
})
test('ambiguous duplicate names remain separate additions/removals, and inputs stay untouched', () => {
  const a = [block('a', 'Duplicate'), block('b', 'Duplicate')], b = [block('c', 'Duplicate')]
  const snapshot = JSON.stringify([a, b])
  expect(referenceChanges(a, b).map(c => c.kind).sort()).toEqual(['added', 'removed', 'removed'])
  expect(JSON.stringify([a, b])).toBe(snapshot)
})
test('additions, removals, reorders and empty presets are visible', () => {
  expect(referenceChanges([], [block('a', 'New')])[0].kind).toBe('added')
  expect(referenceChanges([block('a', 'Old')], [])[0].kind).toBe('removed')
  expect(referenceChanges([block('a', 'A'), block('b', 'B')], [block('b', 'B'), block('a', 'A')])[0].kind).toBe('reordered')
  expect(referenceChanges([], [])).toEqual([])
})
