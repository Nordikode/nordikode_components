import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

// Luften ved avkrysningsbokser og radioknapper (SIGN-2238) ligger i pakkens
// `style.css`. Reglene skal ikke ha vekt: de vinner over Vuetify fordi Vuetify
// ligger i et lag, og en hvilken som helst klasse i en app skal vinne over dem.
const root = resolve(__dirname, '..')
const css = readFileSync(resolve(root, 'src/components/selectionControls.css'), 'utf8')

function selectors(source: string): string[] {
  const withoutComments = source.replace(/\/\*[\s\S]*?\*\//g, '')
  return [...withoutComments.matchAll(/([^{}]+)\{[^{}]*\}/g)].map((match) => match[1].trim())
}

/** Fjerner hver `:where(…)` (med parenteser inni) fra en velger. */
function withoutWhere(selector: string): string {
  let out = ''
  let index = 0
  while (index < selector.length) {
    if (selector.startsWith(':where(', index)) {
      index += ':where'.length
      let depth = 0
      do {
        if (selector[index] === '(') depth += 1
        if (selector[index] === ')') depth -= 1
        index += 1
      } while (depth > 0 && index < selector.length)
      continue
    }
    out += selector[index]
    index += 1
  }
  return out
}

describe('selectionControls.css', () => {
  it('har regler for bokser og radioknapper', () => {
    expect(selectors(css).length).toBeGreaterThan(0)
    expect(css).toContain('.v-checkbox-btn')
    expect(css).toContain('.v-radio')
  })

  it('har ingen velger med vekt, så appenes egne klasser vinner', () => {
    for (const selector of selectors(css)) {
      expect(withoutWhere(selector).replace(/[\s>+~,]/g, ''), selector).toBe('')
    }
  })

  it('rører ikke brytere', () => {
    expect(css.replace(/\/\*[\s\S]*?\*\//g, '')).not.toContain('v-switch')
  })

  it('lastes av pakken og av Storybook', () => {
    expect(readFileSync(resolve(root, 'src/index.ts'), 'utf8')).toContain("import './components/selectionControls.css'")
    expect(readFileSync(resolve(root, '.storybook/preview.ts'), 'utf8')).toContain("import '../src/components/selectionControls.css'")
  })
})
