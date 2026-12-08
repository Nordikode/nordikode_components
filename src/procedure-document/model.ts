/**
 * The procedure document itself (SIGN-2105): the format's types, the shapes
 * the components take besides the document (files, the procedures it refers
 * to, the procedures a writer can refer to, the link to a procedure), and
 * the helpers that read a document or a comparison — the sections it
 * folds, its references, its headings.
 *
 * A build entry of its own (`dist/procedure-document/model.js`), though apps
 * only import `@nordikode/components/procedure-document`: an app's API layer
 * that needs the types and `asDocument` gets neither the view nor TipTap.
 */
export {
  asDocument,
  documentInput,
  emptyDocument,
  newBlockId,
} from './types'
export type {
  BlockAttrs,
  BlockNode,
  DiffStatus,
  DocMark,
  InlineNode,
  ProcedureDocument,
  ProcedureDocumentAsset,
  ProcedureDocumentAssetKind,
  ProcedureDocumentLink,
  ProcedureDocumentLinkResolver,
  ProcedureDocumentProcedureOption,
  ProcedureDocumentReferenceTarget,
  ProcedureDocumentUpload,
  ProcessStep,
  ReferenceAttrs,
} from './types'

export {
  changeCount,
  changeSegments,
  collectReferences,
  diffStatusOf,
  headingOutline,
  inlineText,
  nestedAdditionsAndRemovals,
} from './diffView'
export type { ChangeSegment, OutlineEntry } from './diffView'
