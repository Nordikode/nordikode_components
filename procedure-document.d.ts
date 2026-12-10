import type { ComputedRef, MaybeRefOrGetter, PropType, VNodeChild } from 'vue'

/**
 * `@nordikode/components/procedure-document` (SIGN-2105): ONE implementation
 * of the procedure document — the reading view, the comparison between two
 * versions and the editor — for every app that shows or writes procedures
 * (Proof's procedures, Backoffice's procedure templates). The apps own their
 * data: where a document comes from, how it is saved, where its files are
 * stored (`upload`), where a reference to another procedure leads
 * (`procedureLink`).
 *
 * This file is maintained by hand, like `index.d.ts`, `floor-plan.d.ts` and
 * `contacts.d.ts`: the build does not write it. It is checked, though —
 * `npm run type-check` fails when the values declared here are not the ones
 * `src/procedure-document` exports
 * (`src/procedure-document/declarations.check.ts`). A type changed in the
 * source is changed here in the same pull request.
 */

/* ---------- The document (src/procedure-document/types.ts) ---------- */

/**
 * The procedure document format (backend proof docs/PROCEDURES.md, chapter
 * 2): a ProseMirror document of blocks with fixed ids. The service validates
 * it; the client reads it, edits it with TipTap and shows comparisons, where
 * blocks carry `attrs.diff` and text carries the marks `diffInsert` and
 * `diffDelete`.
 */
export type DiffStatus = 'added' | 'removed' | 'changed' | 'moved'

export interface DocMark {
  type: 'bold' | 'italic' | 'link' | 'diffInsert' | 'diffDelete'
  attrs?: { href?: string }
}

export interface ReferenceAttrs {
  kind: 'law' | 'procedure' | 'url' | 'file'
  label: string
  section?: string | null
  url?: string | null
  procedureId?: string | null
  assetId?: string | null
}

export type InlineNode =
  | { type: 'text'; text: string; marks?: DocMark[] }
  | { type: 'hardBreak'; marks?: DocMark[] }
  | { type: 'reference'; attrs: ReferenceAttrs; marks?: DocMark[] }

export interface ProcessStep {
  id: string
  kind: 'step' | 'decision' | 'end'
  title?: string
  description?: string
  responsible?: string
  noTarget?: string | null
  /** In a comparison only. */
  diff?: DiffStatus
  titleDiff?: Array<{ op: 'equal' | 'insert' | 'delete'; text: string }>
  descriptionDiff?: Array<{ op: 'equal' | 'insert' | 'delete'; text: string }>
  previousResponsible?: string
  previousKind?: string
  previousNoTarget?: string
}

export interface BlockAttrs {
  id?: string
  diff?: DiffStatus
  level?: 2 | 3
  start?: number
  tone?: 'info' | 'warning' | 'danger'
  assetId?: string
  alt?: string
  caption?: string
  previous?: { assetId?: string; alt?: string; caption?: string }
  steps?: ProcessStep[]
  colspan?: number
  rowspan?: number
  colwidth?: number[] | null
}

export interface BlockNode {
  type:
    | 'paragraph'
    | 'heading'
    | 'bulletList'
    | 'orderedList'
    | 'listItem'
    | 'callout'
    | 'procedureImage'
    | 'table'
    | 'tableRow'
    | 'tableHeader'
    | 'tableCell'
    | 'processMap'
  attrs?: BlockAttrs
  content?: Array<BlockNode | InlineNode>
}

export interface ProcedureDocument {
  type: 'doc'
  content?: BlockNode[]
}

/**
 * A file the document points at by id: a picture in the text or an attached
 * document. `url` is a signed, short-lived link the app's service gave with
 * the document; null when the reader may not fetch it.
 */
export type ProcedureDocumentAsset = {
  id: string
  kind: 'IMAGE' | 'DOCUMENT'
  name: string | null
  mimeType: string
  bytes: number
  width: number | null
  height: number | null
  url: string | null
}

/**
 * A procedure a reference in the text points at, as the reader may see it
 * today. `available` is false when it is not published or archived: the
 * reference is then shown, but not as a link.
 */
export type ProcedureDocumentReferenceTarget = {
  id: string
  number: string | null
  title: string
  /** The app's status for it (Proof: `DRAFT`, `PUBLISHED`, `ARCHIVED`). The components do not read it. */
  status?: string
  available: boolean
}

/** A procedure the writer can refer to: what the reference picker lists. */
export type ProcedureDocumentProcedureOption = {
  id: string
  number?: string | null
  title: string
}

/**
 * Where a reference to a procedure leads, given by the app (the package has
 * no router). `navigate` is called for a plain click — no modifier key, the
 * main button — so the app can route without loading the page; a click with
 * a modifier key is left to the browser and follows `href`. Null: the
 * reference is shown, but not as a link.
 */
export type ProcedureDocumentLink = { href: string; navigate?: (event: MouseEvent) => void } | null

export type ProcedureDocumentLinkResolver = (procedureId: string) => ProcedureDocumentLink

/** What `upload` is asked to store: a picture in the text (`IMAGE`) or a file a reference points at. */
export type ProcedureDocumentAssetKind = ProcedureDocumentAsset['kind']

/**
 * How the editor stores a file, given by the app (Proof: in the procedure's
 * files). A picture is made smaller before it is handed over. A rejection is
 * reported with the editor's `error` event.
 */
export type ProcedureDocumentUpload = (file: Blob, filename: string, kind: ProcedureDocumentAssetKind) => Promise<ProcedureDocumentAsset>

/** A document from the service (the scalar is typed loosely) as the format's type. */
export declare const asDocument: (value: unknown) => ProcedureDocument
/** A new block id: unique in the document and within the format's pattern. */
export declare const newBlockId: () => string
/** A document as the service's scalar takes it (the generated type is a loose record). */
export declare const documentInput: (document: ProcedureDocument) => Record<string, unknown>
/** An empty document, as the editor starts. */
export declare const emptyDocument: () => ProcedureDocument

/* ---------- Reading a document and a comparison (src/procedure-document/diffView.ts) ---------- */

/**
 * How a comparison is shown («changed since you read»): the changes stand
 * where they are in the text, and what did not change between them is
 * folded away. The heading of the section a change is in stays open.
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

export interface OutlineEntry {
  id: string
  level: 2 | 3
  text: string
}

export declare const diffStatusOf: (node: { attrs?: { diff?: DiffStatus } } | null | undefined) => DiffStatus | null
/** The document's top-level blocks as segments; with `fold`, every run of unchanged blocks becomes one fold. */
export declare const changeSegments: (document: ProcedureDocument, fold: boolean) => ChangeSegment[]
/** What was added or removed inside the blocks — an item in a list, a row in a table, a step in a process map. */
export declare const nestedAdditionsAndRemovals: (document: ProcedureDocument) => { added: number; removed: number }
/** How many top-level changes the segments hold. */
export declare const changeCount: (segments: ChangeSegment[]) => number
/** The plain text of a block's inline content (a heading's words), without what a comparison removed. */
export declare const inlineText: (content: Array<BlockNode | InlineNode> | undefined) => string
/** Every reference in the document, once each, in the order they first appear; what a comparison removed is left out. */
export declare const collectReferences: (document: ProcedureDocument) => ReferenceAttrs[]
/** The document's headings, for the «on this page» list beside a long procedure. */
export declare const headingOutline: (document: ProcedureDocument) => OutlineEntry[]

/* ---------- The texts (src/procedure-document/procedureDocumentTexts.ts) ---------- */

/** The forms of a text that depends on a count, by the language's plural categories (`Intl.PluralRules`). */
export type ProcedureDocumentPluralText = { other: string } & Partial<Record<'zero' | 'one' | 'two' | 'few' | 'many', string>>

/** What the «/» menu and the toolbar can put in the text. */
export type ProcedureDocumentInsertKind =
  | 'paragraph'
  | 'heading'
  | 'subheading'
  | 'bulletList'
  | 'orderedList'
  | 'calloutInfo'
  | 'calloutWarning'
  | 'calloutDanger'
  | 'image'
  | 'table'
  | 'processMap'
  | 'reference'

/**
 * The texts of the view and the editor: one file per language in
 * `src/procedure-document/texts/`, named after the language code. The files
 * are the list of languages; a language without a file gets English. A text
 * with a placeholder (`{label}`, `{number}`) is filled with
 * `fillProcedureDocumentText`; a counted text (`diff.fold`) is picked with
 * `pluralProcedureDocumentText`.
 */
export interface ProcedureDocumentTexts {
  common: {
    close: string
    cancel: string
    save: string
  }
  /** A comparison: the words for screen readers and the labels of the changes. */
  diff: {
    addedText: string
    removedText: string
    before: string
    now: string
    /** `{count}`: the unchanged sections folded away. */
    fold: ProcedureDocumentPluralText
    block: Record<DiffStatus | 'movedChanged', string>
    nested: Record<DiffStatus, string>
    row: Record<DiffStatus, string>
    /** The visible tag of an item or a row that was added or removed («Nytt punkt», «Ny rad»). */
    tag: {
      item: Record<'added' | 'removed', string>
      row: Record<'added' | 'removed', string>
    }
  }
  callout: {
    tones: Record<'info' | 'warning' | 'danger', string>
  }
  image: {
    missing: string
  }
  table: {
    label: string
  }
  process: {
    label: string
    /** `{kind}`, `{number}`. */
    stepLabel: string
    responsible: string
    yes: string
    /** `{number}`, `{title}`. */
    no: string
    kinds: Record<'step' | 'decision' | 'end', string>
    diff: Record<DiffStatus, string>
  }
  reference: {
    /** The short word on the chip. */
    kinds: Record<ReferenceAttrs['kind'], string>
    /** The name in the reference dialog. */
    kindNames: Record<ReferenceAttrs['kind'], string>
    unavailable: string
    newTitle: string
    editTitle: string
    kindLabel: string
    law: string
    lawHint: string
    section: string
    sectionHint: string
    lawUrl: string
    procedure: string
    noProcedures: string
    procedureRequired: string
    text: string
    url: string
    urlInvalid: string
    urlRequired: string
    labelRequired: string
    chooseFile: string
    replaceFile: string
    fileRequired: string
    remove: string
    insert: string
  }
  link: {
    newTitle: string
    editTitle: string
    address: string
    hint: string
    text: string
    required: string
    invalid: string
    remove: string
  }
  editor: {
    placeholder: string
    /** The placeholder of an editor without pictures and attachments (no `upload`). */
    placeholderWithoutFiles: string
    /** Always under the text: how to insert, paste and upload. */
    hint: string
    /** The hint of an editor without pictures and attachments (no `upload`). */
    hintWithoutFiles: string
    contentLabel: string
    toolbar: string
    /** For the app's own undo and redo buttons (the editor exposes `undo` and `redo`). */
    undo: string
    redo: string
    bold: string
    italic: string
    link: string
    callout: string
    /** `{kind}`. */
    calloutKind: string
    slashMenu: string
    uploading: string
    uploadError: string
    caption: string
    alt: string
    altHint: string
    removeImage: string
    removeProcessMap: string
    editProcessMap: string
    /** `{label}`. */
    editReference: string
    /** The reference's hint in the «/» menu of an editor without attachments (no `upload`). */
    referenceHintWithoutFiles: string
    blocks: {
      image: string
      processMap: string
    }
    table: {
      toolbar: string
      title: string
      addRow: string
      addColumn: string
      deleteRow: string
      deleteColumn: string
      headerRow: string
      delete: string
    }
    insert: Record<ProcedureDocumentInsertKind, { label: string; hint: string }>
  }
  processEditor: {
    /** `{number}`. */
    kind: string
    stepTitle: string
    responsible: string
    /** The placeholder of the responsible field in a step's row. */
    responsibleShort: string
    description: string
    noTarget: string
    noTargetNone: string
    /** `{number}`, `{title}`. */
    stepOption: string
    untitled: string
    /** `{number}`. */
    moveUp: string
    /** `{number}`. */
    moveDown: string
    /** `{number}`. */
    remove: string
    add: string
    /** The step a new process map starts with. */
    firstStep: string
    /** The step «Legg til steg» adds. */
    newStep: string
    done: string
  }
}

/** The language codes the procedure document has texts for. */
export declare const procedureDocumentTextLocales: () => string[]
/** The texts in the user's language: the language's own file, else the main language's (`pt` for `pt-BR`), else the source language. */
export declare const procedureDocumentTexts: (locale?: string | null) => ProcedureDocumentTexts
/** Puts the values into the placeholders of a text (`{label}`). A placeholder without a value is left as it is. */
export declare const fillProcedureDocumentText: (template: string, values: Record<string, string | number>) => string
/** The form of a counted text for `count` in the language's plural rules, with `{count}` filled in. */
export declare const pluralProcedureDocumentText: (forms: ProcedureDocumentPluralText, count: number, locale?: string | null) => string

/* ---------- The document's context (src/procedure-document/documentContext.ts) ---------- */

/**
 * What a shown document points at, by id — the files and the procedures it
 * refers to — where a reference to a procedure leads, and the reader's
 * language. `ProcedureDocumentView`, `ProcedureComparison` and
 * `ProcedureEditor` provide it; every block below reads it.
 */
export interface ProcedureDocumentContext {
  asset: (id: string | null | undefined) => ProcedureDocumentAsset | null
  reference: (id: string | null | undefined) => ProcedureDocumentReferenceTarget | null
  /** Where a reference to the procedure leads; null when the app gave no resolver (the reference is shown as text). */
  procedureLink: (procedureId: string) => ProcedureDocumentLink
  /** The reader's language, as the app gave it. */
  locale: () => string | null
  /** The texts in the reader's language. */
  texts: () => ProcedureDocumentTexts
}

export interface ProcedureDocumentContextOptions {
  assets: MaybeRefOrGetter<readonly ProcedureDocumentAsset[]>
  references: MaybeRefOrGetter<readonly ProcedureDocumentReferenceTarget[]>
  locale: MaybeRefOrGetter<string | null | undefined>
  procedureLink?: MaybeRefOrGetter<ProcedureDocumentLinkResolver | null | undefined>
}

export declare const provideProcedureDocumentContext: (options: ProcedureDocumentContextOptions) => ProcedureDocumentContext
/** The context of the document around; outside one: nothing to point at, no links, English. */
export declare const useProcedureDocumentContext: () => ProcedureDocumentContext

/* ---------- The components ---------- */

type ProcedureDocumentWithSlots<T, S> = T & {
  new (): {
    $slots: S
  }
}

type ProcedureDocumentViewProps = {
  document: unknown
  /** The files the document points at, with the signed links the service gave. */
  assets?: readonly ProcedureDocumentAsset[]
  /** The procedures the document refers to, as the reader may see them. */
  references?: readonly ProcedureDocumentReferenceTarget[]
  /** The reader's language. */
  locale?: string | null
  /** Where a reference to a procedure leads. Without it a reference to a procedure is shown as text. */
  procedureLink?: ProcedureDocumentLinkResolver | null
}
declare const ProcedureDocumentViewSlot: {}
type ProcedureDocumentViewSlots = {} & {
  /** After the text, inside the document's context (a list of references, an acknowledgement). */
  after?: (props: typeof ProcedureDocumentViewSlot) => any
}
declare const ProcedureDocumentViewBase: import('vue').DefineComponent<ProcedureDocumentViewProps, {}, {}, {}, {}, import('vue').ComponentOptionsMixin, import('vue').ComponentOptionsMixin, {}, string, import('vue').PublicProps, Readonly<ProcedureDocumentViewProps> & Readonly<{}>, {
  locale: string | null
  assets: readonly ProcedureDocumentAsset[]
  references: readonly ProcedureDocumentReferenceTarget[]
  procedureLink: ProcedureDocumentLinkResolver | null
}, {}, {}, {}, string, import('vue').ComponentProvideOptions, false, {}, any>
/** A procedure document to read: the current version, an earlier version or the draft. */
export declare const ProcedureDocumentView: ProcedureDocumentWithSlots<typeof ProcedureDocumentViewBase, ProcedureDocumentViewSlots>

type ProcedureComparisonProps = {
  /** The comparison the service made: blocks with `attrs.diff`, text with `diffInsert`/`diffDelete`. */
  document: unknown
  assets?: readonly ProcedureDocumentAsset[]
  references?: readonly ProcedureDocumentReferenceTarget[]
  /** The reader's language. */
  locale?: string | null
  /** Where a reference to a procedure leads. Without it a reference to a procedure is shown as text. */
  procedureLink?: ProcedureDocumentLinkResolver | null
  /** Fold what did not change between the changes. Default true. */
  fold?: boolean
}
/**
 * A comparison shown in the text: each change stands where it is, with its
 * label and the words that were added and removed; with `fold`, what did not
 * change between the changes is folded to one line. Every change carries
 * `data-change-index`, so the page can take the reader to the next one.
 */
export declare const ProcedureComparison: import('vue').DefineComponent<ProcedureComparisonProps, {}, {}, {}, {}, import('vue').ComponentOptionsMixin, import('vue').ComponentOptionsMixin, {}, string, import('vue').PublicProps, Readonly<ProcedureComparisonProps> & Readonly<{}>, {
  locale: string | null
  fold: boolean
  assets: readonly ProcedureDocumentAsset[]
  references: readonly ProcedureDocumentReferenceTarget[]
  procedureLink: ProcedureDocumentLinkResolver | null
}, {}, {}, {}, string, import('vue').ComponentProvideOptions, false, {}, any>

/**
 * The text of a block — words with their marks, line breaks and references —
 * inside a document's context: a page puts it in `ProcedureDocumentView`'s
 * `#after` slot to list the references after the text.
 */
export declare const ProcedureInline: import('vue').DefineComponent<import('vue').ExtractPropTypes<{
  content: {
    type: PropType<Array<BlockNode | InlineNode>>
    default: () => never[]
  }
}>, () => VNodeChild[], {}, {}, {}, import('vue').ComponentOptionsMixin, import('vue').ComponentOptionsMixin, {}, string, import('vue').PublicProps, Readonly<import('vue').ExtractPropTypes<{
  content: {
    type: PropType<Array<BlockNode | InlineNode>>
    default: () => never[]
  }
}>> & Readonly<{}>, {
  content: (InlineNode | BlockNode)[]
}, {}, {}, {}, string, import('vue').ComponentProvideOptions, true, {}, any>

type ProcedureEditorProps = {
  /** The document the editor starts from; read once. */
  initial: unknown
  /** The files the document points at, with the signed links the service gave. */
  assets?: readonly ProcedureDocumentAsset[]
  /** The procedures the document refers to, as the writer may see them. */
  references?: readonly ProcedureDocumentReferenceTarget[]
  /** The procedures a reference can point at (not the one being written). */
  procedures?: readonly ProcedureDocumentProcedureOption[]
  /** The writer's language. */
  locale?: string | null
  /**
   * Stores a picture or an attached file and answers with the file as the
   * document points at it. Without it the editor offers no picture and no
   * attachment at all: no button, no «/» item, nothing from a paste or a drop.
   */
  upload?: ProcedureDocumentUpload | null
  /**
   * Where the toolbar goes, as a selector: a band the page has under its top
   * bar, above the panel and the sheet. Left out, it stands over the sheet.
   */
  toolbarTarget?: string | null
}
declare const ProcedureEditorSlot: {}
type ProcedureEditorSlots = {} & {
  /** At the top of the sheet, above the text (the title field). */
  head?: (props: typeof ProcedureEditorSlot) => any
}
declare const ProcedureEditorBase: import('vue').DefineComponent<ProcedureEditorProps, {
  focus: () => void
  undo: () => void
  redo: () => void
  canUndo: ComputedRef<boolean>
  canRedo: ComputedRef<boolean>
}, {}, {}, {}, import('vue').ComponentOptionsMixin, import('vue').ComponentOptionsMixin, {
  error: (message: string, cause: unknown) => any
  change: (document: ProcedureDocument) => any
  ready: (document: ProcedureDocument) => any
  asset: (asset: ProcedureDocumentAsset) => any
}, string, import('vue').PublicProps, Readonly<ProcedureEditorProps> & Readonly<{
  onError?: ((message: string, cause: unknown) => any) | undefined
  onChange?: ((document: ProcedureDocument) => any) | undefined
  onReady?: ((document: ProcedureDocument) => any) | undefined
  onAsset?: ((asset: ProcedureDocumentAsset) => any) | undefined
}>, {
  locale: string | null
  procedures: readonly ProcedureDocumentProcedureOption[]
  upload: ProcedureDocumentUpload | null
  assets: readonly ProcedureDocumentAsset[]
  references: readonly ProcedureDocumentReferenceTarget[]
  toolbarTarget: string | null
}, {}, {}, {}, string, import('vue').ComponentProvideOptions, false, {}, any>
/**
 * The procedure editor: TipTap on exactly the procedure document format, a
 * toolbar (over the sheet, or in the page's band with `toolbarTarget`), «/»
 * on an empty line, pictures pasted or dropped in (with `upload`), text
 * pasted from Word, and process maps edited in place. The page owns the
 * draft: `ready` gives the baseline, `change` every change, `asset` a file
 * `upload` stored, `error` a failure to show. Exposes `focus`, `undo`,
 * `redo`, `canUndo`, `canRedo`.
 */
export declare const ProcedureEditor: ProcedureDocumentWithSlots<typeof ProcedureEditorBase, ProcedureEditorSlots>

// Only what is exported above is part of the entry.
export {}
