import type {Payload, PayloadRequest} from 'payload'
import {defaults} from '../src/content/fixtures'
import {locales} from '../src/content/model'

type StarterCollection = 'site-settings' | 'pages'
type Request = Partial<PayloadRequest>

function withoutFixtureIds(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(withoutFixtureIds)
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).filter(([key]) => key !== 'id')
      .map(([key, field]) => [key, withoutFixtureIds(field)]))
  }
  return value
}

export async function writeStarter(payload: Payload, collection: StarterCollection, slug: string,
  id: number | undefined, publish: boolean, req: Request) {
  for (const locale of locales) {
    const source = collection === 'pages'
      ? defaults[locale].pages.find(page => page.slug === slug)
      : defaults[locale].settings
    if (!source) throw new Error(`Missing starter page ${slug} in ${locale}`)
    const data = {...withoutFixtureIds(source) as object, referenceContent: null, _status: 'draft' as const}
    const options = {collection, locale, draft: true, depth: 0, overrideAccess: true, req}
    if (id === undefined) id = (await payload.create({...options, data: data as never})).id
    else await payload.update({...options, id, data})
  }
  if (publish) await payload.update({collection, id: id!, locale: 'en', data: {_status: 'published'}, req})
}

export async function seedMissing(payload: Payload, publish: boolean, req: Request) {
  let count = 0
  for (const specification of [
    {collection: 'site-settings' as const, slugs: ['']},
    {collection: 'pages' as const, slugs: defaults.en.pages.map(page => page.slug)},
  ]) {
    for (const slug of specification.slugs) {
      const {totalDocs} = await payload.count({
        collection: specification.collection, where: slug ? {slug: {equals: slug}} : {}, overrideAccess: true, req,
      })
      if (totalDocs) continue
      await writeStarter(payload, specification.collection, slug, undefined, publish, req)
      count++
    }
  }
  return count
}
