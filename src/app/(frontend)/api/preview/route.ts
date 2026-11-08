import {getPayload} from 'payload'
import config from '@payload-config'
import {draftMode,headers} from 'next/headers'
import {isLocale} from '@/content/model'
import {serverURL} from '@/lib/runtime'
export async function GET(request:Request){const payload=await getPayload({config}),{user}=await payload.auth({headers:await headers()});if(!user)return new Response('Unauthorized',{status:401});const params=new URL(request.url).searchParams,collection=params.get('collection')||'',locale=params.get('locale')||'zh-Hant';if(!isLocale(locale)||!['pages','solutions','news','events','careers'].includes(collection))return new Response('Invalid preview',{status:400});const doc=await payload.findByID({collection:collection as 'pages',id:Number(params.get('id')),locale,draft:true,overrideAccess:false,user});await(await draftMode()).enable();const path=collection==='pages'?(doc.slug==='home'?'':doc.slug):`${collection}/${doc.slug}`;return Response.redirect(new URL(`/${locale}/${path}`,serverURL(process.env)))}
