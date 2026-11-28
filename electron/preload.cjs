// What the MasterPOS page may use from the desktop app (read by masterpos/services/printer.js)
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('desktop', {
  isDesktop: true,
  platform: process.platform,
  printers: () => ipcRenderer.invoke('list-printers'),
  printHtml: (opts) => ipcRenderer.invoke('print-html', opts),
});
