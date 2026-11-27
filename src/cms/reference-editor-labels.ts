import {parseHTML} from 'linkedom'
import type {ReferenceEdit} from '../content/reference/editing'
import {referenceMarker} from '../content/reference/routes'
import {headlineEntryKey} from '../content/reference/headline-animation'

export type EditorSlot = {sectionID: string; section: string; label: string; showTextExcerpt?: true; supportsHeadlineEffects?: true}
export type EditorSlots = Record<string, EditorSlot>

const record = (value: unknown): value is Record<string, unknown> => Boolean(value && typeof value === 'object' && !Array.isArray(value))
const tokens = /\{\{refedit:([A-Za-z0-9_-]+:(?:text|image|link)-[1-9]\d*):value\}\}/g
const shortText = (value: string) => {
  const text = value.replace(/\s+/g, ' ').trim()
  const chars = Array.from(text)
  return chars.length > 48 ? chars.slice(0, 47).join('') + '…' : text
}

/** Derive display names from the actual saved layout. The stored entry keys and public HTML never change. */
export function describeEditorSlots(data: Record<string, unknown>, chinese: boolean): EditorSlots {
  const tr = (en: string, zh: string) => chinese ? zh : en
  const parts: string[] = []
  if (Array.isArray(data.sections)) {
    for (const section of data.sections) {
      if (record(section) && section.eyebrow === referenceMarker && typeof section.body === 'string') parts.push(section.body)
    }
  }
  if (record(data.ui)) {
    for (const key of ['referenceHeader', 'referenceFooter', 'referenceWidgets']) {
      const html = data.ui[key]
      if (typeof html === 'string') parts.push(html)
    }
  }
  const entries = record(data.referenceContent) && Array.isArray(data.referenceContent.entries) ? data.referenceContent.entries : []
  const byKey = new Map<string, ReferenceEdit>(entries.filter(item => record(item) && typeof item.key === 'string' && typeof item.value === 'string').map(item => [item.key, item]))
  const readable = (value: string) => shortText(value.replace(tokens, (_, key: string) => byKey.get(key)?.value ?? '').replace(/\{\{[^}]*\}\}/g, ''))
  const result: EditorSlots = {}
  const containers = new Map<Element | Document, {sectionID: string; section: string; labels: Map<string, number>}>()
  const names = [
    ['header', tr('Header and navigation', '頁首與導覽')],
    ['footer', tr('Footer', '頁尾')],
    ['.starter-hero', tr('Page introduction', '頁首介紹區')],
    ['.starter-links', tr('Featured links', '精選連結')],
    ['.starter-heading', tr('Page heading', '頁面標題區')],
    ['.starter-copy', tr('Page body', '頁面內文')],
    ['.filterSection', tr('Event search', '活動搜尋')],
    ['nav', tr('Navigation', '導覽選單')],
  ]

  let foundHeadline = false
  for (const markup of parts) {
    const {document} = parseHTML(markup)
    const heading = document.querySelector('h1')
    const effectKey = data.slug === 'home' && !foundHeadline ? headlineEntryKey(heading) : undefined
    if (heading) foundHeadline = true
    function describe(key: string, element: Element) {
      const entry = byKey.get(key)
      if (!entry || result[key]) return
      const container = element.closest('header, footer') || element.closest('section, nav, main') || document
      let group = containers.get(container)
      if (!group) {
        const named = names.find(([selector]) => container.nodeType === 1 && (container as Element).matches(selector))
        const heading = container.querySelector('h1,h2,h3')
        const section = named?.[1] || readable(heading?.textContent ?? '') || tr('Page content','頁面內容')
        group = {sectionID: String(containers.size), section, labels: new Map()}
        containers.set(container, group)
      }
      const anchor = element.closest('a')
      const linkCaption = anchor && readable(anchor.textContent || '')
      let label: string
      if (entry.kind === 'image') {
        label = element.closest('.starter-hero') ? tr('Cover image', '封面圖片') : tr('Image', '圖片')
        if (entry.alt) label += ' · ' + shortText(entry.alt)
      } else if (anchor) {
        const isButton = anchor.matches('.starter-action, .button, [role="button"]')
        if (isButton) label = entry.kind === 'link' ? tr('Button link', '按鈕連結') : tr('Button text', '按鈕文字')
        else label = entry.kind === 'link' ? tr('Link address', '連結網址') : tr('Link text', '連結文字')
        if (linkCaption) label = linkCaption + ' · ' + label
      } else if (element.closest('h1')) label = tr('Headline', '主標題')
      else if (element.closest('h2,h3,h4,h5,h6')) label = tr('Section heading','區塊標題')
      else if (element.closest('.starter-hero p')) label = tr('Introduction', '介紹文字')
      else if (element.closest('button')) label = tr('Button text', '按鈕文字')
      else if (element.closest('option')) label = tr('Menu option', '選項文字')
      else if (element.closest('label')) label = tr('Field label','欄位名稱')
      else if (element.closest('li')) label = tr('List item', '清單項目')
      else label = tr('Body text', '內文')

      const occurrence = (group.labels.get(label) || 0) + 1
      group.labels.set(label, occurrence)
      if (occurrence > 1) label += ' (' + occurrence + ')'
      result[key] = {sectionID: group.sectionID, section: group.section, label}
      if (entry.kind === 'text' && !anchor) result[key].showTextExcerpt = true
      if (key === effectKey) result[key].supportsHeadlineEffects = true
    }
    function visit(node: Node) {
      if (node.nodeType === 3 && node.parentElement) {
        for (const match of (node.textContent || '').matchAll(tokens)) describe(match[1], node.parentElement)
      } else if (node.nodeType === 1) {
        const element = node as Element
        for (const name of ['href', 'src']) {
          for (const match of (element.getAttribute(name) || '').matchAll(tokens)) describe(match[1], element)
        }
      }
      for (const child of node.childNodes) visit(child)
    }
    visit(document)
  }
  // A saved entry can outlive its original section. Keep it editable with a
  // readable label even when the imported layout no longer identifies its role.
  const counts = {text: 0, image: 0, link: 0}
  for (const [key, entry] of byKey) {
    if (result[key] || !Object.hasOwn(counts, entry.kind)) continue
    const number = ++counts[entry.kind]
    const label = {text: tr('Text', '文字'), image: tr('Image', '圖片'), link: tr('Link address', '連結網址')}[entry.kind]
    result[key] = {sectionID: 'other', section: tr('Other content', '其他內容'), label: label + ' ' + number}
    if (entry.kind === 'text') result[key].showTextExcerpt = true
  }
  return result
}
