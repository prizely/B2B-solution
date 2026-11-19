import {createHash} from 'node:crypto'

// The original fixtures predate database-generated IDs and nullable CMS defaults.
// Keep all editorial values, array order, relations and dates in the comparison.
function editorialValue(value: unknown, field = ''): unknown {
  if (Array.isArray(value)) return value.map(item => editorialValue(item))
  if (field === 'date' && typeof value === 'string' && /^\d{4}-\d{2}-\d{2}/.test(value) && Number.isFinite(Date.parse(value))) {
    return new Date(value).toISOString()
  }
  if (!value || typeof value !== 'object') return value
  return Object.fromEntries(Object.entries(value)
    .filter(([key, item]) => !['id', 'createdAt', 'updatedAt', '_status', 'singletonKey'].includes(key)
      && item != null && item !== '' && !(Array.isArray(item) && item.length === 0)
      && !(key === 'order' && item === 0) && !(key === 'reverse' && item === false))
    .sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0)
    .map(([key, item]) => [key, editorialValue(item, key)]))
}

export function sampleFingerprint(collection: string, chinese: unknown, english: unknown) {
  return createHash('sha256').update(JSON.stringify([collection, editorialValue(chinese), editorialValue(english)])).digest('hex')
}
