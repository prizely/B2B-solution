import type { Access, CollectionConfig, Field, TextField, CollectionBeforeChangeHook } from 'payload'
import {serverURL} from '../lib/runtime'
import {canCreateSiteSettings,contentIntegrityAfterError,ensureSiteSettingsSingleton,preventSiteSettingsDeletion,protectPageSlug,siteSettingsSingletonField} from './content-integrity'
import {prepareReferencePage,prepareReferenceSettings} from './reference-content'
import {prepareInquiryNotification,queueCreatedInquiryNotification} from './inquiry-hooks'
import {validateReferenceEditor} from '../content/reference/editing'
import {referenceMarker} from '../content/reference/routes'
import {protectExistingWebsiteEvent} from './event-address'
export const adminOnly: Access = ({req}) => Boolean(req.user)
export const publishedOnly: Access = ({req}) => req.user ? true : { _status: { equals:'published' } }
const text = (name:string, localized=false, required=false): TextField => ({name,type:'text',localized,required})
const imageFields: Field[] = [{name:'image',type:'upload',relationTo:'media'},text('imageUrl'),text('imageAlt')]
const itemFields: Field[] = [text('title'),{name:'body',type:'textarea'},text('value'),text('href'),...imageFields,{name:'visible',type:'checkbox',defaultValue:true}]
const referenceSettings=(data:Record<string,unknown>)=>(data.ui as Record<string,unknown>|undefined)?.referenceMode==='true'
const referencePage=(data:Record<string,unknown>)=>Array.isArray(data.sections)&&data.sections.some(section=>section?.eyebrow===referenceMarker)
const legacySetting=<T extends Field>(field:T):T=>({...field,admin:{...field.admin,condition:(data:Record<string,unknown>)=>!referenceSettings(data)}} as T)
const editorField=(label:string,description:string,condition:(data:Record<string,unknown>)=>boolean):Field=>({name:'referenceContent',label,type:'json',localized:true,validate:value=>value==null?true:validateReferenceEditor(value),admin:{condition,description,disableListColumn:true,disableListFilter:true,components:{Field:'/cms/ReferenceEditorField#ReferenceEditorField'}}})
const bilingual: CollectionBeforeChangeHook = async ({data,originalDoc,req,collection}) => {
  if(data._status !== 'published') return data
  const previous = (originalDoc?.id ? await req.payload.findByID({collection:collection.slug,id:originalDoc.id,locale:'all',draft:true,overrideAccess:true,req:{transactionID:req.transactionID}}) : {}) as unknown as Record<string,unknown>
  const key = collection.slug === 'site-settings' ? 'brand' : 'title'
  const values: Record<string,unknown> = {...(previous[key] as object || {})}
  if(typeof data[key] === 'object') Object.assign(values,data[key])
  else values[String(req.locale || 'zh-Hant')] = data[key] ?? originalDoc?.[key]
  if(key === 'brand' && !values['zh-Hant'] && !values.en) return data
  if(!values['zh-Hant'] || !values.en) throw new Error('Please complete both Traditional Chinese and English titles before publishing.')
  if(collection.slug==='pages') {
    const existing = (previous.sections || {}) as Record<string,unknown>
    for(const loc of ['zh-Hant','en']) if(!(loc===req.locale ? data.sections ?? originalDoc?.sections : existing[loc])) throw new Error('Both languages need page content before publishing.')
  }
  return data
}
const contentBase = (slug:string, fields: Field[]): CollectionConfig => ({slug,admin:{useAsTitle:slug==='site-settings'?'brand':'title',group:'Website content'},access:{read:publishedOnly,create:adminOnly,update:adminOnly,delete:adminOnly,readVersions:adminOnly},versions:{drafts:{autosave:false},maxPerDoc:20},hooks:{beforeChange:[bilingual]},fields})
export const settings = contentBase('site-settings',[
  siteSettingsSingletonField,
  text('brand',true),text('logoUrl'),text('logoAlt',true),text('copyright',true),
  ...['tagline','address'].map(n=>legacySetting(text(n,true))),
  ...['phone','email','mapUrl','whatsapp'].map(n=>legacySetting(text(n))),
  legacySetting({name:'background',type:'text',defaultValue:'#F8F5EE',validate:(v:unknown)=>!v || /^#[0-9a-f]{6}$/i.test(String(v)) || 'Use #RRGGBB'}),
  legacySetting({name:'primary',type:'text',defaultValue:'#0F766E',validate:(v:unknown)=>!v || /^#[0-9a-f]{6}$/i.test(String(v)) || 'Use #RRGGBB'}),
  legacySetting({name:'nav',type:'array',localized:true,fields:itemFields}),legacySetting({name:'social',type:'array',localized:true,fields:itemFields}),
  editorField('Header, footer and contact links','Edit the shared navigation, footer, contact links and images here. Choose the language above; the existing layout stays in place.',referenceSettings),
  {name:'ui',label:'Form and interface text',type:'json',localized:true,required:true,admin:{description:'Enquiry form labels and preview messages. Shared navigation and footer text are edited above.',components:{Field:'/cms/ReferenceEditorField#InterfaceLabelsField'}}}
])
settings.access={...settings.access,create:canCreateSiteSettings,delete:()=>false}
settings.disableDuplicate=true
settings.admin={...settings.admin,description:'Edit this single set of website settings in either language. Visible page content is managed under Pages.'}
settings.hooks={...settings.hooks,beforeValidate:[ensureSiteSettingsSingleton,prepareReferenceSettings],beforeChange:[ensureSiteSettingsSingleton,prepareReferenceSettings,bilingual],beforeDelete:[preventSiteSettingsDeletion],afterError:[contentIntegrityAfterError]}
export const pages = contentBase('pages',[
  {...text('slug',false,true),unique:true,index:true,admin:{description:'Page addresses are fixed after creation. Edit the content in either language using this address.',components:{Field:'/cms/ReferenceEditorField#PageSlugField'}}},
  {...text('title',true,true),label:'Page name / browser title',admin:{description:'Used in the dashboard and browser tab. Change on-page headings under Visible page content.'}},
  {name:'description',label:'Search description',type:'textarea',localized:true},
  editorField('Visible page content','Edit the text, images and links displayed on this page. For shared navigation and footer content, open Site Settings.',referencePage),
  {name:'sections',type:'array',localized:true,admin:{condition:data=>!referencePage(data)},fields:[{name:'kind',type:'select',required:true,options:['hero','split','stats','partners','faq','team']},text('title'),text('eyebrow'),{name:'body',type:'textarea',maxLength:300000,admin:{description:'Section text or imported reference layout HTML. Scripts and unsafe markup are removed before display.'}},...imageFields,text('ctaLabel'),text('ctaHref'),{name:'reverse',type:'checkbox'},{name:'visible',type:'checkbox',defaultValue:true},{name:'items',type:'array',fields:itemFields}]}
])
pages.admin={...pages.admin,defaultColumns:['title','slug','_status','updatedAt'],description:'Edit the published website here. Use Visible page content to edit the starter’s text, photos and links. Other page layouts use content sections.'}
pages.hooks={...pages.hooks,beforeValidate:[protectPageSlug,prepareReferencePage],beforeChange:[protectPageSlug,protectExistingWebsiteEvent,prepareReferencePage,bilingual],afterError:[contentIntegrityAfterError]}
export function entryCollection(slug:string):CollectionConfig { const collection=contentBase(slug,[
  {...text('slug',false,true),unique:true,index:true},text('title',true,true),{name:'excerpt',type:'textarea',localized:true},{name:'body',type:'textarea',localized:true},text('category'),{name:'date',type:'date'},text('year'),text('school'),...imageFields,
  {name:'features',type:'array',localized:true,fields:itemFields},{name:'gallery',type:'array',localized:true,fields:itemFields},{name:'related',type:'relationship',relationTo:'solutions',hasMany:true},text('applyEmail'),{name:'visible',type:'checkbox',defaultValue:true},{name:'order',type:'number',defaultValue:0}
]);collection.admin={...collection.admin,group:'Legacy templates',description:'These records power the legacy templates. Edit the current website under Pages.'};if(slug==='events')collection.hooks={...collection.hooks,beforeChange:[protectExistingWebsiteEvent,bilingual]};return collection }
export const users:CollectionConfig={slug:'users',auth:{tokenExpiration:7200,maxLoginAttempts:5,lockTime:600000,cookies:{secure:process.env.NODE_ENV==='production'&&serverURL(process.env).startsWith('https://')}},admin:{useAsTitle:'email',group:'Administration'},access:{read:adminOnly,create:()=>false,update:adminOnly,delete:()=>false},fields:[]}
export const media:CollectionConfig={slug:'media',admin:{group:'Website content'},access:{read:()=>true,create:adminOnly,update:adminOnly,delete:adminOnly},upload:{staticDir:process.env.MEDIA_DIR || './media',mimeTypes:['image/jpeg','image/png','image/webp'],imageSizes:[{name:'card',width:800},{name:'hero',width:1600}]},fields:[text('alt',true),text('caption',true)]}
export const inquiries:CollectionConfig={slug:'inquiries',admin:{useAsTitle:'name',group:'Inquiries',defaultColumns:['name','organisation','email','status','notificationStatus','createdAt']},access:{read:adminOnly,create:()=>false,update:adminOnly,delete:adminOnly},fields:[
  {...text('submissionId',false,true),unique:true,index:true},text('name',false,true),text('organisation',false,true),{name:'email',type:'email',required:true},text('phone'),{name:'message',type:'textarea',required:true},{name:'solution',type:'relationship',relationTo:'solutions'},text('source'),text('locale'),{name:'consent',type:'checkbox',required:true},
  {name:'status',type:'select',options:['new','in-progress','completed'],defaultValue:'new'}, {name:'notes',type:'textarea'},
  {name:'notificationStatus',type:'select',options:['pending','retrying','sent','failed'],defaultValue:'pending',access:{create:()=>false,update:()=>false},admin:{readOnly:true}},
  {name:'notificationError',label:'Email delivery details',type:'textarea',access:{create:()=>false,update:()=>false},admin:{readOnly:true}},
  {name:'retryNotification',label:'Retry failed email',type:'checkbox',admin:{description:'Check and save to queue one new attempt for a failed email. Notes and enquiry status are preserved.',condition:data=>data.notificationStatus==='failed'}}
],hooks:{beforeChange:[prepareInquiryNotification],afterChange:[queueCreatedInquiryNotification]}}
export const categories:CollectionConfig={slug:'categories',admin:{useAsTitle:'title',group:'Legacy templates',description:'Categories for the legacy templates. Edit the starter pages under Pages.'},access:{read:()=>true,create:adminOnly,update:adminOnly,delete:adminOnly},fields:[{...text('slug',false,true),unique:true},text('title',true,true)]}
