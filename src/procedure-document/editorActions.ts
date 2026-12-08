import { inject, provide, type InjectionKey } from 'vue'
import type { ReferenceAttrs } from './types'

/**
 * What a block in the editor asks the editor for: a reference is edited in a
 * dialog the editor owns (one dialog for the whole document, never one per
 * block). The block passes what it has and how to write the answer back. A
 * process map is edited in place by its own block.
 */
export interface ProcedureEditorActions {
  editReference: (attrs: ReferenceAttrs, save: (attrs: ReferenceAttrs) => void, remove: () => void) => void
}

const PROCEDURE_EDITOR_ACTIONS: InjectionKey<ProcedureEditorActions> = Symbol('procedureEditorActions')

export const provideEditorActions = (actions: ProcedureEditorActions): void => provide(PROCEDURE_EDITOR_ACTIONS, actions)

const NOTHING: ProcedureEditorActions = { editReference: () => undefined }

export const useEditorActions = (): ProcedureEditorActions => inject(PROCEDURE_EDITOR_ACTIONS, NOTHING)
