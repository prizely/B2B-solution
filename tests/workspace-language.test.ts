import assert from 'node:assert/strict'
import {test} from 'node:test'
import {NextRequest} from 'next/server'
import {proxy} from '../src/proxy'

test('switching workspace language sets the interface and opens the same view in that translation', () => {
  for (const [selection, interfaceLanguage] of [['en', 'en'], ['zh-Hant', 'zh-TW']]) {
    const request = new NextRequest(`http://localhost/admin/collections/pages/7?locale=en&tab=versions&workspaceLanguage=${selection}`)
    const response = proxy(request)
    assert.equal(response.status, 303)
    assert.equal(response.headers.get('location'), `http://localhost/admin/collections/pages/7?locale=${selection}&tab=versions`)
    assert.equal(response.cookies.get('payload-lng')?.value, interfaceLanguage)
    assert.match(response.headers.get('cache-control')!, /no-store/)
  }
})

test('opening another content translation or public page leaves the interface preference alone', () => {
  for (const path of ['/admin?locale=zh-Hant', '/admin?workspaceLanguage=invalid', '/en/about?workspaceLanguage=zh-Hant']) {
    const response = proxy(new NextRequest('http://localhost' + path))
    assert.equal(response.headers.get('location'), null)
    assert.equal(response.cookies.has('payload-lng'), false)
  }
})
