import type { BlockNode, DiffStatus, InlineNode, ProcedureDocument, ReferenceAttrs } from './types'

/**
 * How a comparison is shown (SIGN-2095, «changed since you read», the lab's
 * alternative A): the changes stand where they are in the text, and what did
 * not change between them is folded away — the reader opens a fold to read
 * it. The heading of the section a change is in stays open as context, so
 * the reader always knows where in the procedure the change is.
 */
export type ChangeSegment =
  /** A block that changed: added, removed, changed or moved. `index` counts the changes, for «next change». */
  | { kind: 'change'; key: string; block: BlockNode; status: DiffStatus; index: number }
  /** The heading of the section the next change is in, shown although it did not change. */
  | { kind: 'context'; key: string; block: BlockNode }
  /** Blocks that did not change, folded. */
  | { kind: 'fold'; key: string; blocks: BlockNode[] }
  /** A block that did not change, shown (when nothing is folded). */
  | { kind: 'plain'; key: string; block: BlockNode }

export const diffStatusOf = (node: { attrs?: { diff?: DiffStatus } } | null | undefined): DiffStatus | null => node?.attrs?.diff ?? null

const keyOf = (block: BlockNode, index: number): string => block.attrs?.id ?? `#${index}`

const isHeading = (block: BlockNode): boolean => block.type === 'heading'

/**
 * The document's top-level blocks as segments. With `fold`, every run of
 * unchanged blocks becomes one fold — except the last heading before a
 * change (when the change is not itself a heading), which stays open.
 */
export const changeSegments = (document: ProcedureDocument, fold: boolean): ChangeSegment[] => {
  const blocks = document.content ?? []
  const segments: ChangeSegment[] = []
  let run: Array<{ block: BlockNode; index: number }> = []
  let changes = 0

  const flush = (next: BlockNode | null): void => {
    if (run.length === 0) {
      return
    }

    if (!fold) {
      run.forEach(({ block, index }) => segments.push({ kind: 'plain', key: keyOf(block, index), block }))
      run = []

      return
    }

    // The section heading the next change is in, when the change is not a heading itself.
    let contextAt = -1

    if (next !== null && !isHeading(next)) {
      for (let at = run.length - 1; at >= 0; at--) {
        if (isHeading(run[at]!.block)) {
          contextAt = at
          break
        }
      }
    }

    const pushFold = (part: Array<{ block: BlockNode; index: number }>): void => {
      if (part.length > 0) {
        segments.push({ kind: 'fold', key: `fold-${keyOf(part[0]!.block, part[0]!.index)}`, blocks: part.map(({ block }) => block) })
      }
    }

    if (contextAt === -1) {
      pushFold(run)
    } else {
      const context = run[contextAt]!
      pushFold(run.slice(0, contextAt))
      segments.push({ kind: 'context', key: keyOf(context.block, context.index), block: context.block })
      pushFold(run.slice(contextAt + 1))
    }

    run = []
  }

  blocks.forEach((block, index) => {
    const status = diffStatusOf(block)

    if (status === null) {
      run.push({ block, index })

      return
    }

    flush(block)
    segments.push({ kind: 'change', key: keyOf(block, index), block, status, index: changes })
    changes += 1
  })

  flush(null)

  return segments
}

/**
 * What was added or removed inside the blocks — an item in a list, a row in
 * a table, a step in a process map. The service counts the top-level blocks;
 * a new rule is often a new item in a list that is only «changed».
 */
export const nestedAdditionsAndRemovals = (document: ProcedureDocument): { added: number; removed: number } => {
  const counts = { added: 0, removed: 0 }

  const walk = (nodes: Array<BlockNode | InlineNode> | undefined, depth: number): void => {
    for (const node of nodes ?? []) {
      if (node.type === 'text' || node.type === 'hardBreak' || node.type === 'reference') {
        continue
      }

      const status = diffStatusOf(node)

      if (depth > 0 && (status === 'added' || status === 'removed')) {
        counts[status] += 1

        continue
      }

      if (node.type === 'processMap') {
        for (const step of node.attrs?.steps ?? []) {
          if (step.diff === 'added' || step.diff === 'removed') {
            counts[step.diff] += 1
          }
        }
      }

      walk(node.content, depth + 1)
    }
  }

  walk(document.content, 0)

  return counts
}

/** How many top-level changes the segments hold. */
export const changeCount = (segments: ChangeSegment[]): number => segments.filter((segment) => segment.kind === 'change').length

const isInline = (node: BlockNode | InlineNode): node is InlineNode => node.type === 'text' || node.type === 'hardBreak' || node.type === 'reference'

/** The plain text of a block's inline content (a heading's words), without what a comparison removed. */
export const inlineText = (content: Array<BlockNode | InlineNode> | undefined): string =>
  (content ?? [])
    .map((node) => {
      if (!isInline(node)) {
        return inlineText(node.content)
      }

      if (node.marks?.some((mark) => mark.type === 'diffDelete')) {
        return ''
      }

      if (node.type === 'text') {
        return node.text
      }

      return node.type === 'reference' ? [node.attrs.label, node.attrs.section].filter(Boolean).join(' ') : ' '
    })
    .join('')

const referenceKey = (attrs: ReferenceAttrs): string => [attrs.kind, attrs.label, attrs.section ?? '', attrs.url ?? '', attrs.procedureId ?? '', attrs.assetId ?? ''].join('\u0000')

/**
 * Every reference in the document, once each, in the order they first
 * appear — the list of references under the text. What a comparison
 * removed is left out.
 */
export const collectReferences = (document: ProcedureDocument): ReferenceAttrs[] => {
  const found = new Map<string, ReferenceAttrs>()

  const walk = (nodes: Array<BlockNode | InlineNode> | undefined, removed: boolean): void => {
    for (const node of nodes ?? []) {
      if (isInline(node)) {
        if (node.type === 'reference' && !removed && !node.marks?.some((mark) => mark.type === 'diffDelete')) {
          const key = referenceKey(node.attrs)

          if (!found.has(key)) {
            found.set(key, node.attrs)
          }
        }

        continue
      }

      walk(node.content, removed || diffStatusOf(node) === 'removed')
    }
  }

  walk(document.content, false)

  return [...found.values()]
}

export interface OutlineEntry {
  id: string
  level: 2 | 3
  text: string
}

/** The document's headings, for the «on this page» list beside a long procedure. */
export const headingOutline = (document: ProcedureDocument): OutlineEntry[] =>
  (document.content ?? [])
    .filter((block) => block.type === 'heading' && typeof block.attrs?.id === 'string' && diffStatusOf(block) !== 'removed')
    .map((block): OutlineEntry => ({ id: block.attrs!.id!, level: block.attrs?.level === 3 ? 3 : 2, text: inlineText(block.content).trim() }))
    .filter((entry) => entry.text !== '')
