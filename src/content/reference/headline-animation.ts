import {parseHTML} from 'linkedom'
import {isHeadlineEffect, type ReferenceEditorValue} from './editing'

/** A single bound text node can be animated without changing formatted headlines. */
export function headlineEntryKey(heading: Element | null) {
  if (!heading || heading.childNodes.length !== 1 || heading.firstChild?.nodeType !== 3) return undefined
  return /^\{\{refedit:([A-Za-z0-9_-]+:text-[1-9]\d*):value\}\}$/.exec(heading.textContent.trim())?.[1]
}

export function prepareAnimatedHeadline(parts: string[], content?: ReferenceEditorValue, preview = false) {
  if (!content?.entries.some(entry => isHeadlineEffect(entry.animation) && (preview || entry.value.trim()))) return parts
  for (const [index, markup] of parts.entries()) {
    if (!/<h1\b/i.test(markup)) continue
    const {document} = parseHTML(markup)
    const heading = document.querySelector('h1')
    if (!heading) continue
    const key = headlineEntryKey(heading)
    const entry = content.entries.find(item => item.key === key)
    if (!isHeadlineEffect(entry?.animation) || (!preview && !entry.value.trim())) return parts

    // The original text provides the accessible name and reserves the final line height.
    const source = document.createElement('span')
    source.className = 'headline-type-source'
    source.append(...heading.childNodes)
    heading.append(source)
    heading.setAttribute('data-headline-effect', entry.animation)
    return parts.map((part, i) => i === index ? document.toString() : part)
  }
  return parts
}
