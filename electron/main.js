const path = require('path');
const { app, BrowserWindow, ipcMain, globalShortcut, screen } = require('electron');

let mainWin = null;
let overlayWin = null;
let clickThrough = true;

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
      nodeIntegration: false
    }
  });

  mainWin.setMenuBarVisibility(false);
  mainWin.loadFile(path.join(__dirname, '..', 'web', 'index.html'));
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

  // Keep above Borderless Windowed PC games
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

app.whenReady().then(() => {
  createMainWindow();

  ipcMain.handle('flavify:toggle-overlay', () => toggleOverlay());
  ipcMain.on('flavify:lyric-frame', (_ev, payload) => {
    if (overlayWin && !overlayWin.isDestroyed() && overlayWin.isVisible()) {
      overlayWin.webContents.send('flavify:lyric-frame', payload);
    }
  });

  // Global in-game hotkeys (work while gaming)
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

app.on('will-quit', () => globalShortcut.unregisterAll());
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
