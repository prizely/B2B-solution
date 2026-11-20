import {randomUUID} from 'node:crypto'
import {parseHTML} from 'linkedom'
import {ValidationError, type CollectionAfterChangeHook, type CollectionBeforeValidateHook} from 'payload'
import {starterPages} from '../content/reference/template'
import type {Locale} from '../content/model'

type PageTemplate = 'illustrated' | 'article'

/** Use the same public starter markup in a fresh document, without copying editor data or array row IDs. */
export function templateSections(layout: PageTemplate, locale: Locale, title: string) {
  const source = starterPages(locale).find(page => page.slug === (layout === 'illustrated' ? 'about' : 'privacy'))!
  const {document} = parseHTML(source.sections[0].body || '')
  const heading = document.querySelector('h1')!
  heading.setAttribute('data-editable-text', 'Headline')
  heading.textContent = title
  return [{kind: 'split' as const, eyebrow: source.sections[0].eyebrow, title, body: document.toString(), visible: true, items: []}]
}

export const createTemplatePage: CollectionBeforeValidateHook = ({operation, data, req}) => {
  const layout = data?.pageTemplate
  if (operation !== 'create' || !data || (layout !== 'illustrated' && layout !== 'article')) return data
  if ((data.sections && (!Array.isArray(data.sections) || data.sections.length > 0)) || data.referenceContent) {
    return {...data, pageTemplate: null}
  }
  const zh = req.i18n.language === 'zh-TW'
  if (typeof data.title !== 'string' || !data.title.trim()) {
    throw new ValidationError({collection: 'pages', errors: [{path: 'title', message: zh ? '請先輸入頁面名稱。' : 'Enter a page name before saving.'}]})
  }
  const locale = req.locale === 'en' ? 'en' : 'zh-Hant'
  const prefix = data.title.toLowerCase().match(/[a-z0-9]+/g)?.join('-').slice(0, 64).replace(/-$/, '') || 'page'
  return {...data, slug: data.slug?.trim() || `${prefix}-${randomUUID().slice(0, 8)}`,
    sections: templateSections(layout, locale, data.title.trim())}
}

/** Seed translation controls in the same transaction. The second translation's title stays empty until supplied. */
export const initialiseTemplateTranslation: CollectionAfterChangeHook = async ({operation, data, doc, req, overrideAccess}) => {
  const layout = data.pageTemplate
  if (operation !== 'create' || (layout !== 'illustrated' && layout !== 'article')) return doc
  const locale = req.locale === 'en' ? 'zh-Hant' : 'en'
  await req.payload.update({
    collection: 'pages', id: doc.id, locale, fallbackLocale: false, overrideAccess, draft: true, depth: 0,
    req: {transactionID: req.transactionID, user: req.user, i18n: req.i18n, context: req.context},
    data: {title: '', sections: templateSections(layout, locale, ''), referenceContent: null, _status: 'draft'},
  })
  return doc
}
