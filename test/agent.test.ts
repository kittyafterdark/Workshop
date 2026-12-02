import { expect, test } from 'bun:test'
import type { GenerationRequestDTO, SpindlePresetEditorDraft } from 'lumiverse-spindle-types'
import { AgentDraft, DRAFT_PATH } from '../src/agent-core.js'
import { WorkshopAgentCoordinator, type AgentRequest, type AgentResponse } from '../src/agent-backend.js'

const preset = (): SpindlePresetEditorDraft => ({ id: 'p', name: 'Preset', blocks: ['one', 'two'].map(id => ({ id, name: id, content: `{{var::${id}}}`, role: 'system', enabled: true, position: 'pre_history', depth: 0, marker: null, isLocked: false, color: null, injectionTrigger: [], group: null })), parameters: { temperature: 1 }, prompts: {}, metadata: { regex: ['read-only metadata'] }, createdAt: 0, updatedAt: 0 })
const context = () => ({ values: {}, mocks: {}, preview: { messages: [] }, changes: [] })
test('detached edits never mutate inputs; reads cover diagnostics/settings and local edits', () => {
  const source = preset(), draft = new AgentDraft(source, context())
  draft.execute('preset_modify_block', { name: 'one', content: 'fixed' })
  expect(source.blocks[0].content).toBe('{{var::one}}')
  expect(draft.snapshot().blocks[0].content).toBe('fixed')
  expect(JSON.stringify(draft.execute('preset_audit', {}))).toContain('two')
  expect(JSON.stringify(draft.execute('workshop_snapshot', {}))).toContain('read-only metadata')
  const snapshot = draft.snapshot(); snapshot.blocks[0].content = 'caller mutation'
  expect(draft.snapshot().blocks[0].content).toBe('fixed')
  draft.execute('preset_move_block', { name: 'two', before: 'one' })
  draft.execute('preset_insert_block', { name: 'new', content: 'new content', after: 'two' })
  expect(draft.snapshot().blocks.map(b => b.name)).toEqual(['two', 'new', 'one'])
  draft.execute('preset_delete_block', { name: 'new' })
  draft.execute('workshop_update_block', { name: 'two', role: 'assistant_append', depth: 2 })
  expect(draft.snapshot().blocks[0].depth).toBe(2)
})
test('file paths, unsupported writes, invalid args, ambiguous identities and locks fail closed', () => {
  const source = preset(), draft = new AgentDraft(source, context())
  for (const [name, args] of [
    ['preset_modify_block', { path: 'C:/live.json', name: 'one', content: 'bad' }],
    ['preset_save', {}], ['Apply', {}], ['preset_modify_block', { name: 'one', content: '@@ -1 +1 @@\n-bad\n+bad' }],
    ['preset_toggle_block', { name: 'one', enabled: 'false' }],
    ['workshop_update_block', { name: 'one', depth: -1 }],
    ['preset_modify_block', { name: 'one', content: 'bad', expected_revision: 'ignored?' }],
    ['preset_move_block', { name: 'one', before: 'one' }],
  ] as const) expect(() => draft.execute(name, args)).toThrow()
  expect(draft.snapshot()).toEqual(source)
  source.blocks[1].name = 'one'
  expect(() => new AgentDraft(source, context()).execute('preset_delete_block', { name: 'one' })).toThrow(/ambiguous/)
  source.blocks[1].name = 'two'; source.blocks[0].isLocked = true
  expect(() => new AgentDraft(source, context()).execute('preset_modify_block', { name: 'one', content: 'bad' })).toThrow(/Locked/)
  expect(draft.execute('preset_get_block_lines', { path: DRAFT_PATH, name: 'one', start_line: 1, end_line: 1 })).toEqual([{ line: 1, content: '{{var::one}}' }])
})
const request = (id = 'run'): AgentRequest => ({ type: 'workshop:agent-run', requestId: id, connectionId: 'connection', serverId: '', preset: preset(), context: context(), instruction: 'Fix one', history: [] })
function fixture(raw: (input: GenerationRequestDTO) => Promise<unknown>) {
  const output: Array<AgentResponse & { userId?: string }> = [], remoteCalls: string[] = []
  const coordinator = new WorkshopAgentCoordinator({ generate: { raw }, connections: { get: async (id: string) => ({ id, model: 'model' }), list: async () => [{ id: 'c', name: 'Connection', model: 'model', api_url: 'SECRET', metadata: { secret: true } }] }, mcp: {
    servers: { list: async () => ({ data: [{ id: 's', name: 'Preset tools', is_enabled: true, env_keys: ['SECRET'] }], total: 1 }), connect: async () => ({}) },
    tools: { list: async () => [{ name: 'preset_modify_block' }, { name: 'preset_save' }], call: async (name: string) => { remoteCalls.push(name); throw Error('Must never execute') } },
  }, sendToFrontend: (data: AgentResponse, userId?: string) => output.push({ ...data, userId }) } as never)
  return { coordinator, output, remoteCalls }
}
test('provider tool continuation preserves IDs and reasoning; MCP file tools translate locally', async () => {
  const inputs: GenerationRequestDTO[] = []
  const { coordinator, output, remoteCalls } = fixture(async input => {
    inputs.push(structuredClone({ ...input, signal: undefined }))
    return inputs.length === 1 ? { content: '', reasoning: 'provider reasoning', thinking_blocks: [{ type: 'thinking', thinking: 'opaque', signature: 'sig' }], tool_calls: [
      { name: 'preset_modify_block', args: { path: DRAFT_PATH, name: 'one', content: 'fixed' }, call_id: 'id1', thought_signature: 'opaque-signature' },
      { name: 'preset_save', args: {}, call_id: 'id2' },
    ] } : { content: 'Drafted the fix.' }
  })
  const source = request(); source.serverId = 's'
  await coordinator.handle(source, 'user')
  expect(remoteCalls).toEqual([])
  expect(output.find(p => p.type === 'workshop:agent-thinking')?.content).toBe('provider reasoning')
  expect(source.preset.blocks[0].content).toBe('{{var::one}}')
  expect(output.at(-1)?.preset?.blocks[0].content).toBe('fixed')
  expect(output.every(p => p.userId === 'user')).toBe(true)
  expect(inputs.every(input => input.connection_id === 'connection' && (input as GenerationRequestDTO & { model: string }).model === 'model')).toBe(true)
  const assistant = inputs[1].messages!.at(-2)!
  expect(assistant.reasoning_content).toBe('provider reasoning')
  expect(JSON.stringify(assistant.content)).toContain('opaque-signature')
  expect(JSON.stringify(inputs[1].messages!.at(-1))).toContain('id2')
  expect(JSON.stringify(inputs[1].messages!.at(-1))).toContain('Unsupported tool')
})
test('optional MCP and credential-free connection inventory do not require a model run', async () => {
  const { coordinator, output } = fixture(async () => { throw Error('No generation') })
  await coordinator.handle({ type: 'workshop:agent-config', requestId: 'config' }, 'user')
  expect(output[0].connections).toEqual([{ id: 'c', name: 'Connection', model: 'model' }])
  expect(JSON.stringify(output)).not.toContain('SECRET')
})
test('cancel suppresses late results and a newer run remains isolated', async () => {
  let release: ((value: unknown) => void) | undefined
  let started!: () => void
  const ready = new Promise<void>(resolve => { started = resolve })
  let calls = 0
  const { coordinator, output } = fixture(async () => ++calls === 1 ? new Promise(resolve => { release = resolve; started() }) : { content: 'new run' })
  const first = coordinator.handle(request('first'), 'user')
  await ready
  await coordinator.handle({ type: 'workshop:agent-cancel', requestId: 'first' }, 'user')
  await coordinator.handle(request('second'), 'user')
  release?.({ content: 'late old result' }); await first
  expect(output.filter(p => p.type === 'workshop:agent-result').map(p => p.requestId)).toEqual(['second'])
})
test('provider failures never return partially edited snapshots', async () => {
  let calls = 0
  const { coordinator, output } = fixture(async () => { if (++calls > 1) throw Error('provider failed'); return { content: '', tool_calls: [{ name: 'preset_modify_block', args: { name: 'one', content: 'partial' }, call_id: 'one' }] } })
  await coordinator.handle(request(), 'user')
  expect(output.at(-1)?.error).toContain('provider failed')
  expect(output.at(-1)?.preset).toBeUndefined()
})
test('agent completes beyond the former round and tool-call limits and totals real usage', async () => {
  let rounds = 0
  const { coordinator, output } = fixture(async () => ++rounds <= 12 ? {
    usage: { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 },
    tool_calls: Array.from({ length: 4 }, (_, i) => ({ name: 'preset_show_block', args: { name: 'one' }, call_id: `call-${rounds}-${i}` })),
  } : { content: 'Finished all rounds.', usage: { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 } })
  await coordinator.handle(request(), 'user')
  expect(rounds).toBe(13)
  expect(output.at(-1)?.error).toBeUndefined()
  expect(output.at(-1)?.preset).toEqual(preset())
  expect(output.filter(p => p.type === 'workshop:agent-usage').at(-1)?.usage).toEqual({ input: 130, output: 65, total: 195, rounds: 13, calls: 48, incomplete: false })
})

test('missing usage stays explicitly incomplete without estimating tokens', async () => {
  const { coordinator, output } = fixture(async () => ({ content: 'Done' }))
  await coordinator.handle(request(), 'user')
  expect(output.find(p => p.type === 'workshop:agent-usage')?.usage).toMatchObject({ total: 0, incomplete: true })
})

test('an unavailable optional MCP discovery falls back to local tools', async () => {
  const output: AgentResponse[] = []
  const coordinator = new WorkshopAgentCoordinator({ connections: { get: async (id: string) => ({ id, model: 'model' }) }, generate: { raw: async () => ({ content: 'Built-in tools ready.' }) }, mcp: { servers: { connect: async () => { throw Error('Offline') } } }, sendToFrontend: (p: AgentResponse) => output.push(p) } as never)
  await coordinator.handle({ ...request(), serverId: 'offline' }, 'user')
  expect(output[0].content).toContain('Continuing with built-in')
  expect(output.at(-1)?.content).toBe('Built-in tools ready.')
})

test('raw runs resolve the current connection model and respect an explicit workspace override', async () => {
  let model = 'old-model'
  const inputs: Array<GenerationRequestDTO & { model: string }> = [], owners: string[] = [], output: AgentResponse[] = []
  const coordinator = new WorkshopAgentCoordinator({
    connections: { list: async () => [{ id: 'connection', model }], get: async (id: string, userId: string) => { owners.push(userId); return { id, model } } },
    generate: { raw: async (input: GenerationRequestDTO & { model: string }) => {
      if (!input.model) throw Error('Model name not specified')
      inputs.push(input); return { content: 'Done' }
    } }, sendToFrontend: (response: AgentResponse) => output.push(response),
  } as never)
  await coordinator.handle({ type: 'workshop:agent-config', requestId: 'config' }, 'owner')
  model = 'current-model'
  await coordinator.handle(request('default'), 'owner')
  await coordinator.handle({ ...request('override'), model: ' custom-model ' }, 'owner')
  await coordinator.handle({ ...request('blank'), model: '   ' }, 'owner')
  expect(inputs.map(input => input.model)).toEqual(['current-model', 'custom-model', 'current-model'])
  expect(inputs.every(input => input.connection_id === 'connection' && input.userId === 'owner')).toBe(true)
  expect(owners).toEqual(['owner', 'owner', 'owner'])
  expect(output.at(-1)?.error).toBeUndefined()
})

test('missing connections and unconfigured models fail before generation; an explicit model handles a blank default', async () => {
  let profile: { id: string; model: string } | null = null
  let calls = 0
  const output: AgentResponse[] = []
  const coordinator = new WorkshopAgentCoordinator({ connections: { get: async () => profile },
    generate: { raw: async () => { calls++; return { content: 'Done' } } }, sendToFrontend: (response: AgentResponse) => output.push(response),
  } as never)
  await coordinator.handle(request('missing'), 'owner')
  expect(output.at(-1)?.error).toContain('unavailable')
  profile = { id: 'connection', model: '   ' }
  await coordinator.handle(request('blank'), 'owner')
  expect(output.at(-1)?.error).toContain('Choose a model')
  expect(output.at(-1)?.preset).toBeUndefined()
  expect(calls).toBe(0)
  await coordinator.handle({ ...request('override'), model: 'chosen-model' }, 'owner')
  expect(calls).toBe(1)
  await coordinator.handle({ ...request('invalid'), model: 42 }, 'owner')
  expect(output.at(-1)?.error).toBe('Invalid agent request.')
  expect(calls).toBe(1)
})

test('cancelling a pending connection lookup never starts generation when the lookup returns', async () => {
  let release!: (value: unknown) => void
  let calls = 0
  const output: AgentResponse[] = []
  const coordinator = new WorkshopAgentCoordinator({ connections: { get: () => new Promise(resolve => { release = resolve }) },
    generate: { raw: async () => { calls++; return { content: 'Late' } } }, sendToFrontend: (response: AgentResponse) => output.push(response),
  } as never)
  const pending = coordinator.handle(request(), 'owner')
  await coordinator.handle({ type: 'workshop:agent-cancel', requestId: 'run' }, 'owner')
  release({ id: 'connection', model: 'late-model' }); await pending
  expect(calls).toBe(0)
  expect(output).toEqual([])
})


test('macro documentation reaches provider tool continuation and is guidance in every run', async () => {
  const inputs: GenerationRequestDTO[] = []
  const { coordinator, output, remoteCalls } = fixture(async input => {
    inputs.push(structuredClone({ ...input, signal: undefined }))
    return inputs.length === 1 ? { tool_calls: [{ name: 'workshop_macro_reference', args: { query: 'setvar' }, call_id: 'docs' }] } : { content: 'This edits local runtime macro text, not a preset input definition.' }
  })
  const source = request()
  source.macroCatalogue = { categories: [{ category: 'Variables', macros: [{ name: 'setvar', syntax: '{{setvar::key::value}}', description: 'Set a local variable' }] }] }
  await coordinator.handle(source, 'user')
  expect(JSON.stringify(inputs[0].messages![0])).toContain('Use workshop_macro_reference before')
  expect(inputs[0].tools?.some(tool => tool.name === 'workshop_macro_reference')).toBe(true)
  expect(JSON.stringify(inputs[1].messages!.at(-1))).toContain('{{setvar::key::value}}')
  expect(JSON.stringify(inputs[1].messages!.at(-1))).toContain('Lumi GET /api/v1/macros')
  expect(output.at(-1)?.preset).toEqual(source.preset)
  expect(remoteCalls).toEqual([])
})

test('streamed thinking arrives before completion and native continuation fields survive', async () => {
  const output: AgentResponse[] = [], inputs: GenerationRequestDTO[] = []
  const coordinator = new WorkshopAgentCoordinator({
    connections: { get: async (id: string) => ({ id, model: 'model' }) },
    generate: { async *rawStream(input: GenerationRequestDTO) {
      inputs.push(structuredClone({ ...input, signal: undefined }))
      yield { type: 'reasoning', token: 'Visible thinking' }
      expect(output.at(-1)?.type).toBe('workshop:agent-thinking')
      yield { type: 'done', content: 'Done', reasoning: 'Visible thinking', thinking_blocks: [{ type: 'thinking', thinking: 'Visible thinking', signature: 'native-signature' }], reasoning_details: [{ opaque: 'native-details' }],
        usage: { prompt_tokens: 3, completion_tokens: 2, total_tokens: 5 },
        ...(inputs.length === 1 ? { tool_calls: [{ name: 'preset_show_block', args: { name: 'one' }, call_id: 'read', thought_signature: 'tool-signature' }] } : {}),
      }
    }, raw: async () => { throw Error('Unexpected non-streaming fallback') } },
    sendToFrontend: (p: AgentResponse) => output.push(p),
  } as never)
  await coordinator.handle(request(), 'user')
  expect(output.filter(p => p.type === 'workshop:agent-thinking').map(p => p.content)).toEqual(['Visible thinking', 'Visible thinking'])
  expect(inputs[1].messages!.at(-2)?.thinking_blocks?.[0].signature).toBe('native-signature')
  expect(inputs[1].messages!.at(-2)?.reasoning_details).toEqual([{ opaque: 'native-details' }])
  expect(JSON.stringify(inputs[1].messages!.at(-2))).toContain('tool-signature')
  expect(output.filter(p => p.type === 'workshop:agent-usage').at(-1)?.usage?.total).toBe(10)
})

test('Stop interrupts a pending stream and never emits its late completion', async () => {
  let release!: () => void, ready!: () => void
  const started = new Promise<void>(resolve => { ready = resolve }), output: AgentResponse[] = []
  const coordinator = new WorkshopAgentCoordinator({
    connections: { get: async (id: string) => ({ id, model: 'model' }) },
    generate: { async *rawStream() {
      ready(); await new Promise<void>(resolve => { release = resolve })
      yield { type: 'done', content: 'late completion' }
    } }, sendToFrontend: (p: AgentResponse) => output.push(p),
  } as never)
  const pending = coordinator.handle(request(), 'user'); await started
  await coordinator.handle({ type: 'workshop:agent-cancel', requestId: 'run' }, 'user')
  await pending; release()
  expect(output).toEqual([])
})
