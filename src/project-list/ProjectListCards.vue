<script setup lang="ts">
import { computed, reactive } from 'vue'
import NkStatusChip from '../components/NkStatusChip.vue'
import type { ProjectListRow } from './projectList'
import { projectListTexts, type ProjectListTextOverrides } from './projectListTexts'

/**
 * The project list as cards with a picture (SIGN-1889, shared since
 * SIGN-2048). The picture is the project's own newest picture or video, else
 * the street view of the address (with a pin in the corner that says this is
 * the address), else a calm surface with a house. The picture is shown with
 * the signed link that comes with the list (SIGN-1214) — never one call per
 * card.
 */
const props = defineProps<{
  rows: ProjectListRow[]
  /** The user's language; the texts come from the package. */
  locale?: string | null
  /** The app's own wording for some of the texts. */
  texts?: ProjectListTextOverrides | null
}>()

const emit = defineEmits<{
  select: [id: string]
  'open-unread': [id: string]
}>()

const t = computed(() => projectListTexts(props.locale, props.texts))

// A picture that cannot be shown (an expired link, a video format the browser
// does not play) is replaced by the placeholder — no new attempts against the
// API. The key is the link, so a new link from the next fetch is tried again.
const failed = reactive(new Set<string>())

const coverOf = (row: ProjectListRow): ProjectListRow['cover'] =>
  row.cover && !failed.has(row.cover.url) ? row.cover : null
</script>

<template>
  <div class="nk-project-cards" data-testid="project-list-cards">
    <button
      v-for="row in props.rows"
      :key="row.id"
      class="nk-project-card"
      data-testid="project-card"
      type="button"
      @click="emit('select', row.id)"
    >
      <span class="nk-project-card-media" :data-cover="coverOf(row)?.kind ?? 'none'">
        <!-- The still of the video: the browser fetches only the start of the file. -->
        <video
          v-if="coverOf(row)?.kind === 'video'"
          aria-hidden="true"
          class="nk-project-card-cover"
          disablepictureinpicture
          muted
          playsinline
          preload="metadata"
          :src="`${coverOf(row)?.url}#t=0.1`"
          tabindex="-1"
          @error="failed.add(row.cover?.url ?? '')"
        />
        <img
          v-else-if="coverOf(row)"
          alt=""
          class="nk-project-card-cover"
          decoding="async"
          loading="lazy"
          :src="coverOf(row)?.url"
          @error="failed.add(row.cover?.url ?? '')"
        >
        <v-icon v-else aria-hidden="true" class="nk-project-card-house" icon="mdi-home-outline" size="36" />

        <!-- The pin says the picture is the address, not the customer's or the company's picture. -->
        <span
          v-if="coverOf(row)?.kind === 'street_view'"
          :aria-label="t.streetView"
          class="nk-project-card-pin"
          data-testid="project-card-pin"
          role="img"
          :title="t.streetView"
        >
          <v-icon aria-hidden="true" icon="mdi-map-marker-outline" size="15" />
        </span>

        <!-- The count as a mark on the picture; a click goes straight to what it counts (SIGN-1630). -->
        <span
          v-if="row.unread"
          :aria-label="row.unread.title"
          class="nk-project-card-unread"
          data-testid="project-card-unread"
          role="button"
          tabindex="0"
          :title="row.unread.title"
          @click.stop="emit('open-unread', row.id)"
          @keydown.enter.stop.prevent="emit('open-unread', row.id)"
          @keydown.space.stop.prevent="emit('open-unread', row.id)"
        >
          {{ row.unread.count }}
        </span>
      </span>

      <span class="nk-project-card-body">
        <span class="nk-project-card-title" :class="{ 'nk-project-card-title--placeholder': row.titlePlaceholder }">{{ row.title }}</span>
        <!-- The line stands without a customer too, so the cards are equally tall. -->
        <span class="nk-project-card-line">{{ row.customer || ' ' }}</span>
        <span class="nk-project-card-line">{{ row.address || t.noAddress }}</span>
        <span class="nk-project-card-footer">
          <span class="nk-project-card-chips">
            <NkStatusChip
              v-for="(chip, index) in row.chips"
              :key="index"
              :data-testid="chip.testId"
              :label="chip.label"
              size="sm"
              :tone="chip.tone"
            />
          </span>
          <span v-if="row.lastActivity" class="nk-project-card-activity">{{ row.lastActivity }}</span>
        </span>
      </span>
    </button>
  </div>
</template>

<style scoped>
.nk-project-cards {
  display: grid;
  gap: calc(var(--nk-space-unit) * 1.75);
  grid-template-columns: repeat(auto-fill, minmax(250px, 1fr));
  padding: calc(var(--nk-space-unit) * 2) calc(var(--nk-space-unit) * 3) calc(var(--nk-space-unit) * 3);
}

.nk-project-card {
  background: rgb(var(--v-theme-surface));
  border: 1px solid var(--nk-surface-border);
  border-radius: var(--nk-radius-md);
  color: inherit;
  cursor: pointer;
  display: flex;
  flex-direction: column;
  font: inherit;
  min-width: 0;
  overflow: hidden;
  padding: 0;
  text-align: left;
}

.nk-project-card:hover {
  border-color: var(--nk-text-secondary);
}

.nk-project-card:focus-visible {
  outline: 2px solid rgb(var(--v-theme-primary));
  outline-offset: 2px;
}

/* The picture surface is equally tall with and without a picture, so the cards line up. */
.nk-project-card-media {
  align-items: center;
  aspect-ratio: 16 / 10;
  background: var(--nk-surface-soft-accent);
  color: var(--nk-text-secondary);
  display: flex;
  justify-content: center;
  position: relative;
  width: 100%;
}

.nk-project-card-cover {
  height: 100%;
  inset: 0;
  object-fit: cover;
  position: absolute;
  width: 100%;
}

.nk-project-card-house {
  opacity: 0.7;
}

.nk-project-card-pin {
  align-items: center;
  background: rgb(var(--v-theme-surface));
  border-radius: 50%;
  bottom: var(--nk-space-unit);
  color: var(--nk-text-secondary);
  display: flex;
  height: 24px;
  justify-content: center;
  left: var(--nk-space-unit);
  position: absolute;
  width: 24px;
}

.nk-project-card-unread {
  background: var(--nk-attention);
  border-radius: var(--nk-radius-pill);
  color: var(--nk-on-attention);
  cursor: pointer;
  font-size: 0.7rem;
  font-variant-numeric: tabular-nums;
  font-weight: 700;
  line-height: 1.5;
  min-width: 22px;
  padding: 1px 7px;
  position: absolute;
  right: var(--nk-space-unit);
  text-align: center;
  top: var(--nk-space-unit);
}

/* The hit area is widened invisibly around the mark, so it is easy to hit with a thumb. */
.nk-project-card-unread::after {
  content: '';
  inset: -10px;
  position: absolute;
}

.nk-project-card-unread:focus-visible {
  outline: 2px solid rgb(var(--v-theme-primary));
  outline-offset: 2px;
}

.nk-project-card-body {
  display: flex;
  flex-direction: column;
  gap: 3px;
  min-width: 0;
  padding: calc(var(--nk-space-unit) * 1.5);
}

.nk-project-card-title {
  font-size: 0.95rem;
  font-weight: 700;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.nk-project-card-title--placeholder {
  color: var(--nk-text-secondary);
  font-weight: 600;
}

.nk-project-card-line {
  color: var(--nk-text-secondary);
  font-size: 0.8rem;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.nk-project-card-footer {
  align-items: center;
  display: flex;
  gap: var(--nk-space-unit);
  justify-content: space-between;
  margin-top: var(--nk-space-unit);
}

/* The chips get the room that is left when the time has had its own: a long
   status (other languages) is cut with «…» instead of lying over the time. */
.nk-project-card-chips {
  display: flex;
  gap: 6px;
  min-width: 0;
  overflow: hidden;
}

.nk-project-card-chips :deep(.nk-status-chip) {
  display: block;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
}

.nk-project-card-activity {
  color: var(--nk-text-secondary);
  flex-shrink: 0;
  font-size: 0.75rem;
  white-space: nowrap;
}

/* Two columns on mobile (SIGN-1951): twice as many projects without scrolling.
   The card is fitted to the narrow width, and every card in a row is equally
   tall. */
@media (max-width: 599.98px) {
  .nk-project-cards {
    gap: calc(var(--nk-space-unit) * 1.25);
    grid-template-columns: repeat(2, minmax(0, 1fr));
    padding: calc(var(--nk-space-unit) * 1.5);
  }

  .nk-project-card-body {
    padding: calc(var(--nk-space-unit) * 1.25);
  }

  /* The title may use two lines on the narrow card, and always takes the
     room of two, so the lines under it line up across the row. */
  .nk-project-card-title {
    -webkit-box-orient: vertical;
    display: -webkit-box;
    font-size: 0.875rem;
    hyphens: auto;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    line-height: 1.25;
    min-height: 2.5em;
    overflow-wrap: break-word;
    white-space: normal;
  }

  /* The time gets a line of its own under the status, so neither is cut to
     nothing. */
  .nk-project-card-footer {
    align-items: flex-start;
    flex-direction: column;
    gap: calc(var(--nk-space-unit) * 0.5);
  }

  .nk-project-card-chips {
    max-width: 100%;
  }
}
</style>
