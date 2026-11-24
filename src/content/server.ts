import 'server-only'
import {getPayload} from 'payload'
import config from '@payload-config'
import {defaults} from './fixtures'
import {collections,type Locale,type SiteContent} from './model'
import {cache} from 'react'
import type {CollectionSlug,Where} from 'payload'
import type {User} from '@/payload-types'
import {normalize} from './normalize'
import {isReferencePage,referenceSlug} from './reference/routes'
import {addWebsiteEventCards, websiteEventPage} from './reference/website-events'
import {SITE_SETTINGS_KEY} from '../cms/content-integrity'
export const templateMode=()=>process.env.TEMPLATE_MODE==='true'
export const loadSettings=cache(async(locale:Locale)=>{
  if(templateMode())return structuredClone(defaults[locale].settings)
  const payload=await getPayload({config})
  const result=await payload.find({collection:'site-settings',locale,where:{singletonKey:{equals:SITE_SETTINGS_KEY}},limit:1,depth:2,overrideAccess:false})
  if(!result.docs[0])throw new Error('Publish bilingual site settings before switching off template mode.')
  return normalize(result.docs[0]) as SiteContent['settings']
})
export const loadContent=cache(async(locale:Locale, user?:User|null, path?:string):Promise<SiteContent>=>{
  if(templateMode() && !user) return structuredClone(defaults[locale])
  const payload=await getPayload({config})
  const options={locale,depth:2,overrideAccess:false,user,draft:Boolean(user),limit:100}
  // Reference routes render one self-contained page; avoid transferring the entire archive.
  if(path!==undefined){
    const settings=normalize(user?(await payload.find({...options,collection:'site-settings',where:{singletonKey:{equals:SITE_SETTINGS_KEY}},limit:1})).docs[0]:await loadSettings(locale)) as SiteContent['settings']
    if(settings?.ui.referenceMode==='true'){
      const slug=referenceSlug(path.split('/').filter(Boolean))
      const result=await payload.find({...options,collection:'pages',limit:slug==='about'?2:1,
        where:{slug:slug==='about'?{in:['about','contact']}:{equals:slug}}})
      const pages=normalize(result.docs) as SiteContent['pages']
      let page=pages.find(doc=>doc.slug===slug)
      if (page && path === 'events' && isReferencePage(page)) {
        const events = await payload.find({
          ...options, collection: 'website-events', limit: 0, pagination: false,
          sort: ['-date', '-id'], depth: 1,
          select: {slug: true, date: true, title: true, photo: true, photoAlt: true},
        })
        const cards = events.docs.flatMap(event => event.slug ? [{...event, slug: event.slug}] : [])
        page = addWebsiteEventCards(page, cards, locale)
      } else if (!page && /^events\/[a-z0-9]+(?:-[a-z0-9]+)*$/.test(path)) {
        const slug = path.slice('events/'.length)
        const events = await payload.find({
          ...options, collection: 'website-events', where: {slug: {equals: slug}}, limit: 1, depth: 1,
        })
        if (events.docs[0]) {
          const album = normalize((await payload.find({
            ...options, collection: 'pages', limit: 1, where: {slug: {equals: 'events'}},
          })).docs[0]) as SiteContent['pages'][number] | undefined
          const styles = album?.sections.flatMap(section => section.items) || []
          page = websiteEventPage({...events.docs[0], slug}, locale, styles)
        }
      }
      if (page && isReferencePage(page)) return {settings, pages:slug==='about'?pages:[page], categories:[], solutions:[], events:[], news:[], careers:[], milestones:[]}
    }
  }
  const all=async(collection:CollectionSlug,sort='id',where?:Where)=>{
    const first=await payload.find({...options,collection,sort,where})
    const docs=[...first.docs]
    for(let page=2;page<=first.totalPages;page++)docs.push(...(await payload.find({...options,collection,sort,where,page})).docs)
    return docs
  }
  const [settings,pages,categories,...entries]=await Promise.all([user?payload.find({...options,collection:'site-settings',where:{singletonKey:{equals:SITE_SETTINGS_KEY}},limit:1}).then(r=>r.docs[0]):loadSettings(locale),all('pages'),all('categories'),...collections.map(collection=>all(collection,collection==='milestones'?'year':'-date',{visible:{not_equals:false}}))])
  if(!settings)throw new Error('Publish bilingual site settings before switching off template mode.')
  return normalize({settings,pages,categories,...Object.fromEntries(collections.map((key,i)=>[key,entries[i]]))}) as SiteContent
})
