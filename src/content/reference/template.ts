import snapshot from './pages.json'
import type {TemplateContent,ContentPage} from '../model'
import {referenceMarker,referenceSlug} from './routes'

export function referenceTemplates(base:TemplateContent):TemplateContent {
  const result=structuredClone(base)
  const captured=snapshot.pages.map(page=>({...page,slug:referenceSlug([page.slug])}))
  const slugs=[...new Set(captured.map(page=>page.slug))]
  for(const locale of ['zh-Hant','en'] as const){
    const home=snapshot.pages.find(p=>p.locale===locale&&p.slug==='home')!
    const settings=result[locale].settings
    const logo=home.header.match(/<div class="logo">[\s\S]*?<img src="([^"]+)"/)?.[1]||''
    settings.brand=locale==='en'?'Trumptech':'尊科 Trumptech'
    settings.logoUrl=logo
    settings.logoAlt=settings.brand
    settings.background='#FFFFFF';settings.primary='#6ACDDE';settings.tagline=''
    settings.copyright=locale==='en'?'Trumptech Digital Education Services Limited© All rights reserved 2026':'尊科數碼教育服務有限公司© All rights reserved 2026'
    settings.ui.referenceHeader=home.header.replaceAll(logo,'{{logoUrl}}').replaceAll('尊科 Trumptech','{{brand}}')
    settings.ui.referenceFooter=home.footer.replace(settings.copyright,'{{copyright}}')
    settings.ui.referenceWidgets=home.widgets
    settings.ui.referenceMode='true'
    const pages:ContentPage[]=slugs.map(slug=>{
      const original=captured.find(p=>p.locale===locale&&p.slug===slug)||captured.find(p=>p.slug===slug)!
      const title=slug==='home'?(locale==='en'?'Home':'主頁'):original.title
      return {id:slug,slug,title,description:title,sections:[{id:slug+'-reference',kind:'split',eyebrow:referenceMarker,title,body:original.html,visible:true,items:original.styles.map((href,i)=>({id:`style-${i}`,title:'Stylesheet',href,visible:true}))}]}
    })
    result[locale].pages=pages
  }
  return result
}
