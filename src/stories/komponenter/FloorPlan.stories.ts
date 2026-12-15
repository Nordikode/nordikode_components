import { defineComponent, h, ref } from 'vue'
import type { Meta, StoryObj } from '@storybook/vue3-vite'
import FloorPlan3dView from '../../floor-plan/FloorPlan3dView.vue'
import FloorPlanDrawing from '../../floor-plan/FloorPlanDrawing.vue'
import FloorPlanEditorWorkspace from '../../floor-plan/FloorPlanEditorWorkspace.vue'
import FloorPlanEditorCanvas from '../../floor-plan/FloorPlanEditorCanvas.vue'
import FloorPlanInspector from '../../floor-plan/FloorPlanInspector.vue'
import FloorPlanLayerPanel from '../../floor-plan/FloorPlanLayerPanel.vue'
import type { LayerPointSeat } from '../../floor-plan/floorPlan3dEditing'
import type { LayerDragElement } from '../../floor-plan/floorPlanLayerDrag'
import { useFloorPlanEditorSurface } from '../../floor-plan/useFloorPlanEditorSurface'
import FloorPlanLayerLegend from '../../floor-plan/FloorPlanLayerLegend.vue'
import type { FloorPlanDocument, FloorPlanRoom } from '../../floor-plan/model'
import { sketchMarks } from '../../floor-plan/sketchMarks'
import { useFloorPlanEditor } from '../../floor-plan/useFloorPlanEditor'
import { wholeFloorPlan } from '../../../tests/floor-plan/support/wholeFloorScan'

// Plantegningen (SIGN-794, delt siden SIGN-2041): tegningen, redigeringen og
// 3D-visningen fra `@nordikode/components/floor-plan`. Sign viser og redigerer
// plantegninger med dem, Sketch skisser — samme romdokument, én implementasjon.
// Appen eier dataene (hvor planen kommer fra og hvordan den lagres) og gir
// planen og brukerens språk (`locale`); tekstene ligger i pakka.

const meta: Meta<typeof FloorPlanDrawing> = {
  title: 'Komponenter/FloorPlan',
  component: FloorPlanDrawing,
  argTypes: {
    locale: { control: 'text' },
    compact: { control: 'boolean' },
  },
}

export default meta
type Story = StoryObj<typeof FloorPlanDrawing>

const HEIGHT = 2.4

const measurements = (floorArea: number, perimeter: number): FloorPlanRoom['measurements'] => ({
  floorArea,
  wallArea: null,
  wallAreaGross: perimeter * HEIGHT,
  ceilingArea: floorArea,
  perimeter,
  ceilingHeight: HEIGHT,
  ceilingHeightMin: null,
  volume: floorArea * HEIGHT,
})

/** Et rektangulært rom med fire vegger i takhøyden, hjørnene med klokka fra øverst til venstre. */
const rectangle = (id: string, name: string, category: string | null, x: number, y: number, width: number, depth: number): FloorPlanRoom => {
  const outline = [
    { x, y },
    { x: x + width, y },
    { x: x + width, y: y + depth },
    { x, y: y + depth },
  ]

  return {
    id,
    name,
    category,
    floorColor: null,
    wallColor: null,
    ceilingColor: null,
    outline,
    walls: outline.map((start, index) => ({
      id: `${id}-wall-${index + 1}`,
      start,
      end: outline[(index + 1) % outline.length],
      height: HEIGHT,
      profile: null,
      color: null,
    })),
    openings: [],
    objects: [],
    measurements: measurements(width * depth, 2 * (width + depth)),
  }
}

// Norske eksempeldata: bad og kjøkken side om side, med gangen under.
const bad: FloorPlanRoom = {
  ...rectangle('bad', 'Bad', 'bathroom', 0, 0, 2.4, 2.6),
  openings: [
    { id: 'bad-dor', kind: 'door', start: { x: 0.8, y: 2.6 }, end: { x: 1.6, y: 2.6 }, height: 2, sill: 0, hinge: 'start', swing: 'left' },
    { id: 'bad-vindu', kind: 'window', start: { x: 0, y: 0.8 }, end: { x: 0, y: 1.6 }, height: 0.6, sill: 1.4, hinge: null, swing: null },
  ],
  objects: [
    { id: 'toalett', category: 'toilet', center: { x: 2, y: 0.5 }, width: 0.4, depth: 0.7, rotation: Math.PI / 2, height: null, variant: null, elevation: null },
    { id: 'vask', category: 'sink', center: { x: 0.9, y: 0.3 }, width: 0.6, depth: 0.45, rotation: 0, height: null, variant: null, elevation: null },
  ],
}

const kjokken: FloorPlanRoom = {
  ...rectangle('kjokken', 'Kjøkken', 'kitchen', 2.4, 0, 3.6, 2.6),
  openings: [
    { id: 'kjokken-dor', kind: 'door', start: { x: 3.4, y: 2.6 }, end: { x: 4.3, y: 2.6 }, height: 2, sill: 0, hinge: 'end', swing: 'left' },
    { id: 'kjokken-vindu', kind: 'window', start: { x: 3.4, y: 0 }, end: { x: 5, y: 0 }, height: 1.2, sill: 0.9, hinge: null, swing: null },
  ],
  objects: [
    { id: 'kjoleskap', category: 'refrigerator', center: { x: 2.8, y: 0.35 }, width: 0.6, depth: 0.6, rotation: 0, height: 1.8, variant: null, elevation: null },
    { id: 'komfyr', category: 'stove', center: { x: 5.65, y: 1.2 }, width: 0.6, depth: 0.6, rotation: Math.PI / 2, height: 0.9, variant: null, elevation: null },
    { id: 'bord', category: 'table', center: { x: 4.2, y: 1.4 }, width: 1.2, depth: 0.8, rotation: 0, height: 0.75, variant: 'rectangular', elevation: null },
  ],
}

const gang: FloorPlanRoom = {
  ...rectangle('gang', 'Gang', null, 0, 2.6, 6, 1.6),
  openings: [{ id: 'inngang', kind: 'door', start: { x: 2.6, y: 4.2 }, end: { x: 3.5, y: 4.2 }, height: 2.1, sill: 0, hinge: 'start', swing: 'left' }],
}

const plan = (): FloorPlanDocument => ({ rooms: [bad, kjokken, gang] })

export const Plantegning: Story = {
  args: { plan: plan(), label: 'Plantegning: 1. etasje', locale: 'no' },
}

// Miniatyren i kort og lister: uten mål og romnavn.
export const Miniatyr: Story = {
  args: { plan: plan(), label: 'Plantegning: 1. etasje', locale: 'no', compact: true, maxHeight: 120 },
}

// Farger er data personen har valgt: gulvet fylles, en malt vegg får fargen
// på veggstreken og som et bånd langs innsiden (SIGN-2048) — også på veggen
// badet deler med kjøkkenet. Takfargen tegnes ikke i en plan sett ovenfra;
// med `showCeilingColor` står den som en linje i romnavnet.
export const MedFarger: Story = {
  args: {
    plan: {
      rooms: [
        { ...bad, floorColor: '#9fb1c1', wallColor: '#f4f1ea' },
        { ...kjokken, floorColor: '#d8b98a', ceilingColor: '#f4f1ea', walls: kjokken.walls.map((wall, index) => (index === 0 ? { ...wall, color: '#a9b8a0' } : wall)) },
        gang,
      ],
    },
    label: 'Plantegning: 1. etasje',
    locale: 'no',
    showCeilingColor: true,
  },
}

// Et bilde som er større enn en skjerm (fila en skisse sender til prosjektet)
// ber om større tekst og streker, så målene kan leses i bildet (SIGN-2048).
export const ForstorretTilBilde: Story = {
  args: { plan: plan(), label: 'Plantegning: 1. etasje', locale: 'no', magnification: 2, maxHeight: 900 },
}

// Det en skisse har endret, tegnet oppå planen: veggen mellom bad og kjøkken
// er revet (stiplet skygge), kjøkkenvinduet er flyttet, og en søyle er ny.
// Serveren regner ut hva som er endret — tegningen sammenligner aldri selv.
export const EndringerISkisse: Story = {
  render: () => {
    const badEtter: FloorPlanRoom = { ...bad, walls: bad.walls.filter((wall) => wall.id !== 'bad-wall-2') }
    const kjokkenEtter: FloorPlanRoom = {
      ...kjokken,
      walls: kjokken.walls.filter((wall) => wall.id !== 'kjokken-wall-4'),
      openings: kjokken.openings.map((opening) => (opening.id === 'kjokken-vindu' ? { ...opening, start: { x: 3.8, y: 0 }, end: { x: 5.4, y: 0 } } : opening)),
      objects: [
        ...kjokken.objects,
        { id: 'soyle', category: 'column', center: { x: 2.4, y: 1.3 }, width: 0.2, depth: 0.2, rotation: 0, height: HEIGHT, variant: 'square', elevation: null },
      ],
    }
    const rooms = [badEtter, kjokkenEtter, gang]
    const marks = sketchMarks({
      rooms,
      baseRooms: plan().rooms,
      changes: [
        { elementType: 'wall', elementId: 'bad-wall-2', roomId: 'bad', change: 'removed' },
        { elementType: 'wall', elementId: 'kjokken-wall-4', roomId: 'kjokken', change: 'removed' },
        { elementType: 'object', elementId: 'soyle', roomId: 'kjokken', change: 'added' },
        { elementType: 'opening', elementId: 'kjokken-vindu', roomId: 'kjokken', change: 'moved' },
      ],
    })

    return h(FloorPlanDrawing, { plan: { rooms }, label: 'Skisse: åpent kjøkken', locale: 'no', marks })
  },
}

// Redigeringen: verktøylinja, tegningen som arbeidsflate og feltene for det
// som er valgt. Siden eier planen og lagringen; komponenten endrer rommene
// gjennom `editor` og sier fra (`save`, `splitRefused`).
const Redigerer = defineComponent({
  setup() {
    const editor = useFloorPlanEditor()
    const melding = ref('')

    editor.load(plan())

    return () =>
      h('div', { style: { containerType: 'inline-size' } }, [
        h(FloorPlanEditorWorkspace, {
          editor,
          drawingLabel: 'Plantegningen 1. etasje. Velg og dra for å redigere.',
          locale: 'no',
          onSave: () => {
            melding.value = 'Siden lagrer planen.'
          },
          onSplitRefused: (message: string) => {
            melding.value = message
          },
        }),
        h('p', { 'aria-live': 'polite', style: { color: 'var(--nk-text-secondary)', fontSize: 'var(--nk-text-label)' } }, melding.value),
      ])
  },
})

export const Redigering: Story = {
  parameters: { layout: 'fullscreen' },
  render: () => h(Redigerer),
}

// Et skann av en hel etasje som ble lagret som ett rom (SIGN-2263). Velg
// rommet: «Del opp i rom» gir ett rom for hvert rom veggene lukker.
const RedigererAvHelEtasje = defineComponent({
  setup() {
    const editor = useFloorPlanEditor()

    editor.load(wholeFloorPlan())

    return () =>
      h('div', { style: { containerType: 'inline-size' } }, [
        h(FloorPlanEditorWorkspace, {
          editor,
          drawingLabel: 'Skann av en hel etasje, lagret som ett rom. Velg rommet for å dele det opp.',
          locale: 'no',
        }),
      ])
  },
})

export const SkannAvHelEtasje: Story = {
  parameters: { layout: 'fullscreen' },
  render: () => h(RedigererAvHelEtasje),
}

// Fagenes lag (SIGN-2034): det elektrikeren, rørleggeren og flisleggeren
// tegner oppå rommet. Hvert lag har én farge, og kan skjules og vises.
const medLag = (): FloorPlanDocument => ({
  rooms: [
    {
      ...bad,
      points: [
        { id: 'stikk', layer: 'electrical', type: 'socket_double', label: null, position: { x: 1.5, y: 0 }, mount: 'wall', height: 0.3 },
        { id: 'bryter', layer: 'electrical', type: 'switch', label: null, position: { x: 1.9, y: 2.6 }, mount: 'wall', height: 1 },
        { id: 'taklampe', layer: 'electrical', type: 'light_ceiling', label: null, position: { x: 1.2, y: 1.3 }, mount: 'ceiling', height: null },
        { id: 'sluk', layer: 'plumbing', type: 'floor_drain', label: null, position: { x: 0.5, y: 2.1 }, mount: 'floor', height: null },
        { id: 'stoppekran', layer: 'plumbing', type: 'stop_valve', label: null, position: { x: 2.4, y: 2.2 }, mount: 'wall', height: 0.5 },
        { id: 'avtrekk', layer: 'ventilation', type: 'extract_valve', label: null, position: { x: 0.6, y: 0.9 }, mount: 'ceiling', height: null },
      ],
      runs: [
        { id: 'avlop', layer: 'plumbing', type: 'waste_pipe', label: null, path: [{ x: 0.5, y: 2.1 }, { x: 0.5, y: 0.6 }, { x: 2, y: 0.6 }], mount: 'floor', height: null, length: 3 },
        { id: 'kaldt', layer: 'plumbing', type: 'water_pipe_cold', label: null, path: [{ x: 2.4, y: 2.2 }, { x: 2.4, y: 0.3 }, { x: 0.9, y: 0 }], mount: 'wall', height: 0.5, length: 3.4 },
        { id: 'kanal', layer: 'ventilation', type: 'duct_extract', label: null, path: [{ x: 0.6, y: 0.9 }, { x: 2.4, y: 0.9 }], mount: 'ceiling', height: null, length: 1.8 },
      ],
      zones: [
        { id: 'flis-vegg', layer: 'tiling', type: 'tiles', label: null, surface: 'wall', outline: null, start: { x: 0, y: 0 }, end: { x: 2.4, y: 0 }, bottom: 0, top: 1.2, area: 2.88 },
        { id: 'gulvvarme', layer: 'electrical', type: 'underfloor_heating', label: null, surface: 'floor', outline: [{ x: 0.2, y: 1 }, { x: 2.2, y: 1 }, { x: 2.2, y: 2.4 }, { x: 0.2, y: 2.4 }], start: null, end: null, bottom: null, top: null, area: 2.8 },
      ],
    },
    kjokken,
    gang,
  ],
})

// Fagene er plattformens egne: appen henter dem fra core med navn på brukerens språk.
const fag = [
  { key: 'electrical', name: 'Elektriker' },
  { key: 'plumbing', name: 'Rørlegger' },
  { key: 'ventilation', name: 'Ventilasjon' },
  { key: 'tiling', name: 'Flislegger' },
]
const flereFag = [
  { key: 'painting', name: 'Maler' },
  { key: 'carpentry', name: 'Tømrer' },
  { key: 'roofing', name: 'Taktekker' },
]
const fagnavn = Object.fromEntries([...fag, ...flereFag].map((option) => [option.key, option.name]))

const MedTegnforklaring = defineComponent({
  setup() {
    const skjult = ref<string[]>([])

    return () =>
      h('div', { style: 'display: grid; gap: 12px' }, [
        h(FloorPlanDrawing, { plan: medLag(), label: 'Skisse: Bad', locale: 'no', hiddenLayers: skjult.value }),
        h(FloorPlanLayerLegend, { plan: medLag(), locale: 'no', names: fagnavn, hidden: skjult.value, toggle: true, 'onUpdate:hidden': (next: string[]) => (skjult.value = next) }),
      ])
  },
})

export const Faglag: Story = {
  render: () => h(MedTegnforklaring),
}

const RedigererMedLag = defineComponent({
  setup() {
    const editor = useFloorPlanEditor()

    editor.load(medLag())

    return () => h('div', { style: 'container-type: inline-size; padding: 16px' }, [h(FloorPlanEditorWorkspace, { editor, drawingLabel: 'Skisse: Bad', locale: 'no', layers: fag, moreLayers: flereFag })])
  },
})

export const RedigeringMedLag: Story = {
  parameters: { layout: 'fullscreen' },
  render: () => h(RedigererMedLag),
}

// Dra og slipp (SIGN-2079): elementene i laget ligger i en palett og dras inn i
// tegningen — i 2D, eller rett på en vegg i 3D, der høyden blir den de slippes
// i. I 3D kan man også velge, dra møbler og punkter, og slette.
const ArbeidI2dOg3d = defineComponent({
  setup() {
    const editor = useFloorPlanEditor()
    const visning = ref<'2d' | '3d'>('3d')

    editor.load(medLag())

    const surface = useFloorPlanEditorSurface({ editor, locale: 'no', layers: fag, moreLayers: flereFag, onSave: () => undefined })

    return () =>
      h('div', { style: 'display: grid; grid-template-columns: 320px 1fr; gap: 16px; padding: 16px; height: 720px' }, [
        h('aside', { style: 'overflow: auto; display: grid; gap: 16px; align-content: start' }, [
          surface.layerChoices.value ? h(FloorPlanLayerPanel, { editor, locale: 'no', choices: surface.layerChoices.value }) : null,
          h(FloorPlanInspector, { editor, locale: 'no', onSplitRefused: surface.splitRefused }),
        ]),
        h('main', { style: 'display: grid; grid-template-rows: auto 1fr; gap: 8px; min-height: 0' }, [
          h('div', { style: 'display: flex; gap: 8px' }, [
            h('button', { type: 'button', 'data-testid': 'vis-2d', 'aria-pressed': visning.value === '2d', onClick: () => (visning.value = '2d') }, '2D'),
            h('button', { type: 'button', 'data-testid': 'vis-3d', 'aria-pressed': visning.value === '3d', onClick: () => (visning.value = '3d') }, '3D'),
          ]),
          visning.value === '3d' && editor.plan.value
            ? h(FloorPlan3dView, {
                plan: editor.plan.value,
                label: '3D-visning av badet',
                locale: 'no',
                fill: true,
                interactive: true,
                hiddenLayers: editor.hiddenLayers.value,
                selection: editor.selection.value,
                tool: editor.tool.value,
                onSelect: editor.select,
                onDrag: editor.drag,
                onRemove: editor.remove,
                onPlace: (element: LayerDragElement, seat: LayerPointSeat) => editor.addPointAt(seat.roomId, element, seat),
                onToolPlace: (point: { x: number; y: number }) => editor.placeAt(point),
                onToolDone: editor.finishTool,
                onToolUndo: editor.undoToolPlace,
                onToolCancel: editor.stopTool,
              })
            : h(FloorPlanEditorCanvas, { surface, drawingLabel: 'Skisse: Bad', fill: true, zoomable: true }),
        ]),
      ])
  },
})

export const DraOgSlipp: Story = {
  parameters: { layout: 'fullscreen' },
  render: () => h(ArbeidI2dOg3d),
}

export const TreDMedLag: Story = {
  render: () => h(FloorPlan3dView, { plan: medLag(), label: '3D-visning av badet med fagenes lag', locale: 'no' }),
}

// 3D-visningen bygges av planens egne data. three.js hentes først når
// visningen åpnes — den er aldri med i det appen starter med.
export const TreD: Story = {
  render: () => h(FloorPlan3dView, { plan: plan(), label: '3D-visning av 1. etasje, 3 rom', locale: 'no' }),
}
