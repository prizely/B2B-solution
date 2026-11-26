import assert from 'node:assert/strict'
import test from 'node:test'
import {parseHTML} from 'linkedom'
import {buildEditorCanvas} from '../src/cms/editor-canvas-document'
import {preparePageContent} from '../src/cms/reference-content'
import {describeEditorSlots} from '../src/cms/reference-editor-labels'
import {defaults} from '../src/content/fixtures'
import type {ContentPage} from '../src/content/model'

function fixture(slug: string, body?: string, locale: 'en' | 'zh-Hant' = 'en') {
  const page = structuredClone(defaults[locale].pages.find(page => page.slug === slug)!)
  if (body) page.sections[0].body = body
  return preparePageContent(page, locale) as ContentPage
}

test('empty heading and cover remain selectable, labeled and isolated to the editor', () => {
  for (const locale of ['en', 'zh-Hant'] as const) {
    const page = fixture('home', undefined, locale)
    const slots = describeEditorSlots(page, locale === 'zh-Hant')
    const {document} = parseHTML(buildEditorCanvas(page, defaults[locale].settings, locale, undefined, slots))
    const heading = document.querySelector('h1 [data-canvas-slot]')!
    assert.equal(heading.getAttribute('data-placeholder'), locale === 'en' ? 'Headline' : '主標題')
    assert.equal(heading.textContent, '')
    const cover = document.querySelector('.starter-photo img')!
    assert.equal(cover.hasAttribute('src'), false)
    assert.ok(cover.hasAttribute('data-canvas-slot'))
    assert.ok(cover.parentElement?.getAttribute('data-placeholder'))
    assert.equal(document.querySelector('a[href]'), null)
    assert.equal(document.querySelectorAll('link[href="/reference/integration.css"]').length, 1)
    assert.equal(document.querySelectorAll('link[href="/editor-canvas.css"]').length, 1)
    assert.match(document.querySelector('meta[http-equiv]')!.getAttribute('content')!, /default-src 'none'/)
    assert.equal(document.querySelector('header')!.getAttribute('data-canvas-owner'), 'settings')
    assert.ok(!page.sections[0].body!.includes('data-canvas-'))
    assert.equal(page.referenceContent!.entries.find(entry => entry.kind === 'image')!.value, '')
  }
})

test('binding identity survives repeated text and shared keys across the combined About and Contact page', () => {
  const about = fixture('about', '<main><section><h1>Same</h1><p>Same</p></section></main>')
  const contact = fixture('contact', '<main><h1>Same</h1><div data-inquiry-slot></div></main>')
  for (const [active, other] of [[about, contact], [contact, about]]) {
    const {document} = parseHTML(buildEditorCanvas(active, defaults.en.settings, 'en', other))
    const editable = [...document.querySelectorAll('[data-canvas-slot]')]
    assert.equal(editable.length, active.referenceContent!.entries.length)
    assert.equal(new Set(editable.map(el => el.getAttribute('data-canvas-slot'))).size, editable.length)
    assert.ok(editable.every(el => Boolean(el.closest('#contact')) === (active.slug === 'contact')))
    assert.equal(document.querySelectorAll('[data-canvas-owner="other"]').length, 1)
    assert.equal(document.querySelector('[data-inquiry-slot] .contact-form')?.getAttribute('data-canvas-owner'), 'settings')
    assert.equal(document.querySelector('.contact-form input:not([disabled])'), null)
  }
})

test('only trusted binding markers survive and public actions are inert', () => {
  const page = fixture('about', '<main data-canvas-owner="settings"><p>Copy</p><span data-canvas-slot="page-0:text-1"></span><a href="/en">Read</a><iframe src="https://www.youtube.com/embed/1"></iframe><script>test()</script></main>')
  const {document} = parseHTML(buildEditorCanvas(page, defaults.en.settings, 'en'))
  assert.equal(document.querySelectorAll('[data-canvas-slot="page-0:text-1"]').length, 1)
  assert.equal(document.querySelector('main')?.hasAttribute('data-canvas-owner'), false)
  assert.equal(document.querySelector('script,iframe,a[href],button:not([disabled])'), null)
  assert.equal(document.querySelector('[data-kind="link"] [data-kind="text"]')?.textContent, 'Read')
})

test('shared ownership follows the source record, including widgets and an article with its own header', () => {
  const page = fixture('news', '<article><header><h1>Article title</h1></header></article>')
  const settings = {...defaults.en.settings, ui: {...defaults.en.settings.ui, referenceWidgets: '<aside class="visit-us">Visit</aside>'}}
  const {document} = parseHTML(buildEditorCanvas(page, settings, 'en'))
  assert.equal(document.querySelector('article header [data-canvas-slot]')?.textContent, 'Article title')
  assert.equal(document.querySelector('.visit-us')?.getAttribute('data-canvas-owner'), 'settings')
})
