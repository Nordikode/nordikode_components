import { defineComponent, h, type PropType, type VNode, type VNodeChild } from 'vue'
import { useProcedureDocumentContext } from './documentContext'
import type { BlockNode, DocMark, InlineNode, ProcedureDocumentLink, ReferenceAttrs } from './types'

/**
 * The text of a block: words with their marks, line breaks and references.
 * In a comparison, what was added is `<ins>` and what was removed `<del>`,
 * each with a word for screen readers (which do not read the tags) — colour
 * is never the only sign.
 *
 * A render function rather than a template: marks nest in any order, and
 * the document's styles are shared with the editor (procedureDocument.css),
 * so this component has no styles of its own. Used inside a document's
 * context (`ProcedureDocumentView`, `ProcedureComparison`, the editor) — a
 * page can put it in the view's `#after` slot to list the references.
 */
const isInline = (node: BlockNode | InlineNode): node is InlineNode => node.type === 'text' || node.type === 'hardBreak' || node.type === 'reference'

const hasMark = (marks: DocMark[] | undefined, type: DocMark['type']): boolean => (marks ?? []).some((mark) => mark.type === type)

const SAFE_LINK = /^(https?:\/\/|mailto:)/i

/** A click the app may route itself, as a router link decides: the main button, no modifier key, not already handled. */
const isPlainClick = (event: MouseEvent): boolean =>
  !event.defaultPrevented && !event.metaKey && !event.altKey && !event.ctrlKey && !event.shiftKey && (event.button === undefined || event.button === 0)

export default defineComponent({
  name: 'ProcedureInline',
  props: {
    content: { type: Array as PropType<Array<BlockNode | InlineNode>>, default: () => [] },
  },
  setup(props) {
    const context = useProcedureDocumentContext()

    const hidden = (text: string): VNode => h('span', { class: 'd-sr-only' }, text)

    const diffWrap = (marks: DocMark[] | undefined, child: VNodeChild): VNodeChild => {
      if (hasMark(marks, 'diffInsert')) {
        return h('ins', { class: 'procedure-doc__ins' }, [hidden(context.texts().diff.addedText), child])
      }

      if (hasMark(marks, 'diffDelete')) {
        return h('del', { class: 'procedure-doc__del' }, [hidden(context.texts().diff.removedText), child])
      }

      return child
    }

    const externalLink = (href: string, children: VNodeChild[], extra: Record<string, unknown> = {}): VNode =>
      h('a', { href, target: '_blank', rel: 'noopener noreferrer nofollow', ...extra }, children)

    /** A link inside the app: the browser follows `href`, unless the app routes the plain click itself. */
    const appLink = (link: NonNullable<ProcedureDocumentLink>, children: VNodeChild[], extra: Record<string, unknown> = {}): VNode =>
      h(
        'a',
        {
          href: link.href,
          ...extra,
          onClick: (event: MouseEvent) => {
            if (link.navigate && isPlainClick(event)) {
              link.navigate(event)
            }
          },
        },
        children,
      )

    const text = (node: Extract<InlineNode, { type: 'text' }>): VNodeChild => {
      let child: VNodeChild = node.text

      if (hasMark(node.marks, 'italic')) {
        child = h('em', child)
      }

      if (hasMark(node.marks, 'bold')) {
        child = h('strong', child)
      }

      const link = node.marks?.find((mark) => mark.type === 'link')
      const href = link?.attrs?.href

      if (typeof href === 'string' && SAFE_LINK.test(href)) {
        child = externalLink(href, [child], { class: 'procedure-doc__link' })
      }

      return diffWrap(node.marks, child)
    }

    const kindLabel = (kind: ReferenceAttrs['kind']): string => context.texts().reference.kinds[kind]

    const reference = (node: Extract<InlineNode, { type: 'reference' }>): VNodeChild => {
      const attrs = node.attrs
      const inner = (label: string): VNodeChild[] => [
        h('span', { class: 'procedure-ref__kind' }, kindLabel(attrs.kind)),
        h('span', { class: 'procedure-ref__label' }, label),
      ]
      const chipClass = ['procedure-ref', `procedure-ref--${attrs.kind}`]
      const label = [attrs.label, attrs.section].filter(Boolean).join(' ')
      let chip: VNodeChild

      if (attrs.kind === 'procedure') {
        const target = context.reference(attrs.procedureId)
        const shown = target ? [target.number, target.title].filter(Boolean).join(' ') : label

        if (target?.available) {
          const link = context.procedureLink(target.id)

          chip = link ? appLink(link, inner(shown), { class: chipClass }) : h('span', { class: chipClass }, inner(shown))
        } else {
          chip = h('span', { class: [...chipClass, 'procedure-ref--unavailable'], title: context.texts().reference.unavailable }, inner(shown))
        }
      } else if (attrs.kind === 'file') {
        const asset = context.asset(attrs.assetId)

        chip = asset?.url ? externalLink(asset.url, inner(label), { class: chipClass }) : h('span', { class: [...chipClass, 'procedure-ref--unavailable'] }, inner(label))
      } else if (attrs.url && SAFE_LINK.test(attrs.url)) {
        chip = externalLink(attrs.url, inner(label), { class: chipClass })
      } else {
        chip = h('span', { class: chipClass }, inner(label))
      }

      return diffWrap(node.marks, chip)
    }

    const render = (nodes: Array<BlockNode | InlineNode>): VNodeChild[] =>
      nodes.map((node) => {
        if (!isInline(node)) {
          return null
        }

        if (node.type === 'text') {
          return text(node)
        }

        if (node.type === 'hardBreak') {
          return diffWrap(node.marks, h('br'))
        }

        return reference(node)
      })

    return () => render(props.content)
  },
})
