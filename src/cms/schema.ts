import type { Access, CollectionConfig, Field, TextField, CollectionBeforeChangeHook } from 'payload'
import {serverURL} from '../lib/runtime'
export const adminOnly: Access = ({req}) => Boolean(req.user)
export const publishedOnly: Access = ({req}) => req.user ? true : { _status: { equals:'published' } }
const text = (name:string, localized=false, required=false): TextField => ({name,type:'text',localized,required})
const imageFields: Field[] = [{name:'image',type:'upload',relationTo:'media'},text('imageUrl'),text('imageAlt')]
const itemFields: Field[] = [text('title'),{name:'body',type:'textarea'},text('value'),text('href'),...imageFields,{name:'visible',type:'checkbox',defaultValue:true}]
const bilingual: CollectionBeforeChangeHook = async ({data,originalDoc,req,collection}) => {
  if(data._status !== 'published') return data
  const previous = (originalDoc?.id ? await req.payload.findByID({collection:collection.slug,id:originalDoc.id,locale:'all',draft:true,overrideAccess:true}) : {}) as unknown as Record<string,unknown>
  const key = collection.slug === 'site-settings' ? 'brand' : 'title'
  const values: Record<string,unknown> = {...(previous[key] as object || {})}
  if(typeof data[key] === 'object') Object.assign(values,data[key])
  else values[String(req.locale || 'zh-Hant')] = data[key] ?? originalDoc?.[key]
  if(!values['zh-Hant'] || !values.en) throw new Error('Please complete both Traditional Chinese and English titles before publishing.')
  if(collection.slug==='pages') {
    const existing = (previous.sections || {}) as Record<string,unknown>
    for(const loc of ['zh-Hant','en']) if(!(loc===req.locale ? data.sections ?? originalDoc?.sections : existing[loc])) throw new Error('Both languages need page content before publishing.')
  }
  return data
}
const contentBase = (slug:string, fields: Field[]): CollectionConfig => ({slug,admin:{useAsTitle:slug==='site-settings'?'brand':'title',group:'Website content'},access:{read:publishedOnly,create:adminOnly,update:adminOnly,delete:adminOnly,readVersions:adminOnly},versions:{drafts:{autosave:false},maxPerDoc:20},hooks:{beforeChange:[bilingual]},fields})
export const settings = contentBase('site-settings',[
  ...['brand','tagline','logoAlt','address','copyright'].map(n=>text(n,true,n==='brand')),
  ...['logoUrl','phone','email','mapUrl','whatsapp'].map(n=>text(n)),
  {name:'background',type:'text',defaultValue:'#F8F5EE',validate:(v:unknown)=>!v || /^#[0-9a-f]{6}$/i.test(String(v)) || 'Use #RRGGBB'},
  {name:'primary',type:'text',defaultValue:'#0F766E',validate:(v:unknown)=>!v || /^#[0-9a-f]{6}$/i.test(String(v)) || 'Use #RRGGBB'},
  {name:'nav',type:'array',localized:true,fields:itemFields},{name:'social',type:'array',localized:true,fields:itemFields},
  {name:'ui',type:'json',localized:true,required:true,admin:{description:'All visitor interface labels, validation messages and accessible control labels, by key.'}}
])
export const pages = contentBase('pages',[
  text('slug',false,true),text('title',true,true),{name:'description',type:'textarea',localized:true},
  {name:'sections',type:'array',localized:true,fields:[{name:'kind',type:'select',required:true,options:['hero','split','stats','partners','faq','team']},text('title'),text('eyebrow'),{name:'body',type:'textarea'},...imageFields,text('ctaLabel'),text('ctaHref'),{name:'reverse',type:'checkbox'},{name:'visible',type:'checkbox',defaultValue:true},{name:'items',type:'array',fields:itemFields}]}
])
export function entryCollection(slug:string):CollectionConfig { return contentBase(slug,[
  {...text('slug',false,true),unique:true,index:true},text('title',true,true),{name:'excerpt',type:'textarea',localized:true},{name:'body',type:'textarea',localized:true},text('category'),{name:'date',type:'date'},text('year'),text('school'),...imageFields,
  {name:'features',type:'array',localized:true,fields:itemFields},{name:'gallery',type:'array',localized:true,fields:itemFields},{name:'related',type:'relationship',relationTo:'solutions',hasMany:true},text('applyEmail'),{name:'visible',type:'checkbox',defaultValue:true},{name:'order',type:'number',defaultValue:0}
]) }
export const users:CollectionConfig={slug:'users',auth:{tokenExpiration:7200,maxLoginAttempts:5,lockTime:600000,cookies:{secure:process.env.NODE_ENV==='production'&&serverURL(process.env).startsWith('https://')}},admin:{useAsTitle:'email',group:'Administration'},access:{read:adminOnly,create:()=>false,update:adminOnly,delete:()=>false},fields:[]}
export const media:CollectionConfig={slug:'media',admin:{group:'Website content'},access:{read:()=>true,create:adminOnly,update:adminOnly,delete:adminOnly},upload:{staticDir:process.env.MEDIA_DIR || './media',mimeTypes:['image/jpeg','image/png','image/webp'],imageSizes:[{name:'card',width:800},{name:'hero',width:1600}]},fields:[text('alt',true),text('caption',true)]}
export const inquiries:CollectionConfig={slug:'inquiries',admin:{useAsTitle:'name',group:'Inquiries',defaultColumns:['name','organisation','email','status','notificationStatus','createdAt']},access:{read:adminOnly,create:()=>false,update:adminOnly,delete:adminOnly},fields:[
  {...text('submissionId',false,true),unique:true,index:true},text('name',false,true),text('organisation',false,true),{name:'email',type:'email',required:true},text('phone'),{name:'message',type:'textarea',required:true},{name:'solution',type:'relationship',relationTo:'solutions'},text('source'),text('locale'),{name:'consent',type:'checkbox',required:true},
  {name:'status',type:'select',options:['new','in-progress','completed'],defaultValue:'new'}, {name:'notes',type:'textarea'},
  {name:'notificationStatus',type:'select',options:['pending','sent','failed'],defaultValue:'pending',admin:{readOnly:true}},
  {name:'retryNotification',type:'checkbox',admin:{description:'Check and save to retry a failed notification.'}}
],hooks:{afterChange:[async({doc,previousDoc,req,operation})=>{
  if(operation==='create' || (doc.retryNotification && !previousDoc?.retryNotification)) {
    await req.payload.jobs.queue({task:'notify-inquiry',input:{inquiryId:String(doc.id)},req})
  }
  return doc
}]}}
export const categories:CollectionConfig={slug:'categories',admin:{useAsTitle:'title',group:'Website content'},access:{read:()=>true,create:adminOnly,update:adminOnly,delete:adminOnly},fields:[{...text('slug',false,true),unique:true},text('title',true,true)]}
