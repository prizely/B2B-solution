import test from 'node:test'
import assert from 'node:assert/strict'
import {parseHTML} from 'linkedom'
import {preparePageContent} from '../src/cms/reference-content'
import {describeEditorSlots} from '../src/cms/reference-editor-labels'
import {defaults} from '../src/content/fixtures'
import type {ContentPage} from '../src/content/model'
import {bindReferenceEditor} from '../src/content/reference/bind-editor'
import {validateReferenceEditor} from '../src/content/reference/editing'
import {prepareAnimatedHeadline} from '../src/content/reference/headline-animation'
import {renderReferenceMarkup} from '../src/content/reference/render'
import {safeReferenceMarkup} from '../src/content/reference/sanitize'

test('the localized homepage headline preserves its full text and saved choice for preview and visitors', () => {
  for (const locale of ['en', 'zh-Hant'] as const) {
    const site = defaults[locale]
    const page = preparePageContent(structuredClone(site.pages.find(page => page.slug === 'home')!), locale)
    const slots = describeEditorSlots(page, locale === 'zh-Hant')
    const candidates = Object.keys(slots).filter(key => slots[key].supportsHeadlineEffects)
    assert.equal(candidates.length, 1)
    const homepage = page as ContentPage
    const render = (document = homepage, preview = false) =>
      parseHTML(safeReferenceMarkup(renderReferenceMarkup(document, site.settings, locale, undefined, preview))).document
    assert.equal(render().querySelector('[data-headline-effect]'), null)

    const title = homepage.referenceContent!.entries.find(entry => entry.key === candidates[0])!
    title.value = locale === 'en' ? 'Meet our 👩🏽‍💻 team <today>' : '歡迎 👨‍👩‍👦 到訪 <今天>'
    for (const effect of ['typing', 'fade', 'rise'] as const) {
      title.animation = effect
      const saved = preparePageContent(page, locale) as ContentPage
      for (const preview of [false, true]) {
        const heading = render(saved, preview).querySelector('h1[data-headline-effect]')!
        assert.equal(heading.getAttribute('data-headline-effect'), effect)
        assert.equal(heading.textContent, title.value)
        assert.equal(heading.querySelector('.headline-type-source')?.textContent, title.value)
        assert.equal(heading.querySelectorAll('*').length, 1)
      }
      assert.equal(render({...saved,slug:'about'}).querySelector('[data-headline-effect]'), null)
    }
    assert.ok(Object.values(describeEditorSlots({...page, slug:'about'}, false)).every(slot => !slot.supportsHeadlineEffects))
    title.value = ' '
    assert.equal(render().querySelector('[data-headline-effect]'), null)
    const blankPreview = render(homepage, true).querySelector('h1[data-headline-effect]')!
    assert.equal(blankPreview.getAttribute('data-headline-effect'), 'rise')
    assert.equal(blankPreview.textContent.trim(), '')
    delete title.animation
    assert.equal(render(homepage, true).querySelector('[data-headline-effect]'), null)
  }
})

test('a formatted or multi-part headline remains intact, even if an old record requests typing', () => {
  const {markup,content} = bindReferenceEditor('<main><h1>A <em>formatted</em> headline</h1><h1>Second headline</h1></main>', 'complex')
  content.entries.forEach(entry => { entry.animation = 'typing' })
  assert.deepEqual(prepareAnimatedHeadline([markup], content), [markup])
})

test('only text records accept supported headline effects', () => {
  const {content} = bindReferenceEditor('<h1>Title</h1><a href="/en">Read</a>', 'options')
  const text = content.entries.find(entry => entry.kind === 'text')!
  const link = content.entries.find(entry => entry.kind === 'link')!
  for (const animation of ['typing', 'fade', 'rise']) {
    assert.equal(validateReferenceEditor({...content, entries:[{...text, animation}]}), true)
  }
  assert.match(String(validateReferenceEditor({...content, entries:[{...text, animation:'loop'}]})), /invalid text animation/)
  assert.match(String(validateReferenceEditor({...content, entries:[{...link, animation:'typing'}]})), /invalid text animation/)
})
