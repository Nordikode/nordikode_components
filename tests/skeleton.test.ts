// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { createApp, h } from 'vue'
import { createVuetify } from 'vuetify'
import { VSkeletonLoader } from 'vuetify/components'
import NkSkeleton from '../src/components/NkSkeleton.vue'

const render = (props: Record<string, unknown>): HTMLElement => {
  const host = document.createElement('div')
  document.body.appendChild(host)
  createApp({ render: () => h(NkSkeleton, props) })
    .use(createVuetify({ components: { VSkeletonLoader } }))
    .mount(host)

  return host.firstElementChild as HTMLElement
}

describe('NkSkeleton (SIGN-2085)', () => {
  it('announces the label and marks the block busy', () => {
    const root = render({ type: 'list-item-two-line@3', label: 'Laster prosjekter…' })

    expect(root.getAttribute('role')).toBe('status')
    expect(root.getAttribute('aria-busy')).toBe('true')
    expect(root.getAttribute('aria-label')).toBe('Laster prosjekter…')
    expect(root.querySelector('.v-skeleton-loader')).not.toBeNull()
    expect(root.querySelector('.v-skeleton-loader')?.getAttribute('aria-hidden')).toBe('true')
  })

  it('is decoration without a label, and a bar without a type', () => {
    const root = render({ width: '96px' })

    expect(root.tagName).toBe('SPAN')
    expect(root.getAttribute('aria-hidden')).toBe('true')
    expect(root.getAttribute('role')).toBeNull()
    expect(root.style.width).toBe('96px')
    expect(root.querySelector('.v-skeleton-loader')).toBeNull()
  })
})
