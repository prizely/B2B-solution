import {test} from 'node:test'
import assert from 'node:assert/strict'
import {parseHTML} from 'linkedom'
import {ValidationError, type CollectionBeforeValidateHook} from 'payload'
import {preparePageContent, prepareReferencePage, prepareReferenceSettings, prepareSharedContent} from '../src/cms/reference-content'
import {applyReferenceEditor, validateReferenceEditor, type ReferenceEditorValue} from '../src/content/reference/editing'
import snapshot from '../src/content/reference/pages.json'

type Document = Record<string, unknown>
type Section = {id: string; eyebrow?: string; body: string; items: unknown[]}
const page = () => ({
  id: 12, slug: 'home', title: 'Page title', description: 'Metadata',
  sections: [
    {id: 'ordinary', body: 'Ordinary content', items: []},
    {id: 'layout-a', eyebrow: 'trumptech-reference', body: '<section class="hero" style="color:#123456"><style>.hero{color:#123456}</style><h1>Hello <strong>school</strong></h1><a href="/en/contact">Contact us</a></section>', items: [{id: 'css-a', href: '/reference/site.css'}]},
    {id: 'layout-b', eyebrow: 'trumptech-reference', body: '<section class="gallery"><img class="wide" src="/reference/school.webp" alt="School" title="Classroom"><p>Discover learning</p></section>', items: [{id: 'css-b', href: '/reference/gallery.css'}]},
  ],
})
const settings = () => ({
  id: 3, brand: 'Trumptech', logoUrl: '/brand.webp', logoAlt: 'Our brand', copyright: 'Updated copyright', background: '#FFFFFF', primary: '#6ACDDE',
  ui: {
    referenceMode: 'true', submit: 'Send inquiry', consentError: 'Please consent', hiddenVisitorLabel: 'Preserve this label',
    referenceHeader: '<header class="original"><style>.logo{color:#6ACDDE}</style><div class="logo"><a href="/zh-Hant"><img class="logo-image" src="/old.png" alt="Old logo" title="Old brand"></a></div><nav><a href="/en/contact"><span>Contact</span> us</a></nav><a class="lang-social" href="/zh-Hant">繁</a></header>',
    referenceFooter: '<footer><div class="left tt-p"><a href="/en/contact"><strong>Contact Us</strong></a><a href="/en/privacy">Privacy Policy</a> Trumptech Digital Education Services Ltd. © All rights reserved 2026 </div><div class="right"><img src="/badge.png" alt="Award" title="Award badge"></div></footer>',
    referenceWidgets: '<div class="footer-widget"><a href="https://example.org/contact"><img src="/whatsapp.png" alt="WhatsApp" title="Contact us"></a></div>',
  },
})
const content = (document: Document) => document.referenceContent as ReferenceEditorValue
const sections = (document: Document) => document.sections as Section[]
const ui = (document: Document) => document.ui as Record<string, string>
const joinedPage = (document: Document) => sections(document).filter(section => section.eyebrow === 'trumptech-reference').map(section => section.body).join('\n')
const joinedShared = (document: Document) => ['referenceHeader', 'referenceFooter', 'referenceWidgets'].map(key => ui(document)[key] || '').join('\n')
const pageHook = (data: Document, originalDoc?: Document, locale = 'en') => prepareReferencePage({data, originalDoc, req: {locale}} as Parameters<CollectionBeforeValidateHook>[0]) as Document
const settingsHook = (data: Document, originalDoc?: Document, locale = 'en') => prepareReferenceSettings({data, originalDoc, req: {locale}} as Parameters<CollectionBeforeValidateHook>[0]) as Document
const isReferenceError = (error: unknown) => error instanceof ValidationError && error.data?.errors[0]?.path === 'referenceContent'

test('all marker bodies bind independently and preserve section data and layout', () => {
  const original = page()
  const snapshot = structuredClone(original)
  const prepared = preparePageContent(original, 'en')
  assert.deepEqual(original, snapshot, 'migration helper must not mutate its input')
  assert.deepEqual(sections(prepared)[0], original.sections[0])
  for (const [index, section] of sections(prepared).entries()) {
    assert.equal(section.id, original.sections[index].id)
    assert.deepEqual(section.items, original.sections[index].items)
  }
  assert.ok(content(prepared).entries.some(entry => entry.key.startsWith('page-0:')))
  assert.ok(content(prepared).entries.some(entry => entry.key.startsWith('page-1:')))
  assert.equal(validateReferenceEditor(content(prepared), joinedPage(prepared)), true)
  const rendered = applyReferenceEditor(joinedPage(prepared), content(prepared))
  const {document} = parseHTML(rendered)
  assert.equal(document.querySelector('.hero')?.getAttribute('style'), 'color:#123456')
  assert.equal(document.querySelector('style')?.textContent, '.hero{color:#123456}')
  assert.equal(document.querySelector('h1 strong')?.textContent, 'school')
  assert.equal(document.querySelector('img.wide')?.getAttribute('src'), '/reference/school.webp')
})

test('combined existing content preserves edits and validates each bound part with its subset', () => {
  const prepared = preparePageContent(page(), 'en')
  const edited = structuredClone(content(prepared))
  edited.entries.find(entry => entry.kind === 'text')!.value = 'A new school title'
  edited.entries.find(entry => entry.kind === 'image')!.alt = 'Edited accessible image description'
  const saved = preparePageContent({...prepared, referenceContent: edited}, 'en')
  assert.deepEqual(content(saved), edited)
  assert.equal(joinedPage(saved), joinedPage(prepared))
  const rendered = applyReferenceEditor(joinedPage(saved), content(saved))
  assert.match(rendered, /A new school title/)
  assert.match(rendered, /Edited accessible image description/)
})

test('title-only and editor-only page saves preserve the existing layout and edits', () => {
  const previous = preparePageContent(page(), 'en')
  content(previous).entries[0].value = 'Previously edited'
  const titleOnly = pageHook({title: 'New metadata title'}, previous)
  assert.equal(titleOnly.title, 'New metadata title')
  assert.deepEqual(content(titleOnly), content(previous))
  assert.deepEqual(titleOnly.sections, previous.sections)
  const edited = structuredClone(content(previous))
  edited.entries[0].value = 'An editor update'
  const editorOnly = pageHook({referenceContent: edited}, previous)
  assert.deepEqual(content(editorOnly), edited)
  assert.deepEqual(editorOnly.sections, previous.sections)
  assert.equal('title' in editorOnly, false, 'do not replace unrelated submitted fields')
})

test('raw imports bind through the save hook without requiring a migration first', () => {
  const previous = page()
  const saved = pageHook({description: 'New search description'}, previous)
  assert.equal(saved.description, 'New search description')
  assert.match(joinedPage(saved), /\{\{refedit:page-0:/)
  assert.equal(validateReferenceEditor(content(saved), joinedPage(saved)), true)
})

test('reference validation reports unsafe, missing, duplicate and orphan entries as field errors', () => {
  const prepared = preparePageContent(page(), 'en')
  const unsafe = structuredClone(content(prepared))
  unsafe.entries.find(entry => entry.kind === 'link')!.value = 'javascript:alert(1)'
  const missing = structuredClone(content(prepared))
  missing.entries.shift()
  const duplicate = structuredClone(content(prepared))
  duplicate.entries.push({...duplicate.entries[0]})
  const orphan = structuredClone(content(prepared))
  orphan.entries.push({key: 'page-9:text-1', kind: 'text', label: 'Unused', value: 'Orphan'})
  for (const referenceContent of [unsafe, missing, duplicate, orphan, {version: 2, entries: []}, {version: 1, entries: 'bad'}]) {
    assert.throws(() => pageHook({referenceContent}, prepared), isReferenceError)
  }
  assert.throws(() => preparePageContent({...prepared, referenceContent: null}, 'en'), isReferenceError)
  const malformed = structuredClone(prepared)
  sections(malformed)[1].body += '{{refedit:incomplete'
  assert.throws(() => preparePageContent(malformed, 'en'), isReferenceError)
})

test('edited text is data and remains escaped when applied', () => {
  const prepared = preparePageContent(page(), 'en')
  content(prepared).entries.find(entry => entry.kind === 'text')!.value = '<img src=x onerror=alert(1)>'
  const saved = pageHook({referenceContent: content(prepared)}, prepared)
  const rendered = applyReferenceEditor(joinedPage(saved), content(saved))
  assert.match(rendered, /&lt;img src=x onerror=alert\(1\)&gt;/)
  assert.equal(parseHTML(rendered).document.querySelectorAll('img').length, 1)
})

test('shared placeholders control logo, home, language and copyright without flattening nodes', () => {
  const original = settings()
  const snapshot = structuredClone(original)
  const prepared = prepareSharedContent(original, 'en')
  assert.deepEqual(original, snapshot)
  assert.equal(prepared.background, '#FFFFFF')
  assert.equal(prepared.primary, '#6ACDDE')
  assert.equal(ui(prepared).submit, 'Send inquiry')
  assert.equal(ui(prepared).hiddenVisitorLabel, 'Preserve this label')
  const header = parseHTML(ui(prepared).referenceHeader).document
  assert.equal(header.querySelector('.logo a')?.getAttribute('href'), '{{homeUrl}}')
  assert.equal(header.querySelector('.logo img')?.getAttribute('src'), '{{logoUrl}}')
  assert.equal(header.querySelector('.logo img')?.getAttribute('alt'), '{{logoAlt}}')
  assert.equal(header.querySelector('.logo img')?.getAttribute('title'), '{{brand}}')
  assert.equal(header.querySelector('.lang-social')?.getAttribute('href'), '{{alternateUrl}}')
  assert.equal(header.querySelector('style')?.textContent, '.logo{color:#6ACDDE}')
  const rendered = applyReferenceEditor(joinedShared(prepared), content(prepared))
  const footer = parseHTML(rendered).document.querySelector('footer')!
  assert.equal(footer.querySelector('.left a strong')?.textContent, 'Contact Us')
  assert.equal(footer.querySelectorAll('.left a').length, 2)
  assert.match(footer.textContent || '', /\{\{copyright\}\}/)
  assert.doesNotMatch(rendered, /Digital Education Services Ltd\./)
  assert.deepEqual(new Set(content(prepared).entries.map(entry => entry.key.split(':')[0])), new Set(['shared-header', 'shared-footer', 'shared-widgets']))
  assert.equal(validateReferenceEditor(content(prepared), joinedShared(prepared)), true)
})

test('partial settings saves preserve hidden UI labels and shared editor changes', () => {
  const previous = prepareSharedContent(settings(), 'en')
  content(previous).entries.find(entry => entry.kind === 'text')!.value = 'Edited contact label'
  const saved = settingsHook({brand: 'Updated brand', ui: {submit: 'Submit request'}}, previous)
  assert.equal(saved.brand, 'Updated brand')
  assert.equal(ui(saved).submit, 'Submit request')
  assert.equal(ui(saved).consentError, 'Please consent')
  assert.equal(ui(saved).hiddenVisitorLabel, 'Preserve this label')
  assert.equal(ui(saved).referenceHeader, ui(previous).referenceHeader)
  assert.deepEqual(content(saved), content(previous))
  const editorOnly = settingsHook({referenceContent: content(previous)}, previous)
  assert.deepEqual(ui(editorOnly), ui(previous))
  assert.deepEqual(content(editorOnly), content(previous))
})

test('page locale maps round trip separately without resetting another language', () => {
  const input = {id: 12, title: {'zh-Hant': '中文', en: 'English'}, sections: {'zh-Hant': page().sections, en: page().sections}}
  const zh = preparePageContent(input, 'zh-Hant')
  const zhContent = (zh.referenceContent as Record<string, ReferenceEditorValue>)['zh-Hant']
  zhContent.entries[0].value = '已編輯中文'
  const both = preparePageContent(zh, 'en')
  assert.deepEqual((both.referenceContent as Document)['zh-Hant'], zhContent)
  assert.notDeepEqual((both.referenceContent as Document).en, zhContent)
  const roundtrip = preparePageContent(both, 'zh-Hant')
  assert.deepEqual(roundtrip, both)
  assert.deepEqual((roundtrip.sections as Document).en, (both.sections as Document).en)
  assert.deepEqual(roundtrip.title, input.title)
})

test('shared localized maps preserve labels and content for each language', () => {
  const input = {brand: {'zh-Hant': '品牌', en: 'Brand'}, ui: {'zh-Hant': {...settings().ui, submit: '送出'}, en: settings().ui}}
  const en = prepareSharedContent(input, 'en')
  const enContent = (en.referenceContent as Record<string, ReferenceEditorValue>).en
  enContent.entries.find(entry => entry.kind === 'text')!.value = 'English edit'
  const both = prepareSharedContent(en, 'zh-Hant')
  assert.equal(((both.ui as Document)['zh-Hant'] as Document).submit, '送出')
  assert.equal(((both.ui as Document).en as Document).hiddenVisitorLabel, 'Preserve this label')
  assert.deepEqual((both.referenceContent as Document).en, enContent)
  assert.deepEqual(prepareSharedContent(both, 'en'), both)
})

test('locale all writes report a clear field error; single-locale restores retain edits', () => {
  const prepared = preparePageContent(page(), 'en')
  content(prepared).entries[0].value = 'Restored version text'
  const restored = pageHook(prepared, preparePageContent(page(), 'en'))
  assert.deepEqual(content(restored), content(prepared))
  assert.throws(() => pageHook({title: 'All locale save'}, prepared, 'all'), error => isReferenceError(error) && (error as ValidationError).data.errors[0].message.includes('one locale at a time'))
  assert.throws(() => settingsHook({brand: 'All locale save'}, prepareSharedContent(settings(), 'en'), 'all'), isReferenceError)
})

test('ordinary pages and settings pass through unchanged', () => {
  const ordinary = {title: 'A simple page', sections: [{eyebrow: 'ordinary', body: 'Text'}], referenceContent: 'not used'}
  const ordinarySettings = {brand: 'Brand', ui: {submit: 'Send'}}
  assert.equal(preparePageContent(ordinary, 'all'), ordinary)
  assert.equal(prepareSharedContent(ordinarySettings, 'all'), ordinarySettings)
  assert.deepEqual(pageHook({title: 'Title'}, ordinary), {title: 'Title'})
  assert.deepEqual(settingsHook({brand: 'New brand'}, ordinarySettings), {brand: 'New brand'})
})

test('captured layouts prepare and round trip without losing imported values', () => {
  for (const captured of snapshot.pages) {
    const imported = {slug: captured.slug, sections: [{id: 'imported', eyebrow: 'trumptech-reference', body: captured.html, items: captured.styles.map(href => ({href}))}]}
    const prepared = preparePageContent(imported, captured.locale)
    assert.equal(validateReferenceEditor(content(prepared), joinedPage(prepared)), true, `${captured.locale}/${captured.slug}`)
    assert.deepEqual(preparePageContent(prepared, captured.locale), prepared)
    if (captured.slug === 'home') {
      const shared = prepareSharedContent({ui: {referenceMode: 'true', referenceHeader: captured.header, referenceFooter: captured.footer, referenceWidgets: captured.widgets, submit: 'Retained visitor label'}}, captured.locale)
      assert.equal(validateReferenceEditor(content(shared), joinedShared(shared)), true)
      assert.deepEqual(prepareSharedContent(shared, captured.locale), shared)
      assert.equal(ui(shared).submit, 'Retained visitor label')
      assert.match(ui(shared).referenceFooter, /\{\{copyright\}\}/)
    }
  }
})
