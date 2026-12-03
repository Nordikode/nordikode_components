/// <reference types="vite/client" />
import type { FloorPlanLayerKind, FloorPlanLayerList, FloorPlanLayerMount } from './floorPlanLayers'
import { textsByLocale, textsFor } from './textFiles'

/**
 * What the trades' layers are called (SIGN-2034): the types of the
 * catalogue, and the texts of the layer panel and the drawing tools — one
 * file per language in `texts/layers`. The names of the trades themselves
 * are not here: the platform's trade list has them, and the app passes them
 * in. A text with a placeholder (`{layer}`) is filled with
 * `fillFloorPlanText`.
 */
export interface FloorPlanLayerTexts {
  /** Per list: catalogue type → name. */
  points: Record<string, string>
  runs: Record<string, string>
  zones: Record<string, string>
  kinds: Record<FloorPlanLayerKind, string>
  /** An element without a type: «Own point». */
  custom: Record<FloorPlanLayerKind, string>
  mounts: Record<FloorPlanLayerMount, string>
  surfaces: Record<FloorPlanLayerMount, string>
  panel: {
    title: string
    empty: string
    more: string
    /** `{layer}`. */
    show: string
    hide: string
    drawIn: string
    active: string
    /** `{count}`. */
    count: string
  }
  legend: string
  tools: {
    title: string
    point: string
    run: string
    zone: string
    type: string
    where: string
    wholeFloor: string
    wholeCeiling: string
    partOfFloor: string
    partOfCeiling: string
    onWall: string
    label: string
    done: string
    stop: string
    selectLayerFirst: string
  }
  /** The palette of the layer panel (SIGN-2079): the headings of the three kinds, and how an element gets into the drawing. */
  palette: { point: string; run: string; zone: string; hint: string; all: string; own: string; drag: string }
  hints: { point: string; run: string; zone: string; wall: string; undo: string }
  fields: {
    layer: string
    type: string
    noType: string
    label: string
    mount: string
    notStated: string
    height: string
    bottom: string
    top: string
    length: string
    area: string
    delete: string
  }
  /** `{name}`, `{room}`. */
  item: string
}

const texts = textsByLocale<FloorPlanLayerTexts>(import.meta.glob('./texts/layers/*.json', { eager: true, import: 'default' }))

/** The texts in the user's language (`no`, `sv`, `pt-BR`), with the source language as the reserve. */
export const floorPlanLayerTexts = (locale?: string | null): FloorPlanLayerTexts => textsFor(texts, locale)

/**
 * What an element is called: the name of its type, the text the person
 * wrote when it has no type, and «Own point» when it has neither a known
 * type nor a text. The text is shown, never read (SIGN-1899).
 */
export const layerElementName = (texts: FloorPlanLayerTexts, kind: FloorPlanLayerKind, element: { type: string | null; label: string | null }): string => {
  const list: FloorPlanLayerList = kind === 'point' ? 'points' : kind === 'run' ? 'runs' : 'zones'
  const named = element.type === null ? undefined : texts[list][element.type]

  return named ?? (element.label !== null && element.label !== '' ? element.label : texts.custom[kind])
}
