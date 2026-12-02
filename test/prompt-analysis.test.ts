import { expect, test } from 'bun:test'
import type { PromptBlockDTO } from 'lumiverse-spindle-types'
import { WorkshopPromptAnalysis, buildVariableIndex } from '../src/workshop-core.js'
const block = (id: string, content: string, name = id) => ({ id, content, name, variables: [] } as unknown as PromptBlockDTO)
test('analysis reuses unchanged content while names and diagnostic ownership stay current', () => {
  const cache = new WorkshopPromptAnalysis(), a = block('a', '{{var::old}}'), b = block('b', '{{var::other}}')
  const first = cache.references(a), unchanged = cache.references(b)
  expect(cache.references({ ...a, name: 'Renamed' })).toBe(first)
  a.content = '{{var::new}}'
  expect(cache.references(a)).not.toBe(first)
  expect(cache.references(b)).toBe(unchanged)
  const index = buildVariableIndex([{ ...a, name: 'Renamed' }, b], {}, cache)
  expect(index.missing.map(entry => entry.name)).toEqual(['new', 'other'])
  expect(index.missing[0].references[0].blockName).toBe('Renamed')
})
test('analysis handles reused IDs, duplicates with different content, and removal/reinsertion', () => {
  const cache = new WorkshopPromptAnalysis(), a = block('same', '{{var::a}}'), b = block('same', '{{var::b}}')
  const refs = cache.references(a)
  expect(buildVariableIndex([a, b], {}, cache).duplicateBlockIds).toEqual(['same'])
  expect(buildVariableIndex([a, b], {}, cache).missing.map(entry => entry.name)).toEqual(['a', 'b'])
  cache.prune([])
  expect(cache.references(a)).not.toBe(refs)
  expect(cache.stats(a)).toEqual({ definitions: 0, references: 1 })
})
