'use client'

import {useCallback, useId, useState, type ChangeEvent, type ReactNode} from 'react'
import {
  Banner, FieldDescription, FieldLabel, TextField, TextInput, TextareaInput,
  useDocumentInfo, useField,
} from '@payloadcms/ui'
import type {JSONFieldClientComponent, JSONFieldClientProps, TextFieldClientComponent, Validate} from 'payload'
import type {ReferenceEdit, ReferenceEditorValue} from '../content/reference/editing'

/** Native disclosure controls keep large imported pages quick to open. */
function Details({label, children}: {label: string; children: ReactNode}) {
  const [open, setOpen] = useState(false)
  return <details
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

export const ReferenceEditorField: JSONFieldClientComponent = props => {
  const {path, field, validate} = props
  const nativeValidate = useCallback<Validate>((value, options) => (
    validate ? validate(value, {...options, name: field.name, type: 'json', required: field.required}) : true
  ), [field.name, field.required, validate])
  const {value, setValue, disabled, showError, errorMessage} = useField<unknown>({path, validate: nativeValidate})
  const instanceId = useId().replace(/:/g, '')
  const readOnly = Boolean(props.readOnly || field.admin?.readOnly || disabled)
  const content = readableContent(value) ? value : undefined

  const update = (index: number, slot: 'value' | 'alt' | 'title', text: string) => {
    if (readOnly || !content) return
    setValue({...content, entries: content.entries.map((entry, current) => current === index ? {...entry, [slot]: text} : entry)})
  }
  const groups: {kind: ReferenceEdit['kind']; label: string}[] = [
    {kind: 'text', label: 'Text'}, {kind: 'image', label: 'Images'}, {kind: 'link', label: 'Links'},
  ]

  return <EditorFrame props={props} titleId={`${instanceId}-label`} showError={showError} errorMessage={errorMessage}>
    {!content && <Banner type={value == null ? 'info' : 'error'}>
      {value == null ? 'This page has no imported content controls.' : 'These content controls could not be loaded. The saved content has been preserved.'}
    </Banner>}
    {content?.entries.length === 0 && <Banner type="info">This page has no imported text, images or links to edit.</Banner>}
    {content && groups.map(group => {
      const entries = content.entries.map((entry, index) => ({entry, index})).filter(({entry}) => entry.kind === group.kind)
      if (!entries.length) return null
      return <Details key={group.kind} label={`${group.label} (${entries.length})`}>
        {entries.map(({entry, index}) => {
          const inputPath = `${path}.__editor_${instanceId}.${index}`
          return <Details key={`${entry.key}-${index}`} label={entry.label}>
            {entry.kind === 'text' ? <TextareaInput
              path={`${inputPath}.value`}
              Label={inputLabel(`${inputPath}.value`, entry.label)}
              value={entry.value}
              rows={4}
              readOnly={readOnly}
              Error={null}
              onChange={event => update(index, 'value', event.target.value)}
            /> : <TextInput
              path={`${inputPath}.value`}
              Label={inputLabel(`${inputPath}.value`, entry.kind === 'image' ? 'Image URL' : 'Link URL')}
              value={entry.value}
              readOnly={readOnly}
              Error={null}
              description={entry.kind === 'image' ? 'Use an image path on this site or an https:// image URL.' : 'Use a site path, https:// URL, mailto:, tel: or #fragment.'}
              onChange={(event: ChangeEvent<HTMLInputElement>) => update(index, 'value', event.target.value)}
            />}
            {entry.kind === 'image' && <>
              <TextInput
                path={`${inputPath}.alt`}
                Label={inputLabel(`${inputPath}.alt`, 'Alternative text')}
                value={entry.alt ?? ''}
                readOnly={readOnly}
                Error={null}
                description="Describe the image for people who cannot see it. Leave decorative images empty."
                onChange={(event: ChangeEvent<HTMLInputElement>) => update(index, 'alt', event.target.value)}
              />
              <TextInput
                path={`${inputPath}.title`}
                Label={inputLabel(`${inputPath}.title`, 'Image title (optional)')}
                value={entry.title ?? ''}
                readOnly={readOnly}
                Error={null}
                onChange={(event: ChangeEvent<HTMLInputElement>) => update(index, 'title', event.target.value)}
              />
            </>}
          </Details>
        })}
      </Details>
    })}
  </EditorFrame>
}

const formKeys = new Set('formTitle formIntro name organisation school email phone message consent privacy send sending success failure demo required optional inquire apply'.split(' '))
const activeReferenceLabels=new Set('name school email phone message consent privacy send sending success failure demo preview exitPreview'.split(' '))
const navigationKeys = new Set('learnMore allSolutions close menu top previous next pause play slide back home page exitPreview preview retry'.split(' '))
const listingKeys = new Set('all schools independent year category school search searchPlaceholder reset noResults related gallery faq partners timeline date image'.split(' '))
const labelGroup = (key: string) => formKeys.has(key) ? 'Forms and messages' : navigationKeys.has(key) ? 'Navigation and controls' : listingKeys.has(key) ? 'Content and listings' : 'Other interface labels'
const readableLabel = (key: string) => key === 'faq' ? 'FAQ' : key.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/^./, letter => letter.toUpperCase())

export const InterfaceLabelsField: JSONFieldClientComponent = props => {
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

  return <EditorFrame props={props} titleId={`${instanceId}-label`} showError={showError} errorMessage={errorMessage}>
    {!record && <Banner type={value == null ? 'info' : 'error'}>
      {value == null ? 'There are no interface labels in this language yet.' : 'The interface labels could not be loaded. The saved content has been preserved.'}
    </Banner>}
    {record && entries.length === 0 && <Banner type="info">There are no interface labels to edit in this language.</Banner>}
    {groups.map(group => {
      const labels = entries.filter(([key]) => labelGroup(key) === group)
      if (!labels.length) return null
      return <Details key={group} label={`${group} (${labels.length})`}>
        {labels.map(([key, text], index) => {
          const inputPath = `${path}.__labels_${instanceId}.${groups.indexOf(group)}.${index}`
          const label = readableLabel(key)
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
