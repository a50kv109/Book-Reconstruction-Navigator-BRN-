'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('brnDesktop', Object.freeze({
  isDesktop: true,
  platform: process.platform,
  getVersion: () => ipcRenderer.invoke('brn:get-version'),
  getPaths: () => ipcRenderer.invoke('brn:get-paths'),
  openFileDialog: (options) => ipcRenderer.invoke('brn:open-file-dialog', options),
  showItemInFolder: (targetPath) => ipcRenderer.invoke('brn:show-in-folder', targetPath),
  openExternalSafe: (url) => ipcRenderer.invoke('brn:open-external-safe', url),
}));
