// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest'
import FloorPlanEditorWorkspace from '../../src/floor-plan/FloorPlanEditorWorkspace.vue'
import { floorPlanEditorTexts } from '../../src/floor-plan/floorPlanEditorTexts'
import { floorPlanNames } from '../../src/floor-plan/floorPlanNames'
import { useFloorPlanEditor } from '../../src/floor-plan/useFloorPlanEditor'
import { bathroom, floorPlan, type FixturePlan } from './support/floorPlanFixture'
import { wholeFloorRoom } from './support/wholeFloorScan'
import { flush, mountWithApp } from './support/mount'

// The work surface of the room editor (SIGN-1980, shared since SIGN-2041):
// the toolbar, the drawing and the fields for what is selected. The same
// component edits a floor plan in Sign and a sketch in Sketch, so what is
// guarded here is what every app relies on: the texts follow the locale it is
// given, the fields read and write numbers the way that language does, every
// change goes through the editor the page owns, and the component shows no
// message of its own — it says what happened, and the page shows it.

const mount = async (props: Record<string, unknown> = {}, plan: FixturePlan = floorPlan()) => {
  const editor = useFloorPlanEditor<FixturePlan>()
  editor.load(plan)

  const onSave = vi.fn()
  const onSplitRefused = vi.fn()
  const mounted = mountWithApp(FloorPlanEditorWorkspace, {
    editor,
    drawingLabel: 'Plantegningen 1. etasje',
    locale: 'no',
    onSave,
    onSplitRefused,
    ...props,
  })
  await flush()

  return { ...mounted, editor, onSave, onSplitRefused }
}

const drawing = (el: HTMLElement): SVGSVGElement => el.querySelector<SVGSVGElement>('.floor-plan-edit-canvas svg.floor-plan__svg')!

const numbers = (text: string | null | undefined): number[] => (text ?? '').match(/-?\d+(\.\d+)?/g)?.map(Number) ?? []

/** A press on the point (metres) in the plan. happy-dom has no layout, so the screen's pixels are the drawing's. */
const press = async (el: HTMLElement, at: { x: number; y: number }): Promise<void> => {
  const svg = drawing(el)
  const [x, y, scale] = numbers(svg.querySelector('.fp-plan')?.getAttribute('transform'))
  const init = { bubbles: true, button: 0, pointerId: 1, pointerType: 'mouse', clientX: at.x * scale + x, clientY: at.y * scale + y }

  svg.dispatchEvent(new PointerEvent('pointerdown', init))
  svg.dispatchEvent(new PointerEvent('pointerup', init))
  await flush()
}

const field = (el: HTMLElement, testId: string): HTMLInputElement => el.querySelector<HTMLInputElement>(`[data-testid="${testId}"] input`)!

/** Types in a field and leaves it — the value is reported when the field is left. */
const type = async (el: HTMLElement, testId: string, value: string): Promise<void> => {
  const input = field(el, testId)

  input.dispatchEvent(new Event('focus'))
  input.value = value
  input.dispatchEvent(new Event('input', { bubbles: true }))
  input.dispatchEvent(new Event('blur'))
  await flush()
}

const button = (el: HTMLElement, testId: string): HTMLButtonElement => el.querySelector<HTMLButtonElement>(`[data-testid="${testId}"]`)!

const click = async (el: HTMLElement, testId: string): Promise<void> => {
  button(el, testId).click()
  await flush()
}

/** Intl uses a no-break space between a number and its unit. */
const plain = (text: string | null | undefined): string => (text ?? '').replace(/[  ]/g, ' ').replace(/\s+/g, ' ').trim()

describe('FloorPlanEditorWorkspace (SIGN-2041)', () => {
  it('shows the toolbar, the drawing as the work surface and the fields — in the language of the locale it is given', async () => {
    const { el, unmount } = await mount()
    const text = floorPlanEditorTexts('no')

    expect(el.querySelector('[role="toolbar"]')?.getAttribute('aria-label')).toBe(text.toolbar)
    expect(button(el, 'floor-plan-edit-undo').textContent?.trim()).toBe(text.undo)
    expect(button(el, 'floor-plan-edit-redo').textContent?.trim()).toBe(text.redo)
    expect(drawing(el).getAttribute('aria-label')).toBe('Plantegningen 1. etasje')
    expect(el.querySelector('[data-testid="floor-plan-inspector"]')?.getAttribute('aria-label')).toBe(text.inspector.title)
    // The hint says how far an arrow key moves the selection, written as the language writes a length.
    expect(plain(el.querySelector('.floor-plan-edit-hint')?.textContent)).toContain('0,01 m')
    unmount()

    const english = await mount({ locale: 'en' })

    expect(button(english.el, 'floor-plan-edit-undo').textContent?.trim()).toBe(floorPlanEditorTexts('en').undo)
    expect(plain(english.el.querySelector('.floor-plan-edit-hint')?.textContent)).toContain('0.01 m')
    expect(floorPlanEditorTexts('en').undo).not.toBe(text.undo)
    english.unmount()
  })

  it('a wall is selected in the drawing, and the length typed in the field moves the wall — one step that can be undone', async () => {
    const { el, editor, unmount } = await mount()

    expect(button(el, 'floor-plan-edit-undo').disabled).toBe(true)

    await press(el, { x: 1.2, y: 0 })

    expect(editor.selection.value).toEqual({ kind: 'wall', roomId: 'room-bad', wallId: 'bad-n' })
    expect(el.querySelector('[data-testid="inspector-heading"]')?.textContent).toBe(floorPlanEditorTexts('no').inspector.wall)
    expect(field(el, 'wall-length').value).toBe('2,40')

    await type(el, 'wall-length', '3')

    expect(editor.plan.value?.rooms[0].walls.find((wall) => wall.id === 'bad-n')?.end).toEqual({ x: 3, y: 0 })
    expect(field(el, 'wall-length').value).toBe('3,00')
    expect(editor.dirty.value).toBe(true)

    await click(el, 'floor-plan-edit-undo')

    expect(field(el, 'wall-length').value).toBe('2,40')
    expect(editor.dirty.value).toBe(false)
    unmount()
  })

  it('a longer wall takes the room next to it along: the wall between them is moved in both rooms (SIGN-2048)', async () => {
    const { el, editor, unmount } = await mount()

    await press(el, { x: 1.2, y: 0 })
    await type(el, 'wall-length', '3')

    const [bath, kitchenRoom] = editor.plan.value!.rooms

    // The wall between bathroom and kitchen is upright in both, at x = 3 — not slanted into the kitchen.
    expect(bath.walls.find((wall) => wall.id === 'bad-e')).toMatchObject({ start: { x: 3, y: 0 }, end: { x: 3, y: 2.6 } })
    expect(kitchenRoom.walls.find((wall) => wall.id === 'kjokken-w')).toMatchObject({ start: { x: 3, y: 2.6 }, end: { x: 3, y: 0 } })
    expect(el.querySelector('[data-testid="wall-length"] .v-messages__message')).toBeNull()

    // One step: undo puts both rooms back.
    await click(el, 'floor-plan-edit-undo')
    expect(editor.plan.value!.rooms.map((room) => room.outline)).toEqual(floorPlan().rooms.map((room) => room.outline))
    unmount()
  })

  it('a length the plan cannot take changes nothing, and the field says why in the language of the locale (SIGN-2048)', async () => {
    const { el, editor, unmount } = await mount()
    const text = floorPlanEditorTexts('no')
    const message = (): string | undefined => el.querySelector('[data-testid="wall-length"] .v-messages__message')?.textContent?.trim()

    // The bathroom's east wall goes down to the hall, which lies along the kitchen too and cannot give way.
    editor.select({ kind: 'wall', roomId: 'room-bad', wallId: 'bad-e' })
    await flush()
    expect(field(el, 'wall-length').value).toBe('2,60')
    expect(message()).toBeUndefined()

    await type(el, 'wall-length', '3')

    expect(message()).toBe(text.inspector.lengthOverlap)
    expect(field(el, 'wall-length').value).toBe('2,60')
    // The message is read aloud, and it is tied to the field.
    const details = el.querySelector('[data-testid="wall-length"] .v-input__details')

    expect(details?.getAttribute('role')).toBe('alert')
    expect(field(el, 'wall-length').getAttribute('aria-describedby')).toBe(details?.id)
    expect(el.querySelector('[data-testid="wall-length"]')?.classList.contains('v-input--error')).toBe(true)
    expect(editor.plan.value!.rooms).toEqual(floorPlan().rooms)
    expect(button(el, 'floor-plan-edit-undo').disabled).toBe(true)

    // A length that can be had clears the message.
    await type(el, 'wall-length', '2')

    expect(message()).toBeUndefined()
    expect(field(el, 'wall-length').value).toBe('2,00')

    // Turned down again, and then another wall is selected: the message belonged to the first.
    await type(el, 'wall-length', '4')
    expect(message()).toBe(text.inspector.lengthOverlap)
    editor.select({ kind: 'wall', roomId: 'room-bad', wallId: 'bad-w' })
    await flush()
    expect(message()).toBeUndefined()
    unmount()

    const english = await mount({ locale: 'en' })

    english.editor.select({ kind: 'wall', roomId: 'room-bad', wallId: 'bad-e' })
    await flush()
    await type(english.el, 'wall-length', '3')
    expect(english.el.querySelector('[data-testid="wall-length"] .v-messages__message')?.textContent?.trim()).toBe(floorPlanEditorTexts('en').inspector.lengthOverlap)
    english.unmount()
  })

  it('reads a number the way the language of the locale writes it', async () => {
    const { el, editor, unmount } = await mount({ locale: 'en' })

    await press(el, { x: 1.2, y: 0 })
    expect(field(el, 'wall-length').value).toBe('2.40')

    await type(el, 'wall-length', '3.5')

    expect(editor.plan.value?.rooms[0].walls.find((wall) => wall.id === 'bad-n')?.end.x).toBe(3.5)
    unmount()
  })

  it('names the things in the plan in the language of the locale', async () => {
    const { el, editor, unmount } = await mount()

    editor.select({ kind: 'room', roomId: 'room-kjokken' })
    await flush()
    await click(el, 'floor-plan-edit-add')

    const items = [...document.querySelectorAll<HTMLElement>('.floor-plan-edit-add-list .v-list-item')].map((item) => item.textContent?.trim())

    expect(items).toContain(floorPlanNames('no').openingKinds.door)
    expect(items).toContain(floorPlanNames('no').objects.sofa)
    unmount()
  })

  it('a room that could not be split where the person chose is said to the page, with the text to show', async () => {
    const { el, editor, onSplitRefused, unmount } = await mount()

    await press(el, { x: 1.2, y: 1.6 })
    await click(el, 'room-split')

    expect(el.querySelector('[data-testid="floor-plan-edit-split-hint"]')?.textContent?.trim()).toBe(floorPlanEditorTexts('no').split.first)

    // Two spots on the same wall: the line does not go through the room.
    await press(el, { x: 0.5, y: 0 })
    await press(el, { x: 1.5, y: 0 })

    expect(onSplitRefused).toHaveBeenCalledTimes(1)
    expect(onSplitRefused).toHaveBeenCalledWith(floorPlanEditorTexts('no').split.refused)
    expect(editor.plan.value?.rooms).toHaveLength(3)
    unmount()
  })

  it('a room is split in the drawing, and the new room gets its name in the language of the locale', async () => {
    const { el, editor, unmount } = await mount()

    await press(el, { x: 1.2, y: 1.6 })
    await click(el, 'room-split')
    await press(el, { x: 1.8, y: -0.1 })
    await press(el, { x: 1.8, y: 2.7 })

    expect(editor.plan.value?.rooms).toHaveLength(4)
    expect(field(el, 'room-name').value).toBe('Rom 4')
    unmount()
  })

  it('a corner of a room is divided off with a line that bends inside the room (SIGN-2056)', async () => {
    const { el, editor, onSplitRefused, unmount } = await mount()

    await press(el, { x: 1.2, y: 1.6 })
    await click(el, 'room-split')
    // From the north wall, a bend inside the room, and to the east wall.
    await press(el, { x: 1.4, y: 0 })
    expect(el.querySelector('[data-testid="floor-plan-edit-split-hint"]')?.textContent?.trim()).toBe(floorPlanEditorTexts('no').split.second)
    await press(el, { x: 1.4, y: 1 })

    expect(editor.split.value?.via).toEqual([{ x: 1.4, y: 1 }])
    expect(el.querySelectorAll('[data-testid="floor-plan-split-bend"]')).toHaveLength(1)
    expect(el.querySelector('[data-testid="floor-plan-split-line"]')?.getAttribute('points')).toContain('1.4,0 1.4,1')
    expect(editor.plan.value?.rooms).toHaveLength(3)

    await press(el, { x: 2.4, y: 1 })

    expect(onSplitRefused).not.toHaveBeenCalled()
    expect(editor.plan.value?.rooms).toHaveLength(4)
    expect(editor.plan.value?.rooms[1]?.outline).toEqual([{ x: 1.4, y: 0 }, { x: 2.4, y: 0 }, { x: 2.4, y: 1 }, { x: 1.4, y: 1 }])
    unmount()
  })

  it('the place on a wall is given as a distance from its corner in the fields', async () => {
    const { el, editor, unmount } = await mount()
    const text = floorPlanEditorTexts('no')
    // Chooses a spot in one of the two lists.
    const choose = async (testId: string, title: string): Promise<void> => {
      el.querySelector<HTMLElement>(`[data-testid="${testId}"] .v-field`)!.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }))
      await flush()
      // The list that was opened last is the last one in the document.
      const item = [...document.querySelectorAll<HTMLElement>('.v-list-item')].filter((candidate) => plain(candidate.textContent) === plain(title)).at(-1)
      item!.click()
      await flush()
    }

    await press(el, { x: 1.2, y: 1.6 })
    await click(el, 'room-split')

    // The north wall (corner 1 to 2) and the south wall (corner 3 to 4) of the bathroom, both 2.4 m.
    await choose('room-split-from', text.split.edgeSpot.replace('{from}', '1').replace('{to}', '2').replace('{length}', '2,40 m'))
    await choose('room-split-to', text.split.edgeSpot.replace('{from}', '3').replace('{to}', '4').replace('{length}', '2,40 m'))

    // A wall starts with the spot in its middle, and says which corner the distance is from.
    expect(field(el, 'room-split-from-distance').value).toBe('1,20')
    expect(plain(el.querySelector('[data-testid="room-split-from-distance"] label')?.textContent)).toBe('Avstand fra hjørne 1')

    // 0.6 m from corner 1 on the north wall, and 1.8 m from corner 3 on the south wall: straight across.
    await type(el, 'room-split-from-distance', '0,6')
    await type(el, 'room-split-to-distance', '1,8')
    await click(el, 'room-split-confirm')

    expect(editor.plan.value?.rooms).toHaveLength(4)
    expect(editor.plan.value?.rooms.slice(0, 2).map((room) => room.measurements.floorArea)).toEqual([4.68, 1.56])
    unmount()
  })

  it('a room whose walls enclose several rooms can be divided into them with one press — and only such a room (SIGN-2263)', async () => {
    const scan = wholeFloorRoom()
    const { el, editor, unmount } = await mount({}, floorPlan({ rooms: [bathroom(), scan] }))
    const text = floorPlanEditorTexts('no')

    // The bathroom is one room: nothing to divide, and the other actions are as before.
    editor.select({ kind: 'room', roomId: 'room-bad' })
    await flush()

    expect(el.querySelector('[data-testid="room-divide-panel"]')).toBeNull()
    expect(button(el, 'room-split')).not.toBeNull()

    editor.select({ kind: 'room', roomId: scan.id })
    await flush()

    expect(plain(el.querySelector('[data-testid="room-divide-panel"] .inspector-hint')?.textContent)).toBe(text.divide.hint)
    expect(plain(button(el, 'room-divide').textContent)).toBe(text.divide.action)
    expect(button(el, 'room-split')).not.toBeNull()

    await click(el, 'room-divide')

    // Four rooms where the one stood, the new ones named in the language of the locale; the largest is still selected.
    expect(editor.plan.value?.rooms.map((room) => room.name)).toEqual(['Bad', 'Room 1', 'Rom 3', 'Rom 4', 'Rom 5'])
    expect(editor.selection.value).toEqual({ kind: 'room', roomId: scan.id })
    expect(field(el, 'room-name').value).toBe('Room 1')
    // It is one room now: the action is gone.
    expect(el.querySelector('[data-testid="room-divide-panel"]')).toBeNull()

    // One step back, and it is offered again.
    await click(el, 'floor-plan-edit-undo')

    expect(editor.plan.value?.rooms).toHaveLength(2)
    expect(button(el, 'room-divide')).not.toBeNull()

    // While the room is being split by hand, only that is shown.
    await click(el, 'room-split')

    expect(el.querySelector('[data-testid="room-divide-panel"]')).toBeNull()
    unmount()

    const english = await mount({ locale: 'en' }, floorPlan({ rooms: [scan] }))

    english.editor.select({ kind: 'room', roomId: scan.id })
    await flush()
    await click(english.el, 'room-divide')

    expect(english.editor.plan.value?.rooms.map((room) => room.name)).toEqual(['Room 1', 'Room 2', 'Room 3', 'Room 4'])
    english.unmount()
  })

  it('Cmd/Ctrl+S asks the page to save, and never opens the browser\'s own save dialog', async () => {
    const { onSave, unmount } = await mount()
    const event = new KeyboardEvent('keydown', { key: 's', ctrlKey: true, bubbles: true, cancelable: true })

    window.dispatchEvent(event)

    expect(onSave).toHaveBeenCalledTimes(1)
    expect(event.defaultPrevented).toBe(true)
    unmount()
  })
})
