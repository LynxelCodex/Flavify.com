const http = require('http');
const fs = require('fs');
const path = require('path');
const { app, BrowserWindow, ipcMain, globalShortcut, screen, session } = require('electron');

// Allow YouTube audio playback immediately without extra gesture blocks
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');

let mainWin = null;
let overlayWin = null;
let clickThrough = true;
let localServer = null;
let localOrigin = '';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp'
};

function startLocalWebServer() {
  return new Promise((resolve, reject) => {
    const webRoot = path.join(__dirname, '..', 'web');
    localServer = http.createServer((req, res) => {
      const urlPath = (req.url || '/').split('?')[0];
      let rel = urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, '');
      const filePath = path.normalize(path.join(webRoot, rel));
      if (!filePath.startsWith(webRoot)) {
        res.writeHead(403); res.end('Forbidden'); return;
      }
      fs.readFile(filePath, (err, data) => {
        if (err) {
          res.writeHead(404); res.end('Not Found'); return;
        }
        const ext = path.extname(filePath).toLowerCase();
        res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
        res.end(data);
      });
    });
    localServer.listen(0, '127.0.0.1', () => {
      const port = localServer.address().port;
      localOrigin = `http://127.0.0.1:${port}`;
      resolve(localOrigin);
    });
    localServer.on('error', reject);
  });
}

function createMainWindow() {
  mainWin = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 900,
    minHeight: 620,
    backgroundColor: '#090910',
    title: 'Flavify — Desktop',
    icon: path.join(__dirname, '..', 'web', 'icons', 'icon-512.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      webSecurity: true
    }
  });

  mainWin.setMenuBarVisibility(false);
  // Load via http://127.0.0.1:<port> so YouTube IFrame API accepts the origin & Referer (fixes Error 153)
  mainWin.loadURL(`${localOrigin}/index.html`);
  mainWin.on('closed', () => {
    if (overlayWin && !overlayWin.isDestroyed()) overlayWin.close();
    mainWin = null;
  });
}

function createOverlayWindow() {
  if (overlayWin && !overlayWin.isDestroyed()) {
    overlayWin.showInactive();
    return overlayWin;
  }

  const { width, height } = screen.getPrimaryDisplay().workAreaSize;
  const ovW = 760;
  const ovH = 220;

  overlayWin = new BrowserWindow({
    width: ovW,
    height: ovH,
    x: Math.round((width - ovW) / 2),
    y: height - ovH - 40,
    transparent: true,
    frame: false,
    hasShadow: false,
    resizable: true,
    alwaysOnTop: true,
    skipTaskbar: true,
    focusable: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  overlayWin.setAlwaysOnTop(true, 'screen-saver');
  overlayWin.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  overlayWin.setIgnoreMouseEvents(true, { forward: true });
  clickThrough = true;

  overlayWin.loadFile(path.join(__dirname, 'overlay.html'));
  overlayWin.on('closed', () => {
    overlayWin = null;
    if (mainWin && !mainWin.isDestroyed()) mainWin.webContents.send('flavify:control', 'overlay-closed');
  });
  return overlayWin;
}

function toggleOverlay() {
  if (overlayWin && !overlayWin.isDestroyed() && overlayWin.isVisible()) {
    overlayWin.hide();
    if (mainWin && !mainWin.isDestroyed()) mainWin.webContents.send('flavify:control', 'overlay-closed');
    return false;
  }
  const win = createOverlayWindow();
  win.showInactive();
  if (mainWin && !mainWin.isDestroyed()) mainWin.webContents.send('flavify:control', 'overlay-opened');
  return true;
}

function toggleClickThrough() {
  if (!overlayWin || overlayWin.isDestroyed()) return;
  clickThrough = !clickThrough;
  overlayWin.setFocusable(!clickThrough);
  overlayWin.setIgnoreMouseEvents(clickThrough, { forward: true });
  overlayWin.webContents.send('flavify:drag-mode', !clickThrough);
}

app.whenReady().then(async () => {
  await startLocalWebServer();

  // Ensure YouTube always receives a valid HTTP Referer header from our local server
  session.defaultSession.webRequest.onBeforeSendHeaders(
    { urls: ['*://*.youtube.com/*', '*://*.youtube-nocookie.com/*', '*://*.googlevideo.com/*'] },
    (details, callback) => {
      details.requestHeaders['Referer'] = `${localOrigin}/`;
      callback({ requestHeaders: details.requestHeaders });
    }
  );

  createMainWindow();

  ipcMain.handle('flavify:toggle-overlay', () => toggleOverlay());
  ipcMain.on('flavify:lyric-frame', (_ev, payload) => {
    if (overlayWin && !overlayWin.isDestroyed() && overlayWin.isVisible()) {
      overlayWin.webContents.send('flavify:lyric-frame', payload);
    }
  });

  globalShortcut.register('CommandOrControl+Shift+L', () => toggleOverlay());
  globalShortcut.register('CommandOrControl+Shift+K', () => toggleClickThrough());
  globalShortcut.register('CommandOrControl+Shift+Space', () => {
    if (mainWin && !mainWin.isDestroyed()) mainWin.webContents.send('flavify:control', 'playpause');
  });
  globalShortcut.register('CommandOrControl+Shift+Right', () => {
    if (mainWin && !mainWin.isDestroyed()) mainWin.webContents.send('flavify:control', 'next');
  });
  globalShortcut.register('CommandOrControl+Shift+Left', () => {
    if (mainWin && !mainWin.isDestroyed()) mainWin.webContents.send('flavify:control', 'prev');
  });
});

app.on('will-quit', () => {
  globalShortcut.unregisterAll();
  if (localServer) { try { localServer.close(); } catch (e) {} }
});
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
