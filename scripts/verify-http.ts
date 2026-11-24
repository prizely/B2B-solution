import assert from 'node:assert/strict'
import {parseHTML} from 'linkedom'
const base=process.env.SERVER_URL||process.env.NEXT_PUBLIC_SERVER_URL||'http://127.0.0.1:3000'
for(const locale of ['zh-Hant','en']) {
  const old=await fetch(`${base}/${locale}/contact?from=footer`, {redirect:'manual'})
  assert.equal(old.status,308)
  const destination=new URL(old.headers.get('location')!,base)
  assert.equal(destination.pathname+destination.search+destination.hash,`/${locale}/about?from=footer#contact`)
  const {document}=parseHTML(await (await fetch(destination)).text())
  assert.ok(document.querySelector('main #contact [data-inquiry-slot], main #contact .contact-form'))
}
for(const locale of ['zh-Hant','en'])for(const path of ['','/about','/milestones','/careers','/solutions','/events','/news','/privacy']){
  const response=await fetch(`${base}/${locale}${path}`);const html=await response.text();assert.equal(response.status,200,`${locale}${path}`);assert.ok(!html.includes('"digest":"')&&!html.includes('Unable to load this page'),`${locale}${path}: render error`);assert.ok(html.includes(`lang="${locale}"`));console.log('PASS',locale+path)
}
for(const path of ['/robots.txt','/sitemap.xml','/api/health','/admin/login'])assert.equal((await fetch(base+path)).status,200,path)
const sitemap=await (await fetch(base+'/sitemap.xml')).text()
for(const locale of ['en','zh-Hant']){
  assert.ok(sitemap.includes(`/${locale}/about</loc>`))
  assert.ok(!sitemap.includes(`/${locale}/contact</loc>`))
}
for(const path of ['/api/inquiries','/api/users'])assert.equal((await fetch(base+path)).status,403,path)
const draft=await fetch(base+'/api/solutions?draft=true');assert.equal(draft.status,200)
assert.equal((await fetch(base+'/zh-Hant/missing')).status,404)
console.log('PASS: metadata, health, CMS login, private API access and missing page')
