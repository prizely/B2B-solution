const byId = id => document.getElementById(id)
const empty = () => ({headline: '', alt: '', photo: ''})
const storageKey = 'website-editor-prototype-v1'
let drafts = {home: empty(), about: empty()}
try { drafts = JSON.parse(localStorage.getItem(storageKey)) || drafts } catch { /* Browser storage is optional. */ }
let page = 'home'
let preview = false
let imageRequest = 0

function save() {
  try {
    localStorage.setItem(storageKey, JSON.stringify(drafts))
    byId('status').textContent = 'Draft saved on this device'
  } catch {
    byId('status').textContent = 'Draft is available in this tab'
  }
}
function showImage() {
  const draft = drafts[page]
  byId('photo').alt = draft.alt
  byId('photo').hidden = !draft.photo
  if (draft.photo) byId('photo').src = draft.photo
  else byId('photo').removeAttribute('src')
  byId('placeholder').hidden = Boolean(draft.photo)
  byId('remove').hidden = !draft.photo
}
function showPage() {
  const draft = drafts[page]
  byId('headline').textContent = draft.headline
  byId('heading-input').value = draft.headline
  byId('alt').value = draft.alt
  byId('file').value = ''
  document.querySelectorAll('[data-page]').forEach(button => {
    if (button.dataset.page === page) button.setAttribute('aria-current', 'page')
    else button.removeAttribute('aria-current')
  })
  showImage()
}
function panel(name) {
  for (const id of ['pages', 'edit']) byId(id).setAttribute('aria-pressed', String(name === id))
  byId('page-panel').hidden = name !== 'pages'
  byId('edit-panel').hidden = name !== 'edit'
}
byId('headline').oninput = event => {
  drafts[page].headline = event.target.innerText
  byId('heading-input').value = drafts[page].headline
  save()
}
byId('heading-input').oninput = event => {
  drafts[page].headline = event.target.value
  byId('headline').textContent = event.target.value
  save()
}
byId('image-slot').onclick = () => { panel('edit'); byId('file').focus() }
byId('file').onchange = event => {
  const photo = event.target.files[0]
  if (!photo) return
  const forPage = page
  const request = ++imageRequest
  const reader = new FileReader()
  reader.onload = () => {
    if (request !== imageRequest) return
    drafts[forPage].photo = reader.result
    showImage()
    save()
  }
  reader.readAsDataURL(photo)
}
byId('remove').onclick = () => { imageRequest++; drafts[page].photo = ''; showPage(); save() }
byId('alt').oninput = event => { drafts[page].alt = event.target.value; showImage(); save() }
for (const name of ['pages', 'edit']) byId(name).onclick = () => panel(name)
for (const button of document.querySelectorAll('[data-page]')) {
  button.onclick = () => { page = button.dataset.page; showPage(); panel('edit') }
}
for (const size of ['phone', 'desktop']) {
  byId(size).onclick = () => {
    document.body.classList.toggle('phone', size === 'phone')
    for (const name of ['phone', 'desktop']) byId(name).setAttribute('aria-pressed', String(size === name))
  }
}
byId('preview').onclick = () => {
  preview = !preview
  document.body.classList.toggle('preview', preview)
  byId('headline').contentEditable = preview ? 'false' : 'plaintext-only'
  byId('image-slot').disabled = preview
  byId('preview').textContent = preview ? 'Back to editing' : 'Preview'
  byId('preview').setAttribute('aria-pressed', String(preview))
}
byId('publish').onclick = () => {
  try {
    localStorage.setItem(storageKey + '-published', JSON.stringify(drafts))
    byId('status').textContent = 'Demo published on this device'
  } catch { byId('status').textContent = 'Device storage is unavailable' }
}
showPage()
