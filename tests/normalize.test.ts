import {test} from 'node:test'
import assert from 'node:assert/strict'
import {normalize} from '../src/content/normalize'
test('CMS null collections and optional strings are safe for public rendering',()=>{assert.deepEqual(normalize({social:null,gallery:null,school:null,category:null}),{social:[],gallery:[],school:'',category:''})})
test('calendar dates use Hong Kong time without interpreting UI label keys as dates',()=>{assert.deepEqual(normalize({date:'2026-10-31T16:00:00.000Z',ui:{date:'日期'}}),{date:'2026-11-01',ui:{date:'日期'}})})
test('populated media and related records map to the view model',()=>{assert.deepEqual(normalize({id:42,image:{id:3,url:'/api/media/file/test.png'},related:[{id:5},6]}),{id:'42',image:{id:'3',url:'/api/media/file/test.png'},imageUrl:'/api/media/file/test.png',related:['5','6']})})
