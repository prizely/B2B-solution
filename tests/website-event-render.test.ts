import assert from 'node:assert/strict'
import {test} from 'node:test'
import {parseHTML} from 'linkedom'
import {preparePageContent, prepareSharedContent} from '../src/cms/reference-content'
import {defaults} from '../src/content/fixtures'
import type {ContentPage, Settings} from '../src/content/model'
import {renderReferenceMarkup} from '../src/content/reference/render'
import {safeReferenceMarkup} from '../src/content/reference/sanitize'
import {addWebsiteEventCards, websiteEventPage} from '../src/content/reference/website-events'

const event = {
  slug: 'robotics-day', title: 'Robotics <Lab> & {{refedit:test}}', body: 'First paragraph.\n\nA <script> is text.',
  summary: 'Build a prototype', photoAlt: 'Students & robots', date: '2026-11-19T00:00:00.000Z',
  photo: {id: 1, createdAt: '', updatedAt: '', url: '/api/media/file/photo.png',
    sizes: {card: {url: '/api/media/file/card.png'}, hero: {url: '/api/media/file/hero.png'}}},
}

for (const locale of ['en', 'zh-Hant'] as const) {
  const original = defaults[locale].pages.find(page => page.slug === 'events')!
  const listing = preparePageContent({...original}, locale) as ContentPage
  const settings = prepareSharedContent({...defaults[locale].settings}, locale) as Settings
  const doc = (page: ContentPage) => parseHTML(`<html><body>${safeReferenceMarkup(renderReferenceMarkup(page, settings, locale))}</body></html>`).document
  const translated = locale === 'en' ? event : {...event, title: '機械人工作坊', summary: '製作你的原型'}
  const eventURL = `/${locale}/events/robotics-day`

  test(`${locale} Events grid retains captured cards, filters and pagination alongside published CMS events`, () => {
    assert.equal(addWebsiteEventCards(listing, [], locale), listing)
    const before = doc(listing)
    const after = doc(addWebsiteEventCards(listing, [translated], locale))
    const cards = after.querySelectorAll('.albumList .cardList > li')
    assert.equal(cards.length, before.querySelectorAll('.albumList .cardList > li').length + 1)
    assert.equal(cards[0].querySelector('.title a')?.textContent, translated.title)
    assert.equal(cards[0].querySelector('.title a')?.getAttribute('href'), eventURL)
    assert.equal(cards[0].querySelector('img')?.getAttribute('src'), '/api/media/file/card.png')
    assert.equal(cards[0].getAttribute('data-event-year'), '2026-27')
    assert.deepEqual([...cards].slice(1).map(card => card.outerHTML), [...before.querySelectorAll('.albumList .cardList > li')].map(card => card.outerHTML))
    assert.equal(after.querySelector('.filterSection')?.outerHTML, before.querySelector('.filterSection')?.outerHTML)
    assert.equal(after.querySelector('.pagination')?.outerHTML, before.querySelector('.pagination')?.outerHTML)
  })

  test(`${locale} authored event uses the shared layout, localized detail and accessible media`, () => {
    const page = websiteEventPage(translated, locale, listing.sections[0].items)
    assert.equal(page.description, translated.summary)
    const detail = doc(page)
    assert.equal(detail.querySelector('h1')?.textContent, translated.title)
    assert.equal(detail.querySelector('.sectionText strong')?.textContent, translated.summary)
    assert.equal(detail.querySelector('.sectionText p:last-child')?.textContent, 'A <script> is text.')
    assert.equal(detail.querySelector('.event-photo img')?.getAttribute('alt'), translated.photoAlt)
    assert.equal(detail.querySelector('.event-photo img')?.getAttribute('src'), '/api/media/file/hero.png')
    assert.equal(detail.querySelector('.breadcrumb a')?.getAttribute('href'), `/${locale}/events`)
    assert.equal(detail.querySelector('.lang-social')?.getAttribute('href'), `/${locale === 'en' ? 'zh-Hant' : 'en'}/events/robotics-day`)
    assert.ok(detail.querySelector('header') && detail.querySelector('footer'))
  })
}

test('partial event draft can preview before photo, date and translations are complete', () => {
  const page = websiteEventPage({slug: 'partial'}, 'en', [])
  assert.equal(page.title, 'Untitled event')
  const html = renderReferenceMarkup(page, defaults.en.settings, 'en')
  assert.ok(!html.includes('class="event-photo"'))
  assert.ok(!html.includes('Invalid Date'))
})
