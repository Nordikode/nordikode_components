/**
 * The procedure document format (SIGN-2095, shared since SIGN-2105; backend
 * proof docs/PROCEDURES.md, chapter 2): a ProseMirror document of blocks
 * with fixed ids. The service validates it; the client reads it, edits it
 * with TipTap and shows comparisons, where blocks carry `attrs.diff` and text
 * carries the marks `diffInsert` and `diffDelete`.
 *
 * The apps get the document from their own API (Proof: the procedures,
 * Backoffice: the procedure templates) and hand it to the view and the
 * editor here. The shapes the components take besides the document — the
 * files, the procedures a reference points at, the procedures the writer
 * can refer to, the link to a procedure — are type aliases, so they behave
 * exactly like the object types an API client generates.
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
export const asDocument = (value: unknown): ProcedureDocument => {
  const candidate = value as Partial<ProcedureDocument> | null

  return candidate && candidate.type === 'doc' ? (candidate as ProcedureDocument) : { type: 'doc', content: [] }
}

/** A new block id: unique in the document and within the format's pattern. */
export const newBlockId = (): string => (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `b${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`)

/** A document as the service's scalar takes it (the generated type is a loose record). */
export const documentInput = (document: ProcedureDocument): Record<string, unknown> => document as unknown as Record<string, unknown>

/** An empty document, as the editor starts. */
export const emptyDocument = (): ProcedureDocument => ({ type: 'doc', content: [{ type: 'paragraph', attrs: { id: newBlockId() } }] })
