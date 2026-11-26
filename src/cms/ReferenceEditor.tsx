import type {JSONFieldServerComponent} from 'payload'
import {ReferenceEditorField} from './ReferenceEditorField'
import {describeEditorSlots} from './reference-editor-labels'
import {loadContent} from '../content/server'
import {referencePath, isReferencePage} from '../content/reference/routes'
import {buildEditorCanvas, type CanvasDocument} from './editor-canvas-document'
import {EditorPageList} from './EditorPageList'

export const ReferenceEditor: JSONFieldServerComponent = async ({id, data, collectionSlug, req, clientField, i18n, path, readOnly}) => {
  const zh = i18n.language.startsWith('zh')
  const slots = describeEditorSlots(data, zh)
  const pageId = id ?? data.id
  const locale = req.locale === 'en' ? 'en' : 'zh-Hant'
  let canvas: CanvasDocument | undefined
  let canvasUnavailable = false
  if (req.user && collectionSlug === 'pages' && pageId != null && data.slug) {
    const address = data.slug === 'contact' ? 'about' : referencePath({slug: data.slug})
    try {
      const content = await loadContent(locale, req.user, address)
      const active = content.pages.find(page => String(page.id) === String(pageId))
      if (active && isReferencePage(active) && content.settings.ui.referenceMode === 'true') {
        const otherSlug = active.slug === 'about' ? 'contact' : active.slug === 'contact' ? 'about' : undefined
        const other = otherSlug ? content.pages.find(page => page.slug === otherSlug) : undefined
        const admin = req.payload.config.routes.admin
        const settingsId = 'id' in content.settings && content.settings.id
        canvas = {
          html: buildEditorCanvas(active, content.settings, locale, other, slots),
          settingsHref: settingsId ? `${admin}/collections/site-settings/${settingsId}?locale=${locale}` : undefined,
          otherHref: other ? `${admin}/collections/pages/${other.id}?locale=${locale}` : undefined,
          otherSlug,
        }
      }
    } catch (error) {
      canvasUnavailable = true
      req.payload.logger.warn({err: error, msg: 'The page canvas could not be loaded.'})
    }
  }
  return <ReferenceEditorField field={clientField} path={path} readOnly={readOnly} canvas={canvas}
    canvasKey={String(pageId) + '/' + locale} canvasUnavailable={canvasUnavailable}
    pagesPanel={canvas && <EditorPageList req={req} activePageId={pageId} />}
    slots={slots} />
}
