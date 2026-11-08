import assert from 'node:assert/strict'
const base=process.env.SERVER_URL||process.env.NEXT_PUBLIC_SERVER_URL||'http://127.0.0.1:3000'
for(const locale of ['zh-Hant','en'])for(const path of ['','/about','/milestones','/careers','/careers/stem-educator','/solutions','/solutions/stem-programme','/events','/events/stem-workshop','/news','/news/learning-notes','/contact','/privacy']){
  const response=await fetch(`${base}/${locale}${path}`);const html=await response.text();assert.equal(response.status,200,`${locale}${path}`);assert.ok(!html.includes('"digest":"')&&!html.includes('Unable to load this page'),`${locale}${path}: render error`);assert.ok(html.includes(`lang="${locale}"`));console.log('PASS',locale+path)
}
for(const path of ['/robots.txt','/sitemap.xml','/api/health','/admin/login'])assert.equal((await fetch(base+path)).status,200,path)
for(const path of ['/api/inquiries','/api/users'])assert.equal((await fetch(base+path)).status,403,path)
const draft=await fetch(base+'/api/solutions?draft=true');assert.equal(draft.status,200)
assert.equal((await fetch(base+'/zh-Hant/missing')).status,404)
console.log('PASS: metadata, health, CMS login, private API access and missing page')
