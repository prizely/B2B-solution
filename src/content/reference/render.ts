import type {ContentPage,Locale,Settings} from '../model'
import {applyReferenceEditor,hasReferenceEditorTokens,type ReferenceEditorValue} from './editing'
import {referencePath} from './routes'

const boundary='<!--dashboard-part-boundary-23962c-->'
export const escapeReferenceText=(value:string)=>value.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;').replaceAll('{','&#123;').replaceAll('}','&#125;')

function renderParts(parts:string[],content?:ReferenceEditorValue){
  const markup=parts.join(boundary)
  if(!content){
    if(hasReferenceEditorTokens(markup))throw new Error('The saved layout is missing its editable content.')
    return parts
  }
  return applyReferenceEditor(markup,content).split(boundary)
}

/** Fixed layout markup and editable content are joined only at display time. */
export function renderReferenceMarkup(page:ContentPage,settings:Settings,locale:Locale){
  const other=locale==='en'?'zh-Hant':'en',suffix=referencePath(page)
  const alternate=`/${other}${suffix?'/'+suffix:''}`
  const tokens:Record<string,string>={
    logoUrl:settings.logoUrl,logoAlt:settings.logoAlt||settings.brand,brand:settings.brand,
    copyright:settings.copyright,homeUrl:`/${locale}`,alternateUrl:alternate,
  }
  const replaceSettings=(html:string)=>html.replace(/\{\{(logoUrl|logoAlt|brand|copyright|homeUrl|alternateUrl)\}\}/g,(_,key:string)=>escapeReferenceText(tokens[key]))
  let header=replaceSettings(settings.ui.referenceHeader||'')
  // Legacy/template fixtures are still supported, without confusing the logo
  // with the language link when both point to the other locale's homepage.
  header=header.replace(/(<div class="logo">[\s\S]*?<a\b[^>]*\bhref=")[^"]*"/,`$1/${locale}"`)
  header=header.replace(/<a\b(?=[^>]*\bclass="[^"]*\blang-social\b)[^>]*>/g,tag=>tag.replace(/\bhref="[^"]*"/,`href="${alternate}"`))
  const shared=renderParts([
    header,replaceSettings(settings.ui.referenceFooter||''),replaceSettings(settings.ui.referenceWidgets||''),
  ],settings.referenceContent)
  const sections=renderParts(page.sections.map(section=>section.body||''),page.referenceContent)
  const body=sections.filter((_,index)=>page.sections[index].visible!==false).join('')
  return `<div class="wrapBox">${shared[0]}${body}${shared[1]}</div>${shared[2]}`
}
