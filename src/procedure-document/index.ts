/**
 * `@nordikode/components/procedure-document` (SIGN-2105): ONE implementation
 * of the procedure document — the reading view, the comparison between two
 * versions and the editor — for every app that shows or writes procedures.
 * Procedures live in Proof, the procedure templates in Nordikode Backoffice;
 * both read and write the same document with what is exported here.
 *
 * The apps own their data: where a document comes from, how it is saved,
 * where its files are stored (`upload`), where a reference to another
 * procedure leads (`procedureLink`). The components take the document and
 * the user's locale, and say what the person did.
 *
 * This file only gathers the parts — the document (`model.ts`), showing
 * (`view.ts`) and editing (`editor.ts`) — which the build keeps in files of
 * their own under `dist/procedure-document/`, so a page that only shows a
 * document does not download the editor, and TipTap is never loaded there.
 */
export * from './model'
export * from './view'
export * from './editor'
