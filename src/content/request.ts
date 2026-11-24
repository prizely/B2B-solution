import 'server-only'
import {cache} from 'react'
import {draftMode,headers} from 'next/headers'
import {getPayload} from 'payload'
import config from '@payload-config'
import {defaults} from './fixtures'
import {loadContent} from './server'
import type {Locale} from './model'
export const requestContent=cache(async(locale:Locale,sample:boolean,path?:string)=>{
  const user=!sample&&(await draftMode()).isEnabled?(await(await getPayload({config})).auth({headers:await headers()})).user:null
  const content=sample?structuredClone(defaults[locale]):await loadContent(locale,user,path)
  // Contact remains reachable if a manager unpublishes just the introduction.
  if (path === 'about' && !content.pages.some(page=>page.slug === 'about')) {
    const contact = content.pages.find(page=>page.slug === 'contact')
    if (contact) return {content:{...content,pages:[...content.pages,{...contact,slug:'about'}]},user}
  }
  return {content,user}
})
