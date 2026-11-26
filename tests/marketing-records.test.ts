import assert from 'node:assert/strict'
import {test} from 'node:test'
import {createElement} from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import {parseHTML} from 'linkedom'
import {MarketingRecordLists} from '../src/cms/MarketingRecordLists'

for (const englishUI of [true, false]) {
  test('marketing lists identify date meanings, stages and local deadlines in ' + (englishUI ? 'English' : 'Traditional Chinese'), () => {
    const locale = englishUI ? 'en' : 'zh-Hant'
    const list = (slug: string) => '/admin/collections/' + slug + '?locale=' + locale
    const date = '2025-10-01T02:00:00Z'
    const item = {id: 1, title: 'Example', href: '/admin/collections/opportunities/1?locale=' + locale, date}
    const data = {
      pages: {total: 0, items: []},
      inquiries: {total: null, items: []},
      opportunities: {total: 1, items: [{...item, status: 'proposed'}]},
      upcoming: {total: 2, items: [item, {...item, id: 2, date: '2025-10-01T17:00:00Z'}]},
    }
    const doc = parseHTML(renderToStaticMarkup(createElement(MarketingRecordLists, {
      data, englishUI, list, now: new Date('2025-10-02T01:00:00Z'),
    }))).document
    const followups = doc.querySelector('section[aria-labelledby="desk-followups"]')!
    const opportunity = doc.querySelector('section[aria-labelledby="desk-opportunities"]')!
    assert.equal(opportunity.querySelector('.desk-badge')?.textContent, englishUI ? 'Proposal sent' : '已提案')
    assert.equal(opportunity.querySelector('tbody a')?.getAttribute('href'), item.href)
    assert.equal(followups.querySelector('thead th:last-child')?.textContent, englishUI ? 'Due date' : '跟進日期')
    assert.deepEqual([...followups.querySelectorAll('time + small')].map(node => node.textContent),
      englishUI ? ['Overdue', 'Due today'] : ['已逾期', '今天到期'])
    const viewAll = new URL(followups.querySelector('a')!.getAttribute('href')!, 'http://localhost')
    assert.equal(viewAll.pathname, '/admin/collections/opportunities')
    assert.equal(viewAll.searchParams.get('sort'), 'due')
    assert.equal(viewAll.searchParams.get('locale'), locale)
    assert.equal(viewAll.searchParams.get('where[due][exists]'), 'true')
    assert.equal(doc.querySelector('section[aria-labelledby="desk-inquiries"] .desk-empty')?.textContent,
      englishUI ? 'Records are temporarily unavailable' : '暫時無法讀取資料')
    assert.equal(doc.querySelector('section[aria-labelledby="desk-pages"] .desk-empty')?.textContent,
      englishUI ? 'No pages yet.' : '尚未建立頁面。')
  })
}
