import {redirect} from 'next/navigation'
import type {AdminViewServerProps} from 'payload'

export async function EditorHome({initPageResult: {req, locale, permissions}}: AdminViewServerProps) {
  const admin = req.payload.config.routes.admin
  if (!req.user) redirect(admin + '/login')
  const language = locale?.code === 'en' ? 'en' : 'zh-Hant'
  const query = '?locale=' + language
  if (!permissions.collections?.pages?.read) redirect(admin + '/marketing' + query)
  const {docs} = await req.payload.find({
    collection: 'pages', where: {slug: {equals: 'home'}}, draft: true,
    req, user: req.user, overrideAccess: false, locale: language, fallbackLocale: false,
    depth: 0, limit: 1, select: {slug: true},
  })
  const home = docs[0]
  redirect(admin + '/collections/pages' + (home ? '/' + home.id : '') + query)
}
