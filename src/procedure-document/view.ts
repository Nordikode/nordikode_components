/**
 * What it takes to SHOW a procedure document (SIGN-2105): the reading view,
 * the comparison, the text of a block (for a list of references after the
 * text), the document's context, and the texts.
 *
 * A build entry of its own (`dist/procedure-document/view.js`), though apps
 * only import `@nordikode/components/procedure-document`: a page that only
 * shows a document never downloads the editor and TipTap.
 */
export { default as ProcedureDocumentView } from './ProcedureDocumentView.vue'
export { default as ProcedureComparison } from './ProcedureComparison.vue'
export { default as ProcedureInline } from './ProcedureInline'

export { provideProcedureDocumentContext, useProcedureDocumentContext } from './documentContext'
export type { ProcedureDocumentContext, ProcedureDocumentContextOptions } from './documentContext'

export {
  fillProcedureDocumentText,
  pluralProcedureDocumentText,
  procedureDocumentTextLocales,
  procedureDocumentTexts,
} from './procedureDocumentTexts'
export type { ProcedureDocumentInsertKind, ProcedureDocumentPluralText, ProcedureDocumentTexts } from './procedureDocumentTexts'
