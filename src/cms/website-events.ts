import {randomUUID} from 'node:crypto'
import {ValidationError, type CollectionBeforeChangeHook, type CollectionConfig} from 'payload'
import {adminOnly, publishedOnly} from './schema'
import {reserveWebsiteEventAddress} from './event-address'

const languages = {'zh-Hant': 'Traditional Chinese', en: 'English'} as const
const translatedFields = {
  title: 'Event title',
  summary: 'Event introduction',
  body: 'Event details',
  photoAlt: 'Photo description',
} as const

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

function fieldError(path: string, message: string): never {
  throw new ValidationError({collection: 'website-events', errors: [{path, message}]})
}

function eventSlug(value: unknown, title: unknown) {
  // A Chinese-only draft can be saved before the English title is available.
  if (value == null || value === '') {
    const words = typeof title === 'string' ? title.toLowerCase().match(/[a-z0-9]+/g) : null
    return words?.join('-').slice(0, 90).replace(/-$/, '') || `event-${randomUUID().slice(0, 8)}`
  }
  if (typeof value !== 'string' || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/i.test(value.trim()) || value.trim().length > 100) {
    fieldError('slug', 'Use up to 100 letters (a–z), numbers and single hyphens for the event address.')
  }
  return value.trim().toLowerCase()
}

export const prepareWebsiteEvent: CollectionBeforeChangeHook = async ({data, originalDoc, req, operation}) => {
  if (operation === 'create') {
    const slug = eventSlug(data.slug, data.title)
    await reserveWebsiteEventAddress(req, slug)
    data.slug = slug
  } else {
    // The main record holds the reserved URL even while editing drafts or restoring versions.
    const main = await req.payload.findByID({
      collection: 'website-events', id: originalDoc.id, draft: false, depth: 0,
      overrideAccess: true, req, select: {slug: true},
    })
    if (data.slug !== undefined && data.slug !== main.slug) {
      fieldError('slug', 'The event address is fixed after the first save.')
    }
    data.slug = main.slug
  }

  if ((data._status ?? originalDoc?._status) !== 'published') return data

  const read = {collection: 'website-events', locale: 'all', fallbackLocale: false, depth: 0,
    req: {transactionID: req.transactionID}, overrideAccess: true} as const
  let previous: Record<string, unknown> = {}
  if (req.context?.isRestoringVersion && typeof req.context.eventVersionToRestore === 'string') {
    // The hook receives one translation of the target version. The latest draft may have different translations.
    const version = await req.payload.findVersionByID({...read, id: req.context.eventVersionToRestore})
    previous = {...version.version}
  } else if (originalDoc?.id) {
    previous = {...await req.payload.findByID({...read, id: originalDoc.id, draft: true})}
  }
  const locale = req.locale || 'zh-Hant'
  const errors: {path: string; message: string}[] = []
  for (const [field, label] of Object.entries(translatedFields)) {
    const saved = previous[field]
    const incoming = data[field]
    const values = isRecord(saved) ? {...saved} : {}
    if (isRecord(incoming)) Object.assign(values, incoming)
    else if (incoming !== undefined) values[locale] = incoming
    for (const [code, name] of Object.entries(languages)) {
      if (typeof values[code] !== 'string' || !values[code].trim()) {
        errors.push({path: field, message: `Add “${label}” in ${name} before publishing.`})
      }
    }
  }
  for (const [field, message] of [['photo', 'Choose a cover photo.'], ['date', 'Choose the event date.']]) {
    if (!(data[field] === undefined ? previous[field] : data[field])) errors.push({path: field, message})
  }
  if (errors.length) throw new ValidationError({collection: 'website-events', errors})
  return data
}

export const websiteEvents: CollectionConfig = {
  slug: 'website-events',
  labels: {singular: 'Website Event', plural: 'Website Events'},
  admin: {
    group: 'Website content',
    useAsTitle: 'title',
    defaultColumns: ['title', 'date', '_status', 'updatedAt'],
    description: 'Save your draft before switching languages. Complete Traditional Chinese and English, then use Live Preview → Mobile before publishing to Events.',
  },
  access: {create: adminOnly, read: publishedOnly, update: adminOnly, delete: adminOnly, readVersions: adminOnly},
  versions: {drafts: true, maxPerDoc: 20},
  hooks: {
    beforeOperation: [({args, operation, req}) => {
      if (operation === 'restoreVersion') req.context.eventVersionToRestore = String(args.id)
      if ('publishSpecificLocale' in args && args.publishSpecificLocale) {
        fieldError('title', 'Use Publish changes for all languages. This event appears in both Events listings together.')
      }
    }],
    beforeChange: [prepareWebsiteEvent],
  },
  fields: [
    {name: 'title', label: translatedFields.title, type: 'text', localized: true, required: true},
    {name: 'summary', label: translatedFields.summary, type: 'textarea', localized: true, required: true,
      admin: {description: 'Shown on the event page and used as its search description.'}},
    {name: 'body', label: translatedFields.body, type: 'textarea', localized: true, required: true,
      admin: {description: 'Separate paragraphs with a blank line.'}},
    {name: 'photo', label: 'Cover photo', type: 'upload', relationTo: 'media', required: true,
      admin: {description: 'Choose or upload one image for both languages.'}},
    {name: 'photoAlt', label: translatedFields.photoAlt, type: 'text', localized: true, required: true,
      admin: {description: 'Describe the photo for people using a screen reader.'}},
    {name: 'date', label: 'Event date', type: 'date', required: true,
      admin: {position: 'sidebar', date: {pickerAppearance: 'dayOnly', displayFormat: 'dd MMM yyyy'}}},
    {name: 'slug', label: 'Event URL ending', type: 'text', unique: true,
      admin: {position: 'sidebar', description: 'Leave blank for an automatic address. The first save reserves it in both languages.',
        components: {Field: '/cms/ReferenceEditorField#PageSlugField'}}},
  ],
}
