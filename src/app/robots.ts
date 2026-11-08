import type {MetadataRoute} from 'next'
import {serverURL} from '@/lib/runtime'
export const dynamic='force-dynamic'
export default function robots():MetadataRoute.Robots{return {rules:{userAgent:'*',allow:'/',disallow:['/admin','/api','/customize','/*?template=1']},sitemap:`${serverURL(process.env)}/sitemap.xml`}}
