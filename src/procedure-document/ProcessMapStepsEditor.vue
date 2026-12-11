<script setup lang="ts">
import { computed } from 'vue'
import { useProcedureDocumentContext } from './documentContext'
import { fillProcedureDocumentText } from './procedureDocumentTexts'
import { freshStep, MAX_PROCESS_STEPS, type DraftStep } from './processMapDraft'

/**
 * The steps of a process map as fields, under the map itself (SIGN-2095, the
 * design review 08.12.2026, screen 4): one row per step — its kind, what
 * happens, who does it — moved and removed with the buttons at the end, and
 * for a decision where «no» goes. Structured fields rather than a drawing
 * tool: it reads the same on a phone, and the comparison can follow every
 * step.
 */
const draft = defineModel<DraftStep[]>({ required: true })

const context = useProcedureDocumentContext()
const texts = computed(() => context.texts())

const numbered = (template: string, number: number): string => fillProcedureDocumentText(template, { number })

const kinds = computed(() => (['step', 'decision', 'end'] as const).map((kind) => ({ value: kind, title: texts.value.process.kinds[kind] })))

const targetsFor = (step: DraftStep): Array<{ value: string | null; title: string }> => [
  { value: null, title: texts.value.processEditor.noTargetNone },
  ...draft.value
    .map((candidate, index) => ({ candidate, index }))
    .filter(({ candidate }) => candidate.id !== step.id)
    .map(({ candidate, index }) => ({
      value: candidate.id,
      title: fillProcedureDocumentText(texts.value.processEditor.stepOption, { number: index + 1, title: candidate.title || texts.value.processEditor.untitled }),
    })),
]

/** A new decision goes to the step after the next one when «no», so the map is complete at once (the lab). */
const setKind = (index: number, kind: DraftStep['kind']): void => {
  const step = draft.value[index]

  if (!step) {
    return
  }

  step.kind = kind

  if (kind === 'decision' && step.noTarget === null) {
    step.noTarget = draft.value[index + 2]?.id ?? draft.value[index + 1]?.id ?? null
  }
}

const add = (): void => {
  if (draft.value.length < MAX_PROCESS_STEPS) {
    draft.value.push(freshStep(texts.value.processEditor.newStep))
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
</script>

<template>
  <div class="process-steps" data-testid="process-steps-editor">
    <ol class="process-steps__list">
      <li v-for="(step, index) in draft" :key="step.id" class="process-steps__step" :data-testid="`process-step-${index}`">
        <span aria-hidden="true" class="process-steps__number">{{ index + 1 }}</span>
        <div class="process-steps__fields">
          <v-select
            :aria-label="numbered(texts.processEditor.kind, index + 1)"
            class="process-steps__kind"
            density="compact"
            hide-details
            :items="kinds"
            :model-value="step.kind"
            variant="outlined"
            @update:model-value="(kind: DraftStep['kind']) => setKind(index, kind)"
          />
          <v-text-field
            v-model="step.title"
            :aria-label="texts.processEditor.stepTitle"
            class="process-steps__title"
            density="compact"
            hide-details
            maxlength="200"
            :placeholder="texts.processEditor.stepTitle"
            variant="outlined"
          />
          <v-text-field
            v-model="step.responsible"
            :aria-label="texts.processEditor.responsible"
            class="process-steps__responsible"
            density="compact"
            hide-details
            maxlength="120"
            :placeholder="texts.processEditor.responsibleShort"
            variant="outlined"
          />
          <!-- Not in the lab's row, kept so a step's description stays editable (the reader sees it under the step). -->
          <v-text-field
            v-model="step.description"
            :aria-label="texts.processEditor.description"
            class="process-steps__description"
            density="compact"
            hide-details
            maxlength="2000"
            :placeholder="texts.processEditor.description"
            variant="outlined"
          />
          <div v-if="step.kind === 'decision'" class="process-steps__wide process-steps__no">
            <span class="process-steps__no-label">{{ texts.processEditor.noTarget }}</span>
            <v-select
              v-model="step.noTarget"
              :aria-label="texts.processEditor.noTarget"
              density="compact"
              hide-details
              :items="targetsFor(step)"
              variant="outlined"
            />
          </div>
        </div>
        <div class="process-steps__tools">
          <v-btn :aria-label="numbered(texts.processEditor.moveUp, index + 1)" color="default" density="comfortable" :disabled="index === 0" icon="mdi-arrow-up" size="small" variant="text" @click="move(index, -1)" />
          <v-btn :aria-label="numbered(texts.processEditor.moveDown, index + 1)" color="default" density="comfortable" :disabled="index === draft.length - 1" icon="mdi-arrow-down" size="small" variant="text" @click="move(index, 1)" />
          <v-btn :aria-label="numbered(texts.processEditor.remove, index + 1)" color="default" density="comfortable" :disabled="draft.length === 1" icon="mdi-delete-outline" size="small" variant="text" @click="remove(index)" />
        </div>
      </li>
    </ol>

    <v-btn data-testid="process-steps-add" :disabled="draft.length >= MAX_PROCESS_STEPS" prepend-icon="mdi-plus" size="small" variant="tonal" @click="add">{{ texts.processEditor.add }}</v-btn>
  </div>
</template>

<style scoped>
.process-steps {
  border-top: 1px solid var(--nk-surface-border);
  margin-top: calc(var(--nk-space-unit) * 1.5);
  padding-top: calc(var(--nk-space-unit) * 1.5);
}

.process-steps__list {
  list-style: none;
  margin: 0 0 calc(var(--nk-space-unit) * 1.5);
  padding: 0;
}

/* One row per step, hairlines between them: number | fields | buttons. */
.process-steps__step {
  align-items: flex-start;
  display: grid;
  gap: var(--nk-space-unit);
  grid-template-columns: auto minmax(0, 1fr) auto;
  padding: var(--nk-space-unit) 0;
}

.process-steps__step + .process-steps__step {
  border-top: 1px solid var(--nk-surface-border);
}

.process-steps__number {
  align-items: center;
  background: var(--nk-surface-soft);
  border-radius: 50%;
  display: inline-flex;
  font-size: var(--nk-text-body-compact);
  font-weight: 700;
  height: 2rem;
  justify-content: center;
  margin-top: 2px;
  width: 2rem;
}

/* The kind and what happens on the first line, who and the description under them: room for the words in the sheet. */
.process-steps__fields {
  display: grid;
  gap: var(--nk-space-unit);
  grid-template-columns: 8.5rem minmax(0, 1fr);
}

.process-steps__wide {
  grid-column: 1 / -1;
}

.process-steps__no {
  align-items: center;
  display: grid;
  gap: var(--nk-space-unit);
  grid-template-columns: auto minmax(0, 1fr);
}

.process-steps__no-label {
  color: var(--nk-text-secondary);
  font-size: var(--nk-text-body-compact);
}

.process-steps__tools {
  display: flex;
}

/* A phone: the fields wrap under each other; the number and the buttons stay beside them. */
@media (max-width: 599.98px) {
  .process-steps__fields {
    grid-template-columns: minmax(0, 1fr);
  }

  .process-steps__tools {
    flex-direction: column;
  }
}
</style>
