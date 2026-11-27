import type {FormState} from 'payload'
import type {ReferenceEditorValue} from '../content/reference/editing'

export type ChangeScope = 'pages' | 'site-settings' | 'website-events'
type Field = FormState[string]
type StoredField = {field: Field; removed: boolean}
type UndoStep = {before: Map<string, StoredField | undefined>; typingField?: string; time: number}

const editableFields: Record<ChangeScope, RegExp> = {
  pages: /^(title|description|slug|pageTemplate|referenceContent)$|^sections(?:\.|$)/,
  'website-events': /^(title|summary|body|photoAlt|slug|photo|date)$/,
  'site-settings': /^(brand|logoUrl|logoAlt|copyright|tagline|address|phone|email|mapUrl|whatsapp|background|primary|referenceContent|ui)$|^(nav|social)(?:\.|$)/,
}

export function pageFieldsSignature(fields: FormState, scope: ChangeScope = 'pages') {
  return JSON.stringify(Object.keys(fields).filter(path => editableFields[scope].test(path)).sort().map(path => {
    const field = fields[path]
    return [path, field.value, field.rows?.map(row => row.id)]
  }))
}

function equalValue(a: unknown, b: unknown) {
  return a === b || (a != null && typeof a === 'object' && JSON.stringify(a) === JSON.stringify(b))
}

function sameContent(a?: Field, b?: Field) {
  return a === b || Boolean(a && b && equalValue(a.value, b.value) &&
    a.rows?.length === b.rows?.length && (!a.rows || a.rows.every((row, index) => row.id === b.rows?.[index]?.id)))
}

function rememberField(previous?: Field, current?: Field): StoredField | undefined {
  if (!previous) return
  // A removed array row needs its full field descriptor when it is inserted again.
  if (!current) return {field: previous, removed: true}
  // Other edits only need their content and its validation result. In particular, do
  // not retain entire server-rendered editor components across many draft saves.
  const {value, rows, disableFormData, valid, errorMessage, errorPaths} = previous
  return {field: {value, rows, disableFormData, valid, errorMessage, errorPaths}, removed: false}
}

function typingField(before: FormState, after: FormState, paths: string[]) {
  if (paths.length !== 1) return
  const path = paths[0]
  if (path === 'ui') {
    const a = before[path]?.value as Record<string, unknown> | undefined
    const b = after[path]?.value as Record<string, unknown> | undefined
    if (a && b) {
      const keys = Object.keys(b).filter(key => b[key] !== a[key])
      if (keys.length === 1 && typeof b[keys[0]] === 'string') return `${path}/${keys[0]}`
    }
    return
  }
  if (path !== 'referenceContent') {
    const lastPart = path.split('.').at(-1)!
    if (typeof after[path]?.value === 'string' && !['pageTemplate','kind','image','logoUrl','photo','date','id'].includes(lastPart)) return path
    return
  }
  // The canvas stores many independently editable controls inside one JSON field.
  const oldEntries = (before[path]?.value as ReferenceEditorValue | undefined)?.entries
  const newEntries = (after[path]?.value as ReferenceEditorValue | undefined)?.entries
  if (!Array.isArray(oldEntries) || !Array.isArray(newEntries) || oldEntries.length !== newEntries.length) return
  const changes = newEntries.filter((entry, index) => !equalValue(entry, oldEntries[index]))
  if (changes.length !== 1) return
  const entry = changes[0]
  if (!entry?.key) return
  const previous = oldEntries.find(item => item?.key === entry.key)
  if (!previous || previous.animation !== entry.animation) return
  const keys = (['value', 'alt', 'title'] as const).filter(key => previous[key] !== entry[key])
  if (keys.length === 1 && !(entry.kind === 'image' && keys[0] === 'value')) return `${path}/${entry.key}/${keys[0]}`
}

/** History belongs to one open document and language. Saving a draft preserves its undo steps. */
export function createPageChangeHistory(scope: ChangeScope = 'pages') {
  let previous: FormState | undefined
  const steps: UndoStep[] = []
  const listeners = new Set<() => void>()
  const notify = () => { for (const listener of listeners) listener() }

  function observe(fields: FormState, modified: boolean, time = Date.now()) {
    const before = previous
    previous = fields
    if (!before || !modified) return
    const paths = [...new Set([...Object.keys(before), ...Object.keys(fields)])]
      .filter(path => editableFields[scope].test(path) && !sameContent(before[path], fields[path]))
    if (!paths.length) return
    const target = typingField(before, fields, paths)
    const last = steps.at(-1)
    if (last && target && target === last.typingField && time - last.time < 1200) {
      last.time = time
      if (sameContent(last.before.get(paths[0])?.field, fields[paths[0]])) {
        steps.pop()
        checkpoint()
      }
    } else {
      steps.push({before: new Map(paths.map(path => [path, rememberField(before[path], fields[path])])), typingField: target, time})
      if (steps.length > 50) steps.shift()
    }
    notify()
  }

  function checkpoint() {
    const last = steps.at(-1)
    if (last) last.typingField = undefined
  }

  function undo(fields: FormState) {
    const step = steps.pop()
    if (!step) return
    const restored = {...fields}
    for (const [path, stored] of step.before) {
      if (!stored) {
        delete restored[path]
      } else if (fields[path] || stored.removed) {
        // Preserve current field functions, conditions and server metadata. Restore the
        // previous validation result alongside that value, including its error message.
        const {value, rows, disableFormData, valid, errorMessage, errorPaths} = stored.field
        restored[path] = {...(fields[path] ?? stored.field), value, rows, disableFormData, valid, errorMessage, errorPaths, isModified: true}
      }
    }
    previous = restored
    checkpoint()
    notify()
    return restored
  }

  return {
    observe, undo, checkpoint,
    reset(fields: FormState) { previous = fields; steps.length = 0; notify() },
    canUndo: () => steps.length > 0,
    subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener) } },
  }
}
