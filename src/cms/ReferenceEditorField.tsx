'use client'

import {useCallback, useEffect, useId, useRef, useState, type ChangeEvent, type ReactNode} from 'react'
import Image from 'next/image'
import {
  Banner, Button, FieldDescription, FieldLabel, TextField, TextInput, TextareaInput,
  useConfig, useDocumentInfo, useField, useForm, useListDrawer, useTranslation,
} from '@payloadcms/ui'
import type {JSONFieldClientComponent, JSONFieldClientProps, TextFieldClientComponent, Validate} from 'payload'
import {formatAdminURL} from 'payload/shared'
import {validateReferenceEditor, type ReferenceEdit, type ReferenceEditorValue} from '../content/reference/editing'
import {mediaUrl} from '../content/model'
import {selectedMediaURL} from './media-url'
import type {EditorSlots} from './reference-editor-labels'
import {CanvasWorkspace} from './CanvasWorkspace'
import {HeadlineAnimationControl} from './HeadlineAnimationControl'
import type {CanvasDocument} from './editor-canvas-document'

function useCopy() {
  const chinese = useTranslation().i18n.language.startsWith('zh')
  return useCallback((en: string, zh: string) => chinese ? zh : en, [chinese])
}

function MediaPicker({value, onSelect, readOnly}: {value: string; onSelect: (url: string) => void; readOnly: boolean}) {
  const tr = useCopy()
  const {config: {routes: {api}}} = useConfig()
  const [ListDrawer, , {openDrawer, closeDrawer}] = useListDrawer({collectionSlugs: ['media'], selectedCollection: 'media'})
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const request = useRef<AbortController | null>(null)
  const currentSelect = useRef(onSelect)
  useEffect(() => { currentSelect.current = onSelect }, [onSelect])
  useEffect(() => () => request.current?.abort(), [])
  return <div data-editor-media-picker="" aria-busy={loading} data-image-error={error ? '' : undefined}>
    {mediaUrl(value) && <Image key={value} src={value} alt="" width={200} height={100} unoptimized referrerPolicy="no-referrer"
      style={{display: 'block', width: 'auto', maxWidth: '100%', height: 'auto', maxHeight: 140, objectFit: 'contain', objectPosition: 'left', marginBlock: '.5rem'}}
      onError={event => { event.currentTarget.style.display = 'none' }} />}
    {!readOnly && <>
      <Button type="button" buttonStyle="secondary" size="small" disabled={loading}
        onClick={() => { setError(''); openDrawer() }}>{loading ? tr('Loading image…','正在載入圖片…') : tr('Choose from media library','從媒體庫選擇圖片')}</Button>
      {value && <Button type="button" size="small" buttonStyle="subtle" disabled={loading}
        onClick={() => onSelect('')}>{tr('Remove from this field','清除此欄位的圖片')}</Button>}
      <ListDrawer onSelect={async ({doc}) => {
        request.current?.abort()
        const controller = new AbortController()
        request.current = controller
        closeDrawer()
        setLoading(true)
        try {
          const url = await selectedMediaURL(doc, async id => {
            const response = await fetch(formatAdminURL({apiRoute: api, path: `/media/${encodeURIComponent(id)}?depth=0`}), {signal: controller.signal})
            if (!response.ok) throw new Error('Media unavailable')
            return response.json()
          })
          if (!controller.signal.aborted) currentSelect.current(url)
        } catch {
          if (!controller.signal.aborted) setError(tr('This image could not be loaded. Choose it again or enter its web address.', '無法載入圖片。請重新選擇圖片，或輸入圖片網址。'))
        } finally {
          if (!controller.signal.aborted) setLoading(false)
        }
      }} />
    </>}
    {error && <Banner type="error">{error}</Banner>}
  </div>
}

export const LogoURLField: TextFieldClientComponent = props => {
  const tr = useCopy()
  const {value, setValue, disabled} = useField<string>({path: props.path})
  return <div role="group" aria-label={tr('Site logo', '網站標誌')}>
    <strong>{tr('Site logo','網站標誌')}</strong>
    <MediaPicker value={value || ''} onSelect={setValue} readOnly={Boolean(props.readOnly || props.field.admin?.readOnly || disabled)} />
    <Details label={tr('Enter an image address','輸入圖片網址')}><TextField {...props} /></Details>
  </div>
}

/** Native disclosure controls keep large imported pages quick to open. */
function Details({label, children, initiallyOpen = false}: {label: string; children: ReactNode; initiallyOpen?: boolean}) {
  const [open, setOpen] = useState(initiallyOpen)
  return <details open={open}
    onToggle={event => setOpen(event.currentTarget.open)}
    style={{marginBlock: 'calc(var(--base) * .5)'}}
  >
    <summary style={{cursor: 'pointer', paddingBlock: 'calc(var(--base) * .25)'}}>{label}</summary>
    {open && <div style={{padding: 'calc(var(--base) * .5)'}}>{children}</div>}
  </details>
}

function readableContent(value: unknown): value is ReferenceEditorValue {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  const candidate = value as Partial<ReferenceEditorValue>
  return candidate.version === 1 && Array.isArray(candidate.entries) && candidate.entries.every(entry => (
    entry && typeof entry === 'object' && typeof entry.key === 'string' &&
    typeof entry.label === 'string' && typeof entry.value === 'string' &&
    ['text', 'image', 'link'].includes(entry.kind) &&
    (entry.alt === undefined || typeof entry.alt === 'string') &&
    (entry.title === undefined || typeof entry.title === 'string')
  ))
}

function stringRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value))
}

function inputLabel(path: string, label: string) {
  // TextInput's generated input ID is based on path. Supply htmlFor explicitly
  // so repeated editors/drawers retain a matching, unique accessible label.
  return <FieldLabel label={label} htmlFor={`field-${path.replace(/\./g, '__')}`} />
}

function EditorFrame({props, titleId, showError, errorMessage, children}: {
  props: JSONFieldClientProps
  titleId: string
  showError: boolean
  errorMessage?: string
  children: ReactNode
}) {
  const {field, path} = props
  return <div
    id={`field-${path.replace(/\./g, '__')}`}
    className={['field-type', field.admin?.className, showError && 'error'].filter(Boolean).join(' ')}
    style={field.admin?.style}
    role="group"
    aria-labelledby={titleId}
    aria-describedby={showError && errorMessage ? `${titleId}-error` : undefined}
    tabIndex={-1}
  >
    <div id={titleId}><FieldLabel as="span" label={field.label ?? field.name} localized={field.localized} required={field.required} /></div>
    {showError && errorMessage && <div id={`${titleId}-error`} role="alert"><Banner type="error">{errorMessage}</Banner></div>}
    <FieldDescription path={path} description={field.admin?.description} />
    {children}
  </div>
}

export function ReferenceEditorField(props: JSONFieldClientProps & {
  slots: EditorSlots; canvas?: CanvasDocument; pagesPanel?: ReactNode; canvasKey?: string; canvasUnavailable?: boolean
}) {
  const {path, field, validate, slots, canvas, pagesPanel} = props
  const {getDataByPath} = useForm()
  const tr = useCopy()
  const zh = useTranslation().i18n.language.startsWith('zh')
  const nativeValidate = useCallback<Validate>((value, options) => {
    if (value != null) {
      const validation = validateReferenceEditor(value)
      if (validation !== true) {
        const index = validation.match(/^Reference entry (\d+) /)?.[1]
        const entry = index && readableContent(value) ? value.entries[Number(index) - 1] : null
        if (!entry) return tr('The page fields could not be loaded. Refresh and try again.', '無法載入網頁欄位，請重新整理後再試。')
        const slot = slots[entry.key]
        const location = slot ? `${slot.section} · ${slot.label}` : entry.label
        if (/URL|site path|whitespace/.test(validation)) return location + ' — ' + (entry.kind === 'image'
          ? tr('Choose an image or enter a valid image address.', '請選擇圖片或輸入有效的圖片網址。')
          : tr('Enter a valid website address or a page path beginning with /.', '請輸入有效網址或以 / 開頭的站內路徑。'))
        if (/long value|at most 2000 characters/.test(validation)) return location + ' — ' + tr('Shorten this value and save again.', '請縮短內容後再儲存。')
        return location + ' — ' + tr('Check this field before saving.', '請檢查這個欄位後再儲存。')
      }
    }
    return validate ? validate(value, {...options, name: field.name, type: 'json', required: field.required}) : true
  }, [field.name, field.required, slots, tr, validate])
  const {value, setValue, disabled, showError, errorMessage} = useField<unknown>({path, validate: nativeValidate})
  const instanceId = useId().replace(/:/g, '')
  const readOnly = Boolean(props.readOnly || field.admin?.readOnly || disabled)
  const content = readableContent(value) ? value : undefined

  const update = useCallback((key: string, property: 'value' | 'alt' | 'title' | 'animation', text?: string) => {
    // The image drawer can resolve after the editor has made another field change.
    const current = getDataByPath<ReferenceEditorValue>(path)
    if (readOnly || !readableContent(current)) return
    setValue({...current, entries: current.entries.map(entry => entry.key === key ? {...entry, [property]: text} : entry)})
  }, [getDataByPath, path, readOnly, setValue])
  const editText = useCallback((key: string, text: string) => update(key, 'value', text), [update])
  const groups = new Map<string, {label: string; entries: {entry: ReferenceEdit; index: number; label: string}[]}>()
  content?.entries.forEach((entry, index) => {
    const presentation = slots[entry.key]
    const id = presentation?.sectionID ?? 'other'
    const group = groups.get(id) ?? {label: presentation?.section ?? tr('Additional content','其他內容'), entries: []}
    group.entries.push({entry, index, label: presentation?.label ?? entry.label})
    groups.set(id, group)
  })

  function renderEntry(entry: ReferenceEdit, index: number, label: string) {
    const inputPath = `${path}.__editor_${instanceId}.${index}`
    return <div key={entry.key} style={{marginBlock: 'var(--base)'}}>
      {entry.kind === 'text' && <TextareaInput
        path={`${inputPath}.value`} Label={inputLabel(`${inputPath}.value`, label)} value={entry.value}
        rows={entry.value.length > 100 ? 4 : 2} readOnly={readOnly} Error={null}
        onChange={(event: ChangeEvent<HTMLTextAreaElement>) => update(entry.key, 'value', event.target.value)} />}
      {slots[entry.key]?.supportsHeadlineEffects && <HeadlineAnimationControl value={entry.animation}
        zh={zh} disabled={readOnly} empty={!entry.value.trim()}
        onChange={effect => update(entry.key, 'animation', effect)} />}
      {entry.kind === 'link' && <TextInput
        path={`${inputPath}.value`} Label={inputLabel(`${inputPath}.value`, label)} value={entry.value}
        readOnly={readOnly} Error={null}
        description={tr('Enter a website address, a page path, a phone link or an email link.', '可填網頁網址、站內路徑、電話或電郵連結。')}
        onChange={(event: ChangeEvent<HTMLInputElement>) => update(entry.key, 'value', event.target.value)} />}
      {entry.kind === 'image' && <fieldset style={{margin: 0, padding: '0.75rem', border: '1px solid var(--theme-border-color)'}}>
        <legend>{label}</legend>
        <MediaPicker value={entry.value} readOnly={readOnly} onSelect={url => update(entry.key, 'value', url)} />
        <TextInput path={`${inputPath}.alt`} Label={inputLabel(`${inputPath}.alt`, tr('Image description', '圖片說明'))}
          value={entry.alt ?? ''} readOnly={readOnly} Error={null}
          description={tr('Describe the image for readers who cannot see it. Leave decorative images empty.', '請為無法看見圖片的訪客描述圖片。裝飾用圖片可留空。')}
          onChange={(event: ChangeEvent<HTMLInputElement>) => update(entry.key, 'alt', event.target.value)} />
        <Details label={tr('Image address and optional title','圖片網址與選填標題')}>
          <TextInput path={`${inputPath}.value`} Label={inputLabel(`${inputPath}.value`, tr('Image address','圖片網址'))}
            value={entry.value} readOnly={readOnly} Error={null}
            onChange={(event: ChangeEvent<HTMLInputElement>) => update(entry.key, 'value', event.target.value)} />
          <TextInput path={`${inputPath}.title`} Label={inputLabel(`${inputPath}.title`, tr('Image title (optional)','圖片標題（選填）'))}
            value={entry.title ?? ''} readOnly={readOnly} Error={null}
            onChange={(event: ChangeEvent<HTMLInputElement>) => update(entry.key, 'title', event.target.value)} />
        </Details>
      </fieldset>}
    </div>
  }

  return <EditorFrame props={props} titleId={`${instanceId}-label`} showError={showError} errorMessage={errorMessage}>
    {!content && <Banner type={value == null ? 'info' : 'error'}>
      {value == null ? tr('There are no fields to edit in this layout.', '這個版面沒有可編輯的欄位。')
        : tr('The fields could not be loaded. Refresh this page to try again.', '無法載入欄位，請重新整理後再試。')}
    </Banner>}
    {content?.entries.length === 0 && <Banner type="info">{tr('There is no text, image or link to edit in this layout.', '這個版面沒有可編輯的文字、圖片或連結。')}</Banner>}
    {props.canvasUnavailable && <Banner type="info">{tr('The canvas could not open. You can still edit the fields below.', '無法開啟畫布，仍可使用下方欄位編輯。')}</Banner>}
    {canvas && content ? <CanvasWorkspace key={props.canvasKey} canvas={canvas} pagesPanel={pagesPanel} entries={content.entries}
      slots={slots} readOnly={readOnly} zh={zh} edit={editText}
      controls={key => {
        const index = content.entries.findIndex(entry => entry.key === key)
        const entry = content.entries[index]
        return entry ? renderEntry(entry, index, slots[key]?.label || entry.label) : null
      }} /> : Array.from(groups, ([id, group], groupIndex) => <Details key={id} label={group.label} initiallyOpen={groupIndex === 0}>
      {group.entries.map(({entry, index, label}) => renderEntry(entry, index, label))}
    </Details>)}
  </EditorFrame>
}

const formKeys = new Set('formTitle formIntro name organisation school email phone message consent privacy send sending success failure demo required optional inquire apply'.split(' '))
const activeReferenceLabels=new Set('name school email phone message consent privacy send sending success failure demo preview exitPreview'.split(' '))
const navigationKeys = new Set('learnMore allSolutions close menu top previous next pause play slide back home page exitPreview preview retry'.split(' '))
const listingKeys = new Set('all schools independent year category school search searchPlaceholder reset noResults related gallery faq partners timeline date image'.split(' '))
const labelGroup = (key: string) => formKeys.has(key) ? 'Forms and messages' : navigationKeys.has(key) ? 'Navigation and controls' : listingKeys.has(key) ? 'Content and listings' : 'Other interface labels'
const readableLabel = (key: string) => key === 'faq' ? 'FAQ' : key.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/^./, letter => letter.toUpperCase())
const interfaceLabelNames: Record<string, string> = {
  name:'姓名欄位', organisation:'公司名稱欄位', school:'機構名稱欄位', email:'電郵欄位', phone:'電話欄位', message:'訊息欄位',
  consent:'同意聲明', privacy:'私隱政策連結', send:'送出按鈕', sending:'正在送出的提示', success:'成功送出後的訊息',
  failure:'送出失敗的提示', demo:'示範表單提示', preview:'草稿預覽提示', exitPreview:'結束預覽按鈕',
  learnMore:'了解更多連結', allSolutions:'所有方案連結', contact:'聯絡連結', close:'關閉按鈕', menu:'選單按鈕',
  top:'回到頁首按鈕', previous:'上一項按鈕', next:'下一項按鈕', pause:'暫停按鈕', play:'播放按鈕', slide:'輪播項目名稱',
  partners:'合作夥伴標題', all:'全部選項', schools:'學校選項', independent:'自主學習選項', year:'年份欄位', category:'類別欄位',
  search:'搜尋欄位', searchPlaceholder:'搜尋提示文字', reset:'重設篩選按鈕', noResults:'沒有結果的提示', back:'返回列表連結',
  related:'相關方案標題', gallery:'相簿標題', faq:'常見問題標題', inquire:'詢問按鈕', apply:'申請按鈕',
  formTitle:'表單標題', formIntro:'表單說明', optional:'選填提示', footerNote:'頁尾附註', timeline:'時間軸標題',
  notFound:'找不到頁面時的提示', home:'回到首頁連結', error:'無法載入時的提示', retry:'重試按鈕', image:'圖片名稱',
  page:'頁碼文字', date:'日期欄位', required:'必填提示',
}

export const InterfaceLabelsField: JSONFieldClientComponent = props => {
  const tr = useCopy()
  const {path, field, validate} = props
  const nativeValidate = useCallback<Validate>((value, options) => (
    validate ? validate(value, {...options, name: field.name, type: 'json', required: field.required}) : true
  ), [field.name, field.required, validate])
  const {value, setValue, disabled, showError, errorMessage} = useField<unknown>({path, validate: nativeValidate})
  const instanceId = useId().replace(/:/g, '')
  const readOnly = Boolean(props.readOnly || field.admin?.readOnly || disabled)
  const record = stringRecord(value) ? value : undefined
  const entries = Object.entries(record ?? {}).filter((entry): entry is [string, string] => !entry[0].startsWith('reference') && typeof entry[1] === 'string' && (record?.referenceMode!=='true'||activeReferenceLabels.has(entry[0])))
  const groups = ['Navigation and controls', 'Forms and messages', 'Content and listings', 'Other interface labels']
  const groupNames = ['導覽與按鈕', '表單與訊息', '內容與清單', '其他介面文字']

  return <EditorFrame props={props} titleId={`${instanceId}-label`} showError={showError} errorMessage={errorMessage}>
    {!record && <Banner type={value == null ? 'info' : 'error'}>
      {value == null ? tr('There are no interface labels in this language yet.', '這個語言版本尚未設定介面文字。') : tr('The interface labels could not be loaded. Refresh this page to try again.', '無法載入介面文字，請重新整理後再試。')}
    </Banner>}
    {record && entries.length === 0 && <Banner type="info">{tr('There are no interface labels to edit in this language.', '這個語言版本沒有可編輯的介面文字。')}</Banner>}
    {groups.map((group, groupIndex) => {
      const labels = entries.filter(([key]) => labelGroup(key) === group)
      if (!labels.length) return null
      return <Details key={group} label={`${tr(group, groupNames[groupIndex])} (${labels.length})`}>
        {labels.map(([key, text], index) => {
          const inputPath = `${path}.__labels_${instanceId}.${groups.indexOf(group)}.${index}`
          const label = tr(readableLabel(key), interfaceLabelNames[key] ?? readableLabel(key))
          return <Details key={key} label={label}>
            <TextareaInput
              path={inputPath}
              Label={inputLabel(inputPath, label)}
              value={text}
              rows={3}
              readOnly={readOnly}
              Error={null}
              onChange={event => {
                if (!readOnly && record) setValue({...record, [key]: event.target.value})
              }}
            />
          </Details>
        })}
      </Details>
    })}
  </EditorFrame>
}

/** Keep Payload's native text field and its validation while locking saved URLs. */
export const PageSlugField: TextFieldClientComponent = props => {
  const {id} = useDocumentInfo()
  return <TextField {...props} readOnly={Boolean(props.readOnly || props.field.admin?.readOnly || id !== undefined && id !== null)} />
}
