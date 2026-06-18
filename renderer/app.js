/* globals marked, window */

// ── State ────────────────────────────────────────────────────────────────────
const state = {
  projects:       [],   // non-pinned project names (ordered)
  projectPinned:  [],   // pinned project names (ordered)
  expanded:       new Set(),
  documents:      {},   // project -> non-pinned doc names (ordered)
  docPinned:      {},   // project -> pinned doc names (ordered)
  searchQuery:    '',
  docsPath:       '',
  editor:         null,
  ctxTarget:      null,
  dialog:         null,
  drag:           { source: null, target: null, before: true, kind: null },
}

// ── DOM refs ─────────────────────────────────────────────────────────────────
const $ = id => document.getElementById(id)
const projectsList   = $('projects-list')
const searchInput    = $('search')
const btnAddProject  = $('btn-add-project')
const editorOverlay  = $('editor-overlay')
const editorTitle    = $('editor-title')
const editorBadge    = $('editor-badge')
const editorTextarea = $('editor-textarea')
const editorPreview  = $('editor-preview')
const editorBody     = $('editor-body')
const editorClose    = $('editor-close')
const editorSave     = $('editor-save')
const ctxMenu        = $('ctx-menu')
const ctxPinBtn      = $('ctx-pin-btn')
const ctxPinLabel    = $('ctx-pin-label')
const dialogOverlay  = $('dialog-overlay')
const dialogTitle    = $('dialog-title')
const dialogInput    = $('dialog-input')
const dialogError    = $('dialog-error')
const dialogCancel   = $('dialog-cancel')
const dialogConfirm  = $('dialog-confirm')

// ── Init ─────────────────────────────────────────────────────────────────────
async function init() {
  state.docsPath = await window.api.getDocsPath()
  await loadProjects()
  bindListeners()
}

async function loadProjects() {
  const all  = await window.api.getProjects()
  const data = await window.api.readProjectsOrder()
  const { pinned, normal } = applyProjectOrder(all, data)
  state.projectPinned = pinned
  state.projects      = normal
  renderProjects()
}

// ── Order helpers ─────────────────────────────────────────────────────────────
function applyProjectOrder(all, data) {
  if (!data) return { pinned: [], normal: all }
  const { pinned = [], order = [] } = data
  const pinnedFiltered = pinned.filter(p => all.includes(p))
  const pinnedSet      = new Set(pinnedFiltered)
  const normalFiltered = order.filter(p => all.includes(p) && !pinnedSet.has(p))
  const known          = new Set([...pinnedFiltered, ...normalFiltered])
  const leftover       = all.filter(p => !known.has(p))
  return { pinned: pinnedFiltered, normal: [...normalFiltered, ...leftover] }
}

function applyDocOrder(files, data) {
  if (!data) return { pinned: [], normal: files }
  const raw = Array.isArray(data) ? { order: data, pinned: [] } : data
  const { pinned = [], order = [] } = raw
  const pinnedFiltered = pinned.filter(f => files.includes(f))
  const pinnedSet      = new Set(pinnedFiltered)
  const normalFiltered = order.filter(f => files.includes(f) && !pinnedSet.has(f))
  const known          = new Set([...pinnedFiltered, ...normalFiltered])
  const leftover       = files.filter(f => !known.has(f))
  return { pinned: pinnedFiltered, normal: [...normalFiltered, ...leftover] }
}

async function saveProjectOrder() {
  await window.api.saveProjectsOrder({ pinned: state.projectPinned, order: state.projects })
}

async function saveDocOrder(project) {
  await window.api.saveOrder(project, {
    pinned: state.docPinned[project]  || [],
    order:  state.documents[project]  || [],
  })
}

// ── Render ───────────────────────────────────────────────────────────────────
const PIN_SVG = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
  <line x1="12" y1="17" x2="12" y2="22"/>
  <path d="M5 17h14v-1.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V6h1a2 2 0 0 0 0-4H8a2 2 0 0 0 0 4h1v4.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24Z"/>
</svg>`

const DRAG_HANDLE = `<span class="drag-handle" title="Drag to reorder">
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
    <circle cx="9" cy="6" r="1" fill="currentColor"/><circle cx="15" cy="6" r="1" fill="currentColor"/>
    <circle cx="9" cy="12" r="1" fill="currentColor"/><circle cx="15" cy="12" r="1" fill="currentColor"/>
    <circle cx="9" cy="18" r="1" fill="currentColor"/><circle cx="15" cy="18" r="1" fill="currentColor"/>
  </svg>
</span>`

function renderProjects() {
  const q        = state.searchQuery.toLowerCase()
  const allPinned = state.projectPinned
  const allNormal = state.projects
  const filterFn  = p => !q || p.toLowerCase().includes(q)
  const pinned    = allPinned.filter(filterFn)
  const normal    = allNormal.filter(filterFn)

  projectsList.innerHTML = ''

  if (pinned.length === 0 && normal.length === 0) {
    const total = allPinned.length + allNormal.length
    projectsList.innerHTML = `
      <div class="empty-state">
        <p><strong>${total === 0 ? 'No projects yet.' : 'No projects match your search.'}</strong></p>
        <p>${total === 0 ? 'Click "+ New Project" to get started.' : ''}</p>
      </div>`
    return
  }

  if (pinned.length > 0) {
    const div = document.createElement('div')
    div.className = 'pinned-divider'
    div.textContent = 'Pinned'
    projectsList.appendChild(div)
    pinned.forEach(p => projectsList.appendChild(makeProjectEl(p, true)))
  }

  if (normal.length > 0) {
    if (pinned.length > 0) {
      const div = document.createElement('div')
      div.className = 'pinned-divider'
      div.textContent = 'Projects'
      projectsList.appendChild(div)
    }
    normal.forEach(p => projectsList.appendChild(makeProjectEl(p, false)))
  }
}

function makeProjectEl(project, isPinned) {
  const expanded = state.expanded.has(project)
  const el = document.createElement('div')
  el.className = 'project-item' + (expanded ? ' expanded' : '')
  el.dataset.project = project
  el.dataset.pinned  = isPinned ? 'true' : 'false'
  el.draggable = true
  el.innerHTML = `
    <div class="project-header" data-project="${esc(project)}">
      ${DRAG_HANDLE}
      <span class="project-name">${esc(project)}</span>
      ${isPinned ? `<span class="pin-badge" title="Pinned">${PIN_SVG}</span>` : ''}
      <svg class="chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
        <polyline points="6 9 12 15 18 9"/>
      </svg>
    </div>
    <div class="project-docs" style="${expanded ? '' : 'display:none'}">${expanded ? buildDocTiles(project) : ''}</div>`
  return el
}

function buildDocTiles(project) {
  const pinned = state.docPinned[project]  || []
  const normal = state.documents[project]  || []

  const makeTile = (filename, isPinned) => {
    const isMd  = filename.endsWith('.md')
    const label = isMd ? filename.slice(0, -3) : filename
    const ext   = filename.includes('.') ? filename.split('.').pop().toUpperCase() : ''
    return `
      <div class="doc-tile" draggable="true"
           data-project="${esc(project)}" data-filename="${esc(filename)}"
           data-pinned="${isPinned ? 'true' : 'false'}" title="${esc(filename)}">
        ${!isMd && ext ? `<span class="doc-ext">${esc(ext)}</span>` : ''}
        ${isPinned ? `<span class="pin-badge" title="Pinned">${PIN_SVG}</span>` : ''}
        <span class="doc-name">${esc(label)}</span>
      </div>`
  }

  const pinnedTiles = pinned.map(f => makeTile(f, true)).join('')
  const normalTiles = normal.map(f => makeTile(f, false)).join('')

  return pinnedTiles + normalTiles + `
    <div class="doc-tile doc-tile-add" data-project="${esc(project)}" data-add="true">
      <span class="add-icon">+</span>
    </div>`
}

// ── Listeners ─────────────────────────────────────────────────────────────────
function bindListeners() {
  searchInput.addEventListener('input', e => { state.searchQuery = e.target.value; renderProjects() })
  btnAddProject.addEventListener('click', () => openDialog('new-project'))

  // Clicks
  projectsList.addEventListener('click', async e => {
    if (e.target.closest('[data-add="true"]')) {
      openDialog('new-document', e.target.closest('[data-add]').dataset.project)
      return
    }
    const tile = e.target.closest('.doc-tile:not([data-add])')
    if (tile) {
      const { project, filename } = tile.dataset
      filename.endsWith('.md') ? await openEditor(project, filename) : await window.api.openFile(project, filename)
      return
    }
    const header = e.target.closest('.project-header')
    if (header && !e.target.closest('.drag-handle')) await toggleProject(header.dataset.project)
  })

  // Right-click
  projectsList.addEventListener('contextmenu', e => {
    e.preventDefault()
    const tile   = e.target.closest('.doc-tile:not([data-add])')
    const header = e.target.closest('.project-header')
    if (tile)        showCtxMenu(e.clientX, e.clientY, { type: 'document', project: tile.dataset.project, filename: tile.dataset.filename, pinned: tile.dataset.pinned === 'true' })
    else if (header) showCtxMenu(e.clientX, e.clientY, { type: 'project',  project: header.dataset.project, pinned: header.closest('.project-item').dataset.pinned === 'true' })
  })

  // track whether the last mousedown was on a drag handle
  let projDragReady = false
  projectsList.addEventListener('mousedown', e => {
    projDragReady = !!e.target.closest('.drag-handle')
  })

  // ── Drag ─────────────────────────────────────────────────────────────────
  projectsList.addEventListener('dragstart', e => {
    const tile   = e.target.closest('.doc-tile:not([data-add])')
    const projEl = e.target.closest('.project-item')

    if (tile) {
      state.drag = { source: tile, target: null, before: true, kind: 'doc' }
      e.dataTransfer.effectAllowed = 'move'
      e.dataTransfer.setData('text/plain', tile.dataset.filename)
      setTimeout(() => tile.classList.add('dragging'), 0)
    } else if (projEl && projDragReady) {
      projDragReady = false
      state.drag = { source: projEl, target: null, before: true, kind: 'project' }
      e.dataTransfer.effectAllowed = 'move'
      e.dataTransfer.setData('text/plain', projEl.dataset.project)
      setTimeout(() => projEl.classList.add('proj-dragging'), 0)
    } else {
      e.preventDefault()
    }
  })

  projectsList.addEventListener('dragover', e => {
    if (state.drag.kind === 'doc') {
      const tile = e.target.closest('.doc-tile:not([data-add])')
      if (!tile || tile === state.drag.source) return
      // only allow drop within same pin group
      if (tile.dataset.pinned !== state.drag.source.dataset.pinned) return
      e.preventDefault()
      clearDropIndicators()
      const { left, width } = tile.getBoundingClientRect()
      state.drag.before = e.clientX < left + width / 2
      tile.classList.add(state.drag.before ? 'drop-before' : 'drop-after')
      state.drag.target = tile
    } else if (state.drag.kind === 'project') {
      const projEl = e.target.closest('.project-item')
      if (!projEl || projEl === state.drag.source) return
      // only allow drop within same pin group
      if (projEl.dataset.pinned !== state.drag.source.dataset.pinned) return
      e.preventDefault()
      clearDropIndicators()
      const { top, height } = projEl.getBoundingClientRect()
      state.drag.before = e.clientY < top + height / 2
      projEl.classList.add(state.drag.before ? 'drop-above' : 'drop-below')
      state.drag.target = projEl
    }
  })

  projectsList.addEventListener('dragleave', e => {
    if (!e.target.closest('.doc-tile') && !e.target.closest('.project-item')) clearDropIndicators()
  })

  projectsList.addEventListener('dragend', () => {
    clearDropIndicators()
    state.drag.source?.classList.remove('dragging', 'proj-dragging')
    state.drag = { source: null, target: null, before: true, kind: null }
  })

  projectsList.addEventListener('drop', async e => {
    e.preventDefault()
    const { source, target, before, kind } = state.drag
    if (!source || !target || source === target) return

    if (kind === 'doc') {
      const project  = source.dataset.project
      const srcFile  = source.dataset.filename
      const tgtFile  = target.dataset.filename
      const isPinned = source.dataset.pinned === 'true'
      const arr      = isPinned ? (state.docPinned[project] ||= []) : (state.documents[project] ||= [])
      reorderArr(arr, srcFile, tgtFile, before)
      await saveDocOrder(project)
      renderProjects()
    } else if (kind === 'project') {
      const srcName  = source.dataset.project
      const tgtName  = target.dataset.project
      const isPinned = source.dataset.pinned === 'true'
      const arr      = isPinned ? state.projectPinned : state.projects
      reorderArr(arr, srcName, tgtName, before)
      await saveProjectOrder()
      renderProjects()
    }
  })

  // Context menu
  ctxMenu.addEventListener('click', handleCtxAction)

  // Editor
  editorClose.addEventListener('click', closeEditor)
  editorSave.addEventListener('click', saveDoc)
  editorTextarea.addEventListener('input', onEditorInput)
  editorOverlay.addEventListener('mousedown', e => { if (e.target === editorOverlay) closeEditor() })
  document.querySelectorAll('.etab').forEach(btn => {
    btn.addEventListener('click', () => setEditorMode(btn.dataset.mode))
  })

  // Dialog
  dialogCancel.addEventListener('click', closeDialog)
  dialogConfirm.addEventListener('click', confirmDialog)
  dialogInput.addEventListener('keydown', e => { if (e.key === 'Enter') confirmDialog() })
  dialogInput.addEventListener('input', () => clearDialogError())

  // Global keys
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      if (!ctxMenu.classList.contains('hidden'))        { hideCtxMenu();  return }
      if (!dialogOverlay.classList.contains('hidden'))  { closeDialog();  return }
      if (!editorOverlay.classList.contains('hidden'))  { closeEditor();  return }
    }
    if ((e.ctrlKey || e.metaKey) && e.key === 's') { e.preventDefault(); if (state.editor) saveDoc() }
  })

  document.addEventListener('click', e => {
    if (!ctxMenu.classList.contains('hidden') && !ctxMenu.contains(e.target)) hideCtxMenu()
  })
}

// ── Project expand/collapse ───────────────────────────────────────────────────
async function toggleProject(project) {
  if (state.expanded.has(project)) {
    state.expanded.delete(project)
  } else {
    state.expanded.add(project)
    if (!state.documents[project]) {
      const files = await window.api.getDocuments(project)
      const data  = await window.api.readOrder(project)
      const { pinned, normal } = applyDocOrder(files, data)
      state.docPinned[project]  = pinned
      state.documents[project]  = normal
    }
  }
  renderProjects()
}

async function refreshProjectDocs(project) {
  const files = await window.api.getDocuments(project)
  const data  = await window.api.readOrder(project)
  const { pinned, normal } = applyDocOrder(files, data)
  state.docPinned[project]  = pinned
  state.documents[project]  = normal
  renderProjects()
}

// ── Array helpers ─────────────────────────────────────────────────────────────
function reorderArr(arr, srcName, tgtName, before) {
  const fromIdx = arr.indexOf(srcName)
  if (fromIdx === -1) return
  arr.splice(fromIdx, 1)
  let toIdx = arr.indexOf(tgtName)
  arr.splice(before ? toIdx : toIdx + 1, 0, srcName)
}

function clearDropIndicators() {
  document.querySelectorAll('.drop-before,.drop-after,.drop-above,.drop-below')
    .forEach(el => el.classList.remove('drop-before','drop-after','drop-above','drop-below'))
}

// ── Context menu ──────────────────────────────────────────────────────────────
function showCtxMenu(x, y, target) {
  state.ctxTarget = target
  ctxPinLabel.textContent = target.pinned ? 'Unpin' : 'Pin'
  const mw = 160, mh = 115
  ctxMenu.style.left = `${x + mw > window.innerWidth  ? x - mw : x}px`
  ctxMenu.style.top  = `${y + mh > window.innerHeight ? y - mh : y}px`
  ctxMenu.classList.remove('hidden')
}

function hideCtxMenu() {
  ctxMenu.classList.add('hidden')
  state.ctxTarget = null
}

async function handleCtxAction(e) {
  const btn = e.target.closest('.ctx-item')
  if (!btn) return
  const action = btn.dataset.action
  const t = state.ctxTarget
  hideCtxMenu()
  if (!t) return

  if (action === 'pin') {
    if (t.type === 'project') {
      if (t.pinned) {
        state.projectPinned = state.projectPinned.filter(p => p !== t.project)
        state.projects = [t.project, ...state.projects]
      } else {
        state.projects = state.projects.filter(p => p !== t.project)
        state.projectPinned = [...state.projectPinned, t.project]
      }
      await saveProjectOrder()
      renderProjects()
    } else {
      const project = t.project
      if (t.pinned) {
        state.docPinned[project]  = (state.docPinned[project]  || []).filter(f => f !== t.filename)
        state.documents[project]  = [t.filename, ...(state.documents[project] || [])]
      } else {
        state.documents[project]  = (state.documents[project]  || []).filter(f => f !== t.filename)
        state.docPinned[project]  = [...(state.docPinned[project] || []), t.filename]
      }
      await saveDocOrder(project)
      renderProjects()
    }
    return
  }

  if (action === 'rename') {
    t.type === 'project'
      ? openDialog('rename-project', t.project)
      : openDialog('rename-document', t.project, t.filename)
    return
  }

  if (action === 'delete') {
    if (t.type === 'project') {
      const ok = await window.api.showConfirm(`Delete project "${t.project}"?`, 'This will permanently delete the project and all documents inside it.')
      if (!ok) return
      await window.api.deleteProject(t.project)
      state.expanded.delete(t.project)
      delete state.documents[t.project]
      delete state.docPinned[t.project]
      state.projects       = state.projects.filter(p => p !== t.project)
      state.projectPinned  = state.projectPinned.filter(p => p !== t.project)
      await saveProjectOrder()
      renderProjects()
    } else {
      const ok = await window.api.showConfirm(`Delete "${t.filename}"?`, 'This file will be permanently deleted.')
      if (!ok) return
      await window.api.deleteDocument(t.project, t.filename)
      await refreshProjectDocs(t.project)
    }
  }
}

// ── Dialog ───────────────────────────────────────────────────────────────────
const FORBIDDEN_RE = /[\\/:*?"<>|]/

function validateName(raw, isProject) {
  if (!raw) return 'Name cannot be empty.'
  if (FORBIDDEN_RE.test(raw)) {
    const bad = raw.split('').filter(c => FORBIDDEN_RE.test(c))
    return `Invalid character${bad.length > 1 ? 's' : ''}: ${[...new Set(bad)].join('  ')}  — the following are not allowed: \\ / : * ? " < > |`
  }
  if (!isProject && raw.startsWith('.')) return 'Name cannot start with a dot.'
  if (raw.length > 200) return 'Name is too long (max 200 characters).'
  return null
}

function openDialog(mode, project = null, filename = null) {
  state.dialog = { mode, project, filename }
  const labels = {
    'new-project':     { title: 'New Project',                                 confirm: 'Create', placeholder: 'Project name…' },
    'new-document':    { title: 'New Document',                                confirm: 'Create', placeholder: 'Document name…' },
    'rename-project':  { title: `Rename "${project}"`,                         confirm: 'Rename', placeholder: project },
    'rename-document': { title: `Rename "${filename?.replace(/\.md$/, '')}"`,  confirm: 'Rename', placeholder: filename?.replace(/\.md$/, '') },
  }
  const l = labels[mode]
  dialogTitle.textContent   = l.title
  dialogConfirm.textContent = l.confirm
  dialogInput.placeholder   = l.placeholder
  dialogInput.value         = mode.startsWith('rename') ? (filename ? filename.replace(/\.md$/, '') : project) : ''
  clearDialogError()
  dialogOverlay.classList.remove('hidden')
  setTimeout(() => { dialogInput.select(); dialogInput.focus() }, 40)
}

function closeDialog() {
  dialogOverlay.classList.add('hidden')
  state.dialog = null
  dialogInput.value = ''
  clearDialogError()
}

function showDialogError(msg) {
  dialogError.textContent = msg
  dialogError.classList.remove('hidden')
  dialogInput.style.borderColor = 'var(--danger)'
  dialogInput.focus()
}

function clearDialogError() {
  dialogError.classList.add('hidden')
  dialogError.textContent = ''
  dialogInput.style.borderColor = ''
}

async function confirmDialog() {
  const raw = dialogInput.value.trim()
  const { mode, project, filename } = state.dialog
  const isProject = mode.includes('project')

  const err = validateName(raw, isProject)
  if (err) { showDialogError(err); return }

  if (mode === 'new-project') {
    const ok = await window.api.createProject(raw)
    if (!ok) { showDialogError('A project with this name already exists.'); return }
    await loadProjects()
  }

  if (mode === 'new-document') {
    const fname = raw.endsWith('.md') ? raw : raw + '.md'
    const ok = await window.api.createDocument(project, fname)
    if (!ok) { showDialogError('A document with this name already exists.'); return }
    await refreshProjectDocs(project)
    closeDialog()
    await openEditor(project, fname)
    return
  }

  if (mode === 'rename-project') {
    if (raw === project) { closeDialog(); return }
    const ok = await window.api.renameProject(project, raw)
    if (!ok) { showDialogError('A project with this name already exists.'); return }
    if (state.expanded.has(project)) {
      state.expanded.delete(project)
      state.expanded.add(raw)
      if (state.documents[project])  { state.documents[raw]  = state.documents[project];  delete state.documents[project] }
      if (state.docPinned[project])  { state.docPinned[raw]  = state.docPinned[project];  delete state.docPinned[project] }
    }
    const replaceIn = arr => { const i = arr.indexOf(project); if (i !== -1) arr[i] = raw }
    replaceIn(state.projects)
    replaceIn(state.projectPinned)
    await saveProjectOrder()
    renderProjects()
    closeDialog()
    return
  }

  if (mode === 'rename-document') {
    const newName = raw.endsWith('.md') ? raw : raw + '.md'
    if (newName === filename) { closeDialog(); return }
    const ok = await window.api.renameDocument(project, filename, newName)
    if (!ok) { showDialogError('A document with this name already exists.'); return }
    await refreshProjectDocs(project)
  }

  closeDialog()
}

// ── Editor ───────────────────────────────────────────────────────────────────
async function openEditor(project, filename) {
  const content = await window.api.readDocument(project, filename)
  state.editor = { project, filename, original: content, unsaved: false }
  editorTitle.textContent = filename.replace(/\.md$/, '')
  editorBadge.classList.add('hidden')
  editorTextarea.value = content
  renderMd(content)
  setEditorMode('split')
  editorOverlay.classList.remove('hidden')
  editorTextarea.focus()
}

function closeEditor() {
  if (state.editor?.unsaved && !confirm('You have unsaved changes. Close anyway?')) return
  editorOverlay.classList.add('hidden')
  state.editor = null
}

function onEditorInput() {
  const val = editorTextarea.value
  renderMd(val)
  if (state.editor) {
    state.editor.unsaved = val !== state.editor.original
    editorBadge.classList.toggle('hidden', !state.editor.unsaved)
  }
}

async function saveDoc() {
  if (!state.editor) return
  const { project, filename } = state.editor
  const content = editorTextarea.value
  await window.api.saveDocument(project, filename, content)
  state.editor.original = content
  state.editor.unsaved  = false
  editorBadge.classList.add('hidden')
  editorSave.textContent = 'Saved ✓'
  editorSave.classList.add('saved')
  setTimeout(() => { editorSave.textContent = 'Save'; editorSave.classList.remove('saved') }, 1600)
}

function setEditorMode(mode) {
  document.querySelectorAll('.etab').forEach(b => b.classList.toggle('active', b.dataset.mode === mode))
  editorBody.dataset.mode = mode
}

function renderMd(source) {
  const base    = state.docsPath.replace(/\\/g, '/')
  const project = state.editor?.project || ''
  const html    = marked.parse(source)
  const fixed   = html.replace(
    /(<img\s[^>]*src=")(?!https?:\/\/|file:\/\/\/|data:)([^"]+)"/gi,
    (_, prefix, p) => `${prefix}file:///${base}/${project}/${p}"`
  )
  editorPreview.innerHTML = fixed
}

// ── Utils ─────────────────────────────────────────────────────────────────────
function esc(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

// ── Boot ──────────────────────────────────────────────────────────────────────
$('btn-min').addEventListener('click', () => window.api.winMinimize())
$('btn-max').addEventListener('click', () => window.api.winMaximize())
$('btn-close').addEventListener('click', () => window.api.winClose())

init()
