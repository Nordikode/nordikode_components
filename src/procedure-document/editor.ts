/**
 * What it takes to EDIT a procedure document (SIGN-2105): the editor —
 * TipTap on exactly the document format, its toolbar, the «/» menu, the
 * dialogs for links, references and process maps, pictures made smaller
 * before they are stored, and text pasted from Word.
 *
 * A build entry of its own (`dist/procedure-document/editor.js`) for the same
 * reason as `view.ts`: only the pages that edit download it. TipTap is the
 * app's own dependency (optional peer dependencies of this package) and is
 * never bundled here. Apps import `@nordikode/components/procedure-document`.
 */
export { default as ProcedureEditor } from './ProcedureEditor.vue'
