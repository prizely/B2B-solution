import assert from 'node:assert/strict'
import {test} from 'node:test'
import {exitPreviewDestination, isPreviewCollection, previewDestination} from '../src/content/preview-path'

test('preview opens the public address in the selected language', () => {
  for (const locale of ['en', 'zh-Hant'] as const) {
    assert.equal(previewDestination('pages', locale, 'news--85'), `/${locale}/news/85`)
    assert.equal(previewDestination('pages', locale, 'home'), `/${locale}`)
    assert.equal(previewDestination('pages', locale, 'contact'), `/${locale}/about#contact`)
    assert.equal(previewDestination('site-settings', locale), `/${locale}`)
    assert.equal(previewDestination('website-events', locale, 'robotics-day'), `/${locale}/events/robotics-day`)
    assert.equal(previewDestination('solutions', locale, 'lego'), `/${locale}/solutions/lego`)
  }
})

test('preview only accepts supported collections and saved document addresses', () => {
  assert.equal(isPreviewCollection('website-events'), true)
  assert.equal(isPreviewCollection('users'), false)
  assert.equal(isPreviewCollection(null), false)
  assert.equal(previewDestination('website-events', 'en', ''), null)
  assert.equal(previewDestination('website-events', 'en', '..'), null)
  assert.equal(previewDestination('website-events', 'en', 'private/page'), null)
})

test('leaving preview retains nested public URLs and the selected locale', () => {
  assert.equal(exitPreviewDestination('en', 'news/85'), '/en/news/85')
  assert.equal(exitPreviewDestination('zh-Hant', 'events/robotics-day'), '/zh-Hant/events/robotics-day')
  assert.equal(exitPreviewDestination('en', ''), '/en')
  assert.equal(exitPreviewDestination('zh-Hant', 'events/%E6%98%A5'), '/zh-Hant/events/%E6%98%A5')
  for (const path of ['//example.com', '../private', 'x/%2e%2e', 'a/%2Fb', '%']) {
    assert.equal(exitPreviewDestination('en', path), '/en')
  }
})
