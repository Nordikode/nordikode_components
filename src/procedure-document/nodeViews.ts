import { VueNodeViewRenderer } from '@tiptap/vue-3'
import CalloutNodeView from './CalloutNodeView.vue'
import ImageNodeView from './ImageNodeView.vue'
import ProcessMapNodeView from './ProcessMapNodeView.vue'
import ReferenceNodeView from './ReferenceNodeView.vue'
import { Callout, ProcedureImage, ProcessMap, Reference } from './extensions'

/**
 * The blocks the editor shows with Vue: a highlighted box with the word for
 * its kind, a picture with its caption, a process map as the reader sees it
 * with «Edit», and a reference as a chip.
 * Same nodes, same schema as `extensions.ts` — only how they are drawn.
 */
export const editorNodeViews = {
  callout: Callout.extend({ addNodeView: () => VueNodeViewRenderer(CalloutNodeView) }),
  procedureImage: ProcedureImage.extend({ addNodeView: () => VueNodeViewRenderer(ImageNodeView) }),
  processMap: ProcessMap.extend({ addNodeView: () => VueNodeViewRenderer(ProcessMapNodeView) }),
  reference: Reference.extend({ addNodeView: () => VueNodeViewRenderer(ReferenceNodeView) }),
}
