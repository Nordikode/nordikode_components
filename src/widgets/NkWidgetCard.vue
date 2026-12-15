<script setup lang="ts">
import { computed, useSlots } from 'vue'

/**
 * Kortet rundt en widget (SIGN-2186): kortet på dashbordet i Sign, kopiert
 * verdi for verdi og brukt på Oversikt i Proof, så Proof ser ut som Sign. Stilene
 * står i `widgetCards.css` (`nk-widget-*`), sammen med klassene for det som
 * står i kortet: nøkkeltall (`nk-widget-figure`), tallfliser
 * (`nk-widget-metric`), rader (`nk-widget-row`), faner (`nk-widget-tabs`) og
 * antall (`nk-widget-count`).
 *
 * `title` er kortets navn; slotten `#title` erstatter teksten (en lenke til
 * siden kortet gjelder). `#badge` står rett etter tittelen (et antall), og
 * `#actions` helt til høyre i hodet (en knapp). `size="small"` gir det lave,
 * tette kortet med ett nøkkeltall. `titleTag` er overskriftens nivå på siden.
 */
const props = withDefaults(
  defineProps<{
    title?: string
    size?: 'small' | 'medium' | 'large'
    titleTag?: 'h2' | 'h3' | 'h4'
  }>(),
  { title: undefined, size: 'medium', titleTag: 'h3' },
)

defineSlots<{
  default(): unknown
  title(): unknown
  badge(): unknown
  actions(): unknown
}>()

const slots = useSlots()

const hasTitle = computed(() => Boolean(props.title) || Boolean(slots.title))
const hasHead = computed(() => Boolean(slots.badge) || Boolean(slots.actions))
</script>

<template>
  <v-card class="nk-widget-card" :class="{ 'nk-widget-card--small': size === 'small' }" variant="outlined">
    <div v-if="hasHead" class="nk-widget-card__head">
      <component :is="titleTag" v-if="hasTitle" class="nk-widget-card__title">
        <slot name="title">{{ title }}</slot>
      </component>
      <slot name="badge" />
      <span v-if="$slots.actions" class="nk-widget-card__actions">
        <slot name="actions" />
      </span>
    </div>
    <component :is="titleTag" v-else-if="hasTitle" class="nk-widget-card__title">
      <slot name="title">{{ title }}</slot>
    </component>
    <slot />
  </v-card>
</template>
