/*
  MasterPOS Desktop: the MasterPOS app (../masterpos, built for the web by `npm run web` into ./app)
  in a desktop window, plus what a browser can't do:
    - serves the app from app://masterpos (works with no internet; orders and returns are kept offline by the app)
    - lets the app call the shop API (adds the CORS headers the server doesn't send for every header)
    - prints bills straight to the chosen printer with no print window (window.desktop.printHtml)
    - lists the computer's printers (window.desktop.printers)
  Barcode / QR scanners need nothing here: they type like a keyboard and the app reads them (masterpos/components/scan.js).
*/
const { app, BrowserWindow, protocol, ipcMain, session, shell, Menu } = require('electron');
const path = require('path');
const fs = require('fs');

const APP_DIR = path.join(__dirname, '..', 'app');
const DEV_URL = process.env.MPD_DEV_URL || ''; // e.g. http://localhost:8087 (expo start --web in ../masterpos)
const START_URL = DEV_URL || 'app://masterpos/';

protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true } },
]);

// One window only: opening MasterPOS again brings the open one to the front
if (!app.requestSingleInstanceLock()) app.quit();

let win = null;

function serveApp() {
  protocol.registerFileProtocol('app', (request, respond) => {
    let rel = decodeURIComponent(new URL(request.url).pathname || '/');
    const file = path.normalize(path.join(APP_DIR, rel));
    // Never outside the app folder; unknown paths (app routes) get the app itself
    if (!file.startsWith(APP_DIR) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
      respond({ path: path.join(APP_DIR, 'index.html') });
      return;
    }
    respond({ path: file });
  });
}

// The shop API answers browsers with only some headers allowed: allow what the app sends
function allowApi() {
  session.defaultSession.webRequest.onHeadersReceived({ urls: ['https://*/*', 'http://*/*'] }, (d, done) => {
    const headers = {};
    Object.entries(d.responseHeaders || {}).forEach(([k, v]) => { if (!/^access-control-/i.test(k)) headers[k] = v; });
    headers['Access-Control-Allow-Origin'] = ['*'];
    headers['Access-Control-Allow-Headers'] = ['*'];
    headers['Access-Control-Allow-Methods'] = ['GET, POST, PUT, DELETE, OPTIONS'];
    headers['Access-Control-Expose-Headers'] = ['*'];
    done({ responseHeaders: headers });
  });
}

function createWindow() {
  win = new BrowserWindow({
    width: 1366,
    height: 820,
    minWidth: 900,
    minHeight: 600,
    title: 'MasterPOS',
    icon: path.join(__dirname, '..', 'build', 'icon.png'),
    backgroundColor: '#f2f5f4',
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      spellcheck: false,
    },
  });
  win.maximize();
  win.once('ready-to-show', () => win.show());
  win.loadURL(START_URL);

  // Links (WhatsApp, maps, the developer's site…) open in the normal browser
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^(https?|mailto|tel|whatsapp):/i.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (e, url) => {
    if (!url.startsWith(START_URL) && !url.startsWith('app://')) { e.preventDefault(); shell.openExternal(url); }
  });

  // F5 reload · F11 full screen · Ctrl+Shift+I developer tools
  win.webContents.on('before-input-event', (e, input) => {
    if (input.type !== 'keyDown') return;
    if (input.key === 'F5') { win.webContents.reload(); e.preventDefault(); }
    else if (input.key === 'F11') { win.setFullScreen(!win.isFullScreen()); e.preventDefault(); }
    else if (input.key.toLowerCase() === 'i' && input.control && input.shift) { win.webContents.toggleDevTools(); e.preventDefault(); }
  });
}

// ---------- Printing ----------

ipcMain.handle('list-printers', async () => {
  const wc = win && win.webContents;
  if (!wc) return [];
  const list = await wc.getPrintersAsync();
  return list.map((p) => ({ name: p.name, displayName: p.displayName || p.name, isDefault: !!p.isDefault }));
});

/*
  { html, device, silent, copies, paperMm }
  device + silent: straight to that printer. Otherwise the print window opens.
  paperMm (58 / 80): a receipt roll, the page as long as the bill. 0: A4.
*/
ipcMain.handle('print-html', async (_e, opts = {}) => {
  const { html = '', device = '', silent = false, copies = 1, paperMm = 0 } = opts;
  const pw = new BrowserWindow({ show: false, width: paperMm ? 400 : 800, height: 1000, webPreferences: { contextIsolation: true, javascript: true } });
  try {
    await pw.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`);
    // Wait for the logo and QR (at most 3 s)
    await pw.webContents.executeJavaScript(`new Promise((ok) => {
      const imgs = Array.from(document.images);
      const done = () => imgs.every((i) => i.complete);
      if (done()) return ok();
      imgs.forEach((i) => { i.onload = i.onerror = () => done() && ok(); });
      setTimeout(ok, 3000);
    })`);
    const options = {
      silent: !!(silent && device),
      deviceName: device || undefined,
      copies: Math.min(3, Math.max(1, Number(copies) || 1)),
      printBackground: true,
    };
    if (paperMm) {
      // Roll: one page as wide as the paper and as long as the whole bill (microns), so the printer never cuts
      // in the middle (e.g. before the QR code). The page's height already includes the bill's zoom.
      await pw.webContents.insertCSS('*, *::before, *::after { page-break-inside: auto !important; break-inside: auto !important; page-break-before: auto !important; page-break-after: auto !important; }');
      const px = await pw.webContents.executeJavaScript('Math.ceil(Math.max(document.documentElement.scrollHeight, document.documentElement.getBoundingClientRect().height))');
      const heightMm = Math.max(60, Math.ceil((px * 25.4) / 96) + 12);
      options.pageSize = { width: Math.round(paperMm * 1000), height: Math.round(heightMm * 1000) };
      options.margins = { marginType: 'none' };
    } else {
      options.pageSize = 'A4';
    }
    const result = await new Promise((resolve) => {
      pw.webContents.print(options, (ok, reason) => resolve({ ok, error: ok ? '' : reason }));
    });
    // "cancelled": the person closed the print window, not an error
    if (!result.ok && /cancel/i.test(result.error || '')) return { ok: true, cancelled: true };
    return result;
  } catch (err) {
    return { ok: false, error: err.message };
  } finally {
    setTimeout(() => { if (!pw.isDestroyed()) pw.destroy(); }, 500);
  }
});

// ---------- App ----------

app.on('second-instance', () => {
  if (win) { if (win.isMinimized()) win.restore(); win.focus(); }
});

app.whenReady().then(() => {
  Menu.setApplicationMenu(null);
  serveApp();
  allowApi();
  createWindow();
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});

app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
