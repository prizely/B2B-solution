import type {ContentPage,Locale,Settings} from '../model'
import {applyReferenceEditor,hasReferenceEditorTokens,type ReferenceEditorValue} from './editing'
import {contactSectionHref,referencePath} from './routes'
import {parseHTML} from 'linkedom'
import {prepareAnimatedHeadline} from './headline-animation'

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

function pageBody(page:ContentPage, preview = false) {
  const parts = page.sections.map(section=>section.body || '')
  const sections = renderParts(page.slug === 'home' ? prepareAnimatedHeadline(parts, page.referenceContent, preview) : parts, page.referenceContent)
  return sections.filter((_, index)=>page.sections[index].visible !== false).join('')
}

/** Resolve each record's editor fields independently: both can use the same token names. */
function appendContact(body:string, contact:ContentPage) {
  const sectionBody = pageBody(contact)
  if (!sectionBody.trim()) return body
  const {document} = parseHTML('<div>' + body + '</div>')
  const root = document.documentElement
  const section = document.createElement('section')
  section.id = 'contact'
  section.innerHTML = sectionBody
  for (const element of section.querySelectorAll('main,h1')) {
    const replacement = document.createElement(element.localName === 'main' ? 'div' : 'h2')
    for (const attribute of element.attributes) replacement.setAttribute(attribute.name, attribute.value)
    replacement.append(...element.childNodes)
    element.replaceWith(replacement)
  }
  const container = root.querySelector('main') || root
  container.append(section)
  return root.innerHTML
}

/** Fixed layout markup and editable content are joined only at display time. */
export function renderReferenceMarkup(page:ContentPage,settings:Settings,locale:Locale,contact?:ContentPage,preview = false){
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
  const body = pageBody(page,preview)
  const combined = contact?.id === page.id ? `<div id="contact">${body}</div>` : contact ? appendContact(body, contact) : body
  const markup = `<div class="wrapBox">${shared[0]}${combined}${shared[1]}</div>${shared[2]}`
  // Older installations store the original navigation and buttons in the database.
  if (!/href="\/(?:en\/|zh-Hant\/)?contact(?:[/?#"])/.test(markup)) return markup
  const {document} = parseHTML('<div>' + markup + '</div>')
  const menu = document.querySelector('.starter-header .menu')
  if (menu?.querySelector(`a[href="/${locale}/about"]`)) {
    for (const link of menu.querySelectorAll(`li > a[href="/${locale}/contact"]`)) {
      if (link.parentElement?.childElementCount === 1) link.parentElement.remove()
    }
  }
  for (const link of document.querySelectorAll('a[href]')) {
    const href = link.getAttribute('href')!
    const destination = contactSectionHref(href)
    if (destination !== href) link.setAttribute('href', destination.startsWith('/about') ? '/' + locale + destination : destination)
  }
  return document.documentElement.innerHTML
}
