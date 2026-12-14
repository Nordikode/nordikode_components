// @vitest-environment happy-dom
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { h } from 'vue'
import ProcedureComparison from '../../src/procedure-document/ProcedureComparison.vue'
import ProcedureDocumentView from '../../src/procedure-document/ProcedureDocumentView.vue'
import ProcedureEditor from '../../src/procedure-document/ProcedureEditor.vue'
import ProcedureInline from '../../src/procedure-document/ProcedureInline'
import { procedureDocumentTexts } from '../../src/procedure-document/procedureDocumentTexts'
import type { BlockNode, ProcedureDocument, ProcedureDocumentAsset, ProcedureDocumentReferenceTarget } from '../../src/procedure-document/types'
import { installBrowserStubs, mountComponent, settle, unmountAll } from '../contacts/support'

// The procedure document's view, comparison and editor (SIGN-2105), shared by
// Proof and Backoffice. What is guarded: the texts follow the locale the app
// gives, a reference to another procedure leads where the app's resolver
// says (and is plain text without one), and the editor offers pictures and
// attachments only when the app gives it somewhere to store them.

beforeAll(() => {
  installBrowserStubs()

  if (typeof Element.prototype.animate !== 'function') {
    Element.prototype.animate = (() => ({ finished: Promise.resolve(), cancel() {}, onfinish: null })) as never
  }
})

afterEach(unmountAll)

const reference = (procedureId: string): BlockNode => ({
  type: 'paragraph',
  attrs: { id: `ref-${procedureId}` },
  content: [
    { type: 'text', text: 'See ' },
    { type: 'reference', attrs: { kind: 'procedure', label: 'Old title', procedureId } },
  ],
})

const document: ProcedureDocument = {
  type: 'doc',
  content: [
    { type: 'heading', attrs: { id: 'h1', level: 2 }, content: [{ type: 'text', text: 'Formål' }] },
    { type: 'callout', attrs: { id: 'c1', tone: 'warning' }, content: [{ type: 'paragraph', attrs: { id: 'c1p' }, content: [{ type: 'text', text: 'Stopp om det er usikkert.' }] }] },
    reference('p-2'),
    reference('p-3'),
  ],
}

const targets: ProcedureDocumentReferenceTarget[] = [
  { id: 'p-2', number: '2.1', title: 'Arbeid i høyden', status: 'PUBLISHED', available: true },
  { id: 'p-3', number: '2.2', title: 'Varme arbeider', status: 'ARCHIVED', available: false },
]

describe('ProcedureDocumentView', () => {
  it('shows the document in the language it is given', async () => {
    const view = mountComponent(ProcedureDocumentView, { document, references: targets, locale: 'no' })
    await settle()
    const no = procedureDocumentTexts('no')

    expect(view.host.querySelector('h2#procedure-section-h1')?.textContent).toContain('Formål')
    expect(view.host.querySelector('.procedure-callout--warning .procedure-callout__label')?.textContent).toBe(no.callout.tones.warning)
    expect(view.host.querySelector('.procedure-ref--unavailable')?.getAttribute('title')).toBe(no.reference.unavailable)
  })

  it('leads a reference where the resolver says, and routes a plain click through the app', async () => {
    const navigate = vi.fn((event: MouseEvent) => event.preventDefault())
    const procedureLink = vi.fn((procedureId: string) => ({ href: `/procedures/${procedureId}`, navigate }))
    const view = mountComponent(ProcedureDocumentView, { document, references: targets, locale: 'en', procedureLink })
    await settle()

    const link = view.host.querySelector<HTMLAnchorElement>('a.procedure-ref--procedure')

    expect(link?.getAttribute('href')).toBe('/procedures/p-2')
    expect(link?.textContent).toContain('2.1 Arbeid i høyden')
    expect(procedureLink).toHaveBeenCalledWith('p-2')
    // The unavailable one is never a link.
    expect(view.host.querySelectorAll('a.procedure-ref')).toHaveLength(1)

    link?.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, button: 0 }))
    expect(navigate).toHaveBeenCalledTimes(1)

    // A click with a modifier key is the browser's: a new tab, no routing.
    link?.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, button: 0, ctrlKey: true }))
    expect(navigate).toHaveBeenCalledTimes(1)
  })

  it('shows a reference to a procedure as text when the app gives no resolver', async () => {
    const view = mountComponent(ProcedureDocumentView, { document, references: targets })
    await settle()

    expect(view.host.querySelector('a.procedure-ref')).toBeNull()
    expect(view.host.querySelector('span.procedure-ref--procedure:not(.procedure-ref--unavailable)')?.textContent).toContain('2.1 Arbeid i høyden')
  })

  it('gives what comes after the text the document’s context', async () => {
    const procedureLink = (procedureId: string) => ({ href: `/procedures/${procedureId}` })
    const view = mountComponent(ProcedureDocumentView, { document: { type: 'doc', content: [] }, references: targets, procedureLink }, [], {
      after: () => h(ProcedureInline, { content: [{ type: 'reference', attrs: { kind: 'procedure', label: 'x', procedureId: 'p-2' } }] }),
    })
    await settle()

    expect(view.host.querySelector('a.procedure-ref')?.getAttribute('href')).toBe('/procedures/p-2')
  })
})

describe('ProcedureComparison', () => {
  const unchanged = (count: number): BlockNode[] => Array.from({ length: count }, (_, index) => ({ type: 'paragraph', attrs: { id: `u${index}` }, content: [{ type: 'text', text: `Uendret ${index}` }] }))

  it('labels the changes and counts the folded sections in the language’s plural forms', async () => {
    const comparison: ProcedureDocument = {
      type: 'doc',
      content: [...unchanged(2), { type: 'paragraph', attrs: { id: 'n', diff: 'added' }, content: [{ type: 'text', text: 'Ny regel' }] }, ...unchanged(5)],
    }
    const view = mountComponent(ProcedureComparison, { document: comparison, locale: 'pl' })
    await settle()
    const pl = procedureDocumentTexts('pl')

    expect(view.host.querySelector('.procedure-change--added .procedure-change__tag')?.textContent).toBe(pl.diff.block.added)
    expect([...view.host.querySelectorAll('.procedure-fold__summary')].map((summary) => summary.textContent?.trim())).toEqual([
      pl.diff.fold.few?.replace('{count}', '2'),
      pl.diff.fold.many?.replace('{count}', '5'),
    ])
  })

  it('tags an added item and a removed row with a word, and a removed row is one cell across the table', async () => {
    const cell = (type: 'tableCell' | 'tableHeader', text: string): BlockNode => ({ type, content: [{ type: 'paragraph', content: [{ type: 'text', text }] }] })
    const comparison: ProcedureDocument = {
      type: 'doc',
      content: [
        {
          type: 'bulletList',
          attrs: { id: 'l', diff: 'changed' },
          content: [
            { type: 'listItem', attrs: { id: 'l1' }, content: [{ type: 'paragraph', attrs: { id: 'l1p' }, content: [{ type: 'text', text: 'Hjelm' }] }] },
            { type: 'listItem', attrs: { id: 'l2', diff: 'added' }, content: [{ type: 'paragraph', attrs: { id: 'l2p' }, content: [{ type: 'text', text: 'Sele' }] }] },
          ],
        },
        {
          type: 'table',
          attrs: { id: 't', diff: 'changed' },
          content: [
            { type: 'tableRow', attrs: { id: 'r0' }, content: [cell('tableHeader', 'Utstyr'), cell('tableHeader', 'Ansvarlig'), cell('tableHeader', 'Når')] },
            { type: 'tableRow', attrs: { id: 'r1', diff: 'removed' }, content: [cell('tableCell', 'Stige'), cell('tableCell', 'Formann'), cell('tableCell', 'Daglig')] },
          ],
        },
      ],
    }
    const view = mountComponent(ProcedureComparison, { document: comparison, locale: 'no' })
    await settle()
    const no = procedureDocumentTexts('no')

    expect(view.host.querySelector('li.is-added .procedure-doc__nested-tag')?.textContent?.trim()).toBe(no.diff.tag.item.added)
    const row = view.host.querySelector<HTMLTableCellElement>('tr.is-removed td.procedure-table__whole-row')
    expect(row?.colSpan).toBe(3)
    expect(row?.querySelector('.procedure-doc__nested-tag')?.textContent?.trim()).toBe(no.diff.tag.row.removed)
    expect(row?.querySelector('del')?.textContent).toBe('Stige · Formann · Daglig')
  })
})

describe('ProcedureEditor', () => {
  /** TipTap starts the editor in a task of its own (`create`). */
  const started = async (): Promise<void> => {
    await new Promise((resolve) => setTimeout(resolve, 0))
    await settle()
  }

  const asset: ProcedureDocumentAsset = { id: 'a-1', kind: 'IMAGE', name: 'tak.gif', mimeType: 'image/gif', bytes: 10, width: 4, height: 4, url: null }

  const chooseFile = async (host: HTMLElement): Promise<void> => {
    const input = host.querySelector<HTMLInputElement>('input[type="file"]')!
    Object.defineProperty(input, 'files', { configurable: true, value: [new File(['GIF89a'], 'tak.gif', { type: 'image/gif' })] })
    input.dispatchEvent(new Event('change'))
    await settle()
  }

  const kindsInReferenceDialog = async (host: HTMLElement): Promise<string[]> => {
    host.querySelector<HTMLButtonElement>('[data-testid="editor-insert-reference"]')!.click()
    await settle()

    return [...document_().querySelectorAll('.reference-dialog__kinds .v-btn')].map((button) => button.textContent?.trim() ?? '')
  }

  const document_ = (): Document => globalThis.document

  it('starts from the document, reports it as ready, and stores a picture through upload', async () => {
    const upload = vi.fn(async () => asset)
    const editor = mountComponent(ProcedureEditor, { initial: document, locale: 'en', upload }, ['ready', 'asset', 'error'])
    await started()

    expect(editor.emitted('ready')).toHaveLength(1)
    expect((editor.emitted('ready')[0]?.[0] as ProcedureDocument).content?.[0]).toMatchObject({ type: 'heading', attrs: { id: 'h1' } })
    expect(editor.host.querySelector('[data-testid="editor-insert-image"]')).not.toBeNull()

    await chooseFile(editor.host)

    expect(upload).toHaveBeenCalledWith(expect.any(Blob), 'tak.gif', 'IMAGE')
    expect(editor.emitted('asset')).toEqual([[asset]])
    expect(editor.emitted('error')).toEqual([])
  })

  it('draws its blocks in the language it is given, inside the text TipTap renders', async () => {
    const editor = mountComponent(ProcedureEditor, { initial: document, locale: 'no', references: targets })
    await started()
    const no = procedureDocumentTexts('no')

    expect(editor.host.querySelector('.procedure-editor-callout__kind')?.textContent?.trim()).toBe(no.callout.tones.warning)
    expect(editor.host.querySelector('.procedure-editor-ref .procedure-ref__label')?.textContent).toBe('2.1 Arbeid i høyden')
    expect(editor.host.querySelector('[data-testid="editor-insert-table"]')?.textContent?.trim()).toBe(no.editor.insert.table.label)
  })

  it('says what failed when upload refuses, and leaves showing it to the app', async () => {
    const cause = new Error('too large')
    const editor = mountComponent(ProcedureEditor, { initial: document, locale: 'sv', upload: vi.fn(async () => Promise.reject(cause)) }, ['asset', 'error'])
    await settle()

    await chooseFile(editor.host)

    expect(editor.emitted('error')).toEqual([[procedureDocumentTexts('sv').editor.uploadError, cause]])
    expect(editor.emitted('asset')).toEqual([])
  })

  it('offers no picture and no attachment without upload', async () => {
    const editor = mountComponent(ProcedureEditor, { initial: document, locale: 'en' })
    await settle()
    const en = procedureDocumentTexts('en')

    expect(editor.host.querySelector('[data-testid="editor-insert-image"]')).toBeNull()
    expect(editor.host.querySelector('input[type="file"]')).toBeNull()
    expect(await kindsInReferenceDialog(editor.host)).toEqual([en.reference.kindNames.law, en.reference.kindNames.procedure, en.reference.kindNames.url])
  })

  it('offers an attachment on a reference when it can store one', async () => {
    const editor = mountComponent(ProcedureEditor, { initial: document, locale: 'en', upload: vi.fn(async () => asset) })
    await settle()

    expect(await kindsInReferenceDialog(editor.host)).toContain(procedureDocumentTexts('en').reference.kindNames.file)
  })

  it('edits a process map in place: a new map opens with a first step, and «Ferdig» keeps the steps in the document', async () => {
    const editor = mountComponent(ProcedureEditor, { initial: document, locale: 'no' }, ['change'])
    await started()
    const no = procedureDocumentTexts('no')

    editor.host.querySelector<HTMLButtonElement>('[data-testid="editor-insert-process"]')!.click()
    await started()

    const steps = editor.host.querySelector('[data-testid="process-steps-editor"]')
    expect(steps).not.toBeNull()
    expect(steps?.querySelector<HTMLInputElement>('[data-testid="process-step-0"] .process-steps__title input')?.value).toBe(no.processEditor.firstStep)

    steps!.querySelector<HTMLButtonElement>('[data-testid="process-steps-add"]')!.click()
    await settle()
    expect(steps?.querySelector<HTMLInputElement>('[data-testid="process-step-1"] .process-steps__title input')?.value).toBe(no.processEditor.newStep)

    editor.host.querySelector<HTMLButtonElement>('[data-testid="process-map-done"]')!.click()
    await settle()

    expect(editor.host.querySelector('[data-testid="process-steps-editor"]')).toBeNull()
    const saved = editor.emitted('change').at(-1)?.[0] as ProcedureDocument
    const map = saved.content?.find((block) => block.type === 'processMap')
    expect((map?.attrs?.steps as Array<{ title: string }>).map((step) => step.title)).toEqual([no.processEditor.firstStep, no.processEditor.newStep])
  })

  it('puts the toolbar in the band the page names, where the arrow keys still move between its buttons', async () => {
    const band = globalThis.document.createElement('div')
    band.id = 'procedure-band'
    globalThis.document.body.appendChild(band)

    const editor = mountComponent(ProcedureEditor, { initial: document, locale: 'en', toolbarTarget: '#procedure-band' })
    await started()

    const toolbar = band.querySelector<HTMLElement>('[data-testid="editor-toolbar"]')
    expect(toolbar?.classList.contains('procedure-editor__toolbar--band')).toBe(true)
    expect(editor.host.querySelector('[data-testid="editor-toolbar"]')).toBeNull()

    const buttons = [...toolbar!.querySelectorAll<HTMLButtonElement>('button:not([disabled])')]
    buttons[0]!.focus()
    buttons[0]!.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true }))
    expect(globalThis.document.activeElement).toBe(buttons[1])

    band.remove()
  })

  it('says under the text how to insert, paste and upload, and leaves out pictures when it cannot store them', async () => {
    const en = procedureDocumentTexts('en')
    const withFiles = mountComponent(ProcedureEditor, { initial: document, locale: 'en', upload: vi.fn(async () => asset) })
    const withoutFiles = mountComponent(ProcedureEditor, { initial: document, locale: 'en' })
    await settle()

    expect(withFiles.host.querySelector('[data-testid="editor-hint"]')?.textContent).toBe(en.editor.hint)
    expect(withoutFiles.host.querySelector('[data-testid="editor-hint"]')?.textContent).toBe(en.editor.hintWithoutFiles)
  })
})
