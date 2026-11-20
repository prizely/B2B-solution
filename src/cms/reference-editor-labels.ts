import {parseHTML} from 'linkedom'
import type {ReferenceEdit} from '../content/reference/editing'
import {referenceMarker} from '../content/reference/routes'

export type EditorSlot = {sectionID: string; section: string; label: string}
export type EditorSlots = Record<string, EditorSlot>

const record = (value: unknown): value is Record<string, unknown> => Boolean(value && typeof value === 'object' && !Array.isArray(value))
const tokens = /\{\{refedit:([A-Za-z0-9_-]+:(?:text|image|link)-[1-9]\d*):value\}\}/g
const shortText = (value: string) => value.replace(/\s+/g, ' ').trim().slice(0, 52)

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

  for (const markup of parts) {
    const {document} = parseHTML(markup)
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
        label = entry.kind === 'link' ? tr('Link destination', '連結目的地') : tr('Link text', '連結文字')
        if (linkCaption) label += ' · ' + linkCaption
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
  return result
}
