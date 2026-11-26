import 'server-only'
import type {PayloadRequest} from 'payload'
import {formatAdminURL} from 'payload/shared'
import type {Locale} from '../content/model'
import {previewDestination} from '../content/preview-path'

export type DashboardItem = {
  id: number
  title: string
  href: string
  date: string
  detail?: string
  status?: string
}

export type DashboardSection = {total: number | null; items: DashboardItem[]}
export type MarketingDashboardData = {
  pages: DashboardSection
  events: DashboardSection
  media: DashboardSection
  inquiries: DashboardSection
  opportunities: DashboardSection
  upcoming: DashboardSection
  settingsHref: string | null
}

const unavailable: DashboardSection = {total: null, items: []}

/** The admin dashboard is request-scoped. Its list queries provide matching counts with the same access rules. */
export async function loadMarketingDashboard(req: PayloadRequest, locale: Locale): Promise<MarketingDashboardData> {
  if (!req.user) return {
    pages: unavailable, events: unavailable, media: unavailable, inquiries: unavailable,
    opportunities: unavailable, upcoming: unavailable, settingsHref: null,
  }

  const common = {req, user: req.user, overrideAccess: false, locale, fallbackLocale: false, depth: 0, limit: 5, sort: '-updatedAt'} as const
  const untitled = req.i18n.language === 'en' ? 'Untitled' : '尚未命名'
  const recordHref = (collection: string, id: number) => formatAdminURL({
    adminRoute: req.payload.config.routes.admin, relative: true,
    path: `/collections/${collection}/${id}?locale=${locale}`,
  })

  async function section<T>(
    query: Promise<{docs: T[]; totalDocs: number}>,
    summarize: (doc: T) => DashboardItem,
  ): Promise<DashboardSection> {
    try {
      const {docs, totalDocs} = await query
      return {total: totalDocs, items: docs.map(summarize)}
    } catch (error) {
      if (!(error && typeof error === 'object' && 'status' in error && error.status === 403)) {
        req.payload.logger.error({err: error, msg: 'Could not read a marketing dashboard section.'})
      }
      return unavailable
    }
  }

  const [pages, events, media, inquiries, opportunities, upcoming, settings] = await Promise.all([
    section(req.payload.find({...common, collection: 'pages', draft: true,
      select: {title: true, slug: true, updatedAt: true, _status: true}}), doc => ({
      id: doc.id, title: doc.title || (req.i18n.language === 'en' ? 'Untitled page' : '未命名頁面'), status: doc._status ?? undefined,
      detail: previewDestination('pages', locale, doc.slug) ?? undefined, date: doc.updatedAt, href: recordHref('pages', doc.id),
    })),
    section(req.payload.find({...common, collection: 'website-events', draft: true,
      select: {title: true, slug: true, updatedAt: true, _status: true}}), doc => ({
      id: doc.id, title: doc.title || doc.slug || untitled, status: doc._status ?? undefined,
      date: doc.updatedAt, href: recordHref('website-events', doc.id),
    })),
    section(req.payload.find({...common, collection: 'media',
      select: {filename: true, alt: true, updatedAt: true}}), doc => ({
      id: doc.id, title: doc.filename || untitled, detail: doc.alt ?? undefined,
      date: doc.updatedAt, href: recordHref('media', doc.id),
    })),
    section(req.payload.find({...common, collection: 'inquiries', where: {status: {equals: 'new'}},
      sort: '-createdAt', select: {organisation: true, name: true, createdAt: true}}), doc => ({
      id: doc.id, title: doc.name || doc.organisation || untitled, detail: doc.name ? doc.organisation : undefined,
      date: doc.createdAt, href: recordHref('inquiries', doc.id),
    })),
    section(req.payload.find({...common, collection: 'opportunities',
      select: {company: true, stage: true, updatedAt: true}}), doc => ({
      id: doc.id, title: doc.company || untitled, status: doc.stage,
      date: doc.updatedAt, href: recordHref('opportunities', doc.id),
    })),
    section(req.payload.find({...common, collection: 'opportunities', sort: 'due',
      where: {and: [{due: {exists: true}}, {followup: {exists: true}}, {followup: {not_equals: ''}}]},
      select: {company: true, followup: true, due: true}}), doc => ({
      id: doc.id, title: doc.followup || untitled, detail: doc.company,
      date: doc.due || '', href: recordHref('opportunities', doc.id),
    })),
    section(req.payload.find({...common, collection: 'site-settings', draft: true, limit: 1,
      select: {updatedAt: true}}), doc => ({
      id: doc.id, title: '', date: doc.updatedAt, href: recordHref('site-settings', doc.id),
    })),
  ])
  return {pages, events, media, inquiries, opportunities, upcoming, settingsHref: settings.items[0]?.href ?? null}
}
