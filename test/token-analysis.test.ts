import { expect, test } from 'bun:test'
import type { PromptBlockDTO } from 'lumiverse-spindle-types'
import { readTokenCount, tokenGroups } from '../src/token-analysis.js'
const block = (id: string, marker: string | null = null, group: string | null = null) => ({ id, name: id, marker, group } as PromptBlockDTO)
test('token counts accept SDK and current host responses, reject absent or invalid counts', () => {
  expect(readTokenCount({ total_tokens: 0, approximate: true }).count).toBe(0)
  expect(readTokenCount({ token_count: 42 }).count).toBe(42)
  expect(readTokenCount({ total_tokens: 5, approximate: true }).description).toContain('Approximate')
  for (const value of [null, {}, { token_count: null }, { total_tokens: -1 }, { total_tokens: 1.5 }]) expect(() => readTokenCount(value)).toThrow()
})
test('category attribution sums header and repeated child entries without double counting excluded sources', () => {
  const groups = tokenGroups([block('cat','category'),block('a',null,'cat'),block('off',null,'cat'),block('root')], [
    { type:'prompt',name:'Header',blockId:'cat' }, { type:'prompt',name:'A',blockId:'a' },
    { type:'prompt',name:'A again',blockId:'a' }, { type:'memory',name:'Already counted',blockId:'a',excludeFromTotal:true },
    { type:'chat_history',name:'History' }, { type:'extension',name:'Unknown block',blockId:'unknown' },
  ], [3,10,2,100,20,4])
  expect(groups.map(g => g.tokens)).toEqual([15,0,24])
  expect(groups[0].children?.map(n => n.tokens)).toEqual([3,12,0])
  expect(groups[1].children?.[0].blockId).toBe('root')
})
test('empty categories remain navigable and ambiguous IDs fail attribution', () => {
  expect(tokenGroups([block('cat','category')],[],[])[0].tokens).toBe(0)
  expect(() => tokenGroups([block('a'),block('a')],[],[])).toThrow('Duplicate')
  expect(() => tokenGroups([], [{type:'x',name:'x'}], [])).toThrow('Incomplete')
})
