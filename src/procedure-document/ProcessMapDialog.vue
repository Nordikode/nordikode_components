<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import NkSheet from '../components/NkSheet.vue'
import { useProcedureDocumentContext } from './documentContext'
import { fillProcedureDocumentText } from './procedureDocumentTexts'
import { newBlockId, type ProcessStep } from './types'

/**
 * A process map, step by step (SIGN-2095): what happens, who does it, and
 * for a decision where «no» goes. Structured fields rather than a drawing
 * tool — it reads the same on a phone, and the comparison can follow every
 * step. The map is saved into the document when the writer is done.
 */
const MAX_STEPS = 60

const props = defineProps<{
  modelValue: boolean
  steps: ProcessStep[]
}>()

const emit = defineEmits<{
  'update:modelValue': [open: boolean]
  save: [steps: ProcessStep[]]
}>()

const context = useProcedureDocumentContext()
const texts = computed(() => context.texts())

interface DraftStep {
  id: string
  kind: ProcessStep['kind']
  title: string
  description: string
  responsible: string
  noTarget: string | null
}

const draft = ref<DraftStep[]>([])

const fresh = (kind: ProcessStep['kind'] = 'step'): DraftStep => ({ id: newBlockId(), kind, title: '', description: '', responsible: '', noTarget: null })

watch(
  () => props.modelValue,
  (open) => {
    if (open) {
      draft.value = props.steps.length > 0
        ? props.steps.map((step) => ({ id: step.id, kind: step.kind, title: step.title ?? '', description: step.description ?? '', responsible: step.responsible ?? '', noTarget: step.noTarget ?? null }))
        : [fresh()]
    }
  },
  { immediate: true },
)

const kinds = computed(() => (['step', 'decision', 'end'] as const).map((kind) => ({ value: kind, title: texts.value.process.kinds[kind] })))

const targetsFor = (step: DraftStep): Array<{ value: string | null; title: string }> => [
  { value: null, title: texts.value.processEditor.noTargetNone },
  ...draft.value
    .map((candidate, index) => ({ candidate, index }))
    .filter(({ candidate }) => candidate.id !== step.id)
    .map(({ candidate, index }) => ({ value: candidate.id, title: fillProcedureDocumentText(texts.value.processEditor.stepOption, { number: index + 1, title: candidate.title || texts.value.processEditor.untitled }) })),
]

const add = (): void => {
  if (draft.value.length < MAX_STEPS) {
    draft.value.push(fresh())
  }
}

const move = (index: number, offset: -1 | 1): void => {
  const target = index + offset

  if (target < 0 || target >= draft.value.length) {
    return
  }

  const next = [...draft.value]
  const [step] = next.splice(index, 1)
  next.splice(target, 0, step!)
  draft.value = next
}

const remove = (index: number): void => {
  const [removed] = draft.value.splice(index, 1)

  // A decision that went to the removed step goes nowhere now.
  draft.value.forEach((step) => {
    if (step.noTarget === removed?.id) {
      step.noTarget = null
    }
  })
}

const canSave = computed(() => draft.value.length > 0 && draft.value.some((step) => step.title.trim() !== ''))

const close = (): void => emit('update:modelValue', false)

const save = (): void => {
  if (!canSave.value) {
    return
  }

  const ids = new Set(draft.value.map((step) => step.id))

  emit(
    'save',
    draft.value.map((step) => ({
      id: step.id,
      kind: step.kind,
      title: step.title.trim(),
      description: step.description.trim(),
      responsible: step.responsible.trim(),
      noTarget: step.kind === 'decision' && step.noTarget !== null && step.noTarget !== step.id && ids.has(step.noTarget) ? step.noTarget : null,
    })),
  )
  close()
}
</script>

<template>
  <NkSheet
    :close-label="texts.common.close"
    :max-width="760"
    :model-value="modelValue"
    :subtitle="texts.processEditor.lead"
    :title="texts.processEditor.title"
    @update:model-value="close"
  >
    <ol class="process-editor">
      <li v-for="(step, index) in draft" :key="step.id" class="process-editor__step" :data-testid="`process-step-${index}`">
        <div class="process-editor__head">
          <span aria-hidden="true" class="process-editor__number">{{ index + 1 }}</span>
          <v-select
            v-model="step.kind"
            class="process-editor__kind"
            density="compact"
            hide-details
            :items="kinds"
            :label="fillProcedureDocumentText(texts.processEditor.kind, { number: index + 1 })"
            variant="outlined"
          />
          <div class="process-editor__tools">
            <v-btn :aria-label="fillProcedureDocumentText(texts.processEditor.moveUp, { number: index + 1 })" color="default" density="comfortable" :disabled="index === 0" icon="mdi-arrow-up" size="small" variant="text" @click="move(index, -1)" />
            <v-btn :aria-label="fillProcedureDocumentText(texts.processEditor.moveDown, { number: index + 1 })" color="default" density="comfortable" :disabled="index === draft.length - 1" icon="mdi-arrow-down" size="small" variant="text" @click="move(index, 1)" />
            <v-btn :aria-label="fillProcedureDocumentText(texts.processEditor.remove, { number: index + 1 })" color="default" density="comfortable" :disabled="draft.length === 1" icon="mdi-delete-outline" size="small" variant="text" @click="remove(index)" />
          </div>
        </div>

        <div class="process-editor__fields">
          <v-text-field v-model="step.title" density="compact" hide-details="auto" :label="texts.processEditor.stepTitle" maxlength="200" variant="outlined" />
          <v-text-field v-model="step.responsible" density="compact" hide-details="auto" :label="texts.processEditor.responsible" maxlength="120" variant="outlined" />
          <v-textarea v-model="step.description" auto-grow class="process-editor__wide" density="compact" hide-details="auto" :label="texts.processEditor.description" maxlength="2000" rows="1" variant="outlined" />
          <v-select
            v-if="step.kind === 'decision'"
            v-model="step.noTarget"
            class="process-editor__wide"
            density="compact"
            :hint="texts.processEditor.noTargetHint"
            :items="targetsFor(step)"
            :label="texts.processEditor.noTarget"
            persistent-hint
            variant="outlined"
          />
        </div>
      </li>
    </ol>

    <v-btn :disabled="draft.length >= MAX_STEPS" prepend-icon="mdi-plus" variant="outlined" @click="add">{{ texts.processEditor.add }}</v-btn>

    <template #actions>
      <v-btn variant="text" @click="close">{{ texts.common.cancel }}</v-btn>
      <v-btn data-testid="process-map-save" :disabled="!canSave" @click="save">{{ texts.processEditor.done }}</v-btn>
    </template>
  </NkSheet>
</template>

<style scoped>
.process-editor {
  list-style: none;
  margin: 0 0 calc(var(--nk-space-unit) * 2);
  padding: 0;
}

/* Steps with hairlines between them, not framed cards (Hedvig). */
.process-editor__step {
  padding: calc(var(--nk-space-unit) * 2) 0;
}

.process-editor__step + .process-editor__step {
  border-top: 1px solid var(--nk-surface-border);
}

.process-editor__step:first-child {
  padding-top: 0;
}

.process-editor__head {
  align-items: center;
  display: flex;
  gap: var(--nk-space-unit);
}

.process-editor__number {
  align-items: center;
  background: var(--nk-surface-soft);
  border-radius: 50%;
  display: inline-flex;
  flex: none;
  font-size: var(--nk-text-body-compact);
  font-weight: 700;
  height: 2rem;
  justify-content: center;
  width: 2rem;
}

.process-editor__kind {
  flex: 0 1 12rem;
}

.process-editor__tools {
  display: flex;
  margin-left: auto;
}

.process-editor__fields {
  display: grid;
  gap: var(--nk-space-unit) calc(var(--nk-space-unit) * 1.5);
  grid-template-columns: repeat(2, minmax(0, 1fr));
  margin-top: calc(var(--nk-space-unit) * 1.5);
}

.process-editor__wide {
  grid-column: 1 / -1;
}

@media (max-width: 599.98px) {
  .process-editor__fields {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
