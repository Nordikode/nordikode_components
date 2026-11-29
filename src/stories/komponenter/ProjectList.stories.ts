import { computed, defineComponent, h, ref } from 'vue'
import { VBtn } from 'vuetify/components'
import type { Meta, StoryObj } from '@storybook/vue3-vite'
import ProjectListPane from '../../project-list/ProjectListPane.vue'
import {
  PROJECT_LIST_VIEW_DEFAULT,
  projectMatchesSearch,
  type ProjectListColumn,
  type ProjectListRow,
  type ProjectListView,
} from '../../project-list/projectList'

// Prosjektlisten (SIGN-2048): kort med bilde, tabell og rader under ett
// listehode, fra `@nordikode/components/project-list`. Prosjektene er felles
// for produktene, så Sign og Sketch viser dem med de samme komponentene.
// Appen eier dataene og valgene (søk, filter, rekkefølge, visning) og gir
// radene ferdig regnet ut; komponenten eier geometri, toner og tekstene som er
// like i alle apper. Det et produkt har for seg selv — Signs status,
// tilbudets gyldighet, oppfølging — kommer inn som `chips` og i radenes slots.

const meta: Meta<typeof ProjectListPane> = {
  title: 'Komponenter/ProjectList',
  component: ProjectListPane,
  parameters: { layout: 'fullscreen' },
}

export default meta
type Story = StoryObj<typeof ProjectListPane>

// Et lite bilde som data, så historien ikke henter noe fra nettet.
const bilde = (farge: string): string =>
  `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 200"><rect width="320" height="200" fill="${farge}"/><path d="M0 150 L90 90 L160 130 L230 70 L320 120 V200 H0Z" fill="#00000022"/></svg>`)}`

const prosjekter: ProjectListRow[] = [
  {
    id: '1',
    title: 'Totalrenovering av bad',
    titlePlaceholder: false,
    customer: 'Ingrid Solheim',
    address: 'Fjellveien 12, 5019 Bergen',
    chips: [{ label: 'Tilbud sendt', tone: 'inflight' }],
    lastActivity: 'for 2 t. siden',
    assignee: { name: 'Mona Berg', label: 'Mona' },
    value: '+48 500,00 kr',
    unread: { count: 2, title: '2 uleste meldinger' },
    cover: { url: bilde('#c9d6df'), kind: 'photo' },
    attention: true,
    attentionLabel: 'Trenger oppfølging',
    tags: ['Bad'],
  },
  {
    id: '2',
    title: 'Nytt kjøkken',
    titlePlaceholder: false,
    customer: 'Familien Haugen',
    address: 'Havnegata 3, 7010 Trondheim',
    chips: [{ label: 'Ny', tone: 'info' }, { label: 'Eksempel', tone: 'info' }],
    lastActivity: 'for 1 d. siden',
    assignee: { name: 'Jonas Lie', label: 'Jonas' },
    value: '',
    unread: null,
    cover: { url: bilde('#d8cfc4'), kind: 'street_view' },
  },
  {
    id: '3',
    title: 'Bytte dusj',
    titlePlaceholder: false,
    customer: 'Per Dahl',
    address: '',
    chips: [{ label: 'Vunnet', tone: 'success' }],
    lastActivity: 'for 6 d. siden',
    assignee: null,
    value: '+12 000,00 kr',
    unread: null,
    cover: null,
  },
  {
    id: '4',
    title: 'Kari Moen · Prosjekt #104',
    titlePlaceholder: true,
    customer: '',
    address: 'Storgata 45, 0182 Oslo',
    chips: [{ label: 'Venter på kunden', tone: 'warning' }],
    lastActivity: 'for 12 d. siden',
    assignee: { name: 'Mona Berg', label: 'Mona' },
    value: '',
    unread: null,
    cover: null,
  },
]

const SIGN_KOLONNER: ProjectListColumn[] = ['customer', 'address', 'status', 'lastActivity', 'assignee', 'value']
const SKETCH_KOLONNER: ProjectListColumn[] = ['customer', 'address', 'lastActivity', 'assignee']

const Demo = defineComponent({
  props: {
    // Uten produktets egne brikker og kolonner, slik Sketch viser prosjektene.
    utenStatus: { type: Boolean, default: false },
    tom: { type: Boolean, default: false },
    view: { type: String as () => ProjectListView, default: PROJECT_LIST_VIEW_DEFAULT },
    locale: { type: String, default: 'no' },
  },
  setup(props) {
    const search = ref('')
    const filter = ref('all')
    const sort = ref('attention')
    const view = ref<ProjectListView>(props.view)
    const valgt = ref('')

    const rows = computed(() =>
      (props.tom ? [] : prosjekter)
        .map((row) => (props.utenStatus ? { ...row, chips: [], value: '', unread: null, attention: false } : row))
        .filter((row) => (filter.value === 'mine' ? row.assignee?.label === 'Mona' : filter.value === 'archived' ? false : true))
        .filter((row) => projectMatchesSearch([row.title, row.address, row.customer], search.value)),
    )

    return () =>
      h('div', { style: { display: 'flex', height: '100vh', background: 'rgb(var(--v-theme-background))' } }, [
        h(
          ProjectListPane,
          {
            title: 'Prosjekter',
            locale: props.locale,
            rows: rows.value,
            columns: props.utenStatus ? SKETCH_KOLONNER : SIGN_KOLONNER,
            empty: props.tom,
            view: view.value,
            'onUpdate:view': (value: ProjectListView) => (view.value = value),
            search: search.value,
            'onUpdate:search': (value: string) => (search.value = value),
            searchPlaceholder: 'Søk i prosjekter…',
            sorts: props.utenStatus
              ? []
              : [
                  { value: 'attention', title: 'Trenger tilsyn øverst', subtitle: 'Prosjekter som venter på noen ligger først' },
                  { value: 'activity', title: 'Sist aktivitet øverst', subtitle: 'Prosjektet du jobbet med sist ligger først' },
                ],
            sort: sort.value,
            sortLabel: 'Sorter prosjekter',
            'onUpdate:sort': (value: string) => (sort.value = value),
            filters: [
              { value: 'all', label: 'Alle' },
              { value: 'mine', label: 'Mine' },
              { value: 'archived', label: 'Arkivert' },
            ],
            filter: filter.value,
            'onUpdate:filter': (value: string) => (filter.value = value),
            selectedId: valgt.value,
            onSelect: (id: string) => (valgt.value = id),
            onReset: () => {
              search.value = ''
              filter.value = 'all'
            },
          },
          {
            actions: () => h(VBtn, { prependIcon: 'mdi-plus' }, () => 'Nytt prosjekt'),
            empty: () =>
              h('p', { style: { color: 'var(--nk-text-secondary)', padding: 'calc(var(--nk-space-unit) * 3)', textAlign: 'center' } }, 'Ingen prosjekter ennå. Lag det første med «Nytt prosjekt».'),
          },
        ),
      ])
  },
})

/** Kort med bilde er standard. Prøv søket, filterbrikkene, rekkefølgen og de to visningsikonene. */
export const Kort: Story = {
  render: () => ({ components: { Demo }, template: '<Demo />' }),
}

/** Listen: tabell fra `md` og opp, rader på smale skjermer (gjør vinduet smalt). */
export const Liste: Story = {
  render: () => ({ components: { Demo }, template: '<Demo view="list" />' }),
}

/** En app uten status, verdi og uleste (Sketch): fire kolonner, ingen brikker, ingen sorteringsmeny. */
export const UtenStatus: Story = {
  render: () => ({ components: { Demo }, template: '<Demo uten-status view="list" />' }),
}

/** Firmaet har ingen prosjekter: appens egen tom-tilstand i `#empty`. */
export const IngenProsjekter: Story = {
  render: () => ({ components: { Demo }, template: '<Demo tom />' }),
}

/** Tekstene som er like i alle apper følger `locale` (her engelsk). */
export const Engelsk: Story = {
  render: () => ({ components: { Demo }, template: '<Demo locale="en" view="list" />' }),
}
