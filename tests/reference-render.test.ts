import {test} from 'node:test'
import assert from 'node:assert/strict'
import {parseHTML} from 'linkedom'
import {defaults} from '../src/content/fixtures'
import {preparePageContent,prepareSharedContent} from '../src/cms/reference-content'
import {renderReferenceMarkup} from '../src/content/reference/render'
import type {ContentPage,Settings} from '../src/content/model'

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
  const original=structuredClone(defaults.en.pages.find(page=>page.slug==='solutions--schools-lego-education')!)
  const page=preparePageContent(original as never,'en') as ContentPage
  const settings=prepareSharedContent(structuredClone(defaults.en.settings) as never,'en') as Settings
  const title=page.referenceContent!.entries.find(entry=>entry.kind==='text')!
  title.value='A hidden heading';page.sections[0].visible=false
  const html=renderReferenceMarkup(page,settings,'en'),document=parseHTML(`<html><body>${html}</body></html>`).document
  assert.ok(!document.body.textContent.includes('A hidden heading'))
  assert.equal(document.querySelector('.logo a')?.getAttribute('href'),'/en')
  assert.equal(document.querySelector('.lang-social')?.getAttribute('href'),'/zh-Hant/solutions/schools-lego-education')
})
