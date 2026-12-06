import type { Editor } from '@tiptap/core'
import type { ProcedureDocumentInsertKind } from './procedureDocumentTexts'

/**
 * The «/» menu (SIGN-2095): on an empty line, a slash and a word open the
 * blocks the writer can put there — the same as the toolbar, without
 * leaving the keyboard. Written here rather than with a suggestion plugin:
 * the line's own text is the whole state.
 */
export type InsertKind = ProcedureDocumentInsertKind

export interface InsertItem {
  kind: InsertKind
  icon: string
}

export const INSERT_ITEMS: readonly InsertItem[] = [
  { kind: 'paragraph', icon: 'mdi-text' },
  { kind: 'heading', icon: 'mdi-format-header-2' },
  { kind: 'subheading', icon: 'mdi-format-header-3' },
  { kind: 'bulletList', icon: 'mdi-format-list-bulleted' },
  { kind: 'orderedList', icon: 'mdi-format-list-numbered' },
  { kind: 'calloutInfo', icon: 'mdi-information-outline' },
  { kind: 'calloutWarning', icon: 'mdi-alert-outline' },
  { kind: 'calloutDanger', icon: 'mdi-alert-octagon-outline' },
  { kind: 'image', icon: 'mdi-image-outline' },
  { kind: 'table', icon: 'mdi-table' },
  { kind: 'processMap', icon: 'mdi-sitemap-outline' },
  { kind: 'reference', icon: 'mdi-link-variant' },
]

export interface SlashQuery {
  query: string
  /** Where the slash starts and the cursor is: the text the choice replaces. */
  from: number
  to: number
}

const SLASH_LINE = /^\/([\p{L}\p{N}]{0,24})$/u

/** The «/» and the word after it, when the cursor stands at the end of a line that holds nothing else. */
export const slashQueryAt = (editor: Editor): SlashQuery | null => {
  const { selection } = editor.state

  if (!selection.empty) {
    return null
  }

  const { $from } = selection

  if ($from.parent.type.name !== 'paragraph' || $from.parentOffset !== $from.parent.content.size) {
    return null
  }

  const match = SLASH_LINE.exec($from.parent.textContent)

  if (!match) {
    return null
  }

  return { query: match[1] ?? '', from: $from.start(), to: $from.pos }
}

const normalise = (value: string): string => value.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '')

/**
 * The items whose name or description holds the word, in the menu's order.
 * `items` are the ones this editor offers (an editor without `upload` has no
 * picture).
 */
export const filterInsertItems = (query: string, describe: (item: InsertItem) => { label: string; hint: string }, items: readonly InsertItem[] = INSERT_ITEMS): InsertItem[] => {
  const word = normalise(query.trim())

  if (word === '') {
    return [...items]
  }

  return items.filter((item) => {
    const { label, hint } = describe(item)

    return normalise(label).includes(word) || normalise(hint).includes(word)
  })
}
