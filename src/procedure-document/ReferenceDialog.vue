<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import NkSheet from '../components/NkSheet.vue'
import { useProcedureDocumentContext } from './documentContext'
import type { ProcedureDocumentProcedureOption, ReferenceAttrs } from './types'

/**
 * A reference in the text (SIGN-2095): a law or regulation with its
 * section, another procedure, a web page or an attached file. The writer
 * names the law in their own words — no list of laws is kept, since they
 * differ from country to country. The file itself is uploaded by the
 * editor; this dialog only names it. An editor that cannot store files
 * (`allowFiles` false) offers no attachment; a file reference already in the
 * text can still be renamed or removed.
 */
const props = defineProps<{
  modelValue: boolean
  /** The reference being changed; null for a new one. */
  reference: ReferenceAttrs | null
  /** The procedures a reference can point at (not the one being written). */
  procedures: readonly ProcedureDocumentProcedureOption[]
  /** Whether a file is being uploaded for the reference. */
  uploading?: boolean
  /** Whether a reference can attach a file (the editor has somewhere to upload it). */
  allowFiles?: boolean
}>()

const emit = defineEmits<{
  'update:modelValue': [open: boolean]
  save: [attrs: ReferenceAttrs]
  remove: []
  /** Asks the editor to upload a file and come back with its id and name. */
  upload: [file: File, done: (asset: { id: string; name: string }) => void]
}>()

const context = useProcedureDocumentContext()
const texts = computed(() => context.texts())

type Kind = ReferenceAttrs['kind']

const kind = ref<Kind>('law')
const label = ref('')
const section = ref('')
const url = ref('')
const procedureId = ref<string | null>(null)
const assetId = ref<string | null>(null)
const fileName = ref('')
const triedSave = ref(false)

const SAFE_URL = /^https?:\/\/\S+$/i

watch(
  () => props.modelValue,
  (open) => {
    if (!open) {
      return
    }

    const reference = props.reference
    kind.value = reference?.kind ?? 'law'
    label.value = reference?.label ?? ''
    section.value = reference?.section ?? ''
    url.value = reference?.url ?? ''
    procedureId.value = reference?.procedureId ?? null
    assetId.value = reference?.assetId ?? null
    fileName.value = reference?.kind === 'file' ? (reference.label ?? '') : ''
    triedSave.value = false
  },
  { immediate: true },
)

const kinds = computed(() =>
  (['law', 'procedure', 'url', 'file'] as const)
    .filter((value) => value !== 'file' || props.allowFiles || props.reference?.kind === 'file')
    .map((value) => ({ value, title: texts.value.reference.kindNames[value] })),
)

const procedureItems = computed(() => props.procedures.map((procedure) => ({ value: procedure.id, title: [procedure.number, procedure.title].filter(Boolean).join(' ') })))

const urlError = computed(() => (url.value.trim() !== '' && !SAFE_URL.test(url.value.trim()) ? texts.value.reference.urlInvalid : ''))

const valid = computed(() => {
  switch (kind.value) {
    case 'law':
      return label.value.trim() !== '' && urlError.value === ''
    case 'procedure':
      return procedureId.value !== null
    case 'url':
      return label.value.trim() !== '' && url.value.trim() !== '' && urlError.value === ''
    case 'file':
      return assetId.value !== null && label.value.trim() !== ''
  }

  return false
})

const fileInput = ref<HTMLInputElement | null>(null)

const pickFile = (): void => fileInput.value?.click()

const onFile = (event: Event): void => {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''

  if (!file) {
    return
  }

  emit('upload', file, (asset) => {
    assetId.value = asset.id
    fileName.value = asset.name

    if (label.value.trim() === '') {
      label.value = asset.name.replace(/\.[^.]+$/u, '')
    }
  })
}

const close = (): void => emit('update:modelValue', false)

const save = (): void => {
  triedSave.value = true

  if (!valid.value) {
    return
  }

  const chosen = props.procedures.find((procedure) => procedure.id === procedureId.value)
  const attrs: ReferenceAttrs =
    kind.value === 'law'
      ? { kind: 'law', label: label.value.trim(), section: section.value.trim() || null, url: url.value.trim() || null }
      : kind.value === 'procedure'
        ? { kind: 'procedure', label: chosen ? chosen.title : label.value.trim(), procedureId: procedureId.value }
        : kind.value === 'url'
          ? { kind: 'url', label: label.value.trim(), url: url.value.trim() }
          : { kind: 'file', label: label.value.trim(), assetId: assetId.value }

  emit('save', attrs)
  close()
}

const remove = (): void => {
  emit('remove')
  close()
}
</script>

<template>
  <NkSheet :close-label="texts.common.close" :max-width="520" :model-value="modelValue" :title="reference ? texts.reference.editTitle : texts.reference.newTitle" @update:model-value="close">
    <form class="reference-dialog" @submit.prevent="save">
      <v-btn-toggle v-model="kind" :aria-label="texts.reference.kindLabel" class="reference-dialog__kinds" color="primary" density="comfortable" divided mandatory variant="outlined">
        <v-btn v-for="item in kinds" :key="item.value" :value="item.value">{{ item.title }}</v-btn>
      </v-btn-toggle>

      <template v-if="kind === 'law'">
        <v-text-field
          v-model="label"
          density="comfortable"
          :error-messages="triedSave && label.trim() === '' ? texts.reference.labelRequired : ''"
          :hint="texts.reference.lawHint"
          :label="texts.reference.law"
          maxlength="200"
          persistent-hint
          variant="outlined"
        />
        <v-text-field v-model="section" density="comfortable" :hint="texts.reference.sectionHint" :label="texts.reference.section" maxlength="60" persistent-hint variant="outlined" />
        <v-text-field v-model="url" density="comfortable" :error-messages="urlError" :label="texts.reference.lawUrl" maxlength="2000" type="url" variant="outlined" />
      </template>

      <template v-else-if="kind === 'procedure'">
        <v-autocomplete
          v-model="procedureId"
          density="comfortable"
          :error-messages="triedSave && procedureId === null ? texts.reference.procedureRequired : ''"
          :items="procedureItems"
          :label="texts.reference.procedure"
          :no-data-text="texts.reference.noProcedures"
          variant="outlined"
        />
      </template>

      <template v-else-if="kind === 'url'">
        <v-text-field
          v-model="label"
          density="comfortable"
          :error-messages="triedSave && label.trim() === '' ? texts.reference.labelRequired : ''"
          :label="texts.reference.text"
          maxlength="200"
          variant="outlined"
        />
        <v-text-field
          v-model="url"
          density="comfortable"
          :error-messages="urlError || (triedSave && url.trim() === '' ? texts.reference.urlRequired : '')"
          :label="texts.reference.url"
          maxlength="2000"
          placeholder="https://"
          type="url"
          variant="outlined"
        />
      </template>

      <template v-else>
        <div class="reference-dialog__file">
          <v-btn v-if="allowFiles" :loading="uploading" prepend-icon="mdi-paperclip" variant="outlined" @click="pickFile">
            {{ assetId ? texts.reference.replaceFile : texts.reference.chooseFile }}
          </v-btn>
          <span v-if="fileName" class="reference-dialog__file-name">{{ fileName }}</span>
          <span v-else-if="triedSave" class="reference-dialog__error" role="alert">{{ texts.reference.fileRequired }}</span>
          <input v-if="allowFiles" ref="fileInput" accept="application/pdf,image/png,image/jpeg,image/webp" :aria-label="texts.reference.chooseFile" class="d-sr-only" tabindex="-1" type="file" @change="onFile" />
        </div>
        <v-text-field
          v-model="label"
          density="comfortable"
          :error-messages="triedSave && label.trim() === '' ? texts.reference.labelRequired : ''"
          :label="texts.reference.text"
          maxlength="200"
          variant="outlined"
        />
      </template>
    </form>

    <template #actions>
      <v-btn v-if="reference" class="reference-dialog__remove" color="error" variant="text" @click="remove">{{ texts.reference.remove }}</v-btn>
      <v-btn variant="text" @click="close">{{ texts.common.cancel }}</v-btn>
      <v-btn data-testid="reference-save" :disabled="uploading" @click="save">{{ reference ? texts.common.save : texts.reference.insert }}</v-btn>
    </template>
  </NkSheet>
</template>

<style scoped>
.reference-dialog {
  display: flex;
  flex-direction: column;
  gap: calc(var(--nk-space-unit) * 2);
}

.reference-dialog__kinds {
  flex-wrap: wrap;
  height: auto;
}

.reference-dialog__file {
  align-items: center;
  display: flex;
  flex-wrap: wrap;
  gap: calc(var(--nk-space-unit) * 1.5);
}

.reference-dialog__file-name {
  color: var(--nk-text-secondary);
  font-size: var(--nk-text-body-compact);
  overflow-wrap: anywhere;
}

.reference-dialog__error {
  color: rgb(var(--v-theme-error));
  font-size: var(--nk-text-body-compact);
}

.reference-dialog__remove {
  margin-right: auto;
}
</style>
