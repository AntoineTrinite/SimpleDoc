const { app, BrowserWindow, ipcMain, Menu, dialog, shell } = require('electron')
const path = require('path')
const fs = require('fs')

const DOCS_PATH = path.join(app.getPath('documents'), 'SimpleDocumentation')

function ensureDocs() {
  if (!fs.existsSync(DOCS_PATH)) fs.mkdirSync(DOCS_PATH, { recursive: true })
}

function createWindow() {
  ensureDocs()
  const win = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 860,
    minHeight: 560,
    backgroundColor: '#0e0e0f',
    icon: path.join(__dirname, 'assets', 'icon.png'),
    show: false,
    frame: false,
    titleBarStyle: 'hidden',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  })
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'))
  win.once('ready-to-show', () => win.show())
}

app.whenReady().then(createWindow)
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit() })
app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow() })

// ── Projects ────────────────────────────────────────────────────────────────

ipcMain.handle('get-projects', () => {
  ensureDocs()
  return fs.readdirSync(DOCS_PATH, { withFileTypes: true })
    .filter(d => d.isDirectory())
    .map(d => d.name)
    .sort((a, b) => a.localeCompare(b))
})

ipcMain.handle('create-project', (_, name) => {
  const p = path.join(DOCS_PATH, name)
  if (fs.existsSync(p)) return false
  fs.mkdirSync(p)
  return true
})

ipcMain.handle('delete-project', (_, name) => {
  fs.rmSync(path.join(DOCS_PATH, name), { recursive: true, force: true })
  return true
})

ipcMain.handle('rename-project', (_, oldName, newName) => {
  const oldP = path.join(DOCS_PATH, oldName)
  const newP = path.join(DOCS_PATH, newName)
  if (fs.existsSync(newP)) return false
  fs.renameSync(oldP, newP)
  return true
})

// ── Documents ────────────────────────────────────────────────────────────────

ipcMain.handle('get-documents', (_, project) => {
  const p = path.join(DOCS_PATH, project)
  if (!fs.existsSync(p)) return []
  return fs.readdirSync(p, { withFileTypes: true })
    .filter(f => f.isFile() && f.name !== ORDER_FILE)
    .map(f => f.name)
    .sort((a, b) => a.localeCompare(b))
})

ipcMain.handle('read-document', (_, project, filename) => {
  const p = path.join(DOCS_PATH, project, filename)
  if (!fs.existsSync(p)) return ''
  return fs.readFileSync(p, 'utf-8')
})

ipcMain.handle('save-document', (_, project, filename, content) => {
  fs.writeFileSync(path.join(DOCS_PATH, project, filename), content, 'utf-8')
  return true
})

ipcMain.handle('create-document', (_, project, filename) => {
  const p = path.join(DOCS_PATH, project, filename)
  if (fs.existsSync(p)) return false
  fs.writeFileSync(p, '', 'utf-8')
  return true
})

ipcMain.handle('delete-document', (_, project, filename) => {
  fs.unlinkSync(path.join(DOCS_PATH, project, filename))
  return true
})

ipcMain.handle('rename-document', (_, project, oldName, newName) => {
  const oldP = path.join(DOCS_PATH, project, oldName)
  const newP = path.join(DOCS_PATH, project, newName)
  if (fs.existsSync(newP)) return false
  fs.renameSync(oldP, newP)
  return true
})

ipcMain.handle('open-file', (_, project, filename) => {
  shell.openPath(path.join(DOCS_PATH, project, filename))
  return true
})

// ── Order files ──────────────────────────────────────────────────────────────

const ORDER_FILE    = '.simpledoc-order.json'
const PROJECTS_FILE = '.simpledoc-projects.json'

ipcMain.handle('read-order', (_, project) => {
  const p = path.join(DOCS_PATH, project, ORDER_FILE)
  if (!fs.existsSync(p)) return null
  try {
    const data = JSON.parse(fs.readFileSync(p, 'utf-8'))
    // backward-compat: old format was a plain array
    if (Array.isArray(data)) return { order: data, pinned: [] }
    return data
  } catch { return null }
})

ipcMain.handle('save-order', (_, project, data) => {
  fs.writeFileSync(path.join(DOCS_PATH, project, ORDER_FILE), JSON.stringify(data), 'utf-8')
  return true
})

ipcMain.handle('read-projects-order', () => {
  const p = path.join(DOCS_PATH, PROJECTS_FILE)
  if (!fs.existsSync(p)) return null
  try { return JSON.parse(fs.readFileSync(p, 'utf-8')) } catch { return null }
})

ipcMain.handle('save-projects-order', (_, data) => {
  fs.writeFileSync(path.join(DOCS_PATH, PROJECTS_FILE), JSON.stringify(data), 'utf-8')
  return true
})

// ── Dialogs & Menus ──────────────────────────────────────────────────────────

ipcMain.handle('show-confirm', async (event, title, detail) => {
  const win = BrowserWindow.fromWebContents(event.sender)
  const { response } = await dialog.showMessageBox(win, {
    type: 'warning',
    buttons: ['Cancel', 'Delete'],
    defaultId: 0,
    cancelId: 0,
    title,
    message: title,
    detail,
  })
  return response === 1
})

ipcMain.handle('show-context-menu', (event, type) => {
  return new Promise(resolve => {
    const items = [
      { label: 'Rename', click: () => resolve('rename') },
      { type: 'separator' },
      { label: 'Delete', click: () => resolve('delete') },
    ]
    const menu = Menu.buildFromTemplate(items)
    menu.popup({ window: BrowserWindow.fromWebContents(event.sender) })
    menu.once('menu-closed', () => resolve(null))
  })
})

ipcMain.handle('get-docs-path', () => DOCS_PATH)

// Window controls
ipcMain.on('win-minimize', e => BrowserWindow.fromWebContents(e.sender).minimize())
ipcMain.on('win-maximize', e => {
  const w = BrowserWindow.fromWebContents(e.sender)
  w.isMaximized() ? w.unmaximize() : w.maximize()
})
ipcMain.on('win-close', e => BrowserWindow.fromWebContents(e.sender).close())
