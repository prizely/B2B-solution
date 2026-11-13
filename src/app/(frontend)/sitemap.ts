import type {MetadataRoute} from 'next'
import {loadContent} from '@/content/server'
import {locales} from '@/content/model'
import {serverURL} from '@/lib/runtime'
import {isReferencePage,referencePath} from '@/content/reference/routes'
export const dynamic='force-dynamic'
export default async function sitemap():Promise<MetadataRoute.Sitemap>{const base=serverURL(process.env);const result:MetadataRoute.Sitemap=[];for(const locale of locales){const content=await loadContent(locale);for(const p of content.pages){const path=isReferencePage(p)?referencePath(p):p.slug==='home'?'':p.slug;result.push({url:`${base}/${locale}${path?'/'+path:''}`})}for(const kind of ['solutions','events','news','careers'] as const)for(const e of content[kind])result.push({url:`${base}/${locale}/${kind}/${e.slug}`})}return result}
