'use client'

import {useId, useState} from 'react'
import './page-directory.css'

type PageItem = {title: string; address: string; href: string; active: boolean}

export function PageDirectory({pages, english, newPageHref, marketingHref}: {
  pages: PageItem[]; english: boolean; newPageHref: string; marketingHref: string
}) {
  const id = useId()
  const [search, setSearch] = useState('')
  const term = search.trim().toLowerCase()
  const matches = pages.filter(page => [page.title, page.address].some(value => value.toLowerCase().includes(term)))
  let resultCount = ''
  if (term) {
    if (matches.length === 0) resultCount = english ? 'No matching pages' : '找不到相符的頁面'
    else if (english) resultCount = matches.length === 1 ? '1 page found' : matches.length + ' pages found'
    else resultCount = '找到 ' + matches.length + ' 個頁面'
  }
  return <nav className="editor-page-list" aria-label={english ? 'Website pages' : '網站頁面'}>
    <label htmlFor={id}>{english ? 'Find a page' : '尋找頁面'}</label>
    <input id={id} type="search" value={search} autoComplete="off"
      placeholder={english ? 'Page name or address' : '頁面名稱或網址'}
      onChange={event => setSearch(event.currentTarget.value)}
      onKeyDown={event => { if (event.key === 'Enter' && !event.nativeEvent.isComposing) event.preventDefault() }} />
    <p className="editor-page-count" role="status">{resultCount}</p>
    <ul>{matches.map(page => <li key={page.href}>
      <a href={page.href} aria-current={page.active ? 'page' : undefined}>
        <span className="editor-page-details">
          <span className="editor-page-name">{page.title}</span>
          {page.address && <small dir="ltr">{page.address}</small>}
        </span>
        {page.active && <span className="editor-page-current">{english ? 'Editing' : '編輯中'}</span>}
      </a>
    </li>)}</ul>
    <div className="editor-page-actions">
      <a href={newPageHref}>{english ? 'New page' : '新增頁面'}</a>
      <a href={marketingHref}>{english ? 'Marketing workspace' : '行銷工作台'}</a>
    </div>
  </nav>
}
