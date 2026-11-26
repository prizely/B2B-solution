'use client'

import {useEffect, useId} from 'react'
import {usePathname, useSearchParams} from 'next/navigation'
import {FieldLabel, useDocumentDrawerContext, useDocumentInfo, useField, useFormFields, useFormModified, useLocale, useTranslation} from '@payloadcms/ui'
import type {SelectFieldClientComponent} from 'payload'

export const PageTemplateChoice: SelectFieldClientComponent = ({path}) => {
  const {value, setValue, formInitializing} = useField<string>({path})
  const {i18n} = useTranslation()
  const id = useId()
  const zh = i18n.language === 'zh-TW'
  useEffect(() => {
    // The form restores its initial field state after its children mount.
    // Set the default once that restore has finished so it is submitted too.
    if (!formInitializing && !value) setValue('illustrated', true)
  }, [formInitializing, value, setValue])
  return <div className="field-type select page-template-choice">
    <FieldLabel htmlFor={id} label={zh ? '頁面版型' : 'Page layout'} />
    <select id={id} value={value || 'illustrated'} onChange={event => setValue(event.target.value)}>
      <option value="illustrated">{zh ? '標題、介紹、圖片及按鈕' : 'Heading, introduction, photo and button'}</option>
      <option value="article">{zh ? '標題與內文' : 'Heading and article text'}</option>
    </select>
  </div>
}

export function EditingLanguage() {
  const {i18n} = useTranslation()
  const englishContent = useLocale().code === 'en'
  const zh = i18n.language === 'zh-TW'
  const name = englishContent ? (zh ? '英文' : 'English') : (zh ? '繁體中文' : 'Traditional Chinese')
  const other = englishContent ? (zh ? '繁體中文' : 'Traditional Chinese') : (zh ? '英文' : 'English')
  const pathname = usePathname()
  const query = new URLSearchParams(useSearchParams().toString())
  const {drawerSlug} = useDocumentDrawerContext()
  query.set('locale', englishContent ? 'zh-Hant' : 'en')
  return <span>
    <strong>{zh ? `正在編輯：${name}` : `Editing ${name}`}</strong>
    {!drawerSlug && <> · <a href={`${pathname}?${query}`}>{zh ? `編輯${other}翻譯` : `Edit ${other} translation`}</a></>}
  </span>
}

export function PublishingGuide() {
  const {collectionSlug, hasPublishedDoc, id, unpublishedVersionCount} = useDocumentInfo()
  const {drawerSlug} = useDocumentDrawerContext()
  const slug = useFormFields(([fields])=>fields.slug?.value)
  const modified = useFormModified()
  const zh = useTranslation().i18n.language === 'zh-TW'
  if (collectionSlug === 'pages' && !drawerSlug) {
    if (!id) return <aside className="publishing-guide page-first-draft">
      <EditingLanguage />
      <p>{zh ? '選擇版型並輸入頁面名稱，再按「儲存草稿」開始編輯。' : 'Choose a layout and enter a page name, then select Save draft to start editing.'}</p>
    </aside>
    if (slug === 'about' || slug === 'contact') return <p className="page-section-note">
      {zh ? '「關於我們」和「聯絡我們」顯示在同一頁。兩個區塊可分別編輯及發佈。' : 'About us and Contact share one page. Each section can be edited and published separately.'}
    </p>
    return null
  }
  const status = modified ? (zh ? '尚有未儲存變更' : 'Unsaved changes')
    : !id ? (zh ? '尚未儲存' : 'New document')
    : !hasPublishedDoc ? (zh ? '私人草稿' : 'Private draft')
    : unpublishedVersionCount > 0 ? (zh ? '草稿已儲存，訪客仍會看到已發佈版本' : 'Draft saved. Visitors see the published version')
    : (zh ? '已發佈' : 'Published')
  return <aside className="publishing-guide">
    <EditingLanguage /> · {status}
    {collectionSlug === 'pages' && (slug === 'about' || slug === 'contact') &&
      <p>{zh ? '「關於我們」和「聯絡我們」顯示在同一頁。兩個區塊可分別編輯及發佈。' :
        'About us and Contact appear on the same page. You can edit and publish each section separately.'}</p>}
    <p>{zh ? '先儲存草稿，再用「即時預覽」檢查網頁。完成兩種語言後，選擇「發佈變更」。'
      : 'Save a draft, then open Live Preview to check the page. When both translations are ready, choose Publish changes.'}</p>
  </aside>
}
