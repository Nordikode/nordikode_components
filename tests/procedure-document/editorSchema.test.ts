// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest'
import { Editor } from '@tiptap/core'
import { BLOCK_TYPES_WITH_ID, procedureExtensions, sliceWithoutFiles } from '../../src/procedure-document/extensions'
import { cleanWordHtml } from '../../src/procedure-document/wordPaste'
import type { BlockNode, ProcedureDocument } from '../../src/procedure-document/types'

// The editor's schema is the service's document format: a document from the
// service goes in and comes out with the same ids, new blocks get ids of
// their own, and nothing the service does not know is produced.

let editor: Editor | null = null

afterEach(() => {
  editor?.destroy()
  editor = null
})

const serviceDocument: ProcedureDocument = {
  type: 'doc',
  content: [
    { type: 'heading', attrs: { id: 'h1', level: 2 }, content: [{ type: 'text', text: 'Purpose' }] },
    { type: 'paragraph', attrs: { id: 'p1' }, content: [
      { type: 'text', text: 'See ' },
      { type: 'reference', attrs: { kind: 'law', label: 'Working Environment Act', section: '§ 3-1', url: 'https://example.org' } },
    ] },
    { type: 'callout', attrs: { id: 'c1', tone: 'warning' }, content: [{ type: 'paragraph', attrs: { id: 'c1p' }, content: [{ type: 'text', text: 'Stop if unsafe.' }] }] },
    { type: 'bulletList', attrs: { id: 'l1' }, content: [{ type: 'listItem', attrs: { id: 'li1' }, content: [{ type: 'paragraph', attrs: { id: 'li1p' }, content: [{ type: 'text', text: 'One' }] }] }] },
    { type: 'procedureImage', attrs: { id: 'img', assetId: '11111111-1111-4111-8111-111111111111', alt: 'Roof', caption: 'Harness' } },
    { type: 'table', attrs: { id: 't1' }, content: [{ type: 'tableRow', attrs: { id: 'r1' }, content: [{ type: 'tableHeader', attrs: { colspan: 1, rowspan: 1, colwidth: null }, content: [{ type: 'paragraph', attrs: { id: 'th1' }, content: [{ type: 'text', text: 'Risk' }] }] }] }] },
    { type: 'processMap', attrs: { id: 'm1', steps: [{ id: 's1', kind: 'step', title: 'Plan' }] } },
  ],
}

const walk = (nodes: Array<BlockNode | { type: string; attrs?: Record<string, unknown>; content?: unknown[] }>, visit: (node: { type: string; attrs?: Record<string, unknown> }) => void): void => {
  nodes.forEach((node) => {
    visit(node as { type: string; attrs?: Record<string, unknown> })
    walk(((node as { content?: unknown[] }).content ?? []) as Array<{ type: string }>, visit)
  })
}

const ids = (document: ProcedureDocument): string[] => {
  const out: string[] = []
  walk(document.content ?? [], (node) => {
    if ((BLOCK_TYPES_WITH_ID as readonly string[]).includes(node.type)) {
      out.push(String(node.attrs?.id ?? ''))
    }
  })

  return out
}

describe('the editor schema', () => {
  it('keeps every block of a document from the service, with its id', () => {
    editor = new Editor({ extensions: procedureExtensions(), content: serviceDocument })
    const json = editor.getJSON() as ProcedureDocument

    expect(ids(json)).toEqual(['h1', 'p1', 'c1', 'c1p', 'l1', 'li1', 'li1p', 'img', 't1', 'r1', 'th1', 'm1'])
    expect(json.content?.map((block) => block.type)).toEqual(['heading', 'paragraph', 'callout', 'bulletList', 'procedureImage', 'table', 'processMap'])
    expect(json.content?.[1]?.content?.[1]).toMatchObject({ type: 'reference', attrs: { kind: 'law', label: 'Working Environment Act', section: '§ 3-1' } })
    expect(json.content?.[4]?.attrs).toMatchObject({ assetId: '11111111-1111-4111-8111-111111111111', alt: 'Roof', caption: 'Harness' })
    expect(json.content?.[6]?.attrs?.steps).toEqual([{ id: 's1', kind: 'step', title: 'Plan' }])
  })

  it('gives new blocks an id, and a split block a new one, so every id stays unique', () => {
    editor = new Editor({ extensions: procedureExtensions(), content: { type: 'doc', content: [{ type: 'paragraph', attrs: { id: 'only' }, content: [{ type: 'text', text: 'Before after' }] }] } })

    // Split the paragraph in the middle, as Enter does.
    editor.chain().setTextSelection(8).splitBlock().run()
    editor.commands.insertContentAt(editor.state.doc.content.size, { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'New' }] })

    const all = ids(editor.getJSON() as ProcedureDocument)

    // The two halves, the heading and the empty paragraph the editor keeps last to write on in.
    expect(all.length).toBeGreaterThanOrEqual(3)
    expect(new Set(all).size).toBe(all.length)
    expect(all[0]).toBe('only')
    all.forEach((id) => expect(id).toMatch(/^[A-Za-z0-9_-]{1,80}$/))
  })

  it('makes no links other than web and mail addresses', () => {
    editor = new Editor({ extensions: procedureExtensions(), content: '<p><a href="javascript:alert(1)">bad</a> <a href="https://example.org">good</a></p>' })
    const text = JSON.stringify(editor.getJSON())

    expect(text).not.toContain('javascript:')
    expect(text).toContain('https://example.org')
  })
})

describe('pasting from Word', () => {
  it('turns Word list paragraphs into nested lists without the markers', () => {
    const word = `<html xmlns:o="urn:schemas-microsoft-com:office:office"><body>
      <p class=MsoNormal>Purpose<o:p></o:p></p>
      <p class=MsoListParagraphCxSpFirst style='mso-list:l0 level1 lfo1'><span style='mso-list:Ignore'>·<span>&nbsp;&nbsp;</span></span>Check the scaffolding</p>
      <p class=MsoListParagraphCxSpMiddle style='mso-list:l0 level2 lfo1'><span style='mso-list:Ignore'>o<span>&nbsp;</span></span>Every morning</p>
      <p class=MsoListParagraphCxSpLast style='mso-list:l0 level1 lfo1'><span style='mso-list:Ignore'>·<span>&nbsp;</span></span>Wear a harness</p>
      <p class=MsoListParagraph style='mso-list:l1 level1 lfo2'><span style='mso-list:Ignore'>1.<span>&nbsp;</span></span>First step</p>
    </body></html>`

    const html = cleanWordHtml(word)

    expect(html).toContain('<p>Purpose</p>')
    expect(html).not.toContain('mso-')
    expect(html).not.toContain('·')
    expect(html).toMatch(/<ul><li><p>Check the scaffolding<\/p><ul><li><p>Every morning<\/p><\/li><\/ul><\/li><li><p>Wear a harness<\/p><\/li><\/ul>/)
    expect(html).toMatch(/<ol><li><p>First step<\/p><\/li><\/ol>/)
  })

  it('leaves other HTML as it was', () => {
    expect(cleanWordHtml('<p>Plain <b>text</b></p>')).toBe('<p>Plain <b>text</b></p>')
  })
})

describe('pasting into an editor without files', () => {
  const withFiles: ProcedureDocument = {
    type: 'doc',
    content: [
      { type: 'paragraph', attrs: { id: 'p1' }, content: [
        { type: 'text', text: 'See ' },
        { type: 'reference', attrs: { kind: 'file', label: 'Data sheet', assetId: '22222222-2222-4222-8222-222222222222' } },
        { type: 'text', text: ' and ' },
        { type: 'reference', attrs: { kind: 'law', label: 'Working Environment Act', section: '§ 3-1' } },
      ] },
      { type: 'procedureImage', attrs: { id: 'img', assetId: '11111111-1111-4111-8111-111111111111', alt: 'Roof', caption: 'Harness' } },
      { type: 'table', attrs: { id: 't1' }, content: [{ type: 'tableRow', attrs: { id: 'r1' }, content: [
        { type: 'tableCell', attrs: { colspan: 1, rowspan: 1, colwidth: null }, content: [{ type: 'procedureImage', attrs: { id: 'img2', assetId: '33333333-3333-4333-8333-333333333333', alt: '', caption: '' } }] },
      ] }] },
    ],
  }

  it('leaves out pictures, turns a file reference into its words and keeps the rest', () => {
    editor = new Editor({ extensions: procedureExtensions(), content: withFiles })
    const slice = sliceWithoutFiles(editor.state.doc.slice(0, editor.state.doc.content.size))
    const json = slice.content.toJSON() as BlockNode[]
    const text = JSON.stringify(json)

    expect(text).not.toContain('procedureImage')
    expect(text).not.toContain('"kind":"file"')
    expect(json[0]?.content).toEqual([
      { type: 'text', text: 'See Data sheet and ' },
      { type: 'reference', attrs: expect.objectContaining({ kind: 'law', label: 'Working Environment Act', section: '§ 3-1' }) },
    ])
    // The cell that held only a picture keeps the paragraph a cell needs.
    expect(json[1]?.type).toBe('table')
    expect(JSON.stringify(json[1])).toContain('"type":"paragraph"')
  })

  it('hands back a paste without files as it was', () => {
    editor = new Editor({ extensions: procedureExtensions(), content: serviceDocument })
    const slice = editor.state.doc.slice(1, 9)

    expect(sliceWithoutFiles(slice)).toBe(slice)
  })
})

describe('what a list item and a table cell may hold', () => {
  const list: ProcedureDocument = {
    type: 'doc',
    content: [
      { type: 'bulletList', attrs: { id: 'ul' }, content: [
        { type: 'listItem', attrs: { id: 'li' }, content: [{ type: 'paragraph', attrs: { id: 'lip' }, content: [{ type: 'text', text: 'Fire extinguisher on site.' }] }] },
      ] },
    ],
  }

  it('puts a picture inserted at the end of a list item after the list, where the format allows it', () => {
    editor = new Editor({ extensions: procedureExtensions(), content: list })
    // The end of the item's text: where the cursor stands when the writer picks «Picture».
    editor.commands.setTextSelection(2 + 1 + 1 + 'Fire extinguisher on site.'.length)
    editor.commands.insertContent({ type: 'procedureImage', attrs: { assetId: '11111111-1111-4111-8111-111111111111', alt: '', caption: '' } })

    const json = editor.getJSON() as ProcedureDocument
    expect(json.content?.[0]?.type).toBe('bulletList')
    expect(JSON.stringify(json.content?.[0])).not.toContain('procedureImage')
    expect(json.content?.some((block) => block.type === 'procedureImage')).toBe(true)
  })

  it('keeps list items, boxes and table cells to text and lists, as the service checks them', () => {
    editor = new Editor({ extensions: procedureExtensions(), content: list })
    const { nodes } = editor.schema

    expect(nodes.listItem?.spec.content).toBe('paragraph (paragraph | bulletList | orderedList)*')
    expect(nodes.callout?.spec.content).toBe('(paragraph | bulletList | orderedList)+')
    expect(nodes.tableCell?.spec.content).toBe('(paragraph | bulletList | orderedList)+')
    expect(nodes.tableHeader?.spec.content).toBe('(paragraph | bulletList | orderedList)+')
  })

  it('still splits, sinks and lifts list items with Enter, Tab and Shift-Tab', () => {
    editor = new Editor({ extensions: procedureExtensions(), content: list })
    editor.commands.setTextSelection(2 + 1 + 1 + 'Fire extinguisher on site.'.length)

    expect(editor.commands.splitListItem('listItem')).toBe(true)
    expect((editor.getJSON() as ProcedureDocument).content?.[0]?.content).toHaveLength(2)
    expect(editor.commands.sinkListItem('listItem')).toBe(true)
    expect(editor.commands.liftListItem('listItem')).toBe(true)
  })
})
