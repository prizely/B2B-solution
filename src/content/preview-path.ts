import type {Locale} from './model'
import {referencePath} from './reference/routes'

const collections = ['pages', 'site-settings', 'website-events', 'events', 'news', 'solutions', 'careers'] as const
type PreviewCollection = (typeof collections)[number]

export function isPreviewCollection(name: string | null): name is PreviewCollection {
  return collections.some(collection => collection === name)
}

/** The exit link carries the path within the selected language, including nested event pages. */
export function exitPreviewDestination(locale: Locale, path: string) {
  const home = `/${locale}`
  if (!path) return home
  try {
    const segments = path.split('/').map(segment => decodeURIComponent(segment))
    if (segments.some(segment => !segment || segment === '.' || segment === '..' || /[/\\]/.test(segment))) return home
    return `${home}/${segments.map(encodeURIComponent).join('/')}`
  } catch {
    return home
  }
}

export function previewDestination(collection: PreviewCollection, locale: Locale, slug?: string | null) {
  const home = `/${locale}`
  if (collection === 'site-settings') return home
  if (!slug || slug === '.' || slug === '..' || /[/\\]/.test(slug)) return null
  if (collection === 'pages') {
    if (slug === 'contact') return `${home}/about#contact`
    const path = referencePath({slug})
    return path ? `${home}/${path}` : home
  }
  const section = collection === 'website-events' ? 'events' : collection
  return `${home}/${section}/${encodeURIComponent(slug)}`
}
