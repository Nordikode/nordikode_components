// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest'
import { createApp, defineComponent, h, ref, type Ref } from 'vue'
import { createVuetify } from 'vuetify'
import * as components from 'vuetify/components'
import * as directives from 'vuetify/directives'
import FloorPlanEditorCanvas from '../../src/floor-plan/FloorPlanEditorCanvas.vue'
import FloorPlanEditorToolbar from '../../src/floor-plan/FloorPlanEditorToolbar.vue'
import FloorPlanEditorWorkspace from '../../src/floor-plan/FloorPlanEditorWorkspace.vue'
import FloorPlanInspector from '../../src/floor-plan/FloorPlanInspector.vue'
import FloorPlanLayerPanel from '../../src/floor-plan/FloorPlanLayerPanel.vue'
import { floorPlanEditorTexts } from '../../src/floor-plan/floorPlanEditorTexts'
import type { FloorPlanZoomState } from '../../src/floor-plan/floorPlanViewport'
import { useFloorPlanEditor, type FloorPlanEditor } from '../../src/floor-plan/useFloorPlanEditor'
import { useFloorPlanEditorSurface, type FloorPlanEditorSurface } from '../../src/floor-plan/useFloorPlanEditorSurface'
import { floorPlan, type FixturePlan } from './support/floorPlanFixture'
import { flush, mountWithApp } from './support/mount'

// The room editor as parts (SIGN-2075). `FloorPlanEditorWorkspace` is the
// default composition — the layout Sign and Sketch have always had. A page
// with a layout of its own (the sketch surface in Sketch) makes the shared
// surface once and places the toolbar, the drawing, the layer panel and the
// fields where it wants them, with its own save bar. What is guarded here:
// the parts work in any order and any place, they share ONE editor, the
// shortcuts rest while the editor is not what the page shows, and the
// workspace is still made of exactly the same pieces.

type CanvasExposed = { zoomIn: () => void; zoomOut: () => void; fit: () => void; zoomState: FloorPlanZoomState }

const LAYERS = [{ key: 'electrician', name: 'Elektriker' }]

const mountHost = async (options: { layers?: boolean; active?: Ref<boolean>; fill?: boolean } = {}) => {
  const editor = useFloorPlanEditor<FixturePlan>()
  editor.load(floorPlan())

  const onSave = vi.fn()
  const onSplitRefused = vi.fn()
  const onZoom = vi.fn()
  const canvas: Ref<CanvasExposed | null> = ref(null)
  let surface!: FloorPlanEditorSurface<FixturePlan>

  // A page with its own layout: the side first, the drawing in the middle, the toolbar and a save bar at the bottom.
  const Host = defineComponent({
    setup() {
      surface = useFloorPlanEditorSurface({
        editor,
        locale: 'no',
        layers: options.layers ? LAYERS : undefined,
        active: options.active,
        onSave,
        onSplitRefused,
      })

      return () =>
        h('div', { class: 'host' }, [
          h('aside', { class: 'host-side' }, [
            surface.layerChoices.value ? h(FloorPlanLayerPanel<FixturePlan>, { editor, locale: 'no', choices: surface.layerChoices.value }) : null,
            h(FloorPlanInspector<FixturePlan>, { editor, locale: 'no', onSplitRefused: surface.splitRefused }),
          ]),
          h('main', { class: 'host-canvas' }, [
            h(FloorPlanEditorCanvas<FixturePlan>, { ref: canvas, surface, drawingLabel: 'Skissen', fill: options.fill ?? false, zoomable: options.fill ?? false, hideHint: true, onZoom }),
          ]),
          h('p', { class: 'host-hint', 'data-kind': surface.hint.value.kind }, surface.hint.value.text),
          h('footer', { class: 'host-bar' }, [h(FloorPlanEditorToolbar<FixturePlan>, { surface }), h('button', { class: 'host-save', disabled: !editor.dirty.value, onClick: surface.save }, 'Lagre')]),
        ])
    },
  })

  const el = document.createElement('div')
  document.body.appendChild(el)

  const app = createApp(Host)
  app.use(createVuetify({ components, directives }))
  app.mount(el)
  await flush()

  return {
    el,
    editor: editor as FloorPlanEditor<FixturePlan>,
    surface,
    canvas: canvas as Ref<CanvasExposed>,
    onSave,
    onSplitRefused,
    onZoom,
    unmount: () => {
      app.unmount()
      el.remove()
    },
  }
}

const numbers = (text: string | null | undefined): number[] => (text ?? '').match(/-?\d+(\.\d+)?/g)?.map(Number) ?? []

const press = async (el: HTMLElement, at: { x: number; y: number }): Promise<void> => {
  const svg = el.querySelector<SVGSVGElement>('svg.floor-plan__svg')!
  const [x, y, scale] = numbers(svg.querySelector('.fp-plan')?.getAttribute('transform'))
  const init = { bubbles: true, button: 0, pointerId: 1, pointerType: 'mouse', clientX: at.x * scale + x, clientY: at.y * scale + y }

  svg.dispatchEvent(new PointerEvent('pointerdown', init))
  svg.dispatchEvent(new PointerEvent('pointerup', init))
  await flush()
}

const button = (el: HTMLElement, testId: string): HTMLButtonElement => el.querySelector<HTMLButtonElement>(`[data-testid="${testId}"]`)!

const shortcut = (key: string, init: KeyboardEventInit = {}): KeyboardEvent => {
  const event = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, key, metaKey: true, ...init })

  window.dispatchEvent(event)

  return event
}

describe('the room editor as parts (SIGN-2075)', () => {
  it('the parts stand where the page puts them and share one editor: a press in the drawing fills the fields and opens the toolbar', async () => {
    const { el, editor, unmount } = await mountHost()
    const text = floorPlanEditorTexts('no')

    // Each part is in the page's own element, in the page's own order.
    expect(el.querySelector('.host-side [data-testid="floor-plan-inspector"]')).not.toBeNull()
    expect(el.querySelector('.host-canvas .floor-plan-edit-canvas svg.floor-plan__svg')).not.toBeNull()
    expect(el.querySelector('.host-bar [role="toolbar"]')?.getAttribute('aria-label')).toBe(text.toolbar)
    expect(el.querySelector('.floor-plan-editor')).toBeNull()
    // No layers were given: no layer panel.
    expect(el.querySelector('.host-side')?.children).toHaveLength(1)

    expect(button(el, 'floor-plan-edit-undo').disabled).toBe(true)

    await press(el, { x: 1.2, y: 0 })

    expect(editor.selection.value).toEqual({ kind: 'wall', roomId: 'room-bad', wallId: 'bad-n' })
    expect(el.querySelector('.host-side [data-testid="inspector-heading"]')?.textContent).toBe(text.inspector.wall)
    unmount()
  })

  it('the toolbar adds to what is selected in the drawing, and undo takes it back', async () => {
    const { el, editor, surface, unmount } = await mountHost()

    expect(surface.canAddOpening.value).toBe(false)
    // Three rooms and nothing selected: there is no room to put furniture in yet.
    expect(surface.furnitureRoomId.value).toBeNull()
    expect(surface.hasFurniture.value).toBe(true)

    await press(el, { x: 1.2, y: 0 })

    expect(surface.canAddOpening.value).toBe(true)
    expect(surface.furnitureRoomId.value).toBe('room-bad')

    const openings = editor.plan.value!.rooms[0].openings.length

    surface.addOpening('window')
    await flush()

    expect(editor.plan.value!.rooms[0].openings).toHaveLength(openings + 1)
    expect(editor.selection.value?.kind).toBe('opening')
    expect(editor.dirty.value).toBe(true)
    expect(el.querySelector<HTMLButtonElement>('.host-save')?.disabled).toBe(false)

    button(el, 'floor-plan-edit-undo').click()
    await flush()

    expect(editor.plan.value!.rooms[0].openings).toHaveLength(openings)
    expect(el.querySelector<HTMLButtonElement>('.host-save')?.disabled).toBe(true)

    button(el, 'floor-plan-edit-remove-furniture').click()
    await flush()

    expect(surface.hasFurniture.value).toBe(false)
    expect(button(el, 'floor-plan-edit-remove-furniture').disabled).toBe(true)
    unmount()
  })

  it('the hint is the page\'s to place: it says how the keyboard is used, then what the next press does while a room is split', async () => {
    const { el, editor, onSplitRefused, surface, unmount } = await mountHost()
    const text = floorPlanEditorTexts('no')
    const hint = (): HTMLElement => el.querySelector<HTMLElement>('.host-hint')!

    // `hideHint`: the drawing shows no line of its own.
    expect(el.querySelector('.floor-plan-edit-hint')).toBeNull()
    expect(hint().dataset.kind).toBe('keyboard')
    expect(hint().textContent?.replace(/\s/g, ' ')).toContain('0,01 m')

    editor.startSplit('room-kjokken')
    await flush()

    expect(hint().dataset.kind).toBe('split')
    expect(hint().textContent).toBe(text.split.first)

    await press(el, { x: 4, y: 0 })
    expect(hint().textContent).toBe(text.split.second)

    // A line that ends where it started does not go through the room: the page is told, in the user's language.
    await press(el, { x: 4, y: 0 })

    expect(onSplitRefused).toHaveBeenCalledWith(text.split.refused)

    surface.splitRefused()
    expect(onSplitRefused).toHaveBeenCalledTimes(2)
    unmount()
  })

  it('the layers reach the parts that name one: the panel the page places draws in the page\'s own trades', async () => {
    const { el, editor, surface, unmount } = await mountHost({ layers: true })

    expect(surface.layerChoices.value).toEqual({ layers: LAYERS, more: [] })
    expect(el.querySelector('.host-side')?.children).toHaveLength(2)
    expect(el.querySelector('.host-side')?.textContent).toContain('Elektriker')

    editor.startTool({ kind: 'point', layer: 'electrician', type: null, label: 'Stikk', surface: 'floor' } as never)
    await flush()

    expect(el.querySelector<HTMLElement>('.host-hint')?.dataset.kind).toBe('tool')
    unmount()
  })

  it('Cmd/Ctrl+S asks the page to save and Cmd/Ctrl+Z undoes — while the editor is what the page shows, and only then', async () => {
    const active = ref(true)
    const { el, editor, onSave, unmount } = await mountHost({ active })

    await press(el, { x: 1.2, y: 0 })
    editor.addOpening('room-bad', 'bad-n', 'window')
    await flush()
    expect(editor.canUndo.value).toBe(true)

    expect(shortcut('s').defaultPrevented).toBe(true)
    expect(onSave).toHaveBeenCalledTimes(1)

    shortcut('z')
    expect(editor.canUndo.value).toBe(false)
    shortcut('z', { shiftKey: true })
    expect(editor.canUndo.value).toBe(true)

    // The page shows something else (the conversation): the keys are the page's own again.
    active.value = false
    await flush()

    expect(shortcut('s').defaultPrevented).toBe(false)
    shortcut('z')
    expect(onSave).toHaveBeenCalledTimes(1)
    expect(editor.canUndo.value).toBe(true)

    active.value = true
    await flush()
    shortcut('s')
    expect(onSave).toHaveBeenCalledTimes(2)

    // And never after the page is gone.
    unmount()
    expect(shortcut('s').defaultPrevented).toBe(false)
    expect(onSave).toHaveBeenCalledTimes(2)
  })

  it('with `fill` the drawing fills the page\'s box, has no card of its own, and hands on the zoom', async () => {
    const { el, canvas, onZoom, unmount } = await mountHost({ fill: true })
    const root = el.querySelector('.floor-plan-edit-canvas')!

    expect(root.classList.contains('floor-plan-edit-canvas--fill')).toBe(true)
    expect(root.querySelector('.floor-plan')?.classList.contains('floor-plan--fill')).toBe(true)
    expect(root.querySelector('.floor-plan')?.classList.contains('floor-plan-edit-canvas__drawing')).toBe(true)
    expect(canvas.value.zoomState).toEqual({ zoom: 1, fitted: true, canZoomIn: true, canZoomOut: false })

    canvas.value.zoomIn()
    await flush()

    expect(canvas.value.zoomState.zoom).toBeCloseTo(Math.SQRT2, 2)
    expect(onZoom).toHaveBeenLastCalledWith(expect.objectContaining({ fitted: false, canZoomOut: true }))

    canvas.value.fit()
    await flush()
    expect(canvas.value.zoomState.fitted).toBe(true)
    unmount()
  })

  it('a split does not scroll a drawing that fills its box, and does scroll the card', async () => {
    const scrolled = vi.fn()
    const original = HTMLElement.prototype.scrollIntoView

    HTMLElement.prototype.scrollIntoView = scrolled

    try {
      const filled = await mountHost({ fill: true })

      filled.editor.startSplit('room-kjokken')
      await flush()
      expect(scrolled).not.toHaveBeenCalled()
      filled.unmount()

      const card = await mountHost()

      card.editor.startSplit('room-kjokken')
      await flush()
      expect(scrolled).toHaveBeenCalledTimes(1)
      card.unmount()
    } finally {
      HTMLElement.prototype.scrollIntoView = original
    }
  })
})

describe('FloorPlanEditorWorkspace is the default composition (SIGN-2075)', () => {
  it('has the layout it always had: toolbar, then the work grid with the drawing card (640 high at most) and the side column', async () => {
    const editor = useFloorPlanEditor<FixturePlan>()
    editor.load(floorPlan())

    const { el, unmount } = mountWithApp(FloorPlanEditorWorkspace, { editor, drawingLabel: 'Plantegningen', locale: 'no', layers: LAYERS })
    await flush()

    const root = el.querySelector('.floor-plan-editor')!

    expect([...root.children].map((child) => child.className.split(' ')[0])).toEqual(['floor-plan-edit-toolbar', 'floor-plan-edit-work'])
    expect([...root.querySelector('.floor-plan-edit-work')!.children].map((child) => child.className.split(' ')[0])).toEqual(['floor-plan-edit-canvas', 'floor-plan-edit-side'])

    const canvas = root.querySelector('.floor-plan-edit-canvas')!

    // The card holds the drawing and the hint line, nothing else — and neither fills nor zooms.
    expect([...canvas.children].map((child) => child.tagName.toLowerCase())).toEqual(['div', 'p'])
    expect(canvas.classList.contains('floor-plan-edit-canvas--fill')).toBe(false)
    expect(canvas.querySelector('.floor-plan')?.classList.contains('floor-plan--fill')).toBe(false)
    expect(canvas.querySelector('p')?.classList.contains('floor-plan-edit-hint')).toBe(true)
    expect(canvas.querySelector('svg')?.getAttribute('role')).toBe('application')

    // The plan is 6 × 4.2 m and nothing has a width here (640): the width decides, well under the 640 the card allows in height.
    const svg = canvas.querySelector('svg')!

    expect(Number(svg.getAttribute('width'))).toBe(640)
    expect(Number(svg.getAttribute('height'))).toBeLessThan(640)

    // The side column: the layer panel, then the fields, each a card of the workspace.
    const side = [...root.querySelector('.floor-plan-edit-side')!.children]

    expect(side).toHaveLength(2)
    expect(side.every((child) => child.classList.contains('floor-plan-edit-inspector'))).toBe(true)
    expect(side[1].getAttribute('data-testid')).toBe('floor-plan-inspector')
    unmount()
  })
})
