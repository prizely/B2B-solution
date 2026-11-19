import {test} from 'node:test'
import assert from 'node:assert/strict'
import {existsSync} from 'node:fs'
import {parseHTML} from 'linkedom'
import {defaults} from '../src/content/fixtures'
import {safeReferenceMarkup} from '../src/content/reference/sanitize'
import {referencePage,referencePath} from '../src/content/reference/routes'
import {renderReferenceMarkup} from '../src/content/reference/render'

test('reference markup keeps presentation but removes executable content and external form actions',()=>{
  const html=safeReferenceMarkup('<script>alert(1)</script><img src="/reference/photo.png" onerror="alert(1)"><a href="javascript:alert(1)">Link</a><form action="https://other.test" onsubmit="alert(1)"><input name="name"></form><iframe src="https://other.test" srcdoc="unsafe"></iframe>')
  assert.doesNotMatch(html,/<script|onerror|onsubmit|javascript:|action=|srcdoc=|https:\/\/other.test/)
  assert.match(html,/src="\/reference\/photo.png"/)
  assert.match(html,/data-local-form="true"/)
})

test('blank starter routes resolve locally in both languages without imported cases or contact details', () => {
  const routes = ['home', 'about', 'solutions', 'events', 'news', 'contact', 'privacy', 'careers', 'milestones']
  for (const locale of ['en', 'zh-Hant'] as const) {
    const site = defaults[locale]
    assert.deepEqual(site.pages.map(page => page.slug).sort(), [...routes].sort())
    for (const group of ['solutions', 'news', 'events', 'careers', 'milestones'] as const) assert.deepEqual(site[group], [])
    for (const key of ['brand', 'tagline', 'copyright', 'logoUrl', 'logoAlt', 'phone', 'email', 'address', 'mapUrl', 'whatsapp'] as const) assert.equal(site.settings[key], '')
    for (const page of site.pages) {
      assert.equal(referencePage(site, referencePath(page).split('/').filter(Boolean)), page)
      const html = renderReferenceMarkup(page, site.settings, locale)
      const {document} = parseHTML(html)
      assert.equal(parseHTML(safeReferenceMarkup(html)).document.querySelectorAll('img').length, 0)
      for (const paragraph of document.querySelectorAll('p')) assert.equal(paragraph.textContent?.trim(), '')
      assert.equal(page.description, '')
      assert.doesNotMatch(html, /trumptech\.com|尊科|plan4teach/i)
      for (const anchor of document.querySelectorAll('a[href]')) {
        const href = anchor.getAttribute('href') || ''
        assert.ok(!href || href.startsWith('#') || /^\/(?!\/)/.test(href), href)
      }
      for (const image of document.querySelectorAll('img[src]')) {
        const src = image.getAttribute('src')
        if (src) assert.ok(src.startsWith('/') && existsSync('public' + src), src)
        assert.doesNotMatch(src || '', /\/reference\/assets\//)
      }
    }
  }
})
