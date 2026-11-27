import type { Access, CollectionConfig, Field, TextField, CollectionBeforeChangeHook } from 'payload'
import {ValidationError} from 'payload'
import {adminText} from './admin-language'
import {createTemplatePage,initialiseTemplateTranslation} from './page-template'
import {checkPageRevision, returnPageRevision, serializePageUpdate} from './page-revision'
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
const sectionLayouts = [
  {value: 'hero', label: adminText('Introductory banner', '頁首介紹')},
  {value: 'split', label: adminText('Text beside an image', '圖文並排')},
  {value: 'stats', label: adminText('Key figures', '重點數據')},
  {value: 'partners', label: adminText('Partner list', '合作夥伴名單')},
  {value: 'faq', label: adminText('Questions and answers', '常見問答')},
  {value: 'team', label: adminText('Team members', '團隊成員')},
]
const legacySetting=<T extends Field>(field:T):T=>({...field,admin:{...field.admin,condition:(data:Record<string,unknown>)=>!referenceSettings(data)}} as T)
const editorField=(label:ReturnType<typeof adminText>,description:ReturnType<typeof adminText>,condition:(data:Record<string,unknown>)=>boolean):Field=>({name:'referenceContent',label,type:'json',localized:true,validate:value=>value==null?true:validateReferenceEditor(value),admin:{condition,description,disableListColumn:true,disableListFilter:true,components:{Field:'/cms/ReferenceEditor#ReferenceEditor'}}})
export const publishingGuide = (): Field => ({name:'publishingGuide',type:'ui',admin:{disableListColumn:true,components:{Field:'/cms/PagePublishing#PublishingGuide'}}})
export const nativeDraftActions = '/cms/NativeDraftChanges#NativeDraftChanges'
const editingLanguage = (): Field => ({name:'editingLanguage',type:'ui',admin:{disableListColumn:true,components:{Field:'/cms/PagePublishing#EditingLanguage'}}})
const bilingual: CollectionBeforeChangeHook = async ({data,originalDoc,req,collection}) => {
  if(data._status !== 'published') return data
  const previous = (originalDoc?.id ? await req.payload.findByID({collection:collection.slug,id:originalDoc.id,locale:'all',draft:true,overrideAccess:true,req:{transactionID:req.transactionID}}) : {}) as unknown as Record<string,unknown>
  const key = collection.slug === 'site-settings' ? 'brand' : 'title'
  const values: Record<string,unknown> = {...(previous[key] as object || {})}
  if(typeof data[key] === 'object') Object.assign(values,data[key])
  else values[String(req.locale || 'zh-Hant')] = data[key] ?? originalDoc?.[key]
  if(key === 'brand' && !values['zh-Hant'] && !values.en) return data
  const zh = req.i18n?.language === 'zh-TW'
  const errors: {path: string; message: string}[] = []
  const existing = (previous.sections || {}) as Record<string,unknown>
  for (const loc of ['zh-Hant', 'en']) {
    const language = loc === 'en' ? (zh ? '英文' : 'English') : (zh ? '繁體中文' : 'Traditional Chinese')
    const label = key === 'brand' ? (zh ? '品牌名稱' : 'brand name') : (zh ? '頁面名稱' : 'title')
    if (typeof values[loc] !== 'string' || !values[loc].trim()) {
      errors.push({path:key, message: zh ? `請切換至${language}，填寫${label}並儲存草稿，再發佈。` : `Switch to ${language}, enter the ${label}, and save a draft before publishing.`})
    }
    if (collection.slug === 'pages') {
      const incoming = data.sections
      const sections = incoming && !Array.isArray(incoming) && typeof incoming === 'object'
        ? incoming[loc] ?? existing[loc]
        : loc === (req.locale || 'zh-Hant') ? incoming ?? originalDoc?.sections : existing[loc]
      if (!Array.isArray(sections) || sections.length === 0) errors.push({path:'sections', message:zh ? `請先在${language}版儲存頁面內容。` : `Save the page content in ${language} before publishing.`})
    }
  }
  if (errors.length) throw new ValidationError({collection:collection.slug, errors})
  return data
}
const contentBase = (slug:string, fields: Field[]): CollectionConfig => ({slug,admin:{useAsTitle:slug==='site-settings'?'brand':'title',group:'Website content'},access:{read:publishedOnly,create:adminOnly,update:adminOnly,delete:adminOnly,readVersions:adminOnly},versions:{drafts:{autosave:false},maxPerDoc:20},hooks:{beforeChange:[bilingual]},fields})
export const settings = contentBase('site-settings',[
  publishingGuide(), siteSettingsSingletonField,
  {...text('brand',true),label:adminText('Brand name','品牌名稱')},
  {...text('logoUrl'),label:adminText('Site logo','網站標誌'),admin:{components:{Field:'/cms/ReferenceEditorField#LogoURLField'}}},
  {...text('logoAlt',true),label:adminText('Logo description','標誌圖片說明')},
  {...text('copyright',true),label:adminText('Footer copyright','頁尾版權文字')},
  ...['tagline','address'].map(n=>legacySetting(text(n,true))),
  ...['phone','email','mapUrl','whatsapp'].map(n=>legacySetting(text(n))),
  legacySetting({name:'background',type:'text',defaultValue:'#F8F5EE',validate:(v:unknown)=>!v || /^#[0-9a-f]{6}$/i.test(String(v)) || 'Use #RRGGBB'}),
  legacySetting({name:'primary',type:'text',defaultValue:'#0F766E',validate:(v:unknown)=>!v || /^#[0-9a-f]{6}$/i.test(String(v)) || 'Use #RRGGBB'}),
  legacySetting({name:'nav',type:'array',localized:true,fields:itemFields}),legacySetting({name:'social',type:'array',localized:true,fields:itemFields}),
  editorField(adminText('Header, footer and contact links','頁首、頁尾及聯絡連結'),adminText('Changes to these links and images appear across the website.','此處的連結和圖片會顯示於整個網站。'),referenceSettings),
  {name:'ui',label:adminText('Form and interface text','表單與介面文字'),type:'json',localized:true,required:true,admin:{description:adminText('Labels people see when sending an inquiry or previewing a page.','訪客填寫詢問表單或預覽頁面時看到的文字。'),components:{Field:'/cms/ReferenceEditorField#InterfaceLabelsField'}}}
])
settings.access={...settings.access,create:canCreateSiteSettings,delete:()=>false}
settings.disableDuplicate=true
settings.labels={singular:adminText('Site settings','網站資訊'),plural:adminText('Site settings','網站資訊')}
settings.admin={...settings.admin,group:adminText('Website content','網站內容'),hideAPIURL:true,components:{edit:{SaveDraftButton:nativeDraftActions}},description:adminText('Update information shared across the website.','修改整個網站共用的資料。')}
settings.hooks={...settings.hooks,beforeValidate:[ensureSiteSettingsSingleton,prepareReferenceSettings],beforeChange:[ensureSiteSettingsSingleton,prepareReferenceSettings,bilingual],beforeDelete:[preventSiteSettingsDeletion],afterError:[contentIntegrityAfterError]}
export const pages = contentBase('pages',[
  publishingGuide(),
  {name:'pageTemplate',label:adminText('Page layout','頁面版型'),type:'select',virtual:true,options:['illustrated','article'],admin:{condition:(data,_siblings,{operation})=>operation==='create'&&!referencePage(data),disableListColumn:true,disableListFilter:true,components:{Field:'/cms/PagePublishing#PageTemplateChoice'}}},
  editorField(adminText('Page content','頁面內容'),adminText('Choose the part of this page you want to change.','請選擇想修改的頁面內容。'),referencePage),
  {...text('title',true,true),label:adminText('Page name','頁面名稱'),admin:{description:adminText('Shown in the page list and browser tab. After saving a draft, edit the headline under Page content.','顯示於頁面清單與瀏覽器分頁。儲存草稿後，可在「頁面內容」修改訪客看到的標題。')}},
  {...text('slug',false,true),label:adminText('Page address','頁面網址'),unique:true,index:true,admin:{description:adminText('New templates can use an automatic address. After the first save, the address is permanent.','新頁面可使用自動產生的網址。首次儲存後網址即固定。'),components:{Field:'/cms/ReferenceEditorField#PageSlugField'}}},
  {name:'description',label:adminText('Search description','搜尋結果摘要'),type:'textarea',localized:true},
  {name:'sections',label:adminText('Page sections','頁面區塊'),type:'array',localized:true,admin:{condition:data=>!referencePage(data)&&!data.pageTemplate},fields:[
    {name:'kind',label:adminText('Section layout','區塊版面'),type:'select',required:true,options:sectionLayouts},
    {...text('title'),label:adminText('Heading','標題')},{...text('eyebrow'),label:adminText('Text above the heading','標題上方的小標')},
    {name:'body',label:adminText('Section text','區塊內文'),type:'textarea',maxLength:300000},...imageFields,
    {...text('ctaLabel'),label:adminText('Button text','按鈕文字')},{...text('ctaHref'),label:adminText('Button link','按鈕連結')},
    {name:'reverse',label:adminText('Reverse the layout','左右對調'),type:'checkbox'},
    {name:'visible',label:adminText('Show on the website','在網站上顯示'),type:'checkbox',defaultValue:true},
    {name:'items',label:adminText('Items in this section','區塊項目'),type:'array',fields:itemFields}]}
])
pages.labels={singular:adminText('Page','網站頁面'),plural:adminText('Pages','網站頁面')}
pages.admin={...pages.admin,group:adminText('Website content','網站內容'),hideAPIURL:true,components:{edit:{SaveDraftButton:nativeDraftActions,beforeDocumentControls:['/cms/PageDraftToolbar#PageDraftToolbar']},views:{edit:{livePreview:{Component:'/cms/PageDraftToolbar#PagePreviewWindow'}}}},defaultColumns:['title','_status','updatedAt'],listSearchableFields:['title','slug'],description:adminText('Choose a page by name, or create one from a template.','依名稱選擇頁面，或使用版型建立新頁面。')}
pages.hooks={...pages.hooks,beforeOperation:[serializePageUpdate],beforeValidate:[checkPageRevision,createTemplatePage,protectPageSlug,prepareReferencePage],beforeChange:[protectPageSlug,protectExistingWebsiteEvent,prepareReferencePage,bilingual],afterChange:[initialiseTemplateTranslation,returnPageRevision],afterError:[contentIntegrityAfterError]}
const collectionNames = (singular:string, plural:string, chinese:string) => ({
  singular:adminText(singular,chinese), plural:adminText(plural,chinese),
})
const entryNames:Record<string, NonNullable<CollectionConfig['labels']>> = {
  solutions:collectionNames('Solution','Solutions','方案'),
  news:collectionNames('News item','News','最新消息'),
  events:collectionNames('Event','Events','活動'),
  careers:collectionNames('Job opening','Careers','職缺'),
  milestones:collectionNames('Milestone','Milestones','里程碑'),
}
export function entryCollection(slug:string):CollectionConfig { const collection=contentBase(slug,[
  editingLanguage(),
  {...text('slug',false,true),unique:true,index:true},text('title',true,true),{name:'excerpt',type:'textarea',localized:true},{name:'body',type:'textarea',localized:true},text('category'),{name:'date',type:'date'},text('year'),text('school'),...imageFields,
  {name:'features',type:'array',localized:true,fields:itemFields},{name:'gallery',type:'array',localized:true,fields:itemFields},{name:'related',type:'relationship',relationTo:'solutions',hasMany:true},text('applyEmail'),{name:'visible',type:'checkbox',defaultValue:true},{name:'order',type:'number',defaultValue:0}
]);collection.labels=entryNames[slug];collection.admin={...collection.admin,group:adminText('Older templates','舊版範本'),description:adminText('Content for older site layouts. For the current website, open Pages.','這是舊版範本資料。要編輯目前的網站，請開啟「網站頁面」。')};if(slug==='events')collection.hooks={...collection.hooks,beforeChange:[protectExistingWebsiteEvent,bilingual]};return collection }
export const users:CollectionConfig={slug:'users',labels:collectionNames('User','Users','使用者'),auth:{tokenExpiration:7200,maxLoginAttempts:5,lockTime:600000,cookies:{secure:process.env.NODE_ENV==='production'&&serverURL(process.env).startsWith('https://')}},admin:{useAsTitle:'email',group:adminText('Administration','系統管理')},access:{read:adminOnly,create:()=>false,update:adminOnly,delete:()=>false},fields:[]}
export const media:CollectionConfig={slug:'media',
  labels:{singular:adminText('Image','圖片'),plural:adminText('Media library','媒體素材庫')},
  admin:{group:adminText('Website content','網站內容'),hideAPIURL:true,defaultColumns:['filename','alt','updatedAt'],listSearchableFields:['filename','alt','caption'],description:adminText('Upload a JPEG, PNG or WebP image up to 10 MB. Then choose it from the page editor.','上傳 10 MB 以內的 JPEG、PNG 或 WebP 圖片，再到頁面編輯器選用。')},
  access:{read:()=>true,create:adminOnly,update:adminOnly,delete:adminOnly},upload:{staticDir:process.env.MEDIA_DIR || './media',mimeTypes:['image/jpeg','image/png','image/webp'],imageSizes:[{name:'card',width:800},{name:'hero',width:1600}]},
  fields:[editingLanguage(),{...text('alt',true),label:adminText('Image description','圖片說明')},{...text('caption',true),label:adminText('Caption','圖說')}]}
export const inquiries:CollectionConfig={slug:'inquiries',
  labels:{singular:adminText('Inquiry','客戶詢問'),plural:adminText('Inquiry inbox','詢問收件匣')},
  admin:{useAsTitle:'name',group:adminText('Marketing','行銷工作台'),hideAPIURL:true,
    description:adminText('Messages from the website contact form. Open one to update its status or add an internal note.','來自網站聯絡表單的訊息。選擇一筆詢問即可更新進度或填寫內部備註。'),
    listSearchableFields:['name','organisation','email'],defaultColumns:['name','organisation','status','email','createdAt']},
  access:{read:adminOnly,create:()=>false,update:adminOnly,delete:adminOnly},fields:[
  {...text('submissionId',false,true),unique:true,index:true,admin:{hidden:true}},
  {...text('name',false,true),label:adminText('Contact name','聯絡人')},{...text('organisation',false,true),label:adminText('Organization','機構名稱')},
  {name:'email',type:'email',label:adminText('Email address','電子郵件'),required:true},{...text('phone'),label:adminText('Phone','電話')},
  {name:'message',label:adminText('Customer message','客戶訊息'),type:'textarea',required:true},
  {name:'status',label:adminText('Status','處理進度'),type:'select',options:[
    {value:'new',label:adminText('New','待處理')},{value:'in-progress',label:adminText('In progress','處理中')},{value:'completed',label:adminText('Completed','已完成')}],defaultValue:'new'},
  {name:'notes',label:adminText('Internal notes','內部備註'),type:'textarea'},
  {name:'solution',label:adminText('Product or service','相關方案'),type:'relationship',relationTo:'solutions'},
  {...text('source'),label:adminText('Submitted from','來源頁面')},{...text('locale'),label:adminText('Submission language','填表語言')},
  {name:'consent',label:adminText('Consent received','已取得同意'),type:'checkbox',required:true},
  {name:'notificationStatus',label:adminText('Email delivery','郵件寄送狀態'),type:'select',options:[
    {value:'pending',label:adminText('Pending','等待寄送')},{value:'retrying',label:adminText('Retrying','重試中')},
    {value:'sent',label:adminText('Sent','已寄出')},{value:'failed',label:adminText('Failed','寄送失敗')}],defaultValue:'pending',access:{create:()=>false,update:()=>false},admin:{readOnly:true}},
  {name:'notificationError',label:adminText('Email delivery details','寄送詳情'),type:'textarea',access:{create:()=>false,update:()=>false},admin:{readOnly:true,condition:data=>Boolean(data.notificationError)}},
  {name:'retryNotification',label:adminText('Retry failed email','重新寄送失敗郵件'),type:'checkbox',admin:{description:adminText('Select and save to retry delivery.','勾選後儲存，即可再次寄送。'),condition:data=>data.notificationStatus==='failed'}}
],hooks:{beforeChange:[prepareInquiryNotification],afterChange:[queueCreatedInquiryNotification]}}
export const categories:CollectionConfig={slug:'categories',labels:collectionNames('Category','Categories','分類'),admin:{useAsTitle:'title',group:adminText('Older templates','舊版範本'),description:adminText('Categories for the legacy templates. Edit the starter pages under Pages.','這是舊版範本的分類。要編輯目前的網站，請開啟「網站頁面」。')},access:{read:()=>true,create:adminOnly,update:adminOnly,delete:adminOnly},fields:[editingLanguage(),{...text('slug',false,true),unique:true},text('title',true,true)]}
