(() => {
  'use strict'

  const statuses = {new: '待處理', 'in-progress': '處理中', completed: '已完成'}
  const samples = [
    {id: 'manufacturing', organisation: '晨光製造', name: '張予晴', email: 'procurement@example.com', received: '2026/11/20 09:42', message: '我們預計明年第一季引進新設備，希望先了解產品規格、最低訂購量與預估交期。方便提供初步報價嗎？', status: 'new', notes: ''},
    {id: 'distribution', organisation: '小島通路', name: '黃子維', email: 'partner@example.org', received: '2026/11/19 16:15', message: '想了解經銷合作條件，以及團隊使用軟體的授權方式。', status: 'in-progress', notes: '已寄送合作方案，等待對方確認使用人數。'},
    {id: 'consulting', organisation: '南川顧問', name: '陳奕安', email: 'service@example.com', received: '2026/11/19 11:06', message: '團隊想預約顧問服務，請問可以先安排一次需求訪談嗎？', status: 'new', notes: ''},
    {id: 'design', organisation: '森丘設計', name: '江庭瑄', email: 'design@example.org', received: '2026/11/18 14:30', message: '感謝提供專案資料，請協助確認下週會議時間。', status: 'completed', notes: '已確認會議並寄送行事曆邀請。'},
  ]
  const records = samples.map(record => ({...record}))
  const get = id => document.getElementById(id)
  const query = get('query')
  const filter = get('filter')
  const list = get('inbox-list')
  const status = get('status')
  const notes = get('notes')
  const form = get('triage')
  const save = form.querySelector('button')
  const feedback = get('saved')
  const drafts = new Map()
  const storageKey = id => 'b2b-preview.inquiries.v1.' + id
  let selected

  for (const record of records) {
    try {
      const edit = JSON.parse(localStorage.getItem(storageKey(record.id)))
      if (edit && Object.hasOwn(statuses, edit.status) && typeof edit.notes === 'string') {
        record.status = edit.status
        record.notes = edit.notes
      }
    } catch {
      feedback.textContent = '無法讀取先前儲存的內容，已顯示示範資料。'
    }
  }

  function badge(el, value) {
    el.dataset.status = value
    el.textContent = statuses[value]
  }

  function node(tag, text, className) {
    const el = document.createElement(tag)
    el.textContent = text
    if (className) el.className = className
    return el
  }

  function row(record) {
    const item = document.createElement('li')
    const button = node('button', '', 'inbox-item')
    button.type = 'button'
    button.dataset.id = record.id
    button.setAttribute('aria-current', String(record === selected))
    const top = node('span', '', 'inbox-item-top')
    const pill = node('span', '', 'inbox-status')
    badge(pill, record.status)
    top.append(node('strong', record.organisation), pill)
    button.append(top, node('span', record.message, 'inbox-excerpt'), node('small', record.name + ' · ' + record.received.slice(5)))
    item.append(button)
    return item
  }

  function render() {
    const keyword = query.value.trim().toLocaleLowerCase()
    const visible = records.filter(record => (!filter.value || record.status === filter.value) &&
      [record.organisation, record.name, record.email, record.message].some(value => value.toLocaleLowerCase().includes(keyword)))
    if (!visible.includes(selected)) selected = visible[0]
    list.replaceChildren(...visible.map(row))
    get('result-count').textContent = visible.length + ' 封'
    get('empty-list').hidden = Boolean(visible.length)
    get('empty-detail').hidden = Boolean(selected)
    get('detail').hidden = !selected
    if (!selected) return
    get('organisation').textContent = selected.organisation
    get('contact').textContent = selected.name
    get('email').textContent = selected.email
    get('received').textContent = selected.received
    get('message').textContent = selected.message
    badge(get('detail-status'), selected.status)
    const edit = drafts.get(selected.id) || selected
    status.value = edit.status
    notes.value = edit.notes
    save.disabled = !drafts.has(selected.id)
    get('edit-state').textContent = save.disabled ? '' : '尚未儲存'
  }

  list.addEventListener('click', event => {
    const button = event.target.closest('button[data-id]')
    if (!button) return
    selected = records.find(record => record.id === button.dataset.id)
    feedback.textContent = ''
    render()
    get('organisation').focus({preventScroll: true})
    if (matchMedia('(max-width: 770px)').matches) get('detail').scrollIntoView({block: 'start'})
  })
  query.addEventListener('input', render)
  filter.addEventListener('change', render)
  form.addEventListener('input', () => {
    if (!selected) return
    const changed = status.value !== selected.status || notes.value !== selected.notes
    if (changed) drafts.set(selected.id, {status: status.value, notes: notes.value})
    else drafts.delete(selected.id)
    save.disabled = !changed
    feedback.textContent = ''
    get('edit-state').textContent = changed ? '尚未儲存' : ''
  })
  form.addEventListener('submit', event => {
    event.preventDefault()
    if (!selected || !drafts.has(selected.id)) return
    const edit = drafts.get(selected.id)
    Object.assign(selected, edit)
    drafts.delete(selected.id)
    try {
      localStorage.setItem(storageKey(selected.id), JSON.stringify(edit))
      feedback.textContent = '已儲存「' + selected.organisation + '」的詢問。'
    } catch {
      feedback.textContent = '已更新本頁，瀏覽器無法保存這次變更。'
    }
    render()
  })
  get('reset-inbox').addEventListener('click', () => {
    if (!confirm('確定還原此收件匣的示範資料？已儲存與尚未儲存的處理狀態、內部備註都會被取代。')) return
    try {
      for (const sample of samples) localStorage.removeItem(storageKey(sample.id))
      feedback.textContent = '已還原收件匣示範資料。'
    } catch {
      feedback.textContent = '已還原本頁的示範資料，瀏覽器無法清除先前儲存的變更。'
    }
    records.splice(0, records.length, ...samples.map(record => ({...record})))
    drafts.clear()
    query.value = ''
    filter.value = ''
    render()
  })
  render()
})()
