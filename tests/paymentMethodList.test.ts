// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest'
import { createApp, h, type App } from 'vue'
import { createVuetify } from 'vuetify'
import { VBtn, VChip } from 'vuetify/components'

import NkPaymentMethodList from '../src/components/NkPaymentMethodList.vue'
import type { NkPaymentMethod, NkPaymentMethodListLabels } from '../src/types/NkLicensingLabels'

// Kortlisten viser også betalingsmåter som ikke er kort (SIGN-2257). Det som
// voktes: typen avgjør hva raden er, og navnet på betalingsmåten vises i
// stedet for «Kort» uten nummer.

const labels: NkPaymentMethodListLabels = {
  empty: 'Ingen',
  card: 'Kort',
  default: 'Standard',
  setDefault: 'Sett som standard',
  remove: 'Fjern',
  expires: (month, year) => `Utløper ${month}/${year}`,
}

const method = (overrides: Partial<NkPaymentMethod>): NkPaymentMethod => ({
  id: 'pm-1',
  brand: null,
  last4: null,
  expMonth: null,
  expYear: null,
  walletType: null,
  isDefault: false,
  ...overrides,
})

let app: App | null = null

const titles = (methods: NkPaymentMethod[]): string[] => {
  const host = document.createElement('div')
  document.body.appendChild(host)
  app = createApp({ render: () => h(NkPaymentMethodList, { methods, labels }) })
  app.use(createVuetify({ components: { VBtn, VChip } }))
  app.mount(host)

  return [...host.querySelectorAll('.nk-payment-methods__title')].map((node) => (node.textContent ?? '').trim())
}

afterEach(() => {
  app?.unmount()
  app = null
  document.body.innerHTML = ''
})

describe('NkPaymentMethodList', () => {
  it('viser kort med merke og siste fire siffer', () => {
    expect(titles([method({ type: 'card', brand: 'visa', last4: '4242' })])).toEqual(['Visa •••• 4242'])
  })

  it('regner en rad uten type som et kort', () => {
    expect(titles([method({ brand: 'mastercard', last4: '4444' }), method({ id: 'pm-2' })])).toEqual(['Mastercard •••• 4444', 'Kort'])
  })

  it('viser navnet på betalingsmåten når den ikke er et kort', () => {
    expect(titles([method({ type: 'klarna' }), method({ id: 'pm-2', type: 'link' }), method({ id: 'pm-3', type: 'revolut_pay' })])).toEqual([
      'Klarna',
      'Link',
      'Revolut Pay',
    ])
  })

  it('viser leverandørens navn på en type listen ikke kjenner', () => {
    expect(titles([method({ type: 'some_new_method' })])).toEqual(['Some new method'])
  })
})
