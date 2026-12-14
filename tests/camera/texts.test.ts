import { describe, expect, it } from 'vitest'
import { toBcp47 } from '../../src/money'
import { cameraTextLocales, cameraTexts, fillCameraText, pluralCameraText, type CameraPluralText } from '../../src/camera/cameraTexts'

// The camera's and the photo editor's texts (SIGN-2195) are files, one per
// language. The files are the list of languages: this test names only the
// source language and holds every other file against it, so a new language
// is covered when its file is added — and a key added in one file but not the
// others fails. A counted text has exactly the plural forms its language has.

const CATEGORIES = ['zero', 'one', 'two', 'few', 'many', 'other']

const isPlural = (node: unknown): node is CameraPluralText =>
  node !== null && typeof node === 'object' && 'other' in node && Object.keys(node).every((key) => CATEGORIES.includes(key))

/** Every text by its dotted key; a counted text is one entry. */
const flatten = (node: unknown, prefix = ''): Array<[string, unknown]> =>
  node !== null && typeof node === 'object' && !isPlural(node)
    ? Object.entries(node).flatMap(([key, value]) => flatten(value, `${prefix}${prefix === '' ? '' : '.'}${key}`))
    : [[prefix, node]]

const placeholders = (text: string): string[] => [...text.matchAll(/\{(\w+)\}/g)].map((match) => match[1] ?? '').sort()

const forms = (value: unknown): string[] => (isPlural(value) ? Object.values(value) : [value as string])

describe('the camera texts', () => {
  const locales = cameraTextLocales()
  const source = new Map(flatten(cameraTexts('en')))

  it('has more than one language, and the source language among them', () => {
    expect(locales).toContain('en')
    expect(locales.length).toBeGreaterThan(1)
    expect(source.size).toBeGreaterThan(90)
  })

  it.each(locales)('%s has exactly the keys of the source language, every one a text with the same placeholders', (locale) => {
    const texts = new Map(flatten(cameraTexts(locale)))

    expect([...texts.keys()].sort()).toEqual([...source.keys()].sort())

    for (const [key, value] of texts) {
      const expected = placeholders(forms(source.get(key))[0] ?? '')

      for (const text of forms(value)) {
        expect(typeof text === 'string' && text.trim() !== '', `${locale}: ${key}`).toBe(true)
        expect(placeholders(text), `${locale}: ${key}`).toEqual(expected)
      }
    }
  })

  it.each(locales)('%s has one form of a counted text for each plural category of the language', (locale) => {
    const categories = new Intl.PluralRules(toBcp47(locale)).resolvedOptions().pluralCategories

    for (const [key, value] of flatten(cameraTexts(locale))) {
      if (isPlural(value)) {
        expect(Object.keys(value).sort(), `${locale}: ${key}`).toEqual([...categories].sort())
      }
    }
  })

  it('falls back to the main language, then to the source language — never to a fixed other one', () => {
    const [other] = locales.filter((locale) => locale !== 'en')

    expect(cameraTexts(`${other}-XX`)).toBe(cameraTexts(other))
    expect(cameraTexts('zz')).toBe(cameraTexts('en'))
    expect(cameraTexts(null)).toBe(cameraTexts('en'))
  })

  it('fills the placeholders it is given and leaves the rest', () => {
    expect(fillCameraText('Photo {n}. {status}', { n: 2, status: 'Looks good' })).toBe('Photo 2. Looks good')
    expect(fillCameraText('Remove photo {n}', {})).toBe('Remove photo {n}')
  })

  it('picks the form of a counted text by the language’s plural rules', () => {
    const count = cameraTexts('pl').camera.count

    expect(pluralCameraText(count, 1, 'pl')).toBe('1 zdjęcie')
    expect(pluralCameraText(count, 3, 'pl')).toBe('3 zdjęcia')
    expect(pluralCameraText(count, 5, 'pl')).toBe('5 zdjęć')
    expect(pluralCameraText(cameraTexts('en').camera.count, 1, 'en')).toBe('1 photo')
    expect(pluralCameraText(cameraTexts('en').camera.count, 4, null)).toBe('4 photos')
  })
})
