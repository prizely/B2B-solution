import {test} from 'node:test'
import assert from 'node:assert/strict'
import {parseHTML} from 'linkedom'
import {defaults} from '../src/content/fixtures'
import {preparePageContent,prepareSharedContent} from '../src/cms/reference-content'
import {renderReferenceMarkup} from '../src/content/reference/render'
import type {ContentPage,Settings} from '../src/content/model'
import {safeReferenceMarkup} from '../src/content/reference/sanitize'

test('About and Contact share a public page and keep independent saved edits in each language',()=>{
  for (const locale of ['en','zh-Hant'] as const) {
    const site=defaults[locale]
    const bind=(slug:string)=>preparePageContent(structuredClone(site.pages.find(p=>p.slug===slug)!) as never,locale) as ContentPage
    const about=bind('about'), contact=bind('contact')
    const header=site.settings.ui.referenceHeader.replace('</ul>',`<li><a href="/${locale}/contact">Contact</a></li></ul>`)
    const settings=prepareSharedContent({...site.settings,ui:{...site.settings.ui,referenceHeader:header}},locale) as Settings
    about.referenceContent!.entries.find(e=>e.kind==='text')!.value='Company introduction'
    contact.referenceContent!.entries.find(e=>e.kind==='text')!.value='Talk to our team'
    about.referenceContent!.entries.find(e=>e.kind==='link')!.value=`/${locale}/contact?from=about`
    const html=safeReferenceMarkup(renderReferenceMarkup(about,settings,locale,contact))
    const {document}=parseHTML(html)
    assert.equal(document.querySelectorAll('main').length,1)
    assert.equal(document.querySelectorAll('h1').length,1)
    assert.equal(document.querySelector('h1')?.textContent,'Company introduction')
    assert.equal(document.querySelector('#contact h2')?.textContent,'Talk to our team')
    assert.equal(document.querySelectorAll('main #contact [data-inquiry-slot]').length,1)
    assert.equal(document.querySelector('.starter-action')?.getAttribute('href'),`/${locale}/about?from=about#contact`)
    assert.ok(document.querySelector(`footer a[href="/${locale}/about#contact"]`))
    assert.equal(document.querySelectorAll(`header nav a[href^="/${locale}/about"]`).length,1)
    contact.sections[0].visible=false
    assert.doesNotMatch(renderReferenceMarkup(about,settings,locale,contact),/data-inquiry-slot|Talk to our team/)
  }
})

test('visible reference edits render safely while preserving shared controls and responsive markup',()=>{
  const page=preparePageContent(structuredClone(defaults.en.pages.find(page=>page.slug==='home')!) as never,'en') as ContentPage
  const settings=prepareSharedContent(structuredClone(defaults.en.settings) as never,'en') as Settings
  const before=parseHTML(`<html><body>${renderReferenceMarkup(page,settings,'en')}</body></html>`).document
  const text=page.referenceContent!.entries.find(entry=>entry.kind==='text')!
  text.value='Visible heading <script>alert(1)</script>'
  const image=page.referenceContent!.entries.find(entry=>entry.kind==='image')!
  image.value='/api/media/file/replacement.png';image.alt='Updated photograph'
  const link=page.referenceContent!.entries.find(entry=>entry.kind==='link')!
  link.value='/en/contact'
  const shared=settings.referenceContent!.entries.find(entry=>entry.kind==='text')!
  shared.value='Edited navigation label'
  settings.logoUrl='/api/media/file/logo.png';settings.logoAlt='School logo';settings.copyright='Our copyright'
  const html=renderReferenceMarkup(page,settings,'en'),document=parseHTML(`<html><body>${html}</body></html>`).document
  assert.equal(document.querySelectorAll('img').length,before.querySelectorAll('img').length)
  assert.equal(document.querySelectorAll('br').length,before.querySelectorAll('br').length)
  assert.equal(document.querySelectorAll('script').length,0)
  assert.ok(document.body.textContent.includes(text.value))
  assert.ok(document.body.textContent.includes(shared.value))
  assert.ok(document.querySelector('img[src="/api/media/file/replacement.png"]'))
  assert.equal(document.querySelector('.logo img')?.getAttribute('alt'),'School logo')
  assert.equal(document.querySelector('.logo a')?.getAttribute('href'),'/en')
  assert.equal(document.querySelector('.lang-social')?.getAttribute('href'),'/zh-Hant')
  assert.ok(document.querySelector('footer')?.textContent.includes('Our copyright'))
  assert.doesNotMatch(html,/\{\{refedit:/)
})

test('hidden sections retain their bindings without being displayed and locale switch targets the current page',()=>{
  const original={...structuredClone(defaults.en.pages.find(page=>page.slug==='solutions')!),slug:'solutions--example'}
  const page=preparePageContent(original as never,'en') as ContentPage
  const settings=prepareSharedContent(structuredClone(defaults.en.settings) as never,'en') as Settings
  const title=page.referenceContent!.entries.find(entry=>entry.kind==='text')!
  title.value='A hidden heading';page.sections[0].visible=false
  const html=renderReferenceMarkup(page,settings,'en'),document=parseHTML(`<html><body>${html}</body></html>`).document
  assert.ok(!document.body.textContent.includes('A hidden heading'))
  assert.equal(document.querySelector('.logo a')?.getAttribute('href'),'/en')
  assert.equal(document.querySelector('.lang-social')?.getAttribute('href'),'/zh-Hant/solutions/example')
})
