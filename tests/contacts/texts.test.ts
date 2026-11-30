import { describe, expect, it } from 'vitest'
import { contactTextLocales, contactTexts, fillContactText } from '../../src/contacts/contactTexts'

// The contact components' texts (SIGN-2048) are files, one per language. The
// files are the list of languages: this test names only the source language
// and holds every other file against it, so a new language is covered when
// its file is added — and a key added in one file but not the others fails.

const flatten = (node: unknown, prefix = ''): Array<[string, unknown]> =>
  node !== null && typeof node === 'object'
    ? Object.entries(node).flatMap(([key, value]) => flatten(value, `${prefix}${prefix === '' ? '' : '.'}${key}`))
    : [[prefix, node]]

const placeholders = (text: string): string[] => [...text.matchAll(/\{(\w+)\}/g)].map((match) => match[1] ?? '').sort()

describe('the contact texts', () => {
  const locales = contactTextLocales()
  const source = new Map(flatten(contactTexts('en')))

  it('has more than one language, and the source language among them', () => {
    expect(locales).toContain('en')
    expect(locales.length).toBeGreaterThan(1)
    expect(source.size).toBeGreaterThan(80)
  })

  it.each(locales)('%s has exactly the keys of the source language, every one a text with the same placeholders', (locale) => {
    const texts = new Map(flatten(contactTexts(locale)))

    expect([...texts.keys()].sort()).toEqual([...source.keys()].sort())

    for (const [key, value] of texts) {
      expect(typeof value === 'string' && value.trim() !== '', `${locale}: ${key}`).toBe(true)
      expect(placeholders(value as string), `${locale}: ${key}`).toEqual(placeholders(source.get(key) as string))
    }
  })

  it('falls back to the main language, then to the source language — never to a fixed other one', () => {
    const [other] = locales.filter((locale) => locale !== 'en')

    expect(contactTexts(`${other}-XX`)).toBe(contactTexts(other))
    expect(contactTexts('zz')).toBe(contactTexts('en'))
    expect(contactTexts(null)).toBe(contactTexts('en'))
  })

  it('fills the placeholders it is given and leaves the rest', () => {
    expect(fillContactText('{count} of {total}', { count: 3, total: 12 })).toBe('3 of 12')
    expect(fillContactText('Becomes {role}', {})).toBe('Becomes {role}')
  })
})
