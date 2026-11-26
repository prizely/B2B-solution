import test from 'node:test'
import assert from 'node:assert/strict'
import {parseHTML} from 'linkedom'
import {preparePageContent} from '../src/cms/reference-content'
import {describeEditorSlots} from '../src/cms/reference-editor-labels'
import {defaults} from '../src/content/fixtures'
import type {ContentPage} from '../src/content/model'
import {bindReferenceEditor} from '../src/content/reference/bind-editor'
import {validateReferenceEditor} from '../src/content/reference/editing'
import {prepareTypingHeadline} from '../src/content/reference/headline-animation'
import {renderReferenceMarkup} from '../src/content/reference/render'
import {safeReferenceMarkup} from '../src/content/reference/sanitize'

test('only the localized homepage headline offers typing and retains its complete accessible text', () => {
  for (const locale of ['en', 'zh-Hant'] as const) {
    const site = defaults[locale]
    const page = preparePageContent(structuredClone(site.pages.find(page => page.slug === 'home')!), locale)
    const slots = describeEditorSlots(page, locale === 'zh-Hant')
    const candidates = Object.keys(slots).filter(key => slots[key].supportsTyping)
    assert.equal(candidates.length, 1)
    const homepage = page as ContentPage
    const render = (document = homepage) => parseHTML(safeReferenceMarkup(renderReferenceMarkup(document, site.settings, locale))).document
    assert.equal(render().querySelector('[data-headline-typing]'), null)

    const title = homepage.referenceContent!.entries.find(entry => entry.key === candidates[0])!
    title.value = locale === 'en' ? 'Meet our 👩🏽‍💻 team <today>' : '歡迎 👨‍👩‍👦 到訪 <今天>'
    title.animation = 'typing'
    const saved = preparePageContent(page, locale) as ContentPage
    const heading = render(saved).querySelector('h1[data-headline-typing]')!
    assert.equal(heading.textContent, title.value)
    assert.equal(heading.querySelector('.headline-type-source')?.textContent, title.value)
    assert.equal(heading.querySelector('.headline-type-visual[aria-hidden="true"]')?.textContent, '')
    assert.equal(heading.querySelectorAll('*').length, 2)
    assert.equal(render({...saved,slug:'about'}).querySelector('[data-headline-typing]'), null)
    assert.ok(Object.values(describeEditorSlots({...page, slug:'about'}, false)).every(slot => !slot.supportsTyping))
    title.value = ' '
    assert.equal(render().querySelector('[data-headline-typing]'), null)
  }
})

test('a formatted or multi-part headline remains intact, even if an old record requests typing', () => {
  const {markup,content} = bindReferenceEditor('<main><h1>A <em>formatted</em> headline</h1><h1>Second headline</h1></main>', 'complex')
  content.entries.forEach(entry => { entry.animation = 'typing' })
  assert.deepEqual(prepareTypingHeadline([markup], content), [markup])
})

test('only text records accept the typing option', () => {
  const {content} = bindReferenceEditor('<h1>Title</h1><a href="/en">Read</a>', 'options')
  const text = content.entries.find(entry => entry.kind === 'text')!
  const link = content.entries.find(entry => entry.kind === 'link')!
  assert.equal(validateReferenceEditor({...content, entries:[{...text, animation:'typing'}]}), true)
  assert.match(String(validateReferenceEditor({...content, entries:[{...text, animation:'loop'}]})), /invalid text animation/)
  assert.match(String(validateReferenceEditor({...content, entries:[{...link, animation:'typing'}]})), /invalid text animation/)
})
