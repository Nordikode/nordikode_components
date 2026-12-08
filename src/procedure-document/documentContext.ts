import { computed, inject, provide, toValue, type InjectionKey, type MaybeRefOrGetter } from 'vue'
import { procedureDocumentTexts, type ProcedureDocumentTexts } from './procedureDocumentTexts'
import type { ProcedureDocumentAsset, ProcedureDocumentLink, ProcedureDocumentLinkResolver, ProcedureDocumentReferenceTarget } from './types'

/**
 * What a shown document points at, by id: the files (pictures, attached
 * documents — with signed, short-lived links the service gave with the
 * document) and the procedures it refers to, as the reader may see them
 * today; where a reference to a procedure leads; and the reader's language.
 * The component that shows a document (or the editor) provides it once;
 * every block and reference below reads it, however deep it stands — also
 * the editor's blocks, which TipTap renders apart from the page.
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

const PROCEDURE_DOCUMENT_CONTEXT: InjectionKey<ProcedureDocumentContext> = Symbol('procedureDocument')

const byId = <T extends { id: string }>(items: readonly T[]): Map<string, T> => new Map(items.map((item) => [item.id.toLowerCase(), item]))

export const provideProcedureDocumentContext = (options: ProcedureDocumentContextOptions): ProcedureDocumentContext => {
  const assetMap = computed(() => byId(toValue(options.assets)))
  const referenceMap = computed(() => byId(toValue(options.references)))
  const locale = computed(() => toValue(options.locale) ?? null)
  const texts = computed(() => procedureDocumentTexts(locale.value))
  const context: ProcedureDocumentContext = {
    asset: (id) => (id ? (assetMap.value.get(id.toLowerCase()) ?? null) : null),
    reference: (id) => (id ? (referenceMap.value.get(id.toLowerCase()) ?? null) : null),
    procedureLink: (procedureId) => toValue(options.procedureLink)?.(procedureId) ?? null,
    locale: () => locale.value,
    texts: () => texts.value,
  }

  provide(PROCEDURE_DOCUMENT_CONTEXT, context)

  return context
}

/** Outside a document: nothing to point at, no links, the source language. */
const NOTHING: ProcedureDocumentContext = {
  asset: () => null,
  reference: () => null,
  procedureLink: () => null,
  locale: () => null,
  texts: () => procedureDocumentTexts(null),
}

export const useProcedureDocumentContext = (): ProcedureDocumentContext => inject(PROCEDURE_DOCUMENT_CONTEXT, NOTHING)
