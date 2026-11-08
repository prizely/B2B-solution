import {z} from 'zod'
import {type TemplateContent,validHref,mediaUrl} from './model'
const text=z.string()
const imageUrl=text.refine(v=>!v||Boolean(mediaUrl(v)),'Use an http(s) URL or a site path.')
const href=text.refine(validHref,'Use a site path or valid link.')
const item=z.object({id:text,title:text,body:text.optional(),value:text.optional(),href:href.optional(),imageUrl:imageUrl.optional(),imageAlt:text.optional(),visible:z.boolean().optional()}).passthrough()
const section=z.object({id:text,kind:z.enum(['hero','split','stats','partners','faq','team']),title:text,body:text.optional(),eyebrow:text.optional(),imageUrl:imageUrl.optional(),imageAlt:text.optional(),ctaLabel:text.optional(),ctaHref:href.optional(),reverse:z.boolean().optional(),visible:z.boolean().optional(),items:z.array(item)}).passthrough()
const slug=text.regex(/^[a-z0-9-]+$/,'Use lowercase letters, numbers and hyphens.')
const entry=z.object({id:text,slug,title:text,excerpt:text,body:text,category:text,date:text,school:text,year:text,imageUrl,imageAlt:text,gallery:z.array(item),features:z.array(item),related:z.array(text),applyEmail:text,visible:z.boolean()}).passthrough()
const settings=z.object({brand:text,tagline:text,logoUrl:imageUrl,logoAlt:text,phone:text,email:text,address:text,mapUrl:href,whatsapp:text,copyright:text,background:text.regex(/^#[0-9a-f]{6}$/i),primary:text.regex(/^#[0-9a-f]{6}$/i),nav:z.array(item),social:z.array(item),ui:z.record(text,text)}).passthrough()
const site=z.object({settings,pages:z.array(z.object({id:text,slug,title:text,description:text,sections:z.array(section)}).passthrough()),solutions:z.array(entry),news:z.array(entry),events:z.array(entry),careers:z.array(entry),milestones:z.array(entry),categories:z.array(z.object({id:text,slug,title:text}))})
export const templateSchema=z.object({'zh-Hant':site,en:site})
export function parseTemplate(raw:string):TemplateContent|null {try{const result=templateSchema.safeParse(JSON.parse(raw));return result.success?result.data:null}catch{return null}}
