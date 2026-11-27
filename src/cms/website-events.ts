import {randomUUID} from 'node:crypto'
import {ValidationError, type CollectionBeforeChangeHook, type CollectionConfig} from 'payload'
import {adminOnly, nativeDraftActions, publishedOnly, publishingGuide} from './schema'
import {reserveWebsiteEventAddress} from './event-address'
import {adminText} from './admin-language'

const languages = {'zh-Hant': adminText('Traditional Chinese','繁體中文'), en: adminText('English','英文')} as const
const translatedFields = {
  title: adminText('Event title','活動名稱'),
  summary: adminText('Event introduction','活動簡介'),
  body: adminText('Event details','活動內容'),
  photoAlt: adminText('Photo description','封面圖片說明'),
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
  const language = req.i18n?.language === 'zh-TW' ? 'zh-TW' : 'en'
  const errors: {path: string; message: string}[] = []
  for (const [field, label] of Object.entries(translatedFields)) {
    const saved = previous[field]
    const incoming = data[field]
    const values = isRecord(saved) ? {...saved} : {}
    if (isRecord(incoming)) Object.assign(values, incoming)
    else if (incoming !== undefined) values[locale] = incoming
    for (const [code, name] of Object.entries(languages)) {
      if (typeof values[code] !== 'string' || !values[code].trim()) {
        const message = language === 'en'
          ? `Add “${label.en}” in ${name.en} before publishing.`
          : `發佈前請填寫${name['zh-TW']}版的「${label['zh-TW']}」。`
        errors.push({path: field, message})
      }
    }
  }
  for (const [field, message] of [['photo', adminText('Choose a cover photo.','請選擇封面圖片。')[language]], ['date', adminText('Choose the event date.','請選擇活動日期。')[language]]]) {
    if (!(data[field] === undefined ? previous[field] : data[field])) errors.push({path: field, message})
  }
  if (errors.length) throw new ValidationError({collection: 'website-events', errors})
  return data
}

export const websiteEvents: CollectionConfig = {
  slug: 'website-events',
  labels: {singular: adminText('Website event','網站活動'), plural: adminText('Website events','網站活動')},
  admin: {
    group: adminText('Website content','網站內容'),
    hideAPIURL: true,
    useAsTitle: 'title',
    components: {edit: {SaveDraftButton: nativeDraftActions}},
    defaultColumns: ['title', 'date', '_status', 'updatedAt'],
    description: adminText('Save your draft before switching languages. Preview both translations, then publish the event to the website.','切換語言前請先儲存草稿。預覽兩種語言的內容後，即可將活動發佈到網站。'),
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
    publishingGuide(),
    {name: 'title', label: translatedFields.title, type: 'text', localized: true, required: true},
    {name: 'summary', label: translatedFields.summary, type: 'textarea', localized: true, required: true,
      admin: {description: adminText('Shown on the event page and in search results.','顯示在活動頁面和搜尋結果中。')}},
    {name: 'body', label: translatedFields.body, type: 'textarea', localized: true, required: true,
      admin: {description: adminText('Separate paragraphs with a blank line.','段落之間請留一行空白。')}},
    {name: 'photo', label: adminText('Cover photo','封面圖片'), type: 'upload', relationTo: 'media', required: true,
      admin: {description: adminText('Choose or upload one image for both languages.','選擇或上傳一張圖片，兩種語言共用。')}},
    {name: 'photoAlt', label: translatedFields.photoAlt, type: 'text', localized: true, required: true,
      admin: {description: adminText('Describe the photo for people using a screen reader.','描述圖片內容，供使用螢幕閱讀器的人聆聽。')}},
    {name: 'date', label: adminText('Event date','活動日期'), type: 'date', required: true,
      admin: {position: 'sidebar', date: {pickerAppearance: 'dayOnly', displayFormat: 'dd MMM yyyy'}}},
    {name: 'slug', label: adminText('Event address','活動網址'), type: 'text', unique: true,
      admin: {position: 'sidebar', description: adminText('Leave blank for an automatic address. The first save reserves it in both languages.','留白即可自動產生網址。首次儲存後兩種語言皆沿用此網址。'),
        components: {Field: '/cms/ReferenceEditorField#PageSlugField'}}},
  ],
}
