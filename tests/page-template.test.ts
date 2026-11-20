import assert from 'node:assert/strict'
import {test} from 'node:test'
import type {CollectionBeforeValidateHook} from 'payload'
import {createTemplatePage} from '../src/cms/page-template'

type Args = Parameters<CollectionBeforeValidateHook>[0]
const context = {
  operation: 'create' as const,
  context: {},
  collection: {slug: 'pages'} as Args['collection'],
  req: {locale: 'en', i18n: {language: 'en'}} as Args['req'],
}

test('the first native Save Draft builds the selected layout with an empty address', async () => {
  // Payload sends an empty array field as the number 0 in the multipart _payload.
  // The page address is absent when the manager leaves it empty.
  for (const pageTemplate of ['illustrated', 'article']) {
    const data = {title: 'Partner information', _status: 'draft', sections: 0, pageTemplate}
    const result = await createTemplatePage({...context, data})
    assert.match(result.slug, /^partner-information-[a-f0-9]{8}$/)
    assert.equal(result.sections.length, 1)
    assert.match(result.sections[0].body, /data-editable-text="Headline">Partner information</)
    assert.equal(result.sections[0].body.includes('<img '), pageTemplate === 'illustrated')
  }
})

test('creating a page through the API without choosing a layout preserves the supplied fields', async () => {
  const data = {title: 'Existing import', slug: 'existing-import', sections: []}
  assert.deepEqual(await createTemplatePage({...context, data}), data)
})
