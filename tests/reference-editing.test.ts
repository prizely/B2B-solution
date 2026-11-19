import {test} from 'node:test'
import assert from 'node:assert/strict'
import {parseHTML} from 'linkedom'
import {bindReferenceEditor} from '../src/content/reference/bind-editor'
import {applyReferenceEditor,hasReferenceEditorTokens,validateReferenceEditor,type ReferenceEditorValue} from '../src/content/reference/editing'

test('empty text fields remain editable without showing placeholder content', () => {
  const source = '<h1 data-editable-text="Headline"></h1><p data-editable-text="Introduction"></p>'
  const bound = bindReferenceEditor(source, 'blank')
  assert.deepEqual(bound.content.entries.map(entry => entry.value), ['', ''])
  const blank = parseHTML(applyReferenceEditor(bound.markup, bound.content)).document
  assert.equal(blank.querySelector('h1')?.textContent, '')
  assert.equal(blank.querySelector('p')?.textContent, '')
  bound.content.entries[0].value = 'Our own title'
  bound.content.entries[1].value = 'Our own introduction'
  const saved = bindReferenceEditor(bound.markup, 'blank', bound.content)
  const rendered = parseHTML(applyReferenceEditor(saved.markup, saved.content)).document
  assert.equal(rendered.querySelector('h1')?.textContent, 'Our own title')
  assert.equal(rendered.querySelector('p')?.textContent, 'Our own introduction')
})

test('reference editing preserves nested text, line breaks, rich formatting and table structure',()=>{
  const source='<section class="introductionBox"><h2> First<br><strong>second</strong> third </h2><p>Read <a href="/en/about"><em>our story</em></a>.</p><table><tbody><tr><td style="color:red">Cell</td></tr></tbody></table></section>'
  const bound=bindReferenceEditor(source,'home')
  assert.equal(validateReferenceEditor(bound.content,bound.markup),true)
  const first=bound.content.entries.find(entry=>entry.value==='First')!
  first.value='New first'
  const result=applyReferenceEditor(bound.markup,bound.content)
  const {document}=parseHTML(result)
  assert.equal(document.querySelector('h2')!.innerHTML,' New first<br><strong>second</strong> third ')
  assert.equal(document.querySelector('a em')!.textContent,'our story')
  assert.equal(document.querySelector('td')!.getAttribute('style'),'color:red')
  assert.equal(document.querySelectorAll('tbody tr td').length,1)
  assert.equal(document.querySelectorAll('section').length,1)
})

test('edited text and image attributes are escaped as content',()=>{
  const bound=bindReferenceEditor('<p>Original</p><img src="/photo.png" alt="Photo">')
  bound.content.entries.find(entry=>entry.kind==='text')!.value='<script>alert("literal")</script> & text'
  bound.content.entries.find(entry=>entry.kind==='image')!.alt='" onerror="alert(1)'
  const result=applyReferenceEditor(bound.markup,bound.content)
  const {document}=parseHTML(result)
  assert.equal(document.querySelectorAll('script').length,0)
  assert.equal(document.querySelector('p')!.textContent,'<script>alert("literal")</script> & text')
  assert.equal(document.querySelector('img')!.getAttribute('alt'),'" onerror="alert(1)')
  assert.equal(document.querySelector('img')!.hasAttribute('onerror'),false)
})

test('invalid links, image sources, duplicate keys and missing layout entries are rejected',()=>{
  const bound=bindReferenceEditor('<a href="/safe">Safe</a><img src="/safe.png">')
  const copy=()=>structuredClone(bound.content)
  const invalidLink=copy();invalidLink.entries.find(entry=>entry.kind==='link')!.value='javascript:alert(1)'
  assert.match(String(validateReferenceEditor(invalidLink,bound.markup)),/needs a site path/)
  assert.throws(()=>applyReferenceEditor(bound.markup,invalidLink),/needs a site path/)
  const invalidImage=copy();invalidImage.entries.find(entry=>entry.kind==='image')!.value='data:image/svg+xml,<svg>'
  assert.match(String(validateReferenceEditor(invalidImage,bound.markup)),/image URL/)
  const duplicate=copy();duplicate.entries.push({...duplicate.entries[0]})
  assert.match(String(validateReferenceEditor(duplicate,bound.markup)),/repeats an existing key/)
  const missing=copy();missing.entries.shift()
  assert.match(String(validateReferenceEditor(missing,bound.markup)),/missing the layout entry/)
  const unknown=copy();unknown.entries.push({key:'page:text-999',kind:'text',label:'Unused',value:'Unused'})
  assert.match(String(validateReferenceEditor(unknown,bound.markup)),/not present/)
  assert.match(String(validateReferenceEditor(bound.content,bound.markup+'{{refedit:broken}}')),/invalid editor token/)
  assert.match(String(validateReferenceEditor(bound.content,bound.markup+'{{refedit:')),/incomplete editor token/)
})

test('desktop and mobile image copies remain independently editable',()=>{
  const bound=bindReferenceEditor('<section class="bannerBox"><div class="web-asset"><img src="/same.png" alt="Desktop"></div><div class="mobile-asset"><img src="/same.png" alt="Mobile"></div></section>','banner')
  const images=bound.content.entries.filter(entry=>entry.kind==='image')
  assert.equal(images.length,2)
  assert.notEqual(images[0].key,images[1].key)
  assert.match(images[0].label,/Desktop/)
  assert.match(images[1].label,/Mobile/)
  images[1].value='/new-mobile.webp'
  const {document}=parseHTML(applyReferenceEditor(bound.markup,bound.content))
  assert.equal(document.querySelector('.web-asset img')!.getAttribute('src'),'/same.png')
  assert.equal(document.querySelector('.mobile-asset img')!.getAttribute('src'),'/new-mobile.webp')
})

test('binding skips settings placeholders, executable areas, SVG and CSS assets, and control link targets',()=>{
  const source='<header><a href="/{{brand}}">{{brand}}</a><img src="{{logoUrl}}" alt="{{brand}}"><p>© {{copyright}}</p></header><script>script text</script><style>style text</style><meta name="description" content="meta text"><svg><text>Diagram</text><path d="M0 0"></path></svg><a href="#tab1">Tab label</a><a href="javascript:void(0)">Open</a><a href="/reference/a.css">Stylesheet</a><link rel="stylesheet" href="/reference/b.css">'
  const bound=bindReferenceEditor(source,'shared')
  assert.deepEqual(bound.content.entries.map(entry=>entry.value),['Tab label','Open','Stylesheet'])
  const result=applyReferenceEditor(bound.markup,bound.content)
  assert.match(result,/src="\{\{logoUrl\}\}"/)
  assert.match(result,/© \{\{copyright\}\}/)
  assert.match(result,/<text>Diagram<\/text>/)
  assert.match(result,/href="#tab1"/)
  assert.match(result,/href="\/reference\/a.css"/)
})

test('persisted markup and content round-trip with stable scoped bindings',()=>{
  const source='<p>  Hello <strong>world</strong>! </p><a href="https://example.com">Visit</a><img src="/a.png" alt="A" title="Picture">'
  const first=bindReferenceEditor(source,'page_home')
  assert.deepEqual(bindReferenceEditor(source,'page_home'),first)
  const saved=JSON.parse(JSON.stringify(first)) as {markup:string;content:ReferenceEditorValue}
  assert.deepEqual(bindReferenceEditor(saved.markup,'page_home',saved.content),saved)
  assert.throws(()=>bindReferenceEditor(saved.markup,'page_home'),/already bound/)
  assert.equal(applyReferenceEditor(saved.markup,saved.content),source)
  assert.equal(hasReferenceEditorTokens(saved.markup),true)
  assert.equal(hasReferenceEditorTokens(source),false)
  const other=bindReferenceEditor(source,'shared_header')
  assert.notEqual(first.content.entries[0].key,other.content.entries[0].key)
})

test('unsupported captured link schemes stay outside the editable URL fields',()=>{
  const source='<a href="whatsapp://send?text=hello">Share</a><a href="tel:+1 202 555 0100">Call</a>'
  const bound=bindReferenceEditor(source)
  assert.deepEqual(bound.content.entries.filter(entry=>entry.kind==='link').map(entry=>entry.value),['tel:+1 202 555 0100'])
  assert.equal(applyReferenceEditor(bound.markup,bound.content),source)
})
