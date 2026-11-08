import {draftMode} from 'next/headers'
import {isLocale} from '@/content/model'
import {serverURL} from '@/lib/runtime'
export async function GET(request:Request){const url=new URL(request.url),locale=url.searchParams.get('locale')||'zh-Hant';const path=url.searchParams.get('path')||'';await(await draftMode()).disable();const safePath=/^[a-z0-9/-]*$/.test(path)?path:'';return Response.redirect(new URL(`/${isLocale(locale)?locale:'zh-Hant'}/${safePath}`,serverURL(process.env)))}
