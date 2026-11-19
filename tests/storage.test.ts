import {test} from 'node:test'
import assert from 'node:assert/strict'
import {defaults} from '../src/content/fixtures'
import {parseTemplate,templateSchema} from '../src/content/storage'
test('template fixtures support every editor group and survive JSON persistence',()=>{assert.ok(templateSchema.safeParse(defaults).success);assert.deepEqual(parseTemplate(JSON.stringify(defaults)),defaults)})
test('corrupt or incomplete browser data is rejected without crashing',()=>{for(const raw of ['{','null','{}',JSON.stringify({'zh-Hant':{settings:{ui:{}}},en:{settings:{ui:{}}}})])assert.equal(parseTemplate(raw),null)})
test('cleared optional media is valid and executable links are rejected',()=>{const data=structuredClone(defaults);data.en.settings.logoUrl='';assert.ok(templateSchema.safeParse(data).success);data.en.settings.nav.push({id:'example',title:'Example',href:'javascript:alert(1)'});assert.equal(templateSchema.safeParse(data).success,false)})
