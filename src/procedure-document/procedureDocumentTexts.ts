/// <reference types="vite/client" />
import { toBcp47 } from '../money'
import { textsByLocale, textsFor } from '../texts/textFiles'
import type { DiffStatus, ReferenceAttrs } from './types'

/**
 * The texts of the procedure document's view and editor (SIGN-2105): one
 * file per language in `texts/`, named after the language code — the same
 * way as the floor plan's and the contact register's texts. The code has no
 * list of languages: the files are the list, and a language without a file
 * gets the source language (English). A text with a placeholder (`{label}`,
 * `{number}`) is filled with `fillProcedureDocumentText`; a text that
 * depends on a count has one form per plural category of the language
 * (Polish: one, few, many, other) and is picked with
 * `pluralProcedureDocumentText`.
 */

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

const texts = textsByLocale<ProcedureDocumentTexts>(import.meta.glob('./texts/*.json', { eager: true, import: 'default' }))

/** The language codes the procedure document has texts for. */
export const procedureDocumentTextLocales = (): string[] => [...texts.keys()].sort()

/** The texts in the user's language: the language's own file, else the main language's (`pt` for `pt-BR`), else the source language. */
export const procedureDocumentTexts = (locale?: string | null): ProcedureDocumentTexts => textsFor(texts, locale)

/** Puts the values into the placeholders of a text (`{label}`). A placeholder without a value is left as it is. */
export const fillProcedureDocumentText = (template: string, values: Record<string, string | number>): string =>
  template.replace(/\{(\w+)\}/g, (match, key: string) => (key in values ? String(values[key]) : match))

const pluralCategory = (count: number, locale: string | null | undefined): string => {
  try {
    return new Intl.PluralRules(toBcp47(locale)).select(count)
  } catch {
    return 'other'
  }
}

/** The form of a counted text for `count` in the language's plural rules, with `{count}` filled in. */
export const pluralProcedureDocumentText = (forms: ProcedureDocumentPluralText, count: number, locale?: string | null): string =>
  fillProcedureDocumentText(forms[pluralCategory(count, locale) as keyof ProcedureDocumentPluralText] ?? forms.other, { count })
