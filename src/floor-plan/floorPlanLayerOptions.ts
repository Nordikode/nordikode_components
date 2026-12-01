import type { ComputedRef, InjectionKey } from 'vue'

/** A layer a person can draw in: a trade from the platform's trade list, with its name in the user's language. */
export interface FloorPlanLayerOption {
  /** The trade key. */
  key: string
  name: string
}

/**
 * The layers the editor offers (SIGN-2034), handed from the work surface to
 * the parts that name a layer. The app owns the list — the trades are the
 * platform's, read from core — and gives the company's own trades first.
 */
export interface FloorPlanLayerChoices {
  /** The layers shown at once: the company's own trades. */
  layers: readonly FloorPlanLayerOption[]
  /** The rest of the platform's trades, behind «More trades». */
  more: readonly FloorPlanLayerOption[]
}

export const FLOOR_PLAN_LAYER_CHOICES: InjectionKey<ComputedRef<FloorPlanLayerChoices | null>> = Symbol('floorPlanLayerChoices')

/** The name of a layer: the trade's name when the app has it, otherwise the key itself — never a guess. */
export const layerName = (choices: FloorPlanLayerChoices | null, key: string): string =>
  [...(choices?.layers ?? []), ...(choices?.more ?? [])].find((option) => option.key === key)?.name ?? key
