import {test} from 'node:test'
import assert from 'node:assert/strict'
import {contactSchema,allowedOrigin,sameSubmission} from '../src/lib/contact'
import {defaults} from '../src/content/fixtures'
import {validHref,mediaUrl} from '../src/content/model'
const valid={submissionId:'ac748f2d-052c-4a62-a252-dd238932b044',name:'Example',organisation:'Example school',email:'test@example.com',message:'A programme inquiry',source:'/en/contact',locale:'en',consent:true}
test('inquiry requires consent, identity, bounded input and empty honeypot',()=>{assert.ok(contactSchema.safeParse(valid).success);for(const extra of [{consent:false},{email:'bad'},{name:' '},{message:'x'.repeat(5001)},{website:'spam'},{locale:'xx'},{source:'https://other.test'},{solution:'bad'}])assert.equal(contactSchema.safeParse({...valid,...extra}).success,false)})
test('origin validation compares complete origins',()=>{assert.ok(allowedOrigin('https://school.test','https://school.test'));assert.equal(allowedOrigin('https://school.test.attacker.test','https://school.test'),false);assert.equal(allowedOrigin(null,'https://school.test'),false)})
test('idempotency only acknowledges the same submission',()=>{assert.ok(sameSubmission(valid,valid));assert.equal(sameSubmission(valid,{...valid,message:'Changed'}),false)})
test('content rejects executable links and media',()=>{for(const href of ['javascript:alert(1)','//attacker.test','data:text/html,hi']){assert.equal(validHref(href),false);assert.equal(mediaUrl(href),'')}assert.ok(validHref('/solutions'));assert.ok(mediaUrl('https://example.com/image.webp'))})
test('both language fixtures have identical routes and stable collection identifiers',()=>{assert.deepEqual(defaults.en.pages.map(p=>p.slug),defaults['zh-Hant'].pages.map(p=>p.slug));for(const collection of ['solutions','events','news','careers','milestones'] as const)assert.deepEqual(defaults.en[collection].map(p=>p.id),defaults['zh-Hant'][collection].map(p=>p.id));assert.equal(defaults.en.pages[0].sections[0].items.length,4)})
