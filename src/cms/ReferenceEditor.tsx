import type {JSONFieldServerComponent} from 'payload'
import {ReferenceEditorField} from './ReferenceEditorField'
import {describeEditorSlots} from './reference-editor-labels'

export const ReferenceEditor: JSONFieldServerComponent = ({data, clientField, i18n, path, readOnly}) =>
  <ReferenceEditorField field={clientField} path={path} readOnly={readOnly}
    slots={describeEditorSlots(data, i18n.language.startsWith('zh'))} />
