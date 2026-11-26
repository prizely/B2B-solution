import test from 'node:test'
import assert from 'node:assert/strict'
import {bindReferenceEditor} from '../src/content/reference/bind-editor'
import {starterPages, starterSharedLayout} from '../src/content/reference/template'
import {preparePageContent, prepareSharedContent} from '../src/cms/reference-content'
import {describeEditorSlots} from '../src/cms/reference-editor-labels'
import {referenceMarker} from '../src/content/reference/routes'
import type {ReferenceEditorValue} from '../src/content/reference/editing'

test('all editable slots in both starter languages have labels derived from their location on the page', () => {
  for (const locale of ['en', 'zh-Hant'] as const) {
    for (const page of starterPages(locale)) {
      const saved = preparePageContent({...page}, locale)
      const before = JSON.stringify(saved)
      const entries = (saved.referenceContent as ReferenceEditorValue).entries
      for (const chinese of [true, false]) {
        const slots = describeEditorSlots(saved, chinese)
        assert.deepEqual(Object.keys(slots).sort(), entries.map(entry => entry.key).sort(), page.slug)
        if (page.slug === 'home') {
          assert.ok(Object.values(slots).some(slot => slot.label === (chinese ? '主標題' : 'Headline')))
          assert.ok(Object.values(slots).some(slot => slot.label === (chinese ? '封面圖片' : 'Cover image')))
          const caption = locale === 'en' ? 'About us' : '關於我們'
          const label = entries.find(entry => entry.kind === 'text' && entry.value === caption)!
          const link = entries.find(entry => entry.kind === 'link' && entry.value.endsWith('/about'))!
          assert.equal(slots[label.key].label, caption + (chinese ? ' · 按鈕文字' : ' · Button text'))
          assert.equal(slots[link.key].label, caption + (chinese ? ' · 按鈕連結' : ' · Button link'))
        }
      }
      assert.equal(JSON.stringify(saved), before)
    }
    const shared = prepareSharedContent({ui: starterSharedLayout(locale)}, locale)
    const sections = Object.values(describeEditorSlots(shared, false)).map(slot => slot.section)
    assert.deepEqual([...new Set(sections)], ['Header and navigation', 'Footer'])
  }
})

test('existing records and nested lists retain their saved keys and readable labels after text edits', () => {
  const bound = bindReferenceEditor('<section><h2>Our services</h2><ul><li>Example</li><li>Another</li></ul></section>', 'old-page')
  bound.content.entries[0].value = 'Delivery options'
  const saved = {sections: [{eyebrow: referenceMarker, body: bound.markup}], referenceContent: bound.content}
  const slots = Object.values(describeEditorSlots(saved, false))
  assert.deepEqual(slots.map(slot => slot.label), ['Section heading', 'List item', 'List item (2)'])
  assert.ok(slots.every(slot => slot.section === 'Delivery options'))
  assert.ok(slots.every(slot => slot.showTextExcerpt))
})
