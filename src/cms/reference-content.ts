import {parseHTML} from 'linkedom'
import {ValidationError, type CollectionBeforeValidateHook} from 'payload'
import {bindReferenceEditor} from '../content/reference/bind-editor'
import {hasReferenceEditorTokens, validateReferenceEditor, type ReferenceEditorValue} from '../content/reference/editing'
import {referenceMarker} from '../content/reference/routes'

type Document = Record<string, unknown>
const locales = ['zh-Hant', 'en'] as const
const object = (value: unknown): value is Document => Boolean(value && typeof value === 'object' && !Array.isArray(value))
const localized = (value: unknown): value is Document => object(value) && Object.keys(value).length > 0 && Object.keys(value).every(key => locales.includes(key as typeof locales[number]))
const valueForLocale = (value: unknown, locale: string) => localized(value) ? value[locale] : value

function fieldError(collection: string, message: string): never {
  throw new ValidationError({collection, errors: [{path: 'referenceContent', message}]})
}

function assertLocale(locale: string, collection: string) {
  if (!locales.includes(locale as typeof locales[number])) {
    fieldError(collection, 'Save reference content one locale at a time (zh-Hant or en).')
  }
}

function writeLocalized(document: Document, field: string, value: unknown, locale: string, useMap: boolean) {
  const current = document[field]
  return localized(current) || useMap ? {...(localized(current) ? current : {}), [locale]: value} : value
}

function hasReferenceSections(value: unknown): boolean {
  if (Array.isArray(value)) return value.some(section => object(section) && section.eyebrow === referenceMarker)
  return localized(value) && Object.values(value).some(hasReferenceSections)
}

const referenceUI = (value: unknown): value is Document => object(value) && (value.referenceMode === true || value.referenceMode === 'true')
function hasReferenceUI(value: unknown): boolean {
  return referenceUI(value) || (localized(value) && Object.values(value).some(referenceUI))
}

/** Bind parts separately, but validate all tokens against one stored value. */
function bindParts(parts: {markup: string; namespace: string}[], existing: unknown, collection: string) {
  let content: ReferenceEditorValue | undefined
  if (existing !== undefined && existing !== null) {
    const validation = validateReferenceEditor(existing)
    if (validation !== true) fieldError(collection, validation)
    content = existing as ReferenceEditorValue
  }

  const entries = [...(content?.entries || [])]
  const markup: string[] = []
  try {
    for (const part of parts) {
      const bound = hasReferenceEditorTokens(part.markup)
      // A part must receive only its own entries. The binder intentionally
      // rejects unrelated entries, while the final check covers every part.
      const subset = content && {version: 1 as const, entries: content.entries.filter(entry => part.markup.includes(`{{refedit:${entry.key}:`))}
      const result = bindReferenceEditor(part.markup, part.namespace, bound ? subset : undefined)
      markup.push(result.markup)
      if (!bound) entries.push(...result.content.entries)
    }
  } catch (error) {
    fieldError(collection, error instanceof Error ? error.message : 'The reference layout could not be prepared.')
  }

  const combined: ReferenceEditorValue = {version: 1, entries}
  const validation = validateReferenceEditor(combined, markup.join('\n'))
  if (validation !== true) fieldError(collection, validation)
  return {markup, content: combined}
}

/** Prepare one locale without mutating the document or its other locales. */
export function preparePageContent(document: Document, locale: string): Document {
  if (!hasReferenceSections(document.sections)) return document
  assertLocale(locale, 'pages')
  const sections = valueForLocale(document.sections, locale)
  if (!Array.isArray(sections) || !hasReferenceSections(sections)) return document

  const indexes: number[] = []
  const parts: {markup: string; namespace: string}[] = []
  for (const [index, section] of sections.entries()) {
    if (!object(section) || section.eyebrow !== referenceMarker || typeof section.body !== 'string') continue
    indexes.push(index)
    parts.push({markup: section.body, namespace: `page-${parts.length}`})
  }
  const result = bindParts(parts, valueForLocale(document.referenceContent, locale), 'pages')
  const boundSections = [...sections]
  for (const [part, index] of indexes.entries()) boundSections[index] = {...sections[index], body: result.markup[part]}
  return {
    ...document,
    sections: writeLocalized(document, 'sections', boundSections, locale, localized(document.sections)),
    referenceContent: writeLocalized(document, 'referenceContent', result.content, locale, localized(document.sections)),
  }
}

function sharedPlaceholders(markup: string) {
  if (hasReferenceEditorTokens(markup)) return markup
  const {document} = parseHTML(markup)
  for (const link of document.querySelectorAll('.logo a')) link.setAttribute('href', '{{homeUrl}}')
  for (const image of document.querySelectorAll('.logo img')) {
    image.setAttribute('src', '{{logoUrl}}')
    image.setAttribute('alt', '{{logoAlt}}')
    image.setAttribute('title', '{{brand}}')
  }
  for (const link of document.querySelectorAll('a.lang-social, .lang-social a')) link.setAttribute('href', '{{alternateUrl}}')
  for (const left of document.querySelectorAll('footer .left')) {
    for (const node of [...left.childNodes]) {
      if (node.nodeType !== 3 || !/(?:©|copyright|all rights reserved)/i.test(node.textContent || '')) continue
      const text = node.textContent || ''
      node.textContent = `${text.match(/^\s*/u)?.[0] || ''}{{copyright}}${text.match(/\s*$/u)?.[0] || ''}`
    }
  }
  return document.toString()
}

/** Shared markup stays inside ui; visitor labels and every other setting survive. */
export function prepareSharedContent(document: Document, locale: string): Document {
  if (!hasReferenceUI(document.ui)) return document
  assertLocale(locale, 'site-settings')
  const ui = valueForLocale(document.ui, locale)
  if (!referenceUI(ui)) return document

  const keys = ['referenceHeader', 'referenceFooter', 'referenceWidgets'] as const
  const namespaces = ['shared-header', 'shared-footer', 'shared-widgets']
  const present = keys.filter(key => typeof ui[key] === 'string')
  const result = bindParts(present.map(key => ({markup: sharedPlaceholders(ui[key] as string), namespace: namespaces[keys.indexOf(key)]})), valueForLocale(document.referenceContent, locale), 'site-settings')
  const boundUI = {...ui}
  for (const [index, key] of present.entries()) boundUI[key] = result.markup[index]
  return {
    ...document,
    ui: writeLocalized(document, 'ui', boundUI, locale, localized(document.ui)),
    referenceContent: writeLocalized(document, 'referenceContent', result.content, locale, localized(document.ui)),
  }
}

function mergeField(previous: unknown, next: unknown, mergeObjects = false): unknown {
  if (next === undefined) return previous
  if (localized(previous) && localized(next)) {
    const merged = {...previous, ...next}
    if (mergeObjects) for (const locale of locales) {
      if (object(previous[locale]) && object(next[locale])) merged[locale] = {...previous[locale], ...next[locale]}
    }
    return merged
  }
  return mergeObjects && object(previous) && object(next) ? {...previous, ...next} : next
}

export const prepareReferencePage: CollectionBeforeValidateHook = ({data, originalDoc, req}) => {
  if (!data) return data
  const merged = {
    ...originalDoc, ...data,
    sections: mergeField(originalDoc?.sections, data.sections),
    referenceContent: mergeField(originalDoc?.referenceContent, data.referenceContent),
  }
  const prepared = preparePageContent(merged, req.locale || 'zh-Hant')
  return prepared === merged ? data : {...data, sections: prepared.sections, referenceContent: prepared.referenceContent}
}

export const prepareReferenceSettings: CollectionBeforeValidateHook = ({data, originalDoc, req}) => {
  if (!data) return data
  const merged = {
    ...originalDoc, ...data,
    ui: mergeField(originalDoc?.ui, data.ui, true),
    referenceContent: mergeField(originalDoc?.referenceContent, data.referenceContent),
  }
  const prepared = prepareSharedContent(merged, req.locale || 'zh-Hant')
  return prepared === merged ? data : {...data, ui: prepared.ui, referenceContent: prepared.referenceContent}
}
