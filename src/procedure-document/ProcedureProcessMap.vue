<script setup lang="ts">
import { computed } from 'vue'
import NkStatusChip from '../components/NkStatusChip.vue'
import type { NkStatusChipTone } from '../types/NkStatusChipTone'
import { useProcedureDocumentContext } from './documentContext'
import { fillProcedureDocumentText } from './procedureDocumentTexts'
import type { ProcessStep } from './types'

/**
 * A process map: steps from top to bottom, a decision with where «no»
 * goes, and who is responsible for each step. Read on a phone as easily as
 * on a PC — one column, never a drawing that needs zooming. In a comparison
 * every step carries its status and the words that changed.
 */
const props = defineProps<{
  mapId: string
  steps: ProcessStep[]
}>()

const context = useProcedureDocumentContext()
const texts = computed(() => context.texts())

const numberOf = computed(() => new Map(props.steps.map((step, index) => [step.id, index + 1])))
const stepAnchor = (stepId: string): string => `procedure-step-${props.mapId}-${stepId}`

const kindWord = (step: ProcessStep): string => texts.value.process.kinds[step.kind]

const noTargetOf = (step: ProcessStep): { number: number; title: string; id: string } | null => {
  if (step.kind !== 'decision' || !step.noTarget) {
    return null
  }

  const target = props.steps.find((candidate) => candidate.id === step.noTarget)
  const number = numberOf.value.get(step.noTarget)

  return target && number ? { number, title: target.title ?? '', id: target.id } : null
}

const diffTone = (step: ProcessStep): string | null => (step.diff ? `is-${step.diff}` : null)
/** The step's tag in the comparison's tones: a visible word, never colour alone. */
const TAG_TONES: Record<string, NkStatusChipTone> = { added: 'success', removed: 'error', changed: 'neutral', moved: 'neutral' }
</script>

<template>
  <ol :aria-label="texts.process.label" class="procedure-process">
    <li v-for="(step, index) in steps" :id="stepAnchor(step.id)" :key="step.id" :class="['procedure-process__step', `procedure-process__step--${step.kind}`, diffTone(step)]">
      <span aria-hidden="true" class="procedure-process__marker">
        <span v-if="step.kind !== 'end'" class="procedure-process__number">{{ index + 1 }}</span>
        <v-icon v-else icon="mdi-flag-checkered" size="16" />
      </span>

      <div class="procedure-process__box">
        <NkStatusChip v-if="step.diff" class="procedure-process__tag" :label="texts.process.diff[step.diff]" size="sm" :tone="TAG_TONES[step.diff] ?? 'neutral'" />
        <span class="d-sr-only">{{ fillProcedureDocumentText(texts.process.stepLabel, { kind: kindWord(step), number: index + 1 }) }}</span>

        <p class="procedure-process__title">
          <template v-if="step.titleDiff">
            <template v-for="(part, partIndex) in step.titleDiff" :key="partIndex">
              <ins v-if="part.op === 'insert'" class="procedure-doc__ins"><span class="d-sr-only">{{ texts.diff.addedText }}</span>{{ part.text }}</ins>
              <del v-else-if="part.op === 'delete'" class="procedure-doc__del"><span class="d-sr-only">{{ texts.diff.removedText }}</span>{{ part.text }}</del>
              <template v-else>{{ part.text }}</template>
            </template>
          </template>
          <template v-else>{{ step.title }}</template>
        </p>

        <p v-if="step.description || step.descriptionDiff" class="procedure-process__description">
          <template v-if="step.descriptionDiff">
            <template v-for="(part, partIndex) in step.descriptionDiff" :key="partIndex">
              <ins v-if="part.op === 'insert'" class="procedure-doc__ins"><span class="d-sr-only">{{ texts.diff.addedText }}</span>{{ part.text }}</ins>
              <del v-else-if="part.op === 'delete'" class="procedure-doc__del"><span class="d-sr-only">{{ texts.diff.removedText }}</span>{{ part.text }}</del>
              <template v-else>{{ part.text }}</template>
            </template>
          </template>
          <template v-else>{{ step.description }}</template>
        </p>

        <div v-if="step.responsible || step.previousResponsible || step.kind === 'decision'" class="procedure-process__meta">
          <span v-if="step.responsible || step.previousResponsible" class="procedure-process__responsible">
            <v-icon aria-hidden="true" icon="mdi-account-outline" size="16" />
            <span class="d-sr-only">{{ texts.process.responsible }}</span>
            <del v-if="step.previousResponsible !== undefined && step.previousResponsible !== ''" class="procedure-doc__del"><span class="d-sr-only">{{ texts.diff.removedText }}</span>{{ step.previousResponsible }}</del>
            <ins v-if="step.previousResponsible !== undefined && step.responsible" class="procedure-doc__ins"><span class="d-sr-only">{{ texts.diff.addedText }}</span>{{ step.responsible }}</ins>
            <template v-else-if="step.previousResponsible === undefined">{{ step.responsible }}</template>
          </span>

          <template v-if="step.kind === 'decision'">
            <span class="procedure-process__branch">{{ texts.process.yes }}</span>
            <a v-if="noTargetOf(step)" class="procedure-process__branch procedure-process__branch--no" :href="`#${stepAnchor(noTargetOf(step)!.id)}`">
              {{ fillProcedureDocumentText(texts.process.no, { number: noTargetOf(step)!.number, title: noTargetOf(step)!.title }) }}
            </a>
          </template>
        </div>
      </div>
    </li>
  </ol>
</template>
