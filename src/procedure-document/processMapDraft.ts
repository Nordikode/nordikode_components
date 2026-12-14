import { newBlockId, type ProcessStep } from './types'

/**
 * A process map being edited in place (SIGN-2095, the design review
 * 08.12.2026, screen 4): the steps as fields, and what the document keeps
 * when the writer is done.
 */
export const MAX_PROCESS_STEPS = 60

export interface DraftStep {
  id: string
  kind: ProcessStep['kind']
  title: string
  description: string
  responsible: string
  noTarget: string | null
}

export const freshStep = (title = '', kind: ProcessStep['kind'] = 'step'): DraftStep => ({ id: newBlockId(), kind, title, description: '', responsible: '', noTarget: null })

export const toDraft = (steps: ProcessStep[]): DraftStep[] =>
  steps.map((step) => ({ id: step.id, kind: step.kind, title: step.title ?? '', description: step.description ?? '', responsible: step.responsible ?? '', noTarget: step.noTarget ?? null }))

/** At least one step with words: a map that says nothing is not kept. */
export const canKeep = (draft: DraftStep[]): boolean => draft.length > 0 && draft.some((step) => step.title.trim() !== '')

/** What the document keeps: trimmed, and «no» pointing only at a step that is still there. */
export const fromDraft = (draft: DraftStep[]): ProcessStep[] => {
  const ids = new Set(draft.map((step) => step.id))

  return draft.map((step) => ({
    id: step.id,
    kind: step.kind,
    title: step.title.trim(),
    description: step.description.trim(),
    responsible: step.responsible.trim(),
    noTarget: step.kind === 'decision' && step.noTarget !== null && step.noTarget !== step.id && ids.has(step.noTarget) ? step.noTarget : null,
  }))
}

/**
 * A map the toolbar or the «/» menu just inserted opens ready to edit. The
 * request travels by the map's id, so it never becomes part of the document.
 */
const openRequests = new Set<string>()

export const requestEditing = (mapId: string): void => {
  openRequests.add(mapId)
}

export const takeEditingRequest = (mapId: string): boolean => openRequests.delete(mapId)
