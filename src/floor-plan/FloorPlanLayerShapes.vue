<script setup lang="ts">
import { computed, useId } from 'vue'
import { normalToward, roomCenter } from './floorPlanGeometry'
import { layerTone, pointGlyph, roomPoints, roomRuns, roomZones, runStyle, zonePattern, type LayerGlyphShape, type RunStyle, type ZonePattern } from './floorPlanLayers'
import { floorPlanLayerTexts, layerElementName } from './floorPlanLayerTexts'
import type { FloorPlanSelection } from './floorPlanEditing'
import type { FloorPlanDocument, FloorPlanPoint } from './model'

/**
 * The trades' layers of a plan, drawn on top of the rooms (SIGN-2034) — a
 * group inside the drawing's own SVG, in the plan's numbers (metres). A
 * zone is a tinted surface with its type's pattern (on a wall: a band
 * along the wall's inner face), a run a line in its type's style, a point
 * its type's symbol. Each layer has one colour (`layerTone`), the same in
 * every drawing. The elements of a hidden layer are not drawn.
 *
 * `unit` is how many metres one pixel is, so symbols and line widths keep
 * their size on the screen whatever the plan's scale is.
 */
const props = withDefaults(
  defineProps<{
    plan: FloorPlanDocument
    /** Metres per pixel. */
    unit: number
    locale: string
    /** Thinner, without symbols' details and without patterns — for thumbnails. */
    compact?: boolean
    /** The layers that are not shown. */
    hidden?: readonly string[]
    selection?: FloorPlanSelection | null
    /** The element that is being drawn: the places set so far, and where the pointer is. */
    draft?: { kind: 'point' | 'run' | 'zone'; layer: string; path: readonly FloorPlanPoint[]; hover: FloorPlanPoint | null } | null
  }>(),
  { compact: false, hidden: () => [], selection: null, draft: null },
)

const uid = useId()
const texts = computed(() => floorPlanLayerTexts(props.locale))
const hidden = computed(() => new Set(props.hidden))

const px = (pixels: number): number => Math.round(pixels * props.unit * 100000) / 100000

const glyphRadius = computed(() => px(props.compact ? 2.5 : 7))
const lineWidth = computed(() => px(props.compact ? 1 : 2))
const thin = computed(() => px(props.compact ? 0.6 : 1.25))

const DASHES: Record<RunStyle, number[] | null> = {
  solid: null,
  dashed: [7, 4],
  dotted: [1.5, 4],
  dash_dot: [9, 3, 1.5, 3],
  double: null,
  double_dashed: [7, 4],
}

const dashArray = (style: RunStyle): string | undefined => DASHES[style]?.map((length) => px(length)).join(' ')

const isSelected = (kind: 'point' | 'run' | 'zone', roomId: string, id: string): boolean =>
  props.selection !== null && props.selection.kind === kind && props.selection.roomId === roomId && 'elementId' in props.selection && props.selection.elementId === id

const pointList = (places: readonly FloorPlanPoint[]): string => places.map((place) => `${place.x},${place.y}`).join(' ')

/** The patterns in use: one per colour and pattern, so the drawing carries only what it shows. */
const patterns = computed(() => {
  const used = new Map<string, { id: string; color: string; pattern: ZonePattern }>()

  if (props.compact) {
    return used
  }

  for (const room of props.plan.rooms) {
    for (const zone of roomZones(room)) {
      const pattern = zonePattern(zone.type)

      if (hidden.value.has(zone.layer) || pattern === 'plain') {
        continue
      }

      const color = layerTone(zone.layer)
      const key = `${color}:${pattern}`

      if (!used.has(key)) {
        used.set(key, { id: `fp-zone-${uid}-${used.size}`, color, pattern })
      }
    }
  }

  return used
})

/** The size of one repeat of a pattern, in metres: 10 pixels. */
const patternSize = computed(() => px(10))

const zones = computed(() =>
  props.plan.rooms.flatMap((room) => {
    const center = roomCenter(room.outline)

    return roomZones(room)
      .filter((zone) => !hidden.value.has(zone.layer))
      .flatMap((zone) => {
        const color = layerTone(zone.layer)
        const pattern = zonePattern(zone.type)
        const fill = patterns.value.get(`${color}:${pattern}`)
        const base = {
          key: `${room.id}:${zone.id}`,
          id: zone.id,
          color,
          fill: fill === undefined ? null : `url(#${fill.id})`,
          name: layerElementName(texts.value, 'zone', zone),
          selected: isSelected('zone', room.id, zone.id),
        }

        if (zone.surface !== 'wall') {
          return zone.outline === null || zone.outline.length < 3 ? [] : [{ ...base, onWall: false, points: pointList(zone.outline) }]
        }

        if (zone.start === null || zone.end === null) {
          return []
        }

        // On a wall: a band along the wall, on the side the room is on.
        const normal = normalToward(zone.start, zone.end, center) ?? { x: 0, y: 0 }
        const near = px(props.compact ? 1.5 : 4)
        const far = px(props.compact ? 4 : 13)
        const at = (place: FloorPlanPoint, out: number): FloorPlanPoint => ({ x: place.x + normal.x * out, y: place.y + normal.y * out })

        return [{ ...base, onWall: true, points: pointList([at(zone.start, near), at(zone.end, near), at(zone.end, far), at(zone.start, far)]) }]
      })
  }),
)

const runs = computed(() =>
  props.plan.rooms.flatMap((room) =>
    roomRuns(room)
      .filter((run) => !hidden.value.has(run.layer) && run.path.length >= 2)
      .map((run) => {
        const style = runStyle(run.type)

        return {
          key: `${room.id}:${run.id}`,
          id: run.id,
          color: layerTone(run.layer),
          points: pointList(run.path),
          double: style === 'double' || style === 'double_dashed',
          dashes: dashArray(style),
          name: layerElementName(texts.value, 'run', run),
          selected: isSelected('run', room.id, run.id),
        }
      }),
  ),
)

const glyphPath = (shape: Extract<LayerGlyphShape, { kind: 'path' }>): string => `M${shape.points.map(([x, y]) => `${x} ${y}`).join(' L')}${shape.closed ? ' Z' : ''}`

const points = computed(() =>
  props.plan.rooms.flatMap((room) =>
    roomPoints(room)
      .filter((point) => !hidden.value.has(point.layer))
      .map((point) => ({
        key: `${room.id}:${point.id}`,
        id: point.id,
        color: layerTone(point.layer),
        transform: `translate(${point.position.x} ${point.position.y}) scale(${glyphRadius.value})`,
        // In a thumbnail a point is a dot: its symbol would be a smudge.
        shapes: props.compact ? [] : pointGlyph(point.type),
        name: layerElementName(texts.value, 'point', point),
        selected: isSelected('point', room.id, point.id),
      })),
  ),
)

/** The widths inside a symbol are in the symbol's own numbers: one pixel is this much there. */
const glyphStroke = computed(() => (glyphRadius.value > 0 ? thin.value / glyphRadius.value : 0))

const draft = computed(() => {
  const current = props.draft

  if (!current || current.kind === 'point') {
    return null
  }

  const places = current.hover === null ? current.path : [...current.path, current.hover]

  return places.length === 0 ? null : { color: layerTone(current.layer), points: pointList(places), closed: current.kind === 'zone' && places.length >= 3, set: current.path }
})
</script>

<template>
  <g class="fp-layers">
    <defs v-if="patterns.size > 0">
      <pattern v-for="entry in patterns.values()" :id="entry.id" :key="entry.id" :height="patternSize" patternUnits="userSpaceOnUse" :width="patternSize">
        <g class="fp-zone-pattern" :stroke="entry.color" :stroke-width="thin">
          <template v-if="entry.pattern === 'lines'">
            <line :x1="0" :x2="patternSize" :y1="patternSize / 2" :y2="patternSize / 2" />
          </template>
          <template v-else-if="entry.pattern === 'diagonal'">
            <line :x1="0" :x2="patternSize" :y1="patternSize" :y2="0" />
          </template>
          <template v-else-if="entry.pattern === 'cross'">
            <line :x1="0" :x2="patternSize" :y1="patternSize" :y2="0" />
            <line :x1="0" :x2="patternSize" :y1="0" :y2="patternSize" />
          </template>
          <template v-else-if="entry.pattern === 'grid'">
            <line :x1="0" :x2="patternSize" :y1="0" :y2="0" />
            <line :x1="0" :x2="0" :y1="0" :y2="patternSize" />
          </template>
          <template v-else-if="entry.pattern === 'dots'">
            <circle :cx="patternSize / 2" :cy="patternSize / 2" :fill="entry.color" :r="thin" stroke="none" />
          </template>
          <template v-else-if="entry.pattern === 'waves'">
            <polyline
              fill="none"
              :points="`0,${patternSize / 2} ${patternSize / 4},${patternSize / 4} ${patternSize / 2},${patternSize / 2} ${(patternSize * 3) / 4},${(patternSize * 3) / 4} ${patternSize},${patternSize / 2}`"
            />
          </template>
        </g>
      </pattern>
    </defs>

    <g v-for="zone in zones" :key="zone.key" class="fp-zone" :class="{ 'fp-zone--selected': zone.selected, 'fp-zone--wall': zone.onWall }" :data-zone-id="zone.id">
      <title>{{ zone.name }}</title>
      <polygon class="fp-zone__tint" :fill="zone.color" :points="zone.points" />
      <polygon v-if="zone.fill" class="fp-zone__pattern" :fill="zone.fill" :points="zone.points" />
      <polygon class="fp-zone__edge" fill="none" :points="zone.points" :stroke="zone.color" :stroke-dasharray="`${px(5)} ${px(3)}`" :stroke-width="zone.selected ? lineWidth * 1.5 : thin" />
    </g>

    <g v-for="run in runs" :key="run.key" class="fp-run" :class="{ 'fp-run--selected': run.selected }" :data-run-id="run.id">
      <title>{{ run.name }}</title>
      <polyline v-if="run.selected" class="fp-run__halo" fill="none" :points="run.points" :stroke="run.color" :stroke-width="lineWidth * 4" />
      <polyline class="fp-run__line" fill="none" :points="run.points" :stroke="run.color" :stroke-dasharray="run.dashes" :stroke-width="run.double ? lineWidth * 2.4 : lineWidth" />
      <!-- A duct or a tray is two lines: the colour, with the drawing's own surface down its middle. -->
      <polyline v-if="run.double" class="fp-run__gap" fill="none" :points="run.points" :stroke-width="lineWidth * 0.9" />
    </g>

    <g v-for="point in points" :key="point.key" class="fp-point" :class="{ 'fp-point--selected': point.selected }" :data-point-id="point.id" :transform="point.transform">
      <title>{{ point.name }}</title>
      <circle v-if="point.selected" class="fp-point__halo" :fill="point.color" r="1.9" />
      <circle class="fp-point__ground" r="1.25" />
      <circle v-if="point.shapes.length === 0" :fill="point.color" r="1" />
      <template v-for="(shape, index) in point.shapes" :key="index">
        <circle v-if="shape.kind === 'circle'" :cx="shape.cx" :cy="shape.cy" :fill="shape.fill ? point.color : 'none'" :r="shape.r" :stroke="point.color" :stroke-width="glyphStroke" />
        <line v-else-if="shape.kind === 'line'" :stroke="point.color" :stroke-width="glyphStroke" :x1="shape.x1" :x2="shape.x2" :y1="shape.y1" :y2="shape.y2" />
        <path v-else class="fp-point__path" :d="glyphPath(shape)" :fill="shape.fill ? point.color : 'none'" :stroke="point.color" :stroke-width="glyphStroke" />
      </template>
    </g>

    <!-- What is being drawn: the places set so far, and the stretch to where the pointer is. -->
    <g v-if="draft" class="fp-layer-draft" data-testid="floor-plan-layer-draft">
      <polygon v-if="draft.closed" class="fp-layer-draft__area" :fill="draft.color" :points="draft.points" />
      <polyline class="fp-layer-draft__line" fill="none" :points="draft.points" :stroke="draft.color" :stroke-dasharray="`${px(4)} ${px(3)}`" :stroke-width="lineWidth" />
      <circle v-for="(place, index) in draft.set" :key="index" class="fp-layer-draft__spot" :cx="place.x" :cy="place.y" :fill="draft.color" :r="px(3.5)" />
    </g>
  </g>
</template>

<style scoped>
.fp-zone__tint {
  fill-opacity: 0.12;
  stroke: none;
}

.fp-zone--wall .fp-zone__tint {
  fill-opacity: 0.3;
}

.fp-zone--selected .fp-zone__tint {
  fill-opacity: 0.26;
}

.fp-zone__pattern {
  stroke: none;
}

.fp-zone-pattern {
  fill: none;
  stroke-opacity: 0.55;
}

.fp-zone__edge {
  stroke-linejoin: round;
}

.fp-run__line {
  stroke-linecap: round;
  stroke-linejoin: round;
}

.fp-run__gap {
  stroke: rgb(var(--v-theme-surface));
  stroke-linecap: round;
  stroke-linejoin: round;
}

.fp-run__halo,
.fp-point__halo {
  opacity: 0.25;
}

.fp-point__ground {
  fill: rgb(var(--v-theme-surface));
}

.fp-point__path {
  stroke-linecap: round;
  stroke-linejoin: round;
}

.fp-layer-draft {
  pointer-events: none;
}

.fp-layer-draft__area {
  fill-opacity: 0.14;
}
</style>
