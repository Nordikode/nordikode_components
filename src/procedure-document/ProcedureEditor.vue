<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { EditorContent, useEditor } from '@tiptap/vue-3'
import type { Editor } from '@tiptap/core'
import './procedureDocument.css'
import LinkDialog from './LinkDialog.vue'
import ReferenceDialog from './ReferenceDialog.vue'
import { provideProcedureDocumentContext } from './documentContext'
import { provideEditorActions } from './editorActions'
import { procedureExtensions, sliceWithoutFiles } from './extensions'
import { prepareImage } from './imageResize'
import { freshStep, requestEditing } from './processMapDraft'
import { editorNodeViews } from './nodeViews'
import { INSERT_ITEMS, filterInsertItems, slashQueryAt, type InsertItem, type InsertKind, type SlashQuery } from './slashMenu'
import {
  asDocument,
  newBlockId,
  type ProcedureDocument,
  type ProcedureDocumentAsset,
  type ProcedureDocumentProcedureOption,
  type ProcedureDocumentReferenceTarget,
  type ProcedureDocumentUpload,
  type ReferenceAttrs,
} from './types'
import { cleanWordHtml, isWordHtml } from './wordPaste'

/**
 * The procedure editor (SIGN-2095, shared since SIGN-2105): TipTap on
 * exactly the procedure document format. A toolbar for those who click, «/»
 * on an empty line for those who type, pictures pasted or dropped straight
 * in (made smaller first), and text pasted from Word kept with its headings,
 * lists and tables. Every block keeps its fixed id, so «changed since you
 * read» can follow it from version to version.
 *
 * The page owns the draft: the editor reports every change and never saves
 * by itself. It stores files only through `upload`, which the app gives
 * (Proof: the procedure's files; Backoffice: the template's). Without
 * `upload` the editor offers no picture and no attachment at all — no
 * button, no «/» item, nothing from a paste or a drop.
 *
 * A process map is edited in place, in its own block (the design review
 * 08.12.2026). The toolbar stands over the sheet, or in a band the page
 * names with `toolbarTarget` (Proof: under the top bar, above the panel and
 * the sheet).
 */
const props = withDefaults(
  defineProps<{
    /** The document the editor starts from; read once. */
    initial: unknown
    /** The files the document points at, with the signed links the service gave. */
    assets?: readonly ProcedureDocumentAsset[]
    /** The procedures the document refers to, as the writer may see them. */
    references?: readonly ProcedureDocumentReferenceTarget[]
    /** The procedures a reference can point at (not the one being written). */
    procedures?: readonly ProcedureDocumentProcedureOption[]
    /** The writer's language. */
    locale?: string | null
    /** Stores a picture or an attached file and answers with the file as the document points at it. */
    upload?: ProcedureDocumentUpload | null
    /**
     * Where the toolbar goes, as a selector: a band the page has under its
     * top bar, above the panel and the sheet. Left out, it stands over the
     * sheet.
     */
    toolbarTarget?: string | null
  }>(),
  { assets: () => [], references: () => [], procedures: () => [], locale: null, upload: null, toolbarTarget: null },
)

const emit = defineEmits<{
  /** The document as the editor holds it once it has started (its own small normalisations made): the page's baseline. */
  ready: [document: ProcedureDocument]
  change: [document: ProcedureDocument]
  /** A file `upload` stored: the page adds it to `assets`. */
  asset: [asset: ProcedureDocumentAsset]
  /** Something failed (an upload): the text to show the person, and what `upload` threw. */
  error: [message: string, cause: unknown]
}>()

const context = provideProcedureDocumentContext({
  assets: () => props.assets,
  references: () => props.references,
  locale: () => props.locale,
})
const texts = computed(() => context.texts())

/** Whether the editor can store files: pictures in the text, attachments on references. */
const canUpload = computed(() => typeof props.upload === 'function')

/* ---------- the editor ---------- */

const surface = ref<HTMLElement | null>(null)
const imageInput = ref<HTMLInputElement | null>(null)
const uploading = ref(0)

/** False until the editor has started: what it changes on its own before that (ids, a last line) is not the person's change. */
let started = false

const imagesIn = (data: DataTransfer | null): File[] => [...(data?.files ?? [])].filter((file) => file.type.startsWith('image/'))

const hasText = (data: DataTransfer | null): boolean => [...(data?.types ?? [])].some((type) => type === 'text/html' || type === 'text/plain')

const editor = useEditor({
  content: asDocument(props.initial),
  extensions: procedureExtensions({
    placeholder: () => (canUpload.value ? texts.value.editor.placeholder : texts.value.editor.placeholderWithoutFiles),
    nodeViews: editorNodeViews,
  }),
  editorProps: {
    attributes: {
      class: 'procedure-doc procedure-editor__content',
      role: 'textbox',
      'aria-multiline': 'true',
      'aria-label': texts.value.editor.contentLabel,
      spellcheck: 'true',
    },
    transformPastedHTML: (html: string) => (isWordHtml(html) ? cleanWordHtml(html) : html),
    transformPasted: (slice) => (canUpload.value ? slice : sliceWithoutFiles(slice)),
    handlePaste: (_view, event) => {
      const files = imagesIn(event.clipboardData)

      if (files.length === 0) {
        return false
      }

      // Nowhere to put a picture: the text that came with it is pasted, the picture is not.
      if (!canUpload.value) {
        return !hasText(event.clipboardData)
      }

      void uploadImages(files)

      return true
    },
    handleDrop: (view, event) => {
      const files = imagesIn((event as DragEvent).dataTransfer)

      if (files.length === 0) {
        return false
      }

      // Taken as handled, so the browser does not open the picture instead.
      if (!canUpload.value) {
        return true
      }

      const at = view.posAtCoords({ left: (event as DragEvent).clientX, top: (event as DragEvent).clientY })

      if (at) {
        editor.value?.commands.setTextSelection(at.pos)
      }

      void uploadImages(files)

      return true
    },
    handleKeyDown: (_view, event) => onEditorKey(event),
  },
  onCreate: ({ editor: instance }) => {
    started = true
    emit('ready', instance.getJSON() as ProcedureDocument)
  },
  onUpdate: ({ editor: instance }) => {
    if (!started) {
      return
    }

    emit('change', instance.getJSON() as ProcedureDocument)
    updateSlash(instance)
  },
  onSelectionUpdate: ({ editor: instance }) => updateSlash(instance),
})

onMounted(() => surface.value?.addEventListener('keydown', onToolbarKey))

onBeforeUnmount(() => {
  surface.value?.removeEventListener('keydown', onToolbarKey)
  editor.value?.destroy()
})

const run = (command: (chain: ReturnType<Editor['chain']>) => ReturnType<Editor['chain']>): void => {
  if (editor.value) {
    command(editor.value.chain().focus()).run()
  }
}

const isActive = (name: string, attrs?: Record<string, unknown>): boolean => editor.value?.isActive(name, attrs) ?? false

const blockStyle = computed<'paragraph' | 'heading' | 'subheading'>(() => {
  if (isActive('heading', { level: 2 })) {
    return 'heading'
  }

  return isActive('heading', { level: 3 }) ? 'subheading' : 'paragraph'
})

const inTable = computed(() => isActive('table'))

/* ---------- inserting blocks ---------- */

/** What this editor can put in the text: a picture only when it can store one. */
const insertItems = computed(() => (canUpload.value ? INSERT_ITEMS : INSERT_ITEMS.filter((item) => item.kind !== 'image')))

const describe = (item: InsertItem): { label: string; hint: string } => {
  const words = texts.value.editor.insert[item.kind]

  return item.kind === 'reference' && !canUpload.value ? { label: words.label, hint: texts.value.editor.referenceHintWithoutFiles } : words
}

const setCallout = (tone: 'info' | 'warning' | 'danger'): void => {
  if (isActive('callout')) {
    run((chain) => chain.updateAttributes('callout', { tone }))

    return
  }

  run((chain) => chain.wrapIn('callout', { tone }))
}

const insert = (kind: InsertKind): void => {
  switch (kind) {
    case 'paragraph':
      run((chain) => chain.setParagraph())
      break
    case 'heading':
      run((chain) => chain.setHeading({ level: 2 }))
      break
    case 'subheading':
      run((chain) => chain.setHeading({ level: 3 }))
      break
    case 'bulletList':
      run((chain) => chain.toggleBulletList())
      break
    case 'orderedList':
      run((chain) => chain.toggleOrderedList())
      break
    case 'calloutInfo':
      setCallout('info')
      break
    case 'calloutWarning':
      setCallout('warning')
      break
    case 'calloutDanger':
      setCallout('danger')
      break
    case 'image':
      imageInput.value?.click()
      break
    case 'table':
      run((chain) => chain.insertTable({ rows: 3, cols: 3, withHeaderRow: true }))
      break
    case 'processMap': {
      // Edited in place: the new map opens ready to edit, with one step to start from.
      const id = newBlockId()
      requestEditing(id)
      run((chain) => chain.insertContent({ type: 'processMap', attrs: { id, steps: [freshStep(texts.value.processEditor.firstStep)] } }))
      break
    }
    case 'reference':
      openReference(null, (attrs) => run((chain) => chain.insertContent([{ type: 'reference', attrs }, { type: 'text', text: ' ' }])))
      break
  }
}

const setBlockStyle = (style: 'paragraph' | 'heading' | 'subheading'): void => insert(style)

/* ---------- the «/» menu ---------- */

const slash = ref<SlashQuery | null>(null)
const slashIndex = ref(0)
const slashPosition = ref({ top: 0, left: 0 })
/** The line where the person closed the menu with Escape: it stays closed there until the line changes. */
let slashDismissedAt: number | null = null

const slashItems = computed(() => (slash.value ? filterInsertItems(slash.value.query, describe, insertItems.value) : []))

const updateSlash = (instance: Editor): void => {
  const query = slashQueryAt(instance)

  if (query === null || query.from === slashDismissedAt) {
    if (query === null) {
      slashDismissedAt = null
    }

    slash.value = null

    return
  }

  const box = surface.value?.getBoundingClientRect()
  const coords = instance.view.coordsAtPos(query.to)

  if (box) {
    slashPosition.value = { top: coords.bottom - box.top + 6, left: Math.max(8, Math.min(coords.left - box.left, box.width - 296)) }
  }

  if (slash.value?.from !== query.from) {
    slashIndex.value = 0
  }

  slash.value = query
}

const chooseSlash = (item: InsertItem | undefined): void => {
  const query = slash.value

  if (!item || !query || !editor.value) {
    return
  }

  editor.value.chain().focus().deleteRange({ from: query.from, to: query.to }).run()
  slash.value = null
  insert(item.kind)
}

const onEditorKey = (event: KeyboardEvent): boolean => {
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
    event.preventDefault()
    openLink()

    return true
  }

  if (slash.value === null || slashItems.value.length === 0) {
    return false
  }

  if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
    const step = event.key === 'ArrowDown' ? 1 : -1
    slashIndex.value = (slashIndex.value + step + slashItems.value.length) % slashItems.value.length

    return true
  }

  if (event.key === 'Enter' || event.key === 'Tab') {
    chooseSlash(slashItems.value[slashIndex.value])

    return true
  }

  if (event.key === 'Escape') {
    slashDismissedAt = slash.value.from
    slash.value = null

    return true
  }

  return false
}

/* ---------- pictures ---------- */

const uploadImages = async (files: File[]): Promise<void> => {
  const upload = props.upload

  if (!upload) {
    return
  }

  for (const file of files) {
    uploading.value += 1

    try {
      const prepared = await prepareImage(file)
      const asset = await upload(prepared.blob, prepared.filename, 'IMAGE')

      emit('asset', asset)
      run((chain) => chain.insertContent({ type: 'procedureImage', attrs: { assetId: asset.id, alt: '', caption: '' } }))
    } catch (error) {
      emit('error', texts.value.editor.uploadError, error)
    } finally {
      uploading.value -= 1
    }
  }
}

const onImageChosen = (event: Event): void => {
  const input = event.target as HTMLInputElement
  const files = [...(input.files ?? [])]
  input.value = ''
  void uploadImages(files)
}

/* ---------- links ---------- */

const linkOpen = ref(false)
const linkHref = ref('')
const linkHasSelection = ref(false)

const openLink = (): void => {
  const instance = editor.value

  if (!instance) {
    return
  }

  instance.chain().focus().extendMarkRange('link').run()
  linkHref.value = (instance.getAttributes('link').href as string | undefined) ?? ''
  linkHasSelection.value = !instance.state.selection.empty
  linkOpen.value = true
}

const saveLink = ({ href, text }: { href: string; text: string }): void => {
  if (linkHasSelection.value || text === '') {
    run((chain) => chain.extendMarkRange('link').setLink({ href }))

    return
  }

  run((chain) => chain.insertContent({ type: 'text', text, marks: [{ type: 'link', attrs: { href } }] }))
}

const removeLink = (): void => run((chain) => chain.extendMarkRange('link').unsetLink())

/* ---------- references (asked for by blocks too) ---------- */

const referenceOpen = ref(false)
const referenceEdited = ref<ReferenceAttrs | null>(null)
const referenceUploading = ref(false)
let referenceSave: ((attrs: ReferenceAttrs) => void) | null = null
let referenceRemove: (() => void) | null = null

const openReference = (attrs: ReferenceAttrs | null, save: (attrs: ReferenceAttrs) => void, remove: (() => void) | null = null): void => {
  referenceEdited.value = attrs
  referenceSave = save
  referenceRemove = remove
  referenceOpen.value = true
}

const uploadReferenceFile = async (file: File, done: (asset: { id: string; name: string }) => void): Promise<void> => {
  const upload = props.upload

  if (!upload) {
    return
  }

  referenceUploading.value = true

  try {
    const isImage = file.type.startsWith('image/')
    const prepared = isImage ? await prepareImage(file) : { blob: file, filename: file.name }
    const asset = await upload(prepared.blob, prepared.filename, isImage ? 'IMAGE' : 'DOCUMENT')

    emit('asset', asset)
    done({ id: asset.id, name: asset.name ?? prepared.filename })
  } catch (error) {
    emit('error', texts.value.editor.uploadError, error)
  } finally {
    referenceUploading.value = false
  }
}

/** What the dialog answers goes to the block that asked. */
const saveReference = (attrs: ReferenceAttrs): void => referenceSave?.(attrs)
const removeReference = (): void => referenceRemove?.()

provideEditorActions({
  editReference: (attrs, save, remove) => openReference(attrs, save, remove),
})

/* ---------- the toolbar's keys ---------- */

/**
 * Arrow keys move between a toolbar's buttons (WAI-ARIA toolbar): listened
 * for on the editor, and on the toolbar itself when it stands in the page's
 * band (outside the editor). A key handled once is not handled again.
 */
const onToolbarKey = (event: KeyboardEvent): void => {
  if (event.defaultPrevented) {
    return
  }

  if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight' && event.key !== 'Home' && event.key !== 'End') {
    return
  }

  const toolbar = (event.target as HTMLElement | null)?.closest<HTMLElement>('[role="toolbar"]')

  if (!toolbar) {
    return
  }

  const buttons = [...toolbar.querySelectorAll<HTMLButtonElement>('button:not([disabled])')]
  const at = buttons.indexOf(document.activeElement as HTMLButtonElement)

  if (at === -1) {
    return
  }

  event.preventDefault()
  const next = event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1 : (at + (event.key === 'ArrowRight' ? 1 : -1) + buttons.length) % buttons.length
  buttons[next]?.focus()
}

const focus = (): void => {
  editor.value?.commands.focus()
}

const canUndo = computed(() => editor.value?.can().undo() ?? false)
const canRedo = computed(() => editor.value?.can().redo() ?? false)
const undo = (): void => run((chain) => chain.undo())
const redo = (): void => run((chain) => chain.redo())

defineExpose({ focus, undo, redo, canUndo, canRedo })
</script>

<template>
  <div ref="surface" class="procedure-editor">
    <Teleport defer :disabled="!props.toolbarTarget" :to="props.toolbarTarget || 'body'">
    <div
      :aria-label="texts.editor.toolbar"
      :class="['procedure-editor__toolbar', { 'procedure-editor__toolbar--band': props.toolbarTarget }]"
      data-testid="editor-toolbar"
      role="toolbar"
      @keydown="onToolbarKey"
    >
      <div class="procedure-editor__group">
        <v-menu location="bottom start">
          <template #activator="{ props: menuProps }">
            <v-btn v-bind="menuProps" append-icon="mdi-menu-down" class="procedure-editor__style" color="default" data-testid="editor-block-style" density="comfortable" size="small" variant="text">
              {{ texts.editor.insert[blockStyle].label }}
            </v-btn>
          </template>
          <v-list density="compact">
            <v-list-item v-for="style in (['paragraph', 'heading', 'subheading'] as const)" :key="style" :active="blockStyle === style" :title="texts.editor.insert[style].label" @click="setBlockStyle(style)" />
          </v-list>
        </v-menu>
      </div>

      <div class="procedure-editor__group">
        <v-btn :active="isActive('bold')" :aria-label="texts.editor.bold" :aria-pressed="isActive('bold')" color="default" density="comfortable" icon="mdi-format-bold" size="small" variant="text" @click="run((chain) => chain.toggleBold())" />
        <v-btn :active="isActive('italic')" :aria-label="texts.editor.italic" :aria-pressed="isActive('italic')" color="default" density="comfortable" icon="mdi-format-italic" size="small" variant="text" @click="run((chain) => chain.toggleItalic())" />
        <v-btn :active="isActive('link')" :aria-label="texts.editor.link" :aria-pressed="isActive('link')" color="default" density="comfortable" icon="mdi-link" size="small" variant="text" @click="openLink" />
      </div>

      <div class="procedure-editor__group">
        <v-btn :active="isActive('bulletList')" :aria-label="texts.editor.insert.bulletList.label" :aria-pressed="isActive('bulletList')" color="default" density="comfortable" icon="mdi-format-list-bulleted" size="small" variant="text" @click="insert('bulletList')" />
        <v-btn :active="isActive('orderedList')" :aria-label="texts.editor.insert.orderedList.label" :aria-pressed="isActive('orderedList')" color="default" density="comfortable" icon="mdi-format-list-numbered" size="small" variant="text" @click="insert('orderedList')" />
      </div>

      <div class="procedure-editor__group procedure-editor__group--insert">
        <v-btn v-if="canUpload" color="default" data-testid="editor-insert-image" density="comfortable" :loading="uploading > 0" prepend-icon="mdi-image-outline" size="small" variant="text" @click="insert('image')">{{ texts.editor.insert.image.label }}</v-btn>
        <v-btn color="default" data-testid="editor-insert-table" density="comfortable" prepend-icon="mdi-table" size="small" variant="text" @click="insert('table')">{{ texts.editor.insert.table.label }}</v-btn>
        <v-btn color="default" data-testid="editor-insert-process" density="comfortable" prepend-icon="mdi-sitemap-outline" size="small" variant="text" @click="insert('processMap')">{{ texts.editor.insert.processMap.label }}</v-btn>
        <v-btn color="default" data-testid="editor-insert-reference" density="comfortable" prepend-icon="mdi-link-variant" size="small" variant="text" @click="insert('reference')">{{ texts.editor.insert.reference.label }}</v-btn>
        <v-menu location="bottom start">
          <template #activator="{ props: menuProps }">
            <v-btn v-bind="menuProps" append-icon="mdi-menu-down" color="default" data-testid="editor-insert-callout" density="comfortable" prepend-icon="mdi-alert-box-outline" size="small" variant="text">{{ texts.editor.callout }}</v-btn>
          </template>
          <v-list density="compact">
            <v-list-item v-for="kind in (['calloutInfo', 'calloutWarning', 'calloutDanger'] as const)" :key="kind" :prepend-icon="INSERT_ITEMS.find((item) => item.kind === kind)?.icon" :subtitle="texts.editor.insert[kind].hint" :title="texts.editor.insert[kind].label" @click="insert(kind)" />
          </v-list>
        </v-menu>
      </div>
    </div>
    </Teleport>

    <!-- Inside a table: rows, columns and the header row. -->
    <div v-if="inTable" :aria-label="texts.editor.table.toolbar" class="procedure-editor__toolbar procedure-editor__toolbar--table" role="toolbar">
      <span class="procedure-editor__context">{{ texts.editor.table.title }}</span>
      <v-btn color="default" density="comfortable" prepend-icon="mdi-table-row-plus-after" size="small" variant="text" @click="run((chain) => chain.addRowAfter())">{{ texts.editor.table.addRow }}</v-btn>
      <v-btn color="default" density="comfortable" prepend-icon="mdi-table-column-plus-after" size="small" variant="text" @click="run((chain) => chain.addColumnAfter())">{{ texts.editor.table.addColumn }}</v-btn>
      <v-btn color="default" density="comfortable" prepend-icon="mdi-table-row-remove" size="small" variant="text" @click="run((chain) => chain.deleteRow())">{{ texts.editor.table.deleteRow }}</v-btn>
      <v-btn color="default" density="comfortable" prepend-icon="mdi-table-column-remove" size="small" variant="text" @click="run((chain) => chain.deleteColumn())">{{ texts.editor.table.deleteColumn }}</v-btn>
      <v-btn color="default" density="comfortable" prepend-icon="mdi-table-headers-eye" size="small" variant="text" @click="run((chain) => chain.toggleHeaderRow())">{{ texts.editor.table.headerRow }}</v-btn>
      <v-btn color="default" density="comfortable" prepend-icon="mdi-table-remove" size="small" variant="text" @click="run((chain) => chain.deleteTable())">{{ texts.editor.table.delete }}</v-btn>
    </div>

    <article class="procedure-sheet procedure-editor__sheet">
      <slot name="head" />
      <EditorContent class="procedure-editor__surface" data-testid="procedure-editor" :editor="editor" />
      <!-- Always there, under the text: how to insert, paste and upload. -->
      <p class="procedure-editor__hint" data-testid="editor-hint">{{ canUpload ? texts.editor.hint : texts.editor.hintWithoutFiles }}</p>
    </article>

    <!-- The «/» menu, under the line it was typed on. -->
    <div
      v-if="slash && slashItems.length > 0"
      :aria-label="texts.editor.slashMenu"
      class="procedure-editor__slash"
      data-testid="editor-slash-menu"
      role="listbox"
      :style="{ top: `${slashPosition.top}px`, left: `${slashPosition.left}px` }"
    >
      <button
        v-for="(item, index) in slashItems"
        :key="item.kind"
        :aria-selected="index === slashIndex"
        :class="['procedure-editor__slash-item', { 'is-active': index === slashIndex }]"
        role="option"
        tabindex="-1"
        type="button"
        @focus="slashIndex = index"
        @mousedown.prevent="chooseSlash(item)"
        @mouseenter="slashIndex = index"
      >
        <v-icon aria-hidden="true" :icon="item.icon" size="18" />
        <span class="procedure-editor__slash-text">
          <span class="procedure-editor__slash-label">{{ describe(item).label }}</span>
          <span class="procedure-editor__slash-hint">{{ describe(item).hint }}</span>
        </span>
      </button>
    </div>

    <p v-if="uploading > 0" aria-live="polite" class="procedure-editor__status" role="status">{{ texts.editor.uploading }}</p>

    <input v-if="canUpload" ref="imageInput" accept="image/png,image/jpeg,image/webp" :aria-label="texts.editor.insert.image.label" class="d-sr-only" multiple tabindex="-1" type="file" @change="onImageChosen" />

    <LinkDialog v-model="linkOpen" :has-selection="linkHasSelection" :href="linkHref" @remove="removeLink" @save="saveLink" />
    <ReferenceDialog
      v-model="referenceOpen"
      :allow-files="canUpload"
      :procedures="procedures"
      :reference="referenceEdited"
      :uploading="referenceUploading"
      @remove="removeReference"
      @save="saveReference"
      @upload="uploadReferenceFile"
    />
  </div>
</template>

<style scoped>
.procedure-editor {
  position: relative;
}

/* The tools stand over the sheet, never in it (Hedvig: no toolbar inside the document), and stay while the text scrolls. */
.procedure-editor__toolbar {
  align-items: center;
  background: var(--nk-surface);
  border: 1px solid var(--nk-surface-border);
  border-radius: var(--nk-radius-md);
  display: flex;
  flex-wrap: wrap;
  gap: calc(var(--nk-space-unit) * 0.5);
  margin: 0 auto calc(var(--nk-space-unit) * 1.5);
  max-width: 52rem;
  padding: calc(var(--nk-space-unit) * 0.5) var(--nk-space-unit);
  position: sticky;
  top: calc(var(--nk-space-unit) * -2);
  z-index: 2;
}

.procedure-editor__toolbar--table {
  background: var(--nk-surface-soft);
  top: calc(var(--nk-space-unit) * 3.5);
}

.procedure-editor__sheet:focus-within {
  border-color: rgb(var(--v-theme-primary));
}

.procedure-editor__group {
  align-items: center;
  display: flex;
  gap: 2px;
}

.procedure-editor__group + .procedure-editor__group {
  border-left: 1px solid var(--nk-surface-border);
  padding-left: calc(var(--nk-space-unit) * 0.5);
}

.procedure-editor__style {
  min-width: 9rem;
  justify-content: space-between;
}

.procedure-editor__context {
  color: var(--nk-text-secondary);
  font-size: var(--nk-text-label);
  font-weight: 600;
  padding: 0 var(--nk-space-unit);
}

.procedure-editor__surface :deep(.procedure-editor__content) {
  min-height: 22rem;
  outline: none;
}

.procedure-editor__surface :deep(p.is-editor-empty:first-child::before) {
  color: var(--nk-text-secondary);
  content: attr(data-placeholder);
  float: left;
  height: 0;
  pointer-events: none;
}

.procedure-editor__surface :deep(.procedure-callout > div) {
  min-width: 0;
}

.procedure-editor__surface :deep(.procedure-editor-callout__kind) {
  align-items: center;
  background: none;
  border: 0;
  border-radius: var(--nk-radius-sm);
  color: inherit;
  cursor: pointer;
  display: inline-flex;
  gap: 2px;
  padding: 0;
}

.procedure-editor__surface :deep(.procedure-editor-callout__kind:focus-visible) {
  outline: 2px solid rgb(var(--v-theme-primary));
  outline-offset: 2px;
}

.procedure-editor__surface :deep(.procedure-editor-callout__content > :last-child) {
  margin-bottom: 0;
}

.procedure-editor__surface :deep(table) {
  border-collapse: collapse;
  margin: calc(var(--nk-space-unit) * 2) 0;
  table-layout: fixed;
  width: 100%;
}

.procedure-editor__surface :deep(:is(th, td)) {
  border: 1px solid var(--nk-surface-border);
  padding: var(--nk-space-unit);
  position: relative;
  vertical-align: top;
}

.procedure-editor__surface :deep(th) {
  background: var(--nk-surface-soft);
  font-weight: 600;
  text-align: left;
}

.procedure-editor__surface :deep(:is(th, td) > p) {
  margin: 0;
}

.procedure-editor__surface :deep(.selectedCell::after) {
  background: var(--nk-surface-soft-accent);
  content: '';
  inset: 0;
  opacity: 0.6;
  pointer-events: none;
  position: absolute;
}

.procedure-editor__surface :deep(.tableWrapper) {
  overflow-x: auto;
}

.procedure-editor__surface :deep(.procedure-editor-block) {
  border: 1px solid var(--nk-surface-border);
  border-radius: var(--nk-radius-md);
  margin: calc(var(--nk-space-unit) * 2) 0;
  padding: var(--nk-space-unit) calc(var(--nk-space-unit) * 1.5) calc(var(--nk-space-unit) * 1.5);
}

.procedure-editor__surface :deep(.procedure-editor-block.is-selected) {
  border-color: rgb(var(--v-theme-primary));
  box-shadow: 0 0 0 1px rgb(var(--v-theme-primary));
}

.procedure-editor__surface :deep(.procedure-editor-block__bar) {
  align-items: center;
  display: flex;
  gap: calc(var(--nk-space-unit) * 0.5);
  margin-bottom: var(--nk-space-unit);
}

.procedure-editor__surface :deep(.procedure-editor-block__name) {
  align-items: center;
  color: var(--nk-text-secondary);
  display: inline-flex;
  flex: 1;
  font-size: var(--nk-text-label);
  font-weight: 600;
  gap: calc(var(--nk-space-unit) * 0.5);
}

.procedure-editor__surface :deep(.procedure-editor-figure__fields) {
  display: grid;
  gap: var(--nk-space-unit);
  grid-template-columns: repeat(auto-fit, minmax(14rem, 1fr));
  margin-top: var(--nk-space-unit);
}

.procedure-editor__surface :deep(.procedure-editor-ref .procedure-ref) {
  cursor: pointer;
  font: inherit;
  font-size: var(--nk-text-body-compact);
}

.procedure-editor__surface :deep(.procedure-ref.is-selected) {
  border-color: rgb(var(--v-theme-primary));
}

.procedure-editor__slash {
  background: var(--nk-surface);
  border: 1px solid var(--nk-surface-border);
  border-radius: var(--nk-radius-md);
  box-shadow: var(--nk-shadow-strong);
  max-height: 20rem;
  overflow-y: auto;
  padding: calc(var(--nk-space-unit) * 0.5);
  position: absolute;
  width: 18rem;
  z-index: 5;
}

.procedure-editor__slash-item {
  align-items: center;
  background: none;
  border: 0;
  border-radius: var(--nk-radius-sm);
  color: var(--nk-text-primary);
  cursor: pointer;
  display: flex;
  gap: calc(var(--nk-space-unit) * 1.25);
  min-height: 2.75rem;
  padding: calc(var(--nk-space-unit) * 0.5) var(--nk-space-unit);
  text-align: left;
  width: 100%;
}

.procedure-editor__slash-item.is-active {
  background: var(--nk-surface-soft-accent);
}

.procedure-editor__slash-text {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.procedure-editor__slash-label {
  font-size: var(--nk-text-body-compact);
  font-weight: 600;
}

.procedure-editor__slash-hint {
  color: var(--nk-text-secondary);
  font-size: var(--nk-text-label);
}

.procedure-editor__status {
  color: var(--nk-text-secondary);
  font-size: var(--nk-text-body-compact);
  margin: var(--nk-space-unit) auto 0;
  max-width: 52rem;
}

@media (max-width: 959.98px) {
  /* One row that scrolls sideways, so the text keeps the screen. */
  .procedure-editor__toolbar {
    flex-wrap: nowrap;
    overflow-x: auto;
    scrollbar-width: none;
  }

}

/* The band under the page's top bar: full width, a hairline under it, sideways on a narrow screen. */
.procedure-editor__toolbar--band {
  border: 0;
  border-radius: 0;
  flex-wrap: nowrap;
  margin: 0;
  max-width: none;
  overflow-x: auto;
  padding: calc(var(--nk-space-unit) * 0.5) calc(var(--nk-space-unit) * 2);
  position: static;
  scrollbar-width: none;
}

.procedure-editor__toolbar--band::-webkit-scrollbar {
  display: none;
}

.procedure-editor__toolbar--band > * {
  flex: none;
}

.procedure-editor__hint {
  border-top: 1px solid var(--nk-surface-border);
  color: var(--nk-text-secondary);
  font-size: var(--nk-text-label);
  margin: calc(var(--nk-space-unit) * 3) 0 0;
  padding-top: calc(var(--nk-space-unit) * 1.5);
}
</style>
