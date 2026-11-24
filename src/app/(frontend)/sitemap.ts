import type {MetadataRoute} from 'next'
import {getPayload} from 'payload'
import config from '@payload-config'
import {loadContent, templateMode} from '@/content/server'
import {locales} from '@/content/model'
import {serverURL} from '@/lib/runtime'
import {isReferencePage, referencePath} from '@/content/reference/routes'

export const dynamic = 'force-dynamic'

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = serverURL(process.env)
  const urls = new Set<string>()
  const publishedEvents = templateMode() ? [] : (await (await getPayload({config})).find({
    collection: 'website-events', draft: false, overrideAccess: false, depth: 0,
    limit: 0, pagination: false, select: {slug: true},
  })).docs

  for (const locale of locales) {
    const content = await loadContent(locale)
    for (const page of content.pages) {
      const path = page.slug === 'contact' ? 'about' : isReferencePage(page) ? referencePath(page) : page.slug === 'home' ? '' : page.slug
      urls.add(`${base}/${locale}${path ? '/' + path : ''}`)
    }
    for (const kind of ['solutions', 'events', 'news', 'careers'] as const) {
      for (const entry of content[kind]) urls.add(`${base}/${locale}/${kind}/${entry.slug}`)
    }
    for (const event of publishedEvents) {
      if (event.slug) urls.add(`${base}/${locale}/events/${event.slug}`)
    }
  }
  return Array.from(urls, url => ({url}))
}
