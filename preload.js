const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('api', {
  getDocsPath:     ()                         => ipcRenderer.invoke('get-docs-path'),
  // projects
  getProjects:     ()                         => ipcRenderer.invoke('get-projects'),
  createProject:   (name)                     => ipcRenderer.invoke('create-project', name),
  deleteProject:   (name)                     => ipcRenderer.invoke('delete-project', name),
  renameProject:   (old, next)                => ipcRenderer.invoke('rename-project', old, next),
  // documents
  getDocuments:    (project)                  => ipcRenderer.invoke('get-documents', project),
  readDocument:    (project, file)            => ipcRenderer.invoke('read-document', project, file),
  saveDocument:    (project, file, content)   => ipcRenderer.invoke('save-document', project, file, content),
  createDocument:  (project, file)            => ipcRenderer.invoke('create-document', project, file),
  deleteDocument:  (project, file)            => ipcRenderer.invoke('delete-document', project, file),
  renameDocument:  (project, old, next)       => ipcRenderer.invoke('rename-document', project, old, next),
  openFile:        (project, file)            => ipcRenderer.invoke('open-file', project, file),
  // ui helpers
  showConfirm:     (title, detail)            => ipcRenderer.invoke('show-confirm', title, detail),
  showContextMenu: (type)                     => ipcRenderer.invoke('show-context-menu', type),
  // order
  readOrder:          (project)        => ipcRenderer.invoke('read-order', project),
  saveOrder:          (project, data)  => ipcRenderer.invoke('save-order', project, data),
  readProjectsOrder:  ()               => ipcRenderer.invoke('read-projects-order'),
  saveProjectsOrder:  (data)           => ipcRenderer.invoke('save-projects-order', data),
  // window controls
  winMinimize: () => ipcRenderer.send('win-minimize'),
  winMaximize: () => ipcRenderer.send('win-maximize'),
  winClose:    () => ipcRenderer.send('win-close'),
})
