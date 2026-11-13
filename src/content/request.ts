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
  return {content:sample?structuredClone(defaults[locale]):await loadContent(locale,user,path),user}
})
