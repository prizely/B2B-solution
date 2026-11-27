import assert from 'node:assert/strict'
import test from 'node:test'
import type {FormState} from 'payload'
import {createPageChangeHistory, pageFieldsSignature} from '../src/cms/page-change-history'
import {createPageDraftQueue} from '../src/cms/page-draft-queue'

test('typing groups end on a pause, a new field, or an explicit save', () => {
  const history = createPageChangeHistory()
  const page = (title: string, description = '') => ({title: {value: title}, description: {value: description}})
  history.observe(page(''), false, 0)
  history.observe(page('A'), true, 50)
  history.observe(page('AB'), true, 100)
  history.observe(page('ABC'), true, 2000)
  history.checkpoint()
  history.observe(page('ABCD'), true, 2010)
  history.observe(page('ABCD','Edited'), true, 2020)
  let state: FormState = page('ABCD','Edited')
  for (const expected of ['ABCD', 'ABC', 'AB', '']) {
    state = history.undo(state)!
    history.observe(state, true)
    assert.equal(state.title.value, expected)
    assert.equal(state.description.value, '')
  }
  assert.equal(history.canUndo(), false)
})

test('Undo survives autosave and writes the restoration after an in-flight draft', async () => {
  const history = createPageChangeHistory()
  let state: FormState = {title: {value: 'Original'}, updatedAt: {value: 'first'}}
  const saved: unknown[] = []
  let release!: () => void
  const inFlight = new Promise<void>(resolve => { release = resolve })
  const queue = createPageDraftQueue(async () => { saved.push(state.title.value); await inFlight; return true })
  function observe(modified: boolean) {
    queue.observe(pageFieldsSignature(state), modified)
    history.observe(state, modified)
  }
  observe(false)
  state = {...state, title: {value: 'Edited'}}
  observe(true)
  const writing = queue.flush()
  state = {...state, updatedAt: {value: 'latest'}, title: {...state.title, initialValue: 'Edited'}}
  observe(false)
  assert.equal(history.canUndo(), true)
  state = history.undo(state)!
  assert.equal(state.updatedAt.value, 'latest')
  assert.equal(state.title.initialValue, 'Edited')
  assert.equal(state.title.isModified, true)
  observe(true)
  release()
  assert.ok(await writing)
  assert.deepEqual(saved, ['Edited', 'Original'])
  assert.equal(history.canUndo(), false)
})

test('the canvas distinguishes text, effect choices and each image selection inside its JSON field', () => {
  const make = (text: string, effect: string, image: string): FormState => ({referenceContent: {value: {version: 1, entries: [
    {key:'hero:text-1', kind:'text', value:text, animation:effect}, {key:'hero:image-1', kind:'image', value:image},
  ]}}})
  const expected = [make('','typing',''), make('AB','typing',''), make('AB','fade',''), make('AB','rise',''),
    make('AB','rise','/a.jpg'), make('AB','rise','/b.jpg')]
  const history = createPageChangeHistory()
  history.observe(expected[0], false)
  history.observe(make('A','typing',''), true)
  for (const edit of expected.slice(1)) history.observe(edit, true)
  let state = expected.at(-1)!
  for (const original of expected.slice(0,-1).reverse()) {
    state = history.undo(state)!
    assert.deepEqual(state.referenceContent.value, original.referenceContent.value)
  }
  assert.equal(history.canUndo(), false)
})

test('section removal and insertion restore the row IDs, subfields and native submission flag', () => {
  const a: FormState = {sections: {rows: [{id:'a'}], value:1, disableFormData:true}, 'sections.0.title': {value:'First'}}
  const b: FormState = {sections: {rows: [], value:0, disableFormData:false}}
  const history = createPageChangeHistory()
  history.observe(a,false)
  history.observe(b,true)
  history.observe(a,true)
  const empty = history.undo(a)!
  assert.equal(empty['sections.0.title'], undefined)
  assert.equal(empty.sections.disableFormData, false)
  const restored = history.undo(empty)!
  assert.deepEqual(restored.sections.rows, [{id:'a'}])
  assert.equal(restored.sections.disableFormData, true)
  assert.equal(restored['sections.0.title'].value, 'First')
})

test('Undo restores the validation result of the old value while retaining current field conditions and validators', () => {
  const history = createPageChangeHistory()
  const old = {title:{value:'', valid:false, errorMessage:'A title is required', passesCondition:true}}
  const current = {title:{value:'Complete', valid:true, passesCondition:false, initialValue:'Complete', validate:() => true as const}}
  history.observe(old, false)
  history.observe(current, true)
  const restored = history.undo(current)!.title
  assert.equal(restored.valid, false)
  assert.equal(restored.errorMessage, 'A title is required')
  assert.equal(restored.passesCondition, false)
  assert.equal(restored.validate, current.title.validate)
  assert.equal(restored.initialValue, 'Complete')
})

test('new pages, site settings and website events track their editable fields and exclude bookkeeping', () => {
  for (const [scope, field, initial, edit] of [
    ['pages','pageTemplate','illustrated','article'], ['site-settings','brand','Company','Acme'],
    ['site-settings','ui',{name:'Name'},{name:'Your name'}], ['website-events','photo',13,27],
  ] as const) {
    const before = {[field]: {value:initial}}
    const after = {[field]: {value:edit}, _status: {value:'draft'}, updatedAt:{value:'latest'}}
    const history = createPageChangeHistory(scope)
    history.observe(before,false)
    history.observe(after,true)
    assert.equal(pageFieldsSignature(before,scope),pageFieldsSignature({...before,updatedAt:{value:'newer'}},scope))
    assert.equal(history.undo(after)![field].value,initial)
    history.reset(after)
    assert.equal(history.canUndo(),false)
  }
})
