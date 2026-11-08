import 'server-only'
import {getPayload} from 'payload'
import config from '@payload-config'
import {defaults} from './fixtures'
import {collections,type Locale,type SiteContent} from './model'
import {cache} from 'react'
import type {CollectionSlug,Where} from 'payload'
import type {User} from '@/payload-types'
import {normalize} from './normalize'
export const templateMode=()=>process.env.TEMPLATE_MODE==='true'
export const loadSettings=cache(async(locale:Locale)=>{
  if(templateMode())return structuredClone(defaults[locale].settings)
  const payload=await getPayload({config})
  const result=await payload.find({collection:'site-settings',locale,limit:1,depth:2,overrideAccess:false})
  if(!result.docs[0])throw new Error('Publish bilingual site settings before switching off template mode.')
  return normalize(result.docs[0]) as SiteContent['settings']
})
export const loadContent=cache(async(locale:Locale, user?:User|null):Promise<SiteContent>=>{
  if(templateMode() && !user) return structuredClone(defaults[locale])
  const payload=await getPayload({config})
  const options={locale,depth:2,overrideAccess:false,user,draft:Boolean(user),limit:100}
  const all=async(collection:CollectionSlug,sort='id',where?:Where)=>{
    const first=await payload.find({...options,collection,sort,where})
    const docs=[...first.docs]
    for(let page=2;page<=first.totalPages;page++)docs.push(...(await payload.find({...options,collection,sort,where,page})).docs)
    return docs
  }
  const [settings,pages,categories,...entries]=await Promise.all([user?payload.find({...options,collection:'site-settings'}).then(r=>r.docs[0]):loadSettings(locale),all('pages'),all('categories'),...collections.map(collection=>all(collection,collection==='milestones'?'year':'-date',{visible:{not_equals:false}}))])
  if(!settings)throw new Error('Publish bilingual site settings before switching off template mode.')
  return normalize({settings,pages,categories,...Object.fromEntries(collections.map((key,i)=>[key,entries[i]]))}) as SiteContent
})
