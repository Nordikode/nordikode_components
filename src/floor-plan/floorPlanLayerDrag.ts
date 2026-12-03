/**
 * What is carried when an element of a trade's layer is dragged from the
 * palette onto a drawing (SIGN-2079): the layer it is drawn in and what it
 * is — a type of the catalogue, or no type and the person's own text. The
 * drawing it is dropped on decides where it sits; the 2D plan and the 3D
 * view read the same data.
 */
export interface LayerDragElement {
  layer: string
  type: string | null
  label?: string | null
}

/** The type of the dragged data. A browser only tells a drop target the types while something is dragged over it, never the data. */
export const LAYER_DRAG_TYPE = 'application/x-nordikode-layer-point'

export const writeLayerDrag = (transfer: DataTransfer | null, element: LayerDragElement): void => {
  if (transfer === null) {
    return
  }

  transfer.setData(LAYER_DRAG_TYPE, JSON.stringify({ layer: element.layer, type: element.type, label: element.label ?? null }))
  transfer.effectAllowed = 'copy'
}

/** Whether what is dragged over a drawing is an element of a layer. */
export const hasLayerDrag = (transfer: DataTransfer | null): boolean => transfer !== null && [...transfer.types].includes(LAYER_DRAG_TYPE)

/** What was dropped, or null when it is not an element of a layer — data from somewhere else is never trusted to have the shape. */
export const readLayerDrag = (transfer: DataTransfer | null): LayerDragElement | null => {
  if (transfer === null) {
    return null
  }

  try {
    const data: unknown = JSON.parse(transfer.getData(LAYER_DRAG_TYPE))

    if (typeof data !== 'object' || data === null) {
      return null
    }

    const { layer, type, label } = data as Record<string, unknown>

    if (typeof layer !== 'string' || layer === '' || !(type === null || typeof type === 'string')) {
      return null
    }

    return { layer, type, label: typeof label === 'string' ? label : null }
  } catch {
    return null
  }
}
