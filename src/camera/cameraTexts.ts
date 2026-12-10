/// <reference types="vite/client" />
import { toBcp47 } from '../money'
import { textsByLocale, textsFor } from '../texts/textFiles'

/**
 * The texts of the camera and the photo editor (SIGN-2195): one file per
 * language in `texts/`, named after the language code — the same way as the
 * procedure document's and the contact register's texts. They came with the
 * camera and the editor from Sign's customer intake (SIGN-1892, SIGN-1893,
 * SIGN-1959), so Sign keeps its words when it moves to the shared parts. The
 * code has no list of languages: the files are the list, and a language
 * without a file gets the source language (English). A text with a
 * placeholder (`{n}`, `{status}`) is filled with `fillCameraText`; a text
 * that depends on a count has one form per plural category of the language
 * (Polish: one, few, many, other) and is picked with `pluralCameraText`.
 */

/** The forms of a text that depends on a count, by the language's plural categories (`Intl.PluralRules`). */
export type CameraPluralText = { other: string } & Partial<Record<'zero' | 'one' | 'two' | 'few' | 'many', string>>

export interface CameraTexts {
  camera: {
    title: string
    close: string
    /** «Done» when there is at least one photo. */
    done: string
    /** «Not now» before the first photo. */
    notNow: string
    viewfinder: string
    shutter: string
    gallery: string
    flip: string
    chooseFiles: string
    /** The phone's own camera, when the page has none. */
    takePhotos: string
    keep: string
    empty: string
    /** `{count}`. */
    count: CameraPluralText
    shotsLabel: string
    /** `{n}`, `{status}`. */
    shot: string
    /** `{n}`. */
    removeShot: string
    status: Record<'checking' | 'ok' | 'retake' | 'uploading' | 'uploaded' | 'good', string>
    edit: Record<'label' | 'pen' | 'arrow' | 'text' | 'blur', string>
    voice: Record<'mute' | 'unmute', string>
    /** What the bubble says about a photo the phone found blurry, dark or too bright. */
    device: Record<'blurry' | 'dark' | 'bright', string>
    video: {
      modeLabel: string
      modePhoto: string
      modeVideo: string
      record: string
      stop: string
      /** `{elapsed}`, `{max}`. */
      timer: string
      notRecordingYet: string
      tapToStart: string
      othersLabel: string
      takePhotos: string
      upload: string
      later: string
      /** `{status}`. */
      shot: string
      remove: string
      count: string
      /** `{count}`. */
      countWithPhotos: CameraPluralText
      tooShort: string
      /** `{limit}`. */
      limitReached: string
    }
  }
  photoEditor: {
    title: string
    loading: string
    canvas: string
    skip: string
    use: string
    undo: string
    remove: string
    trash: string
    toolsLabel: string
    tools: Record<'pen' | 'text' | 'emoji' | 'blur' | 'crop', string>
    drawKinds: Record<'free' | 'arrow' | 'ring' | 'rect', string>
    colors: Record<'white' | 'black' | 'red' | 'yellow' | 'green' | 'blue', string>
    sizes: Record<'thin' | 'medium' | 'thick', string>
    blurSizes: Record<'narrow' | 'wide', string>
    crop: Record<'rotate' | 'reset' | 'done', string>
    text: {
      done: string
      placeholder: string
      input: string
      styleLabel: string
      styles: Record<'bar' | 'big' | 'pill', string>
    }
    sheet: Record<'labels' | 'emoji' | 'close', string>
    /** The labels the editor offers when the app gives none of its own. */
    labels: Record<'here' | 'leak' | 'replace' | 'paint' | 'damp' | 'dontTouch' | 'old', string>
  }
}

const texts = textsByLocale<CameraTexts>(import.meta.glob('./texts/*.json', { eager: true, import: 'default' }))

/** The language codes the camera has texts for. */
export const cameraTextLocales = (): string[] => [...texts.keys()].sort()

/** The texts in the user's language: the language's own file, else the main language's (`pt` for `pt-BR`), else the source language. */
export const cameraTexts = (locale?: string | null): CameraTexts => textsFor(texts, locale)

/** Puts the values into the placeholders of a text (`{n}`). A placeholder without a value is left as it is. */
export const fillCameraText = (template: string, values: Record<string, string | number>): string =>
  template.replace(/\{(\w+)\}/g, (match, key: string) => (key in values ? String(values[key]) : match))

const pluralCategory = (count: number, locale: string | null | undefined): string => {
  try {
    return new Intl.PluralRules(toBcp47(locale)).select(count)
  } catch {
    return 'other'
  }
}

/** The form of a counted text for `count` in the language's plural rules, with `{count}` filled in. */
export const pluralCameraText = (forms: CameraPluralText, count: number, locale?: string | null): string =>
  fillCameraText(forms[pluralCategory(count, locale) as keyof CameraPluralText] ?? forms.other, { count })
