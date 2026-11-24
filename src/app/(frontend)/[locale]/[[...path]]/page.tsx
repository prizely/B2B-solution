import {Suspense} from 'react'
import {notFound} from 'next/navigation'
import type {Metadata} from 'next'
import {Site} from '@/components/Site'
import {referencePage} from '@/content/reference/routes'
import {requestContent} from '@/content/request'
import {serverURL} from '@/lib/runtime'
import {isLocale,type SiteContent} from '@/content/model'
import {templateMode} from '@/content/server'
import {draftMode} from 'next/headers'
export const dynamic='force-dynamic'
type Props={params:Promise<{locale:string;path?:string[]}>;searchParams:Promise<Record<string,string|string[]|undefined>>}
const canCustomize=()=>process.env.NODE_ENV!=='production'&&process.env.ENABLE_CUSTOMIZER==='true'
function resolve(content:SiteContent,path:string[]){const reference=referencePage(content,path);if(reference)return reference;const key=path[0]||'home';if(path.length>2)return null;if(path[1]){if(!['solutions','events','news','careers'].includes(key))return null;return content[key as 'solutions'].find(x=>x.slug===path[1])}return content.pages.find(x=>x.slug===key)}
export async function generateMetadata({params,searchParams}:Props):Promise<Metadata>{const {locale,path=[]}=await params;if(!isLocale(locale))return {};const sample=canCustomize()&&(await searchParams).template==='1';const {content:data}=await requestContent(locale,sample,path.join('/') );const page=resolve(data,path),base=serverURL(process.env),suffix=path.length?'/'+path.join('/'):'';return {metadataBase:new URL(base),title:[page?.title||data.settings.ui.notFound,data.settings.brand].filter(Boolean).join(' | '),description:page&&('excerpt'in page?page.excerpt:page.description),alternates:{canonical:`/${locale}${suffix}`,languages:{'zh-Hant':`/zh-Hant${suffix}`,en:`/en${suffix}`}},openGraph:{title:page?.title||data.settings.brand,type:'website',locale:locale==='en'?'en_GB':'zh_HK'},robots:sample||(await draftMode()).isEnabled?{index:false,follow:false}:undefined}}
export default async function Page({params,searchParams}:Props) {
  const {locale,path=[]}=await params
  if (!isLocale(locale)) notFound()
  const sample=canCustomize()&&(await searchParams).template==='1'
  const {content,user}=await requestContent(locale,sample,path.join('/'))
  if (!sample&&!resolve(content,path)) notFound()
  const reference=referencePage(content,path)
  const initial=reference ? {...content,pages:content.pages.filter(page=>
    page===reference || (reference.slug==='about' && page.slug==='contact')
  )} : content
  return <Suspense><Site key={`${locale}-${path.join('/')}`} initial={initial} locale={locale}
    path={path} template={templateMode()} allowCustomizer={canCustomize()} preview={Boolean(user)}/></Suspense>
}
