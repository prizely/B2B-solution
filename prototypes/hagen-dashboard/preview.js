(() => {
  'use strict'

  const storageKey = 'b2b-partner-preview.v2'
  const previousStorageKey = 'hagen-b2b-partner-preview.v1'
  const manager = '林以安'
  const stages = ['洽談中', '已提案', '已合作']
  const solutions = ['產品採購', '軟體授權', '專業服務']
  const fields = ['company', 'segment', 'solution', 'stage', 'owner', 'followup', 'due']
  const sampleRecords = [
    { id: 'morning-light', company: '晨光製造', segment: '企業客戶', solution: '產品採購', stage: '洽談中', owner: manager, followup: '確認首批樣品規格', due: '2026-11-20' },
    { id: 'island', company: '小島通路', segment: '經銷夥伴', solution: '軟體授權', stage: '已提案', owner: manager, followup: '追蹤授權方案回覆', due: '2026-11-23' },
    { id: 'south-river', company: '南川顧問', segment: '服務機構', solution: '專業服務', stage: '洽談中', owner: '陳映廷', followup: '安排需求訪談', due: '2026-11-24' },
    { id: 'forest', company: '森丘設計', segment: '服務機構', solution: '專業服務', stage: '已合作', owner: manager, followup: '確認專案啟動日期', due: '2026-11-26' },
    { id: 'clear-stream', company: '澄溪科技', segment: '企業客戶', solution: '軟體授權', stage: '已提案', owner: '陳映廷', followup: '討論試用回饋', due: '2026-11-27' },
  ]

  const byId = (id) => document.getElementById(id)
  const tableBody = byId('opportunities')
  const scopeFilter = byId('scope')
  const stageFilter = byId('stage')
  const dialog = byId('record-dialog')
  const form = byId('record-form')
  const input = (name) => form.elements.namedItem(name)
  const freshSamples = () => sampleRecords.map((record) => ({ ...record }))
  const feedback = byId('feedback')

  // Translate fields from the earlier education demo; keep user-entered names and notes.
  function importPrevious(record) {
    const oldSamples = {
      'morning-light': ['晨光實驗學校', '國小／國中', 'STEAM 課程', '確認到校體驗課日期'],
      'island': ['小島學習中心', '補習班', '文言文學習 App', '追蹤授權方案回覆'],
      'south-river': ['南川教育學院', '大學', 'NexEdu', '安排校本 AI 示範'],
      'forest': ['森丘親子空間', '親子場館', 'STEAM 課程', '確認工作坊人數'],
      'clear-stream': ['澄溪文教中心', '補習班', 'NexEdu', '討論試用回饋'],
    }
    const oldSolutions = { 'STEAM 課程': '專業服務', 'NexEdu': '軟體授權', '文言文學習 App': '軟體授權' }
    const oldSegments = { '國小／國中': '服務機構', '補習班': '企業客戶', '大學': '服務機構', '親子場館': '服務機構' }
    const current = sampleRecords.find((sample) => sample.id === record.id)
    const imported = { ...record, solution: oldSolutions[record.solution] ?? record.solution,
      segment: oldSegments[record.segment] ?? record.segment }
    if (current) {
      const previousFields = ['company', 'segment', 'solution', 'followup']
      previousFields.forEach((field, index) => {
        if (record[field] === oldSamples[current.id][index]) imported[field] = current[field]
      })
    }
    return imported
  }

  let records = freshSamples()
  let activeId = null
  let trigger = null
  try {
    const current = localStorage.getItem(storageKey)
    const stored = current ?? localStorage.getItem(previousStorageKey)
    if (stored !== null) {
      const parsed = JSON.parse(stored)
      const saved = current === null && Array.isArray(parsed) ? parsed.map(importPrevious) : parsed
      if (!Array.isArray(saved) || !saved.every((record) => record && typeof record.id === 'string' &&
        fields.every((name) => typeof record[name] === 'string') && stages.includes(record.stage) &&
        solutions.includes(record.solution))) throw new Error('Invalid preview records')
      records = saved
    }
  } catch {
    feedback.textContent = '無法讀取先前的預覽資料，目前顯示示範資料。'
  }

  function element(tag, value, className) {
    const node = document.createElement(tag)
    if (value !== undefined) node.textContent = value
    if (className) node.className = className
    return node
  }

  function dateLabel(isoDate) {
    if (!isoDate) return '未安排'
    const [, month, day] = isoDate.split('-')
    return `${Number(month)}/${Number(day)}`
  }

  function openRecord(record, button) {
    trigger = button
    activeId = record?.id ?? null
    form.reset()
    fields.forEach((name) => input(name).setCustomValidity(''))
    if (record) {
      fields.forEach((name) => { input(name).value = record[name] })
    } else {
      input('owner').value = scopeFilter.value === 'mine' ? manager : (input('owner').value || manager)
      if (stages.includes(stageFilter.value)) input('stage').value = stageFilter.value
    }
    byId('dialog-title').textContent = record ? '編輯合作商機' : '新增合作商機'
    byId('remove-record').hidden = !record
    byId('complete-task').hidden = !record?.followup
    dialog.showModal()
    input('company').focus()
  }

  function renderRow(record) {
    const row = element('tr')
    const company = element('td')
    company.append(element('strong', record.company), element('small', record.segment))
    const stage = element('td')
    const pill = element('span', record.stage, 'stage-pill')
    pill.dataset.stage = record.stage
    stage.append(pill)
    const actions = element('td')
    const button = element('button', '開啟', 'open-record')
    button.type = 'button'
    button.dataset.recordId = record.id
    button.setAttribute('aria-label', `開啟${record.company}的合作商機`)
    button.addEventListener('click', () => openRecord(record, button))
    actions.append(button)
    row.append(company, element('td', record.solution), stage, element('td', dateLabel(record.due)), actions)
    return row
  }

  function agendaRow(record) {
    const row = element('button', undefined, 'agenda-row')
    row.type = 'button'
    const [, month, day] = record.due.split('-')
    const tile = element('span', undefined, 'date-tile')
    tile.append(element('small', `${Number(month)}月`), element('strong', day))
    const description = element('span', undefined, 'agenda-text')
    description.append(element('strong', record.followup), element('small', record.company))
    const chevron = element('span', '›', 'agenda-chevron')
    chevron.setAttribute('aria-hidden', 'true')
    row.append(tile, description, chevron)
    row.addEventListener('click', () => openRecord(record, row))
    return row
  }

  function render() {
    const visible = records.filter((record) =>
      (scopeFilter.value !== 'mine' || record.owner === manager) &&
      (stageFilter.value === 'all' || record.stage === stageFilter.value))
    tableBody.replaceChildren(...visible.map(renderRow))
    if (!visible.length) {
      const row = element('tr')
      row.id = 'empty-row'
      const cell = element('td', records.length ? '沒有符合條件的商機。請調整篩選條件。' : '尚無合作商機。點選「新增合作商機」建立第一筆。')
      cell.colSpan = 5
      row.append(cell)
      tableBody.append(row)
    }
    byId('record-total').textContent = `${visible.length} 筆`
    byId('count-open').textContent = records.filter((record) => record.stage !== '已合作').length
    byId('count-proposed').textContent = records.filter((record) => record.stage === '已提案').length
    byId('count-won').textContent = records.filter((record) => record.stage === '已合作').length
    const next = records.filter((record) => record.followup && record.due)
      .sort((first, second) => first.due.localeCompare(second.due)).slice(0, 3)
    const agenda = byId('agenda')
    agenda.replaceChildren(...next.map(agendaRow))
    if (!next.length) agenda.append(element('p', '尚無待辦跟進事項。'))
  }

  function save(message) {
    try {
      localStorage.setItem(storageKey, JSON.stringify(records))
      feedback.textContent = message
    } catch {
      feedback.textContent = `${message} 瀏覽器未能儲存，變更僅保留於此頁。`
    }
    render()
  }

  function showSavedRecord(record, message) {
    if (scopeFilter.value === 'mine' && record.owner !== manager) scopeFilter.value = 'all'
    if (stageFilter.value !== 'all' && stageFilter.value !== record.stage) stageFilter.value = 'all'
    activeId = record.id
    save(message)
    dialog.close()
  }

  scopeFilter.addEventListener('change', render)
  stageFilter.addEventListener('change', render)
  byId('new-opportunity').addEventListener('click', (event) => openRecord(null, event.currentTarget))
  byId('close-dialog').addEventListener('click', () => dialog.close())
  dialog.addEventListener('close', () => {
    const recordButton = Array.from(tableBody.querySelectorAll('[data-record-id]'))
      .find((button) => button.dataset.recordId === activeId)
    const target = trigger?.isConnected ? trigger : recordButton || byId('new-opportunity')
    target.focus()
    activeId = null
    trigger = null
  })
  form.addEventListener('input', () => fields.forEach((name) => input(name).setCustomValidity('')))
  form.addEventListener('submit', (event) => {
    event.preventDefault()
    const values = Object.fromEntries(fields.map((name) => [name, input(name).value.trim()]))
    if (!values.company) input('company').setCustomValidity('請輸入機構名稱。')
    if (!values.owner) input('owner').setCustomValidity('請輸入負責人。')
    if (values.followup && !values.due) input('due').setCustomValidity('請選擇跟進日期。')
    if (values.due && !values.followup) input('followup').setCustomValidity('請輸入跟進事項。')
    if (!form.reportValidity()) return
    const existing = records.find((record) => record.id === activeId)
    const record = { ...values, id: existing?.id || crypto.randomUUID() }
    if (existing) records[records.indexOf(existing)] = record
    else records.unshift(record)
    showSavedRecord(record, `已${existing ? '更新' : '新增'}「${record.company}」的合作商機。`)
  })

  byId('complete-task').addEventListener('click', () => {
    const record = records.find((item) => item.id === activeId)
    if (!record?.followup) return
    // Leave unrelated field edits intact when completing the task and saving.
    input('followup').value = ''
    input('due').value = ''
    form.requestSubmit()
  })
  byId('remove-record').addEventListener('click', () => {
    const record = records.find((item) => item.id === activeId)
    if (!record || !window.confirm(`確定刪除「${record.company}」的合作商機？`)) return
    records = records.filter((item) => item.id !== record.id)
    save(`已刪除「${record.company}」的合作商機。`)
    dialog.close()
  })
  byId('reset-demo')?.addEventListener('click', () => {
    if (!window.confirm('確定還原示範資料？此瀏覽器中的商機變更將會被取代。')) return
    records = freshSamples()
    scopeFilter.value = 'all'
    stageFilter.value = 'all'
    save('已還原示範資料。')
  })
  render()
})()
