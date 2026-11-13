import fs from 'node:fs/promises'
import {getPayload} from 'payload'
import config from '../src/payload.config'
import {defaults} from '../src/content/fixtures'
import snapshot from '../src/content/reference/pages.json'
import {referenceSlug} from '../src/content/reference/routes'
import {closePayload} from './close-payload'

if(!process.argv.includes('--apply'))throw new Error('Run with --apply to save the reference design to the local CMS.')
if(process.env.NODE_ENV==='production')throw new Error('This reference import is for the local review database.')
const database=new URL(process.env.DATABASE_URL||'')
if(!['localhost','127.0.0.1','::1'].includes(database.hostname))throw new Error('Reference import requires a local database.')
const payload=await getPayload({config})
const settings=await payload.find({collection:'site-settings',locale:'all',limit:1,overrideAccess:true,draft:true})
const pages=await payload.find({collection:'pages',locale:'all',pagination:false,overrideAccess:true,draft:true})
await fs.mkdir('.local/backups',{recursive:true})
const backup=`.local/backups/before-reference-${Date.now()}.json`
await fs.writeFile(backup,JSON.stringify({settings:settings.docs,pages:pages.docs},null,2))
function clean(value:unknown):unknown {
  if(Array.isArray(value))return value.map(clean)
  if(value&&typeof value==='object')return Object.fromEntries(Object.entries(value).filter(([key])=>key!=='id').map(([key,val])=>[key,clean(val)]))
  return value
}
try{
  let settingsId=settings.docs[0]?.id
  for(const locale of ['zh-Hant','en'] as const){
    const data={...clean(defaults[locale].settings) as object,referenceContent:null,_status:'draft'}
    if(settingsId)await payload.update({collection:'site-settings',id:settingsId,locale,data:data as never,draft:true,overrideAccess:true})
    else settingsId=(await payload.create({collection:'site-settings',locale,data:data as never,draft:true,overrideAccess:true})).id
  }
  await payload.update({collection:'site-settings',id:settingsId!,locale:'en',data:{_status:'published'},overrideAccess:true})
  let count=0
  for(const page of defaults['zh-Hant'].pages){
    const original=snapshot.pages.find(source=>referenceSlug([source.slug])===page.slug)
    const previousSlug=original?.slug.toLowerCase().replace(/[^a-z0-9-]/g,'-')
    let id=pages.docs.find(existing=>existing.slug===page.slug||existing.slug===previousSlug)?.id
    for(const locale of ['zh-Hant','en'] as const){
      const localized=defaults[locale].pages.find(p=>p.slug===page.slug)!
      const data={...clean(localized) as object,referenceContent:null,_status:'draft'}
      if(id)await payload.update({collection:'pages',id,locale,data:data as never,draft:true,overrideAccess:true})
      else id=(await payload.create({collection:'pages',locale,data:data as never,draft:true,overrideAccess:true})).id
    }
    await payload.update({collection:'pages',id:id!,locale:'en',data:{_status:'published'},overrideAccess:true})
    count++
    if(count%20===0)console.log(`Imported ${count} bilingual pages`)
  }
  console.log(`Applied reference design: ${count} bilingual pages. Previous content backed up to ${backup}`)
  await closePayload(payload)
  process.exit(0)
}catch(error){await closePayload(payload);throw error}
