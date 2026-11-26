import {parseHTML} from 'linkedom'
import type {ContentPage, Locale, Settings} from '../content/model'
import {escapeReferenceText, renderReferenceMarkup} from '../content/reference/render'
import {safeReferenceMarkup} from '../content/reference/sanitize'
import type {EditorSlots} from './reference-editor-labels'

export type CanvasDocument = {
  html: string
  settingsHref?: string
  otherHref?: string
  otherSlug?: 'about' | 'contact'
}

const textToken = /\{\{refedit:([\w-]+:text-\d+):value\}\}/g
const attributeToken = /^\{\{refedit:([\w-]+:(?:image|link)-\d+):value\}\}$/

// Only the original CMS bindings are allowed to identify an editor field.
function cleanMarkers(html: string) {
  if (!/data-canvas-/i.test(html)) return html
  const {document} = parseHTML('<div>' + html + '</div>')
  for (const element of document.querySelectorAll('*')) {
    for (const name of element.getAttributeNames()) if (name.startsWith('data-canvas-')) element.removeAttribute(name)
  }
  return document.documentElement.innerHTML
}

// The public renderer inserts Contact into About's first main element. Leave
// that insertion point open while marking the existing About content around it.
function markRegion(html: string, owner: 'other' | 'settings', keepMainOpen = false) {
  const {document} = parseHTML('<div>' + cleanMarkers(html) + '</div>')
  const root = document.documentElement
  const main = keepMainOpen ? root.querySelector('main') : null
  function mark(element: Element) {
    if (main && (element === main || element.contains(main))) {
      for (const child of element.children) mark(child)
    } else {
      element.setAttribute('data-canvas-owner', owner)
    }
  }
  for (const element of root.children) mark(element)
  return root.innerHTML
}

// Mark the original bindings before their values are escaped and substituted. Two
// paragraphs with identical copy, or two records with identical keys, stay distinct.
function markEditablePage(page: ContentPage): ContentPage {
  const sections = page.sections.map(section => {
    const {document} = parseHTML('<div>' + cleanMarkers(section.body || '') + '</div>')
    const root = document.documentElement
    for (const el of [root, ...root.querySelectorAll('*')]) {
      for (const name of ['src', 'href']) {
        const match = el.getAttribute(name)?.match(attributeToken)
        if (match) el.setAttribute('data-canvas-slot', match[1])
      }
      for (const node of [...el.childNodes]) {
        if (node.nodeType !== 3) continue
        const text = node.textContent || ''
        let offset = 0
        for (const match of text.matchAll(textToken)) {
          const index = match.index!
          el.insertBefore(document.createTextNode(text.slice(offset, index)), node)
          const slot = document.createElement('span')
          slot.setAttribute('data-canvas-slot', match[1])
          slot.textContent = match[0]
          el.insertBefore(slot, node)
          offset = index + match[0].length
        }
        if (offset) node.textContent = text.slice(offset)
      }
    }
    return {...section, body: root.innerHTML}
  })
  const fields = page.referenceContent
  // The public sanitizer omits empty photos. Keep their frame selectable here.
  return {...page, sections, referenceContent: fields && {...fields, entries: fields.entries.map(entry =>
    entry.kind === 'image' && !entry.value ? {...entry, value: '/'} : entry)}}
}

export function buildEditorCanvas(
  active: ContentPage, settings: Settings, locale: Locale, other?: ContentPage, slots: EditorSlots = {},
): string {
  const marked = markEditablePage(active)
  const companion = other && {...other, sections: other.sections.map(section => ({
    ...section, body: active.slug === 'contact' ? markRegion(section.body || '', 'other', true) : cleanMarkers(section.body || ''),
  }))}
  const primary = active.slug === 'contact' && companion ? companion : marked
  const contact = active.slug === 'contact' && companion ? marked : companion
  const ui = {...settings.ui}
  for (const name of ['referenceHeader','referenceFooter','referenceWidgets']) {
    if (ui[name]) ui[name] = markRegion(ui[name], 'settings')
  }
  const markup = safeReferenceMarkup(renderReferenceMarkup(primary, {...settings, ui}, locale, contact))
  const {document} = parseHTML('<div>' + markup + '</div>')
  const root = document.documentElement
  for (const node of root.querySelectorAll('iframe,video,source')) node.remove()
  for (const anchor of root.querySelectorAll('a')) {
    anchor.removeAttribute('href')
    anchor.removeAttribute('target')
  }
  for (const el of root.querySelectorAll('input,select,textarea,button')) el.setAttribute('disabled', '')
  if (other && active.slug === 'about') root.querySelector('#contact')?.setAttribute('data-canvas-owner', 'other')
  for (const slot of root.querySelectorAll('[data-inquiry-slot]')) {
    // The canvas is inert. Full preview runs the actual form in demonstration mode.
    const form = document.createElement('div')
    form.className = 'contact-form'
    form.setAttribute('data-canvas-owner','settings')
    const label = (key: string) => escapeReferenceText(ui[key] || '')
    form.innerHTML = '<div class="form-grid">' + ['name','school','email','phone'].map(key =>
      '<label>' + label(key) + (key === 'phone' ? '' : ' *') + '<input disabled></label>').join('') +
      '</div><label>' + label('message') + ' *<textarea rows="4" disabled></textarea></label>' +
      '<label class="consent"><input type="checkbox" disabled><span>' + label('consent') + ' ' + label('privacy') + '</span></label>' +
      '<button class="button" disabled>' + label('send') + '<span aria-hidden="true">↗</span></button>'
    slot.append(form)
  }
  const entries = new Map(active.referenceContent?.entries.map(entry=>[entry.key, entry]))
  for (const node of root.querySelectorAll('[data-canvas-slot]')) {
    const entry = entries.get(node.getAttribute('data-canvas-slot')!)
    if (!entry || node.closest('[data-canvas-owner]')) {
      node.removeAttribute('data-canvas-slot')
      continue
    }
    const label = slots[entry.key]?.label || entry.label
    node.setAttribute('aria-label', label)
    node.setAttribute('data-placeholder', label)
    node.setAttribute('data-kind', entry.kind)
    if (entry.kind === 'image') {
      if (!entry.value) node.removeAttribute('src')
      if (node.parentElement?.matches('.starter-photo')) node.parentElement.setAttribute('data-placeholder', label)
    }
  }
  const css = new Set([primary, contact].flatMap(page => page?.sections.flatMap(section =>
    (section.items || []).flatMap(({href}) => href && /^\/reference\/assets\/[\w.-]+\.css$/.test(href) ? [href] : [])) || []))
  const links = [...css, '/reference/integration.css','/editor-canvas.css'].map(href =>
    '<link rel="stylesheet" href="' + escapeReferenceText(href) + '">').join('')
  return '<!doctype html><html lang="' + locale + '"><head><meta charset="utf-8">' +
    '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'self\' \'unsafe-inline\'; img-src \'self\' data: https: http:; font-src \'self\' data:; base-uri \'none\'; form-action \'none\'">' +
    '<meta name="referrer" content="no-referrer">' + links + '</head><body><div class="reference-site ' +
    (settings.ui.referenceHeader?.includes('starter-header') ? 'starter-site' : '') +
    '">' + root.innerHTML + '</div></body></html>'
}
