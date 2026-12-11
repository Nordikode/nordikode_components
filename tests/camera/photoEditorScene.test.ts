import { describe, expect, it } from 'vitest'
import {
  emptyScene,
  isEdited,
  luminance,
  resizeCrop,
  rotateScene,
  sceneUnit,
  uprightScene,
  wrapLine,
  type SceneState,
} from '../../src/camera/photoEditorScene'

/**
 * SIGN-1959: geometrien bak bilderedigereren i intake. Det kunden har lagt
 * på bildet må følge med når bildet roteres og beskjæres, ellers havner
 * ringen rundt lekkasjen et annet sted enn kunden tegnet den.
 */
describe('photoEditorScene', () => {
  const scene = (): SceneState => ({
    ...emptyScene(900, 1200),
    ops: [{ type: 'pen', color: '#e5322d', width: 10, points: [{ x: 100, y: 200 }] }],
    objects: [{ id: 1, kind: 'emoji', text: '💧', color: '#ffffff', style: 'bar', x: 300, y: 400, scale: 1, rotation: 0 }],
    crop: { x: 100, y: 50, w: 400, h: 600 },
  })

  it('roterer strøk, objekter og beskjæring en kvart omdreining med klokka', () => {
    const rotated = rotateScene(scene(), 1200)

    expect(rotated.rotation).toBe(1)
    expect(rotated.ops[0]).toMatchObject({ points: [{ x: 1000, y: 100 }] })
    expect(rotated.objects[0]).toMatchObject({ x: 800, y: 300, rotation: Math.PI / 2 })
    expect(rotated.crop).toEqual({ x: 550, y: 100, w: 600, h: 400 })
  })

  it('«Tilbakestill» snur et rotert bilde tilbake med alt på samme sted', () => {
    // Én omdreining: bildet er nå 1200 bredt og 900 høyt.
    const rotated = rotateScene(scene(), 1200)

    const upright = uprightScene(rotated, 1200, 900)

    expect(upright.rotation).toBe(0)
    expect(upright.ops[0]).toMatchObject({ points: [{ x: 100, y: 200 }] })
    expect(upright.objects[0]).toMatchObject({ x: 300, y: 400 })
    expect(upright.crop).toEqual({ x: 100, y: 50, w: 400, h: 600 })
  })

  it('er tilbake der den startet etter fire kvarte omdreininger', () => {
    let state = scene()
    const sizes = [1200, 900, 1200, 900]
    for (const height of sizes) state = rotateScene(state, height)

    expect(state.rotation).toBe(0)
    expect(state.ops[0]).toMatchObject({ points: [{ x: 100, y: 200 }] })
    expect(state.crop).toEqual(scene().crop)
    expect(state.objects[0].x).toBeCloseTo(300)
    expect(state.objects[0].y).toBeCloseTo(400)
  })

  it('rører ikke originalen når den roterer', () => {
    const original = scene()
    rotateScene(original, 1200)

    expect(original.crop).toEqual({ x: 100, y: 50, w: 400, h: 600 })
    expect(original.rotation).toBe(0)
  })

  it('holder beskjæringen innenfor bildet og over minstestørrelsen', () => {
    const start = { x: 100, y: 100, w: 400, h: 400 }

    expect(resizeCrop(start, 'move', 900, 0, 900, 1200, 90)).toEqual({ x: 500, y: 100, w: 400, h: 400 })
    expect(resizeCrop(start, 'nw', -500, -500, 900, 1200, 90)).toEqual({ x: 0, y: 0, w: 500, h: 500 })
    expect(resizeCrop(start, 'se', -1000, -1000, 900, 1200, 90)).toEqual({ x: 100, y: 100, w: 90, h: 90 })
  })

  it('regner et urørt bilde som uendret, så originalen sendes', () => {
    expect(isEdited(emptyScene(900, 1200), 900, 1200)).toBe(false)
    expect(isEdited(scene(), 900, 1200)).toBe(true)
    expect(isEdited({ ...emptyScene(900, 1200), crop: { x: 0, y: 0, w: 900, h: 1100 } }, 900, 1200)).toBe(true)
  })

  it('skalerer strek og tekst med bildets lengste side', () => {
    expect(sceneUnit(1200, 900)).toBe(1)
    expect(sceneUnit(1536, 2048)).toBeCloseTo(2048 / 1200)
  })

  it('skiller lyse og mørke blekkfarger for kontrastfargen', () => {
    expect(luminance('#ffffff')).toBeGreaterThan(0.6)
    expect(luminance('#ffcc00')).toBeGreaterThan(0.6)
    expect(luminance('#111111')).toBeLessThan(0.6)
    expect(luminance('#e5322d')).toBeLessThan(0.6)
  })
})

describe('wrapLine', () => {
  // Hvert tegn er 10 enheter bredt, mellomrom også.
  const measurer = { measureText: (text: string) => ({ width: text.length * 10 }) }

  it('lar korte linjer stå', () => {
    expect(wrapLine(measurer, 'Her', 100)).toEqual(['Her'])
    expect(wrapLine(measurer, 'Her lekker det', undefined)).toEqual(['Her lekker det'])
  })

  it('bryter lange setninger mellom ordene', () => {
    expect(wrapLine(measurer, 'Her lekker det fra røret', 110)).toEqual(['Her lekker', 'det fra', 'røret'])
  })

  it('bryter et ord som alene er for bredt', () => {
    expect(wrapLine(measurer, 'Baderomsrenovering', 60)).toEqual(['Badero', 'msreno', 'vering'])
  })
})
