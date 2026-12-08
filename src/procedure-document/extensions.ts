import { Node, mergeAttributes, type Extensions } from '@tiptap/core'
import StarterKit from '@tiptap/starter-kit'
import { TableCell, TableHeader, TableKit } from '@tiptap/extension-table'
import UniqueID from '@tiptap/extension-unique-id'
import { Placeholder } from '@tiptap/extensions'
import { Fragment, Slice, type Node as ProseMirrorNode } from '@tiptap/pm/model'
import { newBlockId } from './types'

/**
 * The editor's schema (SIGN-2095, shared since SIGN-2105): exactly the
 * procedure document format the Proof service validates (backend/proof
 * docs/PROCEDURES.md, chapter 2) — no node, mark or attribute the service
 * does not know. Every block gets a fixed id from UniqueID; a block that is
 * split or pasted gets a new one, so ids stay unique and the comparison can
 * follow each block across versions.
 */
export const BLOCK_TYPES_WITH_ID = ['paragraph', 'heading', 'bulletList', 'orderedList', 'listItem', 'callout', 'procedureImage', 'table', 'tableRow', 'processMap'] as const

const ALLOWED_LINK = /^(https?:\/\/|mailto:)/i

/**
 * What a list item, a box and a table cell may hold: text and lists, as the
 * document format allows (pictures, tables, boxes and process maps stand on
 * their own between them). With StarterKit's `paragraph block*` a picture
 * inserted at the end of a list item landed inside it, and the service
 * refused the document; with the format's rule the editor puts it after.
 */
const TEXT_AND_LISTS = '(paragraph | bulletList | orderedList)'

/** A list item: StarterKit's, with the format's content (first a paragraph, then text and lists). */
export const ProcedureListItem = Node.create({
  name: 'listItem',
  content: `paragraph ${TEXT_AND_LISTS}*`,
  defining: true,
  parseHTML() {
    return [{ tag: 'li' }]
  },
  renderHTML({ HTMLAttributes }) {
    return ['li', mergeAttributes(HTMLAttributes), 0]
  },
  addKeyboardShortcuts() {
    return {
      Enter: () => this.editor.commands.splitListItem(this.name),
      Tab: () => this.editor.commands.sinkListItem(this.name),
      'Shift-Tab': () => this.editor.commands.liftListItem(this.name),
    }
  },
})

/** Table cells with the format's content. */
const ProcedureTableCell = TableCell.extend({ content: `${TEXT_AND_LISTS}+` })
const ProcedureTableHeader = TableHeader.extend({ content: `${TEXT_AND_LISTS}+` })

/** A highlighted box: important information, a warning or a danger. */
export const Callout = Node.create({
  name: 'callout',
  group: 'block',
  content: `${TEXT_AND_LISTS}+`,
  defining: true,
  addAttributes() {
    return {
      tone: {
        default: 'info',
        parseHTML: (element: HTMLElement) => element.getAttribute('data-tone') ?? 'info',
        renderHTML: (attributes: { tone: string }) => ({ 'data-tone': attributes.tone }),
      },
    }
  },
  parseHTML() {
    return [{ tag: 'aside[data-callout]' }]
  },
  renderHTML({ HTMLAttributes }) {
    return ['aside', mergeAttributes(HTMLAttributes, { 'data-callout': '' }), 0]
  },
})

/** A picture uploaded to the company: the document keeps its id, never a link (links are signed and short-lived). */
export const ProcedureImage = Node.create({
  name: 'procedureImage',
  group: 'block',
  atom: true,
  draggable: true,
  addAttributes() {
    return {
      assetId: { default: null },
      alt: { default: '' },
      caption: { default: '' },
    }
  },
  parseHTML() {
    return [{ tag: 'figure[data-procedure-image]', getAttrs: (element: HTMLElement) => ({ assetId: element.getAttribute('data-asset-id'), alt: element.getAttribute('data-alt') ?? '', caption: element.getAttribute('data-caption') ?? '' }) }]
  },
  renderHTML({ node }) {
    return ['figure', { 'data-procedure-image': '', 'data-asset-id': node.attrs.assetId, 'data-alt': node.attrs.alt, 'data-caption': node.attrs.caption }]
  },
})

/** A process map: steps, decisions and who is responsible, edited as structured steps. */
export const ProcessMap = Node.create({
  name: 'processMap',
  group: 'block',
  atom: true,
  draggable: true,
  addAttributes() {
    return {
      steps: {
        default: [],
        parseHTML: (element: HTMLElement) => {
          try {
            return JSON.parse(element.getAttribute('data-steps') ?? '[]') as unknown
          } catch {
            return []
          }
        },
        renderHTML: (attributes: { steps: unknown }) => ({ 'data-steps': JSON.stringify(attributes.steps ?? []) }),
      },
    }
  },
  parseHTML() {
    return [{ tag: 'div[data-process-map]' }]
  },
  renderHTML({ HTMLAttributes }) {
    return ['div', mergeAttributes(HTMLAttributes, { 'data-process-map': '' })]
  },
})

/** A reference in the text: law, another procedure, a web address or an attached file. */
export const Reference = Node.create({
  name: 'reference',
  group: 'inline',
  inline: true,
  atom: true,
  addAttributes() {
    return {
      kind: { default: 'url' },
      label: { default: '' },
      section: { default: null },
      url: { default: null },
      procedureId: { default: null },
      assetId: { default: null },
    }
  },
  parseHTML() {
    return [{
      tag: 'span[data-reference]',
      getAttrs: (element: HTMLElement) => ({
        kind: element.getAttribute('data-kind') ?? 'url',
        label: element.textContent ?? '',
        section: element.getAttribute('data-section'),
        url: element.getAttribute('data-url'),
        procedureId: element.getAttribute('data-procedure-id'),
        assetId: element.getAttribute('data-asset-id'),
      }),
    }]
  },
  renderHTML({ node }) {
    return ['span', {
      'data-reference': '',
      'data-kind': node.attrs.kind,
      'data-section': node.attrs.section,
      'data-url': node.attrs.url,
      'data-procedure-id': node.attrs.procedureId,
      'data-asset-id': node.attrs.assetId,
    }, node.attrs.label]
  },
  renderText({ node }) {
    return [node.attrs.label, node.attrs.section].filter(Boolean).join(' ')
  },
})

/**
 * The extensions, with the node views the page gives (pictures, process maps
 * and references are shown by Vue components; without them the schema alone
 * is enough, as in the tests). A placeholder given as a function is asked
 * each time it is shown.
 */
export const procedureExtensions = (options: { placeholder?: string | (() => string); nodeViews?: Partial<Record<'callout' | 'procedureImage' | 'processMap' | 'reference', Node>> } = {}): Extensions => [
  StarterKit.configure({
    heading: { levels: [2, 3] },
    listItem: false,
    code: false,
    codeBlock: false,
    blockquote: false,
    strike: false,
    horizontalRule: false,
    underline: false,
    link: {
      openOnClick: false,
      autolink: true,
      defaultProtocol: 'https',
      protocols: ['mailto'],
      isAllowedUri: (url: string) => ALLOWED_LINK.test(url),
      HTMLAttributes: { rel: 'noopener noreferrer nofollow', target: '_blank' },
    },
  }),
  ProcedureListItem,
  TableKit.configure({ table: { resizable: false }, tableCell: false, tableHeader: false }),
  ProcedureTableCell,
  ProcedureTableHeader,
  options.nodeViews?.procedureImage ?? ProcedureImage,
  options.nodeViews?.processMap ?? ProcessMap,
  options.nodeViews?.reference ?? Reference,
  options.nodeViews?.callout ?? Callout,
  UniqueID.configure({ types: [...BLOCK_TYPES_WITH_ID], attributeName: 'id', generateID: () => newBlockId() }),
  ...(options.placeholder ? [Placeholder.configure({ placeholder: options.placeholder })] : []),
]

const isFile = (node: ProseMirrorNode): boolean => node.type.name === 'procedureImage' || (node.type.name === 'reference' && node.attrs.kind === 'file')

/** The fragment without pictures and file references; the same fragment when it has none. */
const withoutFiles = (fragment: Fragment): Fragment => {
  let found = false

  fragment.descendants((node) => {
    found ||= isFile(node)

    return !found
  })

  if (!found) {
    return fragment
  }

  const kept: ProseMirrorNode[] = []

  fragment.forEach((node) => {
    if (node.type.name === 'procedureImage') {
      return
    }

    if (isFile(node)) {
      const text = [node.attrs.label, node.attrs.section].filter(Boolean).join(' ')

      if (text !== '') {
        kept.push(node.type.schema.text(text, node.marks))
      }

      return
    }

    const content = withoutFiles(node.content)

    if (content === node.content) {
      kept.push(node)

      return
    }

    // A container that held only a picture (a table cell) gets the empty paragraph it needs.
    kept.push(node.type.validContent(content) ? node.copy(content) : (node.type.createAndFill(node.attrs, content, node.marks) ?? node.copy(content)))
  })

  return Fragment.fromArray(kept)
}

/**
 * What is pasted into an editor that cannot store files (no `upload`,
 * SIGN-2105): pictures are left out, and a reference to an attached file
 * becomes its words. Pasting from another procedure brings no file the
 * document cannot have. A paste without files is left as it is.
 */
export const sliceWithoutFiles = (slice: Slice): Slice => {
  const content = withoutFiles(slice.content)

  return content === slice.content ? slice : new Slice(content, slice.openStart, slice.openEnd)
}
