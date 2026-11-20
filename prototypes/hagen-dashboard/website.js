(() => {
  'use strict'

  const storageKey = 'b2b-homepage-draft.v1'
  const defaults = {
    home: { title: '一起開展企業合作', body: '從產品採購、軟體授權到專業服務，找到符合團隊需求的合作方式。', action: '查看合作服務', link: '#services' },
    services: { title: '合作服務', body: '我們協助採購團隊評估規格、比較供應方案，並安排試用與交付。', action: '洽談服務需求', link: '#contact' },
    contact: { title: '聯絡合作團隊', body: '歡迎準備需求清單與預計時程，與團隊討論下一步。', action: '回到首頁', link: '#home' },
  }
  const sections = Object.keys(defaults)
  const fields = ['title', 'body', 'action', 'link']
  const byId = (id) => document.getElementById(id)
  const picker = byId('section-picker')
  const form = byId('web-form')
  const status = byId('web-status')
  const control = (field) => byId('section-' + field)
  let data = structuredClone(defaults)
  let savedData = JSON.stringify(data)
  let saved = false
  let selected = 'home'

  function safeLink(text) {
    const value = text.trim()
    if (sections.some((id) => value === '#' + id)) return value
    try {
      const url = new URL(value)
      if (url.protocol === 'https:' && !url.username && !url.password) return url.href
    } catch { /* Invalid links stay inactive in the preview. */ }
    return ''
  }

  function loadInputs() {
    fields.forEach((field) => {
      control(field).value = data[selected][field]
      control(field).setCustomValidity('')
    })
    for (const id of sections) {
      const block = byId(id)
      block.classList.toggle('editing', id === selected)
      block.querySelector('.mini-edit').setAttribute('aria-pressed', String(id === selected))
    }
  }

  function draw(section) {
    const content = data[section]
    const block = byId(section)
    block.querySelector('h3').textContent = content.title
    block.querySelector('p').textContent = content.body
    const button = block.querySelector('a')
    const href = safeLink(content.link)
    button.textContent = content.action
    button.hidden = !content.action.trim()
    if (href) button.href = href
    else button.removeAttribute('href')
    if (href.startsWith('https:')) {
      button.target = '_blank'
      button.rel = 'noopener noreferrer'
    } else {
      button.removeAttribute('target')
      button.removeAttribute('rel')
    }
  }

  function showState() {
    status.textContent = JSON.stringify(data) !== savedData ? '變更尚未儲存' : saved ? '草稿已儲存' : '示範內容'
  }

  try {
    const raw = localStorage.getItem(storageKey)
    if (raw !== null) {
      const parsed = JSON.parse(raw)
      if (!sections.every((id) => fields.every((field) => typeof parsed?.[id]?.[field] === 'string'))) {
        throw new Error('Invalid draft')
      }
      data = parsed
      savedData = JSON.stringify(data)
      saved = true
    }
    showState()
  } catch {
    status.textContent = '無法讀取草稿，顯示示範內容'
  }

  loadInputs()
  sections.forEach(draw)
  picker.addEventListener('change', () => {
    selected = picker.value
    loadInputs()
  })
  sections.forEach((id) => byId(id).querySelector('.mini-edit').addEventListener('click', () => {
    selected = picker.value = id
    loadInputs()
    control('title').focus()
  }))
  fields.forEach((field) => control(field).addEventListener('input', () => {
    data[selected][field] = control(field).value
    fields.forEach((key) => control(key).setCustomValidity(''))
    draw(selected)
    showState()
  }))

  form.addEventListener('submit', (event) => {
    event.preventDefault()
    for (const id of sections) {
      const { title, action, link } = data[id]
      let invalidField
      let error
      if (!title.trim()) { invalidField = 'title'; error = '請輸入區塊標題。' }
      else if (action.trim() && !safeLink(link)) { invalidField = 'link'; error = '請輸入有效的 HTTPS 網址或頁面區塊連結。' }
      else if (!action.trim() && link.trim()) { invalidField = 'action'; error = '請填寫按鈕文字，或清除按鈕連結。' }
      if (invalidField) {
        selected = picker.value = id
        loadInputs()
        control(invalidField).setCustomValidity(error)
        control(invalidField).reportValidity()
        return
      }
    }
    try {
      localStorage.setItem(storageKey, JSON.stringify(data))
      savedData = JSON.stringify(data)
      saved = true
      showState()
    } catch { status.textContent = '無法儲存，變更只保留在目前頁面。' }
  })
  byId('reset-website').addEventListener('click', () => {
    if (!window.confirm('要還原首頁示範內容嗎？目前的網站草稿將被取代。')) return
    try {
      localStorage.removeItem(storageKey)
      data = structuredClone(defaults)
      savedData = JSON.stringify(data)
      saved = false
      loadInputs()
      sections.forEach(draw)
      status.textContent = '已還原示範內容'
    } catch { status.textContent = '無法還原草稿，請檢查瀏覽器儲存空間。' }
  })
})()
