import type {PayloadRequest} from 'payload'
import {previewDestination} from '../content/preview-path'
import {PageDirectory} from './PageDirectory'

export async function EditorPageList({req, activePageId}: {req: PayloadRequest; activePageId?: unknown}) {
  if (!req.user) return null
  const english = req.i18n.language === 'en'
  const locale = req.locale === 'en' ? 'en' : 'zh-Hant'
  const admin = req.payload.config.routes.admin
  const list = admin + '/collections/pages'
  const query = '?locale=' + locale
  const {docs} = await req.payload.find({
    collection: 'pages', req, user: req.user, overrideAccess: false, draft: true,
    locale, fallbackLocale: false, depth: 0, pagination: false, sort: 'title',
    select: {title: true, slug: true},
  })
  const pages = docs.sort((a, b) => Number(b.slug === 'home') - Number(a.slug === 'home')).map(page => ({
    title: page.title?.trim() || (english ? 'Untitled page' : '未命名頁面'),
    address: previewDestination('pages', locale, page.slug) || '',
    href: list + '/' + page.id + query,
    active: String(activePageId) === String(page.id),
  }))
  return <PageDirectory pages={pages} english={english} newPageHref={list + '/create' + query}
    marketingHref={admin + '/marketing' + query} />
}
