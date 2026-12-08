import { ref } from 'vue'
import type { Meta, StoryObj } from '@storybook/vue3-vite'
import ProcedureComparison from '../../procedure-document/ProcedureComparison.vue'
import ProcedureDocumentView from '../../procedure-document/ProcedureDocumentView.vue'
import ProcedureEditor from '../../procedure-document/ProcedureEditor.vue'
import type {
  ProcedureDocument,
  ProcedureDocumentAsset,
  ProcedureDocumentLinkResolver,
  ProcedureDocumentProcedureOption,
  ProcedureDocumentReferenceTarget,
  ProcedureDocumentUpload,
} from '../../procedure-document/types'

// Prosedyredokumentet (SIGN-2105): lesevisningen, sammenligningen og
// redigeringsverktøyet fra `@nordikode/components/procedure-document`, flyttet
// hit fra Proof så Proof og Backoffice bruker det samme verktøyet. Appen eier
// dataene: hvor dokumentet kommer fra og lagres, hvor filene havner (`upload`)
// og hvor en henvisning til en annen prosedyre fører (`procedureLink`).
// Komponentene får brukerens språk (`locale`); tekstene ligger i pakka.
// Uten `upload` tilbyr redigeringen verken bilder eller vedlegg (Backoffice).
// Eksempeldataene er oppdiktet.

const meta: Meta<typeof ProcedureDocumentView> = {
  title: 'Komponenter/ProcedureDocument',
  component: ProcedureDocumentView,
}

export default meta
type Story = StoryObj<typeof ProcedureDocumentView>

const henvisninger: ProcedureDocumentReferenceTarget[] = [
  { id: 'p-2', number: '2.1', title: 'Arbeid i høyden', available: true },
  { id: 'p-3', number: '2.2', title: 'Varme arbeider', available: false },
]

const prosedyrer: ProcedureDocumentProcedureOption[] = [
  { id: 'p-2', number: '2.1', title: 'Arbeid i høyden' },
  { id: 'p-4', number: '3.1', title: 'Avfall og sortering' },
]

// En henvisning fører til en adresse i appen; historien har ingen ruter.
const procedureLink: ProcedureDocumentLinkResolver = (procedureId) => ({
  href: `#/procedures/${procedureId}`,
  navigate: (event) => event.preventDefault(),
})

const dokument: ProcedureDocument = {
  type: 'doc',
  content: [
    { type: 'heading', attrs: { id: 'h1', level: 2 }, content: [{ type: 'text', text: 'Formål' }] },
    {
      type: 'paragraph',
      attrs: { id: 'p1' },
      content: [
        { type: 'text', text: 'Prosedyren sikrer at stillas kontrolleres før bruk. Se også ' },
        { type: 'reference', attrs: { kind: 'procedure', label: 'Arbeid i høyden', procedureId: 'p-2' } },
        { type: 'text', text: ' og ' },
        { type: 'reference', attrs: { kind: 'law', label: 'Arbeidsmiljøloven', section: '§ 4-4' } },
        { type: 'text', text: '.' },
      ],
    },
    {
      type: 'callout',
      attrs: { id: 'c1', tone: 'danger' },
      content: [{ type: 'paragraph', attrs: { id: 'c1p' }, content: [{ type: 'text', text: 'Stopp arbeidet hvis rekkverket mangler.', marks: [{ type: 'bold' }] }] }],
    },
    { type: 'heading', attrs: { id: 'h2', level: 2 }, content: [{ type: 'text', text: 'Slik gjør du det' }] },
    {
      type: 'orderedList',
      attrs: { id: 'l1', start: 1 },
      content: [
        { type: 'listItem', attrs: { id: 'li1' }, content: [{ type: 'paragraph', attrs: { id: 'li1p' }, content: [{ type: 'text', text: 'Sjekk stillaskortet.' }] }] },
        { type: 'listItem', attrs: { id: 'li2' }, content: [{ type: 'paragraph', attrs: { id: 'li2p' }, content: [{ type: 'text', text: 'Kontroller forankring og rekkverk.' }] }] },
      ],
    },
    {
      type: 'processMap',
      attrs: {
        id: 'm1',
        steps: [
          { id: 's1', kind: 'step', title: 'Kontroller stillaset', responsible: 'Bas' },
          { id: 's2', kind: 'decision', title: 'Er stillaset i orden?', noTarget: 's4' },
          { id: 's3', kind: 'end', title: 'Start arbeidet' },
          { id: 's4', kind: 'step', title: 'Meld avvik', description: 'Skriv hva som mangler, og ta bilde.', responsible: 'Den som oppdaget det' },
        ],
      },
    },
  ],
}

const sammenligning: ProcedureDocument = {
  type: 'doc',
  content: [
    { type: 'heading', attrs: { id: 'h1', level: 2 }, content: [{ type: 'text', text: 'Formål' }] },
    { type: 'paragraph', attrs: { id: 'p1' }, content: [{ type: 'text', text: 'Prosedyren sikrer at stillas kontrolleres før bruk.' }] },
    { type: 'heading', attrs: { id: 'h2', level: 2 }, content: [{ type: 'text', text: 'Slik gjør du det' }] },
    {
      type: 'paragraph',
      attrs: { id: 'p2', diff: 'changed' },
      content: [
        { type: 'text', text: 'Kontroller stillaset ' },
        { type: 'text', text: 'hver uke', marks: [{ type: 'diffDelete' }] },
        { type: 'text', text: 'hver morgen', marks: [{ type: 'diffInsert' }] },
        { type: 'text', text: '.' },
      ],
    },
    { type: 'paragraph', attrs: { id: 'p3', diff: 'added' }, content: [{ type: 'text', text: 'Bruk fallsikring over to meter.' }] },
    { type: 'paragraph', attrs: { id: 'p4' }, content: [{ type: 'text', text: 'Rydd arbeidsplassen.' }] },
    { type: 'paragraph', attrs: { id: 'p5' }, content: [{ type: 'text', text: 'Lever nøkkelen til basen.' }] },
  ],
}

/** Lesevisningen: overskrifter, henvisninger, uthevet boks, liste og prosesskart. */
export const Lesevisning: Story = {
  render: () => ({
    components: { ProcedureDocumentView },
    setup: () => ({ dokument, henvisninger, procedureLink }),
    template: `<div style="max-width: 46rem"><ProcedureDocumentView :document="dokument" locale="no" :procedure-link="procedureLink" :references="henvisninger" /></div>`,
  }),
}

/** Sammenligningen: endringene der de står, det uendrede brettet sammen. */
export const Sammenligning: StoryObj<typeof ProcedureComparison> = {
  render: () => ({
    components: { ProcedureComparison },
    setup: () => ({ sammenligning }),
    template: `<div style="max-width: 46rem"><ProcedureComparison :document="sammenligning" locale="no" /></div>`,
  }),
}

// Et bilde som data, så historien ikke laster opp noe.
const lastOpp: ProcedureDocumentUpload = async (file, filename, kind) => ({
  id: `a-${Date.now()}`,
  kind,
  name: filename,
  mimeType: file.type,
  bytes: file.size,
  width: null,
  height: null,
  url: URL.createObjectURL(file),
})

/** Redigeringen med bilder og vedlegg (Proof): `upload` lagrer filene. */
export const Redigering: StoryObj<typeof ProcedureEditor> = {
  render: () => ({
    components: { ProcedureEditor },
    setup: () => {
      const filer = ref<ProcedureDocumentAsset[]>([])

      return { dokument, filer, henvisninger, prosedyrer, lastOpp, leggTil: (fil: ProcedureDocumentAsset) => filer.value.push(fil) }
    },
    template: `<ProcedureEditor :assets="filer" :initial="dokument" locale="no" :procedures="prosedyrer" :references="henvisninger" :upload="lastOpp" @asset="leggTil" />`,
  }),
}

/** Redigeringen uten filer (Backoffice-malene): ingen bilder og ingen vedlegg. */
export const RedigeringUtenFiler: StoryObj<typeof ProcedureEditor> = {
  render: () => ({
    components: { ProcedureEditor },
    setup: () => ({ dokument, henvisninger, prosedyrer }),
    template: `<ProcedureEditor :initial="dokument" locale="no" :procedures="prosedyrer" :references="henvisninger" />`,
  }),
}
