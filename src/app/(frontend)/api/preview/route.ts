import {draftMode} from 'next/headers'
import {getPayload} from 'payload'
import config from '@payload-config'
import {isLocale} from '@/content/model'
import {isPreviewCollection, previewDestination} from '@/content/preview-path'
import {serverURL} from '@/lib/runtime'

export async function GET(request: Request) {
  const payload = await getPayload({config})
  const {user} = await payload.auth({headers: request.headers})
  if (!user) return new Response('Unauthorized', {status: 401})

  const params = new URL(request.url).searchParams
  const collection = params.get('collection')
  const locale = params.get('locale') ?? 'zh-Hant'
  const id = Number(params.get('id'))
  if (!isLocale(locale) || !isPreviewCollection(collection) || !Number.isSafeInteger(id) || id < 1) {
    return new Response('Save a draft before previewing.', {status: 400})
  }

  const document = await payload.findByID({
    collection, id, locale, draft: true, depth: 0, user, overrideAccess: false, disableErrors: true,
  })
  if (!document) return new Response('Draft not found.', {status: 404})
  const destination = previewDestination(collection, locale, 'slug' in document ? document.slug : undefined)
  if (!destination) return new Response('Set a page address and save the draft to preview it.', {status: 400})

  const draft = await draftMode()
  draft.enable()
  return Response.redirect(new URL(destination, serverURL(process.env)))
}
