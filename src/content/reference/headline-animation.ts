import {parseHTML} from 'linkedom'
import type {ReferenceEditorValue} from './editing'

/** A single bound text node can be animated without changing formatted headlines. */
export function headlineEntryKey(heading: Element | null) {
  if (!heading || heading.childNodes.length !== 1 || heading.firstChild?.nodeType !== 3) return undefined
  return /^\{\{refedit:([A-Za-z0-9_-]+:text-[1-9]\d*):value\}\}$/.exec(heading.textContent.trim())?.[1]
}

export function prepareTypingHeadline(parts: string[], content?: ReferenceEditorValue) {
  if (!content?.entries.some(entry => entry.animation === 'typing' && entry.value.trim())) return parts
  for (const [index, markup] of parts.entries()) {
    if (!/<h1\b/i.test(markup)) continue
    const {document} = parseHTML(markup)
    const heading = document.querySelector('h1')
    if (!heading) continue
    const key = headlineEntryKey(heading)
    const entry = content.entries.find(item => item.key === key)
    if (!entry?.value.trim() || entry.animation !== 'typing') return parts

    // The original text provides the accessible name and reserves the final line height.
    const source = document.createElement('span')
    source.className = 'headline-type-source'
    source.append(...heading.childNodes)
    const visual = document.createElement('span')
    visual.className = 'headline-type-visual'
    visual.setAttribute('aria-hidden', 'true')
    heading.append(source, visual)
    heading.setAttribute('data-headline-typing', '')
    return parts.map((part, i) => i === index ? document.toString() : part)
  }
  return parts
}
