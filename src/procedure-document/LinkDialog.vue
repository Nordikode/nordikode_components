<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import NkSheet from '../components/NkSheet.vue'
import { useProcedureDocumentContext } from './documentContext'

/**
 * A link on words in the text: a web address or an e-mail address. With
 * no words chosen, the writer gives the words too. Only https, http and
 * mailto — the service refuses anything else.
 */
const props = defineProps<{
  modelValue: boolean
  href: string
  /** True when words are chosen in the text: the link goes on them. */
  hasSelection: boolean
}>()

const emit = defineEmits<{
  'update:modelValue': [open: boolean]
  save: [link: { href: string; text: string }]
  remove: []
}>()

const context = useProcedureDocumentContext()
const texts = computed(() => context.texts())

const address = ref('')
const text = ref('')
const tried = ref(false)

watch(
  () => props.modelValue,
  (open) => {
    if (open) {
      address.value = props.href
      text.value = ''
      tried.value = false
    }
  },
  { immediate: true },
)

/** «nordikode.com» becomes «https://nordikode.com», «ola@firma.no» a mailto. */
const normalised = computed(() => {
  const value = address.value.trim()

  if (value === '' || /^(https?:\/\/|mailto:)/i.test(value)) {
    return value
  }

  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) ? `mailto:${value}` : `https://${value}`
})

const addressError = computed(() => {
  if (!tried.value) {
    return ''
  }

  if (normalised.value === '') {
    return texts.value.link.required
  }

  return /^(https?:\/\/[^\s]+\.[^\s]+|mailto:[^\s@]+@[^\s@]+)$/i.test(normalised.value) ? '' : texts.value.link.invalid
})

const close = (): void => emit('update:modelValue', false)

const save = (): void => {
  tried.value = true

  if (addressError.value !== '' || (!props.hasSelection && text.value.trim() === '' && normalised.value === '')) {
    return
  }

  emit('save', { href: normalised.value, text: text.value.trim() })
  close()
}

const remove = (): void => {
  emit('remove')
  close()
}
</script>

<template>
  <NkSheet :close-label="texts.common.close" :max-width="460" :model-value="modelValue" :title="href ? texts.link.editTitle : texts.link.newTitle" @update:model-value="close">
    <form class="link-dialog" @submit.prevent="save">
      <v-text-field
        v-model="address"
        density="comfortable"
        :error-messages="addressError"
        :hint="texts.link.hint"
        :label="texts.link.address"
        maxlength="2000"
        persistent-hint
        variant="outlined"
      />
      <v-text-field v-if="!hasSelection" v-model="text" density="comfortable" :label="texts.link.text" maxlength="200" variant="outlined" />
    </form>

    <template #actions>
      <v-btn v-if="href" class="link-dialog__remove" color="error" variant="text" @click="remove">{{ texts.link.remove }}</v-btn>
      <v-btn variant="text" @click="close">{{ texts.common.cancel }}</v-btn>
      <v-btn data-testid="link-save" @click="save">{{ texts.common.save }}</v-btn>
    </template>
  </NkSheet>
</template>

<style scoped>
.link-dialog {
  display: flex;
  flex-direction: column;
  gap: calc(var(--nk-space-unit) * 2);
}

.link-dialog__remove {
  margin-right: auto;
}
</style>
