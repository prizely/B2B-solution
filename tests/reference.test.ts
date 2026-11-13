import {test} from 'node:test'
import assert from 'node:assert/strict'
import {existsSync} from 'node:fs'
import {parseHTML} from 'linkedom'
import {defaults} from '../src/content/fixtures'
import {safeReferenceMarkup} from '../src/content/reference/sanitize'
import {referencePage,referencePath} from '../src/content/reference/routes'
import snapshot from '../src/content/reference/pages.json'

test('reference markup keeps presentation but removes executable content and external form actions',()=>{
  const html=safeReferenceMarkup('<script>alert(1)</script><img src="/reference/photo.png" onerror="alert(1)"><a href="javascript:alert(1)">Link</a><form action="https://other.test" onsubmit="alert(1)"><input name="name"></form><iframe src="https://other.test" srcdoc="unsafe"></iframe>')
  assert.doesNotMatch(html,/<script|onerror|onsubmit|javascript:|action=|srcdoc=|https:\/\/other.test/)
  assert.match(html,/src="\/reference\/photo.png"/)
  assert.match(html,/data-local-form="true"/)
})

test('captured routes, stylesheets and image assets resolve locally',()=>{
  for(const source of snapshot.pages){
    const locale=source.locale as 'zh-Hant'|'en'
    const page=referencePage(defaults[locale],source.path.split('/').slice(2))
    assert.ok(page,source.path)
    assert.ok(referencePage(defaults[locale],source.path.split('/').slice(2).map(decodeURIComponent)),source.path+' decoded')
    assert.ok(referencePage(defaults[locale],referencePath(page).split('/').filter(Boolean)),source.path)
    for(const path of source.styles)assert.ok(existsSync(`public${path}`),path)
    const {document}=parseHTML(source.header+source.html+source.footer)
    if(document.querySelector('.openForm'))assert.ok(document.querySelector('.formBookingBox [data-inquiry-slot]'),source.path+' enquiry dialog')
    for(const image of document.querySelectorAll('img')){
      const src=image.getAttribute('src')
      if(src?.startsWith('/reference/'))assert.ok(existsSync(`public${src}`),src)
    }
  }
  const home=referencePage(defaults.en,[])!
  assert.equal(parseHTML(home.sections[0].body!).document.querySelectorAll('.bannerList>.item').length,4)
})
