import {draftMode} from 'next/headers'
import {isLocale} from '@/content/model'
import {exitPreviewDestination} from '@/content/preview-path'
import {serverURL} from '@/lib/runtime'

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams
  const locale = params.get('locale') || 'zh-Hant'
  const path = exitPreviewDestination(isLocale(locale) ? locale : 'zh-Hant', params.get('path') ?? '')
  const draft = await draftMode()
  draft.disable()
  return Response.redirect(new URL(path, serverURL(process.env)))
}
