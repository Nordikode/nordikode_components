import { computed, onBeforeUnmount, onMounted, provide, toValue, watch, type ComputedRef, type MaybeRefOrGetter } from 'vue'
import { OPENING_MIN_WALL, hasFurniture as roomHasFurniture, removeAllObjectsInPlan } from './floorPlanEditing'
import { floorPlanEditorTexts, newFloorPlanRoomName } from './floorPlanEditorTexts'
import { distance } from './floorPlanGeometry'
import { FLOOR_PLAN_LAYER_CHOICES, type FloorPlanLayerChoices, type FloorPlanLayerOption } from './floorPlanLayerOptions'
import { floorPlanLayerTexts } from './floorPlanLayerTexts'
import { floorPlanNames } from './floorPlanNames'
import { formatLength } from './measurements'
import { FLOOR_PLAN_OBJECT_CATEGORIES, type FloorPlanDocument, type FloorPlanObjectCategory, type FloorPlanOpeningKind, type FloorPlanPoint } from './model'
import { fillFloorPlanText } from './textFiles'
import type { FloorPlanEditor } from './useFloorPlanEditor'

/** One press on an arrow key in the drawing moves the selection so many metres. */
const NUDGE_STEP = 0.01

export interface FloorPlanEditorSurfaceOptions<P extends FloorPlanDocument = FloorPlanDocument> {
  /** The editor the page owns (`useFloorPlanEditor`). The same one for the life of the page. */
  editor: FloorPlanEditor<P>
  /** The user's UI locale (`no`, `sv`, `pt-BR`): the language of the texts, and how the measurements are written. */
  locale: MaybeRefOrGetter<string>
  /** The trades' layers the person can draw in (SIGN-2034). Without them the editor has no layers. */
  layers?: MaybeRefOrGetter<readonly FloorPlanLayerOption[] | undefined>
  /** The rest of the platform's trades, offered behind «More trades». */
  moreLayers?: MaybeRefOrGetter<readonly FloorPlanLayerOption[] | undefined>
  /**
   * Whether the editor is the thing on the page right now. While it is not — a page that shows the editor as one of
   * its modes — the shortcuts rest. On by default.
   */
  active?: MaybeRefOrGetter<boolean>
  /** Cmd/Ctrl+S: the page that owns the plan saves. */
  onSave?: () => void
  /** The room could not be split there: the page shows `message` as an error, the way the app shows errors. */
  onSplitRefused?: (message: string) => void
}

/** What the line by the drawing says: what the next press does while a room is split or something is drawn, otherwise how the keyboard is used. */
export interface FloorPlanEditorHint {
  kind: 'split' | 'tool' | 'keyboard'
  text: string
}

/**
 * What the parts of the room editor share (SIGN-2075): the toolbar
 * (`FloorPlanEditorToolbar`), the drawing (`FloorPlanEditorCanvas`), the
 * layer panel (`FloorPlanLayerPanel`) and the fields (`FloorPlanInspector`).
 * The page makes it once and hands it to the parts it places.
 */
export interface FloorPlanEditorSurface<P extends FloorPlanDocument = FloorPlanDocument> {
  editor: FloorPlanEditor<P>
  locale: ComputedRef<string>
  /** The layers, for every part that names one. Null: this editor has no layers, and no layer panel. */
  layerChoices: ComputedRef<FloorPlanLayerChoices | null>
  /** The line by the drawing. */
  hint: ComputedRef<FloorPlanEditorHint>
  /** A door, a window or an opening can be put on the selected wall: one is selected, and it is long enough. */
  canAddOpening: ComputedRef<boolean>
  /** The room new furniture is put in: the one the selection belongs to, or the only one. Null: select a room first. */
  furnitureRoomId: ComputedRef<string | null>
  /** The kinds of furniture, by name in the user's language. */
  objectChoices: ComputedRef<{ category: FloorPlanObjectCategory; name: string }[]>
  /** The plan has furniture to remove (columns and beams are part of the building, not furniture). */
  hasFurniture: ComputedRef<boolean>
  /** A new door, window or opening in the middle of the selected wall. */
  addOpening: (kind: FloorPlanOpeningKind) => void
  /** New furniture in the middle of `furnitureRoomId`. */
  addObject: (category: FloorPlanObjectCategory) => void
  removeAllFurniture: () => void
  /** A place in the drawing is chosen for the split line; says so (`onSplitRefused`) when the room could not be split there. */
  pickSplitPoint: (point: FloorPlanPoint, reach?: number) => void
  /** The room could not be split: tells the page, with the text in the user's language. */
  splitRefused: () => void
  /** Asks the page to save (`onSave`). */
  save: () => void
}

/**
 * The room editor without a layout (SIGN-2075). `useFloorPlanEditor` is the
 * editing itself — the plan, the selection, undo and redo, the split and the
 * layer tool. This is everything the visual parts share on top of it: what
 * the toolbar can add and where, the hint by the drawing, the split that is
 * refused, the layers the parts name, and the keyboard shortcuts of the page
 * (Cmd/Ctrl+Z, Shift+Z or Y, and S).
 *
 * `FloorPlanEditorWorkspace` is the default composition. A page that wants
 * its own layout calls this in its `setup` and places the parts itself:
 *
 *   const editor = useFloorPlanEditor<Plan>()
 *   const surface = useFloorPlanEditorSurface({ editor, locale, layers, onSave: save, onSplitRefused: toast })
 *
 * It must be called in the `setup` of a component that is an ancestor of the
 * parts: it provides the layers to them and follows the component's life.
 */
export const useFloorPlanEditorSurface = <P extends FloorPlanDocument>(options: FloorPlanEditorSurfaceOptions<P>): FloorPlanEditorSurface<P> => {
  const { editor } = options
  const plan = editor.plan
  const selection = editor.selection
  const locale = computed(() => toValue(options.locale))
  const text = computed(() => floorPlanEditorTexts(locale.value))
  const layerText = computed(() => floorPlanLayerTexts(locale.value))
  const names = computed(() => floorPlanNames(locale.value))

  const layerChoices = computed<FloorPlanLayerChoices | null>(() => {
    const layers = toValue(options.layers)

    return layers === undefined ? null : { layers, more: toValue(options.moreLayers) ?? [] }
  })

  provide(FLOOR_PLAN_LAYER_CHOICES, layerChoices)

  /* ---------- the hint ---------- */

  /** What the next press in the drawing does while something is drawn in a layer. */
  const toolHint = computed(() => {
    const tool = editor.tool.value

    if (tool === null) {
      return null
    }

    if (tool.kind === 'zone' && tool.surface === 'wall') {
      return layerText.value.hints.wall
    }

    return tool.kind === 'point' || tool.path.length === 0 ? layerText.value.hints[tool.kind] : `${layerText.value.hints[tool.kind]} ${layerText.value.hints.undo}`
  })

  const hint = computed<FloorPlanEditorHint>(() => {
    if (editor.split.value) {
      return { kind: 'split', text: editor.split.value.from ? text.value.split.second : text.value.split.first }
    }

    if (toolHint.value !== null) {
      return { kind: 'tool', text: toolHint.value }
    }

    return { kind: 'keyboard', text: fillFloorPlanText(text.value.keyboardHint, { step: formatLength(NUDGE_STEP, locale.value) }) }
  })

  /* ---------- the toolbar ---------- */

  const selectedWall = computed(() => {
    const target = selection.value

    return target?.kind === 'wall' ? (editor.selectedRoom.value?.walls.find((wall) => wall.id === target.wallId) ?? null) : null
  })

  /** Dør, vindu og åpning settes på den valgte veggen — når den er lang nok. */
  const canAddOpening = computed(() => selectedWall.value !== null && distance(selectedWall.value.start, selectedWall.value.end) >= OPENING_MIN_WALL)

  /** Inventar settes i rommet det valgte hører til; har planen bare ett rom, er det rommet. */
  const furnitureRoomId = computed(() => editor.selectedRoom.value?.id ?? (plan.value?.rooms.length === 1 ? plan.value.rooms[0].id : null))

  const objectChoices = computed(() =>
    FLOOR_PLAN_OBJECT_CATEGORIES.map((category) => ({ category, name: names.value.objects[category] })).sort((left, right) => left.name.localeCompare(right.name, locale.value)),
  )

  // Søyler og bjelker er en del av bygget, ikke inventar (SIGN-2014).
  const hasFurniture = computed(() => plan.value?.rooms.some(roomHasFurniture) ?? false)

  const addOpening = (kind: FloorPlanOpeningKind): void => {
    const target = selection.value

    if (target?.kind === 'wall') {
      editor.addOpening(target.roomId, target.wallId, kind)
    }
  }

  const addObject = (category: FloorPlanObjectCategory): void => {
    if (furnitureRoomId.value) {
      editor.addObject(furnitureRoomId.value, category)
    }
  }

  const removeAllFurniture = (): void => {
    editor.apply(removeAllObjectsInPlan)
  }

  /* ---------- dele et rom (SIGN-1982) ---------- */

  const splitRefused = (): void => {
    options.onSplitRefused?.(text.value.split.refused)
  }

  /** Et sted i tegningen er valgt for skillelinja: det første huskes, steder inne i rommet er knekkpunkter, og et sted ved omrisset deler rommet. */
  const pickSplitPoint = (point: FloorPlanPoint, reach?: number): void => {
    if (editor.pickSplitPoint(point, newFloorPlanRoomName(plan.value, locale.value), reach) === 'refused') {
      splitRefused()
    }
  }

  const save = (): void => {
    options.onSave?.()
  }

  /* ---------- tastaturet ---------- */

  // Snarveiene fra «Se tilbud» (SIGN-1957). Mens man skriver i et felt, angrer
  // Cmd/Ctrl+Z tegn for tegn i feltet (nettleserens egen angring); ellers
  // angres forrige endring i planen. Cmd/Ctrl+S lagrer, og åpner aldri
  // nettleserens lagre-dialog. Tegningen tar de samme tastene selv når den har
  // fokus, og stopper dem før de kommer hit.
  const onShortcut = (event: KeyboardEvent): void => {
    if (plan.value === null || !(event.metaKey || event.ctrlKey) || event.altKey) {
      return
    }

    const key = event.key.toLowerCase()

    if (key === 's') {
      event.preventDefault()

      const active = window.document.activeElement

      // Det som står i feltet meldes først, så det er med i lagringen.
      if (active instanceof HTMLElement && active.closest('input, textarea') !== null) {
        active.blur()
      }

      save()

      return
    }

    if (key !== 'z' && key !== 'y') {
      return
    }

    const target = event.target

    if (target instanceof HTMLElement && (target.isContentEditable || target.closest('input, textarea, [contenteditable]') !== null)) {
      return
    }

    event.preventDefault()

    if (key === 'y' || event.shiftKey) {
      editor.redo()
    } else {
      editor.undo()
    }
  }

  // The shortcuts are the page's while the editor is what the page shows — and only then.
  const active = computed(() => (options.active === undefined ? true : toValue(options.active)))
  let mounted = false
  let listening = false

  const listen = (): void => {
    const wanted = mounted && active.value

    if (wanted && !listening) {
      window.addEventListener('keydown', onShortcut)
    } else if (!wanted && listening) {
      window.removeEventListener('keydown', onShortcut)
    }

    listening = wanted
  }

  onMounted(() => {
    mounted = true
    listen()
  })
  onBeforeUnmount(() => {
    mounted = false
    listen()
  })
  watch(active, listen)

  return { editor, locale, layerChoices, hint, canAddOpening, furnitureRoomId, objectChoices, hasFurniture, addOpening, addObject, removeAllFurniture, pickSplitPoint, splitRefused, save }
}
