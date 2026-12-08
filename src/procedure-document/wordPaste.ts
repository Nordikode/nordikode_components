/**
 * Pasting from Word (SIGN-2095). Companies keep their handbook in Word, so
 * pasting it in must give real lists and clean text. Word writes lists as
 * paragraphs with `mso-list` styles and a marker in a hidden span; this turns
 * them into `<ul>`/`<ol>` with `<li>`, nested by Word's level, and removes
 * Word's own markup (`<o:p>`, conditional comments, Mso classes). HTML that
 * does not come from Word is returned as it was.
 */
const WORD_MARKERS = /urn:schemas-microsoft-com:office|mso-list|class="?Mso/i

const ORDERED_MARKER = /^\s*(\d+|[a-zA-Z]|[ivxlcdmIVXLCDM]+)[.)]\s*$/

interface ListParagraph {
  element: HTMLElement
  level: number
  ordered: boolean
}

const levelOf = (style: string): number => {
  const match = /level(\d+)/i.exec(style)

  return match ? Math.max(1, Number(match[1])) : 1
}

const markerOf = (paragraph: HTMLElement): string => {
  const ignored = [...paragraph.querySelectorAll<HTMLElement>('span')].find((span) => /mso-list\s*:\s*ignore/i.test(span.getAttribute('style') ?? ''))

  return ignored?.textContent?.replace(/ /g, ' ').trim() ?? ''
}

const removeMarker = (paragraph: HTMLElement): void => {
  paragraph.querySelectorAll<HTMLElement>('span').forEach((span) => {
    if (/mso-list\s*:\s*ignore/i.test(span.getAttribute('style') ?? '')) {
      span.remove()
    }
  })
}

const isListParagraph = (node: Element): boolean => node.tagName === 'P' && /mso-list\s*:/i.test(node.getAttribute('style') ?? '')

/** Word's list id (`l0`, `l1` …): a new id is a new list. */
const listIdOf = (node: Element): string => /mso-list\s*:\s*(l\d+)/i.exec(node.getAttribute('style') ?? '')?.[1] ?? ''

export const isWordHtml = (html: string): boolean => WORD_MARKERS.test(html)

export const cleanWordHtml = (html: string): string => {
  if (!isWordHtml(html) || typeof DOMParser === 'undefined') {
    return html
  }

  const document = new DOMParser().parseFromString(html.replace(/<!--\[if[\s\S]*?<!\[endif\]-->/gi, '').replace(/<\/?o:p>/gi, ''), 'text/html')
  const body = document.body

  // Lists: runs of list paragraphs become nested lists.
  const children = [...body.children]
  let index = 0

  while (index < children.length) {
    const first = children[index]

    if (!first || !isListParagraph(first)) {
      index += 1
      continue
    }

    const run: ListParagraph[] = []
    const listId = listIdOf(first)

    while (index < children.length && isListParagraph(children[index]!) && listIdOf(children[index]!) === listId) {
      const element = children[index] as HTMLElement
      run.push({ element, level: levelOf(element.getAttribute('style') ?? ''), ordered: ORDERED_MARKER.test(markerOf(element)) })
      index += 1
    }

    const root = document.createElement(run[0]!.ordered ? 'ol' : 'ul')
    const stack: Array<{ list: HTMLElement; level: number }> = [{ list: root, level: run[0]!.level }]

    run.forEach((entry) => {
      while (stack.length > 1 && entry.level < stack[stack.length - 1]!.level) {
        stack.pop()
      }

      if (entry.level > stack[stack.length - 1]!.level) {
        const parentItem = stack[stack.length - 1]!.list.lastElementChild ?? stack[stack.length - 1]!.list.appendChild(document.createElement('li'))
        const nested = document.createElement(entry.ordered ? 'ol' : 'ul')
        parentItem.appendChild(nested)
        stack.push({ list: nested, level: entry.level })
      }

      removeMarker(entry.element)
      const item = document.createElement('li')
      const paragraph = document.createElement('p')
      paragraph.innerHTML = entry.element.innerHTML.replace(/^(\s|&nbsp;)+/, '')
      item.appendChild(paragraph)
      stack[stack.length - 1]!.list.appendChild(item)
    })

    run[0]!.element.replaceWith(root)
    run.slice(1).forEach((entry) => entry.element.remove())
  }

  // Word's own classes and styles say nothing the document keeps.
  body.querySelectorAll('[class]').forEach((element) => {
    if (/^Mso/i.test(element.getAttribute('class') ?? '')) {
      element.removeAttribute('class')
    }
  })
  body.querySelectorAll('[style]').forEach((element) => element.removeAttribute('style'))
  body.querySelectorAll('meta, link, style, xml, script').forEach((element) => element.remove())

  return body.innerHTML
}
