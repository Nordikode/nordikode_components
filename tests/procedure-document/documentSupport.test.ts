import { describe, expect, it } from 'vitest'
import { changeCount, changeSegments, collectReferences, headingOutline, inlineText, nestedAdditionsAndRemovals } from '../../src/procedure-document/diffView'
import { fitWithin, renameFor } from '../../src/procedure-document/imageResize'
import { INSERT_ITEMS, filterInsertItems } from '../../src/procedure-document/slashMenu'
import { asDocument, emptyDocument, type BlockNode, type DiffStatus, type ProcedureDocument } from '../../src/procedure-document/types'

// The rules the view and the editor are built on (SIGN-2095, moved here from
// Proof in SIGN-2105): how a comparison folds, what a document refers to and
// which headings it has, how a picture is made smaller, and what the «/»
// menu offers.

const paragraph = (id: string, text: string, diff?: DiffStatus): BlockNode => ({
  type: 'paragraph',
  attrs: { id, ...(diff ? { diff } : {}) },
  content: [{ type: 'text', text }],
})

const heading = (id: string, text: string): BlockNode => ({ type: 'heading', attrs: { id, level: 2 }, content: [{ type: 'text', text }] })

const doc = (...content: BlockNode[]): ProcedureDocument => ({ type: 'doc', content })

describe('changeSegments', () => {
  it('folds what did not change and keeps the section heading of the next change open', () => {
    const segments = changeSegments(doc(paragraph('a', 'Purpose'), heading('h', 'Securing'), paragraph('b', 'Old rule'), paragraph('c', 'New rule', 'added'), paragraph('d', 'Tail')), true)

    expect(segments.map((segment) => segment.kind)).toEqual(['fold', 'context', 'fold', 'change', 'fold'])
    expect(segments[1]).toMatchObject({ kind: 'context', key: 'h' })
    expect(segments[3]).toMatchObject({ kind: 'change', status: 'added', index: 0 })
    expect(changeCount(segments)).toBe(1)
  })

  it('needs no context when the change is itself a heading', () => {
    const changedHeading: BlockNode = { ...heading('h2', 'New section'), attrs: { id: 'h2', level: 2, diff: 'changed' } }
    const segments = changeSegments(doc(heading('h1', 'First'), paragraph('a', 'Text'), changedHeading), true)

    expect(segments.map((segment) => segment.kind)).toEqual(['fold', 'change'])
  })

  it('shows everything when nothing is folded, and counts the changes in order', () => {
    const segments = changeSegments(doc(paragraph('a', 'One', 'removed'), paragraph('b', 'Two'), paragraph('c', 'Three', 'changed')), false)

    expect(segments.map((segment) => segment.kind)).toEqual(['change', 'plain', 'change'])
    expect(segments.filter((segment) => segment.kind === 'change').map((segment) => (segment.kind === 'change' ? segment.index : -1))).toEqual([0, 1])
  })
})

describe('document helpers', () => {
  it('reads the text without what a comparison removed', () => {
    expect(
      inlineText([
        { type: 'text', text: 'Use ' },
        { type: 'text', text: 'a harness', marks: [{ type: 'diffDelete' }] },
        { type: 'text', text: 'fall protection', marks: [{ type: 'diffInsert' }] },
      ]),
    ).toBe('Use fall protection')
  })

  it('lists each reference once, in order, and leaves out removed ones', () => {
    const law = { type: 'reference' as const, attrs: { kind: 'law' as const, label: 'Working Environment Act', section: '§ 3-1' } }
    const document = doc(
      { type: 'paragraph', attrs: { id: 'a' }, content: [law, { type: 'text', text: ' and ' }, law] },
      { type: 'paragraph', attrs: { id: 'b', diff: 'removed' }, content: [{ type: 'reference', attrs: { kind: 'url', label: 'Old page', url: 'https://example.com' } }] },
    )

    expect(collectReferences(document)).toEqual([law.attrs])
  })

  it('gives the outline of the headings', () => {
    expect(headingOutline(doc(heading('h1', 'Purpose'), paragraph('p', 'Text'), { type: 'heading', attrs: { id: 'h2', level: 3 }, content: [{ type: 'text', text: 'Detail' }] }))).toEqual([
      { id: 'h1', level: 2, text: 'Purpose' },
      { id: 'h2', level: 3, text: 'Detail' },
    ])
  })

  it('reads anything that is not a document as an empty one, and starts a new one with a paragraph', () => {
    expect(asDocument(null)).toEqual({ type: 'doc', content: [] })
    expect(asDocument({ type: 'paragraph' })).toEqual({ type: 'doc', content: [] })
    expect(asDocument(doc(paragraph('a', 'Kept')))).toEqual(doc(paragraph('a', 'Kept')))
    expect(emptyDocument().content).toEqual([{ type: 'paragraph', attrs: { id: expect.stringMatching(/^[A-Za-z0-9_-]{1,80}$/) } }])
  })
})

describe('nestedAdditionsAndRemovals', () => {
  it('counts items, rows and steps added or removed inside a changed block', () => {
    const document: ProcedureDocument = {
      type: 'doc',
      content: [
        {
          type: 'bulletList',
          attrs: { id: 'l', diff: 'changed' },
          content: [
            { type: 'listItem', attrs: { id: 'a' }, content: [paragraph('a-p', 'Kept')] },
            { type: 'listItem', attrs: { id: 'b', diff: 'added' }, content: [paragraph('b-p', 'New rule')] },
          ],
        },
        { type: 'processMap', attrs: { id: 'pm', diff: 'changed', steps: [{ id: 's1', kind: 'step', title: 'Old', diff: 'removed' }] } },
        paragraph('top', 'A new top-level paragraph is counted by the service', 'added'),
      ],
    }

    expect(nestedAdditionsAndRemovals(document)).toEqual({ added: 1, removed: 1 })
  })
})

describe('pictures', () => {
  it('makes the longest side fit and never enlarges', () => {
    expect(fitWithin(4000, 3000, 2560)).toEqual({ width: 2560, height: 1920 })
    expect(fitWithin(1200, 800, 2560)).toEqual({ width: 1200, height: 800 })
  })

  it('gives the file the extension of its new type', () => {
    expect(renameFor('IMG_0042.HEIC.jpeg', 'image/jpeg')).toBe('IMG_0042.HEIC.jpg')
    expect(renameFor('drawing.png', 'image/png')).toBe('drawing.png')
  })
})

describe('the «/» menu', () => {
  const describeItem = (item: { kind: string }) => ({ label: item.kind === 'table' ? 'Tabell' : item.kind, hint: item.kind === 'image' ? 'Last opp fra mobil' : '' })

  it('shows every block for a bare slash and filters by name or hint, accents ignored', () => {
    expect(filterInsertItems('', describeItem)).toHaveLength(INSERT_ITEMS.length)
    expect(filterInsertItems('tab', describeItem).map((item) => item.kind)).toEqual(['table'])
    expect(filterInsertItems('MOBIL', describeItem).map((item) => item.kind)).toEqual(['image'])
  })

  it('offers only the blocks the editor has: no picture where nothing can be stored', () => {
    const withoutPictures = INSERT_ITEMS.filter((item) => item.kind !== 'image')

    expect(filterInsertItems('', describeItem, withoutPictures).map((item) => item.kind)).not.toContain('image')
    expect(filterInsertItems('mobil', describeItem, withoutPictures)).toEqual([])
  })
})
