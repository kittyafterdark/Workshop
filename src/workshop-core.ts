import type {
  PromptBlockDTO,
  PromptVariableDefDTO,
  PromptVariableValueDTO,
  PromptVariableValuesDTO,
} from 'lumiverse-spindle-types'

export interface PromptVariableReference {
  name: string
  raw: string
  mode: string | null
  arguments: string[]
  start: number
  end: number
}

export interface VariableDefinitionRef {
  blockId: string
  blockName: string
  definition: PromptVariableDefDTO
  storedValue: PromptVariableValueDTO
  displayValue: string
  resolvedValue: string
}

export interface VariableBlockReference {
  blockId: string
  blockName: string
  count: number
  macros: string[]
}

export interface VariableIndexEntry {
  name: string
  macro: string
  definitions: VariableDefinitionRef[]
  references: VariableBlockReference[]
  duplicateDefinition: boolean
  unused: boolean
}

export interface MissingVariableReference {
  name: string
  macro: string
  references: VariableBlockReference[]
}

export interface WorkshopVariableIndex {
  variables: VariableIndexEntry[]
  byName: Map<string, VariableIndexEntry>
  missing: MissingVariableReference[]
  duplicateBlockIds: string[]
  definitionCount: number
  referenceCount: number
}

export function parsePromptVariableReferences(content: string): PromptVariableReference[] {
  const refs: PromptVariableReference[] = []
  const opener = /\{\{\s*var\s*::/gi

  for (const match of content.matchAll(opener)) {
    const start = match.index ?? -1
    if (start < 0) continue
    const close = content.indexOf('}}', start + match[0].length)
    if (close < 0) continue

    const raw = content.slice(start, close + 2)
    const body = content.slice(start + 2, close).trim()
    const parts = body.split('::').map((part) => part.trim())
    if (parts[0]?.toLowerCase() !== 'var' || !parts[1]) continue
    refs.push({
      name: parts[1],
      raw,
      mode: parts[2] || null,
      arguments: parts.slice(3).filter(Boolean),
      start,
      end: close + 2,
    })
  }

  return refs
}

function valueForDefinition(
  blockId: string,
  definition: PromptVariableDefDTO,
  values: PromptVariableValuesDTO,
): PromptVariableValueDTO {
  const stored = values[blockId]?.[definition.name]
  return stored === undefined ? definition.defaultValue : stored
}

function optionLabel(definition: PromptVariableDefDTO, id: string): string {
  if (definition.type !== 'select' && definition.type !== 'multiselect') return id
  return definition.options.find((option) => option.id === id)?.label ?? id
}

function optionValue(definition: PromptVariableDefDTO, id: string): string {
  if (definition.type !== 'select' && definition.type !== 'multiselect') return id
  return definition.options.find((option) => option.id === id)?.value ?? id
}

export function describePromptVariableValue(
  definition: PromptVariableDefDTO,
  value: PromptVariableValueDTO,
): { display: string; resolved: string } {
  if (definition.type === 'select') {
    const id = typeof value === 'string' ? value : String(value)
    return { display: optionLabel(definition, id), resolved: optionValue(definition, id) }
  }

  if (definition.type === 'multiselect') {
    const ids = Array.isArray(value) ? value : []
    const separator = definition.separator ?? '\n\n'
    return {
      display: ids.map((id) => optionLabel(definition, id)).join(', ') || 'None selected',
      resolved: ids.map((id) => optionValue(definition, id)).join(separator),
    }
  }

  if (definition.type === 'switch') {
    const on = value === 1 || value === '1'
    return { display: on ? 'On' : 'Off', resolved: on ? '1' : '0' }
  }

  if (Array.isArray(value)) {
    const joined = value.join(', ')
    return { display: joined, resolved: joined }
  }

  const text = String(value ?? '')
  return { display: text || 'Empty', resolved: text }
}

/** Session-owned analysis cache: keep only the latest content for each block ID. */
export class WorkshopPromptAnalysis {
  private entries = new Map<string, { content: string; references: PromptVariableReference[] }>()
  references(block: PromptBlockDTO): PromptVariableReference[] {
    const content = block.content ?? '', cached = this.entries.get(block.id)
    if (cached?.content === content) return cached.references
    const references = parsePromptVariableReferences(content)
    this.entries.set(block.id, { content, references })
    return references
  }
  stats(block: PromptBlockDTO): { definitions: number; references: number } {
    return { definitions: block.variables?.length ?? 0, references: new Set(this.references(block).map(ref => ref.name)).size }
  }
  prune(blocks: readonly PromptBlockDTO[]): void {
    const ids = new Set(blocks.map(block => block.id))
    for (const id of this.entries.keys()) if (!ids.has(id)) this.entries.delete(id)
  }
}

function blockReferenceMap(blocks: readonly PromptBlockDTO[], analysis?: WorkshopPromptAnalysis): Map<string, VariableBlockReference[]> {
  const byVariable = new Map<string, Map<string, { blockName: string; count: number; macros: Set<string> }>>()

  for (const block of blocks) {
    for (const reference of analysis ? analysis.references(block) : parsePromptVariableReferences(block.content ?? '')) {
      let perBlock = byVariable.get(reference.name)
      if (!perBlock) {
        perBlock = new Map()
        byVariable.set(reference.name, perBlock)
      }
      const current = perBlock.get(block.id) ?? { blockName: block.name, count: 0, macros: new Set<string>() }
      current.count += 1
      current.macros.add(reference.raw)
      perBlock.set(block.id, current)
    }
  }

  return new Map([...byVariable.entries()].map(([name, perBlock]) => [
    name,
    [...perBlock.entries()].map(([blockId, value]) => ({
      blockId,
      blockName: value.blockName,
      count: value.count,
      macros: [...value.macros],
    })),
  ]))
}

export function buildVariableIndex(
  blocks: readonly PromptBlockDTO[],
  promptVariableValues: PromptVariableValuesDTO,
  analysis?: WorkshopPromptAnalysis,
): WorkshopVariableIndex {
  const refsByVariable = blockReferenceMap(blocks, analysis)
  const definitionsByName = new Map<string, VariableDefinitionRef[]>()
  const blockIdCounts = new Map<string, number>()
  let definitionCount = 0

  for (const block of blocks) {
    blockIdCounts.set(block.id, (blockIdCounts.get(block.id) ?? 0) + 1)
    for (const definition of block.variables ?? []) {
      definitionCount += 1
      const storedValue = valueForDefinition(block.id, definition, promptVariableValues)
      const described = describePromptVariableValue(definition, storedValue)
      const list = definitionsByName.get(definition.name) ?? []
      list.push({
        blockId: block.id,
        blockName: block.name,
        definition,
        storedValue,
        displayValue: described.display,
        resolvedValue: described.resolved,
      })
      definitionsByName.set(definition.name, list)
    }
  }

  const names = new Set([...definitionsByName.keys(), ...refsByVariable.keys()])
  const variables: VariableIndexEntry[] = []
  const missing: MissingVariableReference[] = []

  for (const name of names) {
    const definitions = definitionsByName.get(name) ?? []
    const references = refsByVariable.get(name) ?? []
    if (definitions.length === 0) {
      missing.push({ name, macro: `{{var::${name}}}`, references })
      continue
    }
    variables.push({
      name,
      macro: `{{var::${name}}}`,
      definitions,
      references,
      duplicateDefinition: definitions.length > 1,
      unused: references.length === 0,
    })
  }

  variables.sort((a, b) => {
    const aOwner = a.definitions[0]?.blockName ?? ''
    const bOwner = b.definitions[0]?.blockName ?? ''
    return aOwner.localeCompare(bOwner) || a.name.localeCompare(b.name)
  })
  missing.sort((a, b) => a.name.localeCompare(b.name))

  return {
    variables,
    byName: new Map(variables.map((entry) => [entry.name, entry])),
    missing,
    duplicateBlockIds: [...blockIdCounts.entries()]
      .filter(([, count]) => count > 1)
      .map(([id]) => id),
    definitionCount,
    referenceCount: [...refsByVariable.values()]
      .flat()
      .reduce((sum, reference) => sum + reference.count, 0),
  }
}


/** Session-only overrides; never passed to a native editor or preset write. */
export class WorkshopVariableSandbox {
  private readonly overrides = new Map<string, { signature: string; value: PromptVariableValueDTO }>()

  private signature(entry: VariableIndexEntry): string | null {
    return entry.definitions.length === 1 ? JSON.stringify([entry.definitions[0].blockId, entry.definitions[0].definition]) : null
  }

  set(entry: VariableIndexEntry, value: PromptVariableValueDTO): boolean {
    const signature = this.signature(entry)
    if (!signature) return false
    const definition = entry.definitions[0].definition
    let valid = false
    switch (definition.type) {
      case 'text': case 'textarea': valid = typeof value === 'string'; break
      case 'switch': valid = value === 0 || value === 1; break
      case 'select': valid = typeof value === 'string' && definition.options.some((option) => option.id === value); break
      case 'multiselect': valid = Array.isArray(value) && value.every((id) => definition.options.some((option) => option.id === id)); break
      case 'number': case 'slider':
        valid = typeof value === 'number' && Number.isFinite(value)
          && (definition.min === undefined || value >= definition.min)
          && (definition.max === undefined || value <= definition.max)
        break
    }
    if (!valid) return false
    this.overrides.set(entry.name, { signature, value: Array.isArray(value) ? [...value] : value })
    return true
  }

  reset(name?: string): void {
    if (name === undefined) this.overrides.clear()
    else this.overrides.delete(name)
  }

  has(name: string): boolean { return this.overrides.has(name) }
  get size(): number { return this.overrides.size }

  overlay(blocks: readonly PromptBlockDTO[], values: PromptVariableValuesDTO, analysis?: WorkshopPromptAnalysis): PromptVariableValuesDTO {
    if (!this.overrides.size) return { ...values }
    const index = buildVariableIndex(blocks, values, analysis)
    const result = { ...values }
    for (const [name, override] of this.overrides) {
      const entry = index.byName.get(name)
      if (!entry || this.signature(entry) !== override.signature || index.duplicateBlockIds.includes(entry.definitions[0].blockId)) {
        this.overrides.delete(name)
        continue
      }
      const blockId = entry.definitions[0].blockId
      result[blockId] = { ...result[blockId], [name]: Array.isArray(override.value) ? [...override.value] : override.value }
    }
    return result
  }
}

export interface WorkshopPromptGroup {
  categoryBlock: PromptBlockDTO | null
  children: PromptBlockDTO[]
}

/** Mirror Loom's category grouping semantics, including explicit group breakouts. */
export function computePromptGroups(blocks: readonly PromptBlockDTO[]): WorkshopPromptGroup[] {
  if (blocks.length === 0) return []
  const result: WorkshopPromptGroup[] = []
  let currentGroup: WorkshopPromptGroup = { categoryBlock: null, children: [] }

  for (const block of blocks) {
    if (block.marker === 'category') {
      if (currentGroup.categoryBlock || currentGroup.children.length > 0) result.push(currentGroup)
      currentGroup = { categoryBlock: block, children: [] }
      continue
    }

    if (block.group !== undefined && block.group !== (currentGroup.categoryBlock?.id ?? null)) {
      if (currentGroup.categoryBlock || currentGroup.children.length > 0) result.push(currentGroup)
      currentGroup = { categoryBlock: null, children: [] }
    }
    currentGroup.children.push(block)
  }

  if (currentGroup.categoryBlock || currentGroup.children.length > 0) result.push(currentGroup)
  return result
}

export interface UniqueBlockPatchResult {
  ok: boolean
  blocks: PromptBlockDTO[]
  reason?: 'missing_source' | 'ambiguous_source' | 'missing_target' | 'ambiguous_target'
}

/**
 * Replace exactly one block in a current host graph. This intentionally avoids
 * round-tripping an extension snapshot over unrelated host/profile changes.
 */
export function replaceUniqueBlock(
  currentBlocks: readonly PromptBlockDTO[],
  editedBlocks: readonly PromptBlockDTO[],
  blockId: string,
): UniqueBlockPatchResult {
  const sourceMatches = editedBlocks.filter((block) => block.id === blockId)
  if (sourceMatches.length === 0) return { ok: false, blocks: [...currentBlocks], reason: 'missing_source' }
  if (sourceMatches.length > 1) return { ok: false, blocks: [...currentBlocks], reason: 'ambiguous_source' }

  const targetIndexes: number[] = []
  currentBlocks.forEach((block, index) => {
    if (block.id === blockId) targetIndexes.push(index)
  })
  if (targetIndexes.length === 0) return { ok: false, blocks: [...currentBlocks], reason: 'missing_target' }
  if (targetIndexes.length > 1) return { ok: false, blocks: [...currentBlocks], reason: 'ambiguous_target' }

  const next = [...currentBlocks]
  next[targetIndexes[0]] = sourceMatches[0]
  return { ok: true, blocks: next }
}

export function promptBlockSearchText(block: PromptBlockDTO): string {
  return [
    block.name,
    block.content,
    block.role,
    ...(block.variables ?? []).flatMap((variable) => [variable.name, variable.label, variable.description ?? '']),
  ].join('\n').toLowerCase()
}

export function blockVariableStats(block: PromptBlockDTO): { definitions: number; references: number } {
  return {
    definitions: block.variables?.length ?? 0,
    references: new Set(parsePromptVariableReferences(block.content ?? '').map((ref) => ref.name)).size,
  }
}

/**
 * Overlay the native editor's transient selected-block draft onto the latest
 * host snapshot. Unrelated host blocks and prompt-variable values always win.
 */
export function overlaySelectedDraft(
  hostValue: { blocks: readonly PromptBlockDTO[]; promptVariableValues: PromptVariableValuesDTO },
  draftValue: { blocks: readonly PromptBlockDTO[]; promptVariableValues: PromptVariableValuesDTO } | null,
  selectedBlockId: string | null,
): { blocks: PromptBlockDTO[]; promptVariableValues: PromptVariableValuesDTO } {
  if (!draftValue || !selectedBlockId) {
    return {
      blocks: [...hostValue.blocks],
      promptVariableValues: { ...hostValue.promptVariableValues },
    }
  }

  const patched = replaceUniqueBlock(hostValue.blocks, draftValue.blocks, selectedBlockId)
  if (!patched.ok) {
    return {
      blocks: [...hostValue.blocks],
      promptVariableValues: { ...hostValue.promptVariableValues },
    }
  }

  const nextValues: PromptVariableValuesDTO = { ...hostValue.promptVariableValues }
  if (Object.prototype.hasOwnProperty.call(draftValue.promptVariableValues, selectedBlockId)) {
    nextValues[selectedBlockId] = { ...draftValue.promptVariableValues[selectedBlockId] }
  } else {
    delete nextValues[selectedBlockId]
  }

  return { blocks: patched.blocks, promptVariableValues: nextValues }
}


export type WorkshopEditorSlot = 'primary' | 'secondary'

export interface WorkshopNavigationDraftState {
  primaryBlockId: string | null
  secondaryBlockId: string | null
  primaryDirty: boolean
  secondaryDirty: boolean
}

/** Return the transient editor drafts that would be discarded by a selection change. */
export function draftSlotsDiscardedBySelection(
  state: WorkshopNavigationDraftState,
  slot: WorkshopEditorSlot,
  blockId: string | null,
): WorkshopEditorSlot[] {
  if (slot === 'primary') {
    if (blockId === state.primaryBlockId) return []
    const discarded: WorkshopEditorSlot[] = []
    if (state.primaryDirty && state.primaryBlockId) discarded.push('primary')
    if (blockId && blockId === state.secondaryBlockId && state.secondaryDirty && state.secondaryBlockId) {
      discarded.push('secondary')
    }
    return discarded
  }

  if (blockId === state.secondaryBlockId) return []
  return state.secondaryDirty && state.secondaryBlockId ? ['secondary'] : []
}

export interface WorkshopTransientDraft {
  selectedBlockId: string | null
  value: { blocks: readonly PromptBlockDTO[]; promptVariableValues: PromptVariableValuesDTO } | null
}

/** Overlay up to several independent native-editor drafts onto one fresh host graph. */
export function overlaySelectedDrafts(
  hostValue: { blocks: readonly PromptBlockDTO[]; promptVariableValues: PromptVariableValuesDTO },
  drafts: readonly WorkshopTransientDraft[],
): { blocks: PromptBlockDTO[]; promptVariableValues: PromptVariableValuesDTO } {
  let current = {
    blocks: [...hostValue.blocks],
    promptVariableValues: { ...hostValue.promptVariableValues },
  }

  for (const draft of drafts) {
    current = overlaySelectedDraft(current, draft.value, draft.selectedBlockId)
  }
  return current
}


export interface WorkshopReviewIssue {
  key: string
  blockId: string
  title: string
  message: string
  editable: boolean
}

/** One review stop per affected prompt, in diagnostic order. */
export function buildReviewIssues(blocks: readonly PromptBlockDTO[], values: PromptVariableValuesDTO): WorkshopReviewIssue[] {
  const index = buildVariableIndex(blocks, values)
  const issues: WorkshopReviewIssue[] = []
  const add = (kind: string, name: string, blockId: string, title: string, message: string) => {
    if (issues.some((issue) => issue.key === JSON.stringify([kind, name, blockId]))) return
    issues.push({ key: JSON.stringify([kind, name, blockId]), blockId, title, message,
      editable: blocks.filter((block) => block.id === blockId).length === 1 })
  }
  for (const missing of index.missing) for (const ref of missing.references) {
    add('missing', missing.name, ref.blockId, 'Unknown ' + missing.macro,
      'This prompt references a variable with no definition. Correct the reference or add a definition.')
  }
  for (const entry of index.variables) {
    if (entry.duplicateDefinition) for (const owner of entry.definitions) {
      add('duplicate', entry.name, owner.blockId, 'Duplicate ' + entry.macro,
        'Defined by ' + entry.definitions.map((definition) => definition.blockName).join(', ') + '. Rename or remove the unintended definition.')
    }
    else if (entry.unused) for (const owner of entry.definitions) {
      add('unused', entry.name, owner.blockId, 'Unused ' + entry.macro,
        'No prompt references this variable. This may be intentional; keep it, reference it, or remove it.')
    }
  }
  for (const id of index.duplicateBlockIds) {
    add('block-id', id, id, 'Duplicate block id: ' + id,
      'This prompt identity is ambiguous. Repair its ID outside this review before editing it here.')
  }
  return issues
}

/** Local prompt fixes with atomic, conflict-aware final application. */
export class WorkshopIssueReview {
  private patches = new Map<string, { baseline: string; block: PromptBlockDTO }>()
  get size(): number { return this.patches.size }
  get blockIds(): string[] { return [...this.patches.keys()] }
  clear(): void { this.patches.clear() }
  stage(host: readonly PromptBlockDTO[], source: readonly PromptBlockDTO[], id: string): boolean {
    const original = host.filter((block) => block.id === id)
    const edited = source.filter((block) => block.id === id)
    if (original.length !== 1 || edited.length !== 1) return false
    const baseline = this.patches.get(id)?.baseline ?? JSON.stringify(original[0])
    if (JSON.stringify(edited[0]) === baseline) this.patches.delete(id)
    else this.patches.set(id, { baseline, block: structuredClone(edited[0]) })
    return true
  }
  overlay(host: readonly PromptBlockDTO[]): PromptBlockDTO[] {
    let next = [...host]
    for (const [id, patch] of this.patches) {
      const result = replaceUniqueBlock(next, [structuredClone(patch.block)], id)
      if (result.ok) next = result.blocks
    }
    return next
  }
  apply(host: readonly PromptBlockDTO[]): { ok: boolean; blocks: PromptBlockDTO[]; conflict: string | null } {
    for (const [id, patch] of this.patches) {
      const matches = host.filter((block) => block.id === id)
      if (matches.length !== 1 || JSON.stringify(matches[0]) !== patch.baseline) {
        return { ok: false, blocks: [...host], conflict: id }
      }
    }
    return { ok: true, blocks: this.overlay(host), conflict: null }
  }
}
