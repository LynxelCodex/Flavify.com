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

  // Native zero-CORS YouTube search directly from Electron main process (no API key needed!)
  ipcMain.handle('flavify:search-youtube', async (_ev, query) => {
    const q = String(query || '').trim();
    if (!q) return [];
    try {
      const r = await fetch(`https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`, {
        headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0.0.0 Safari/537.36', 'Accept-Language': 'en-US,en;q=0.9' }
      });
      const html = await r.text();
      const m = html.match(/var ytInitialData\s*=\s*(\{[\s\S]*?\});<\/script>/);
      if (!m) return [];
      const data = JSON.parse(m[1]);
      const sections = data?.contents?.twoColumnSearchResultsRenderer?.primaryContents?.sectionListRenderer?.contents || [];
      const out = [];
      const seen = new Set();
      for (const sec of sections) {
        const items = sec?.itemSectionRenderer?.contents || [];
        for (const it of items) {
          const v = it?.videoRenderer;
          const vid = v?.videoId;
          const title = v?.title?.runs?.map(x => x.text).join('') || '';
          const artist = v?.ownerText?.runs?.[0]?.text || 'YouTube';
          if (vid && title && !seen.has(vid)) {
            seen.add(vid);
            out.push({ vid, title: title.trim(), artist: artist.trim() });
            if (out.length >= 16) return out;
          }
        }
      }
      return out;
    } catch (e) { return []; }
  });

  // Import public Spotify playlist -> auto-match YouTube video IDs (no API key needed!)
  ipcMain.handle('flavify:import-spotify', async (_ev, rawUrl) => {
    const m = String(rawUrl || '').match(/playlist[/:]([A-Za-z0-9]+)/i);
    if (!m) return { error: 'Invalid Spotify playlist link' };
    const plId = m[1];
    const sendProg = (message, pct) => {
      if (mainWin && !mainWin.isDestroyed()) mainWin.webContents.send('flavify:spotify-progress', { message, pct });
    };
    try {
      sendProg('Fetching Spotify playlist…', 10);
      const spRes = await fetch(`https://open.spotify.com/embed/playlist/${plId}`, {
        headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0.0.0 Safari/537.36' }
      });
      if (!spRes.ok) return { error: 'Could not read Spotify playlist (make sure it is Public)' };
      const html = await spRes.text();
      const nextData = html.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/);
      if (!nextData) return { error: 'Spotify playlist format not found (check link is a public playlist)' };
      const json = JSON.parse(nextData[1]);
      const entity = json?.props?.pageProps?.state?.data?.entity;
      const plName = entity?.name || 'Spotify Playlist';
      const rawTracks = (entity?.trackList || []).slice(0, 35);
      if (!rawTracks.length) return { error: 'Playlist has no visible tracks' };

      const matched = [];
      for (let i = 0; i < rawTracks.length; i++) {
        const title = (rawTracks[i].title || '').trim();
        const artist = (rawTracks[i].subtitle || '').replace(/\u00a0/g, ' ').trim();
        if (!title) continue;
        sendProg(`Matching ${i + 1}/${rawTracks.length}: ${title}…`, 15 + Math.round(((i + 1) / rawTracks.length) * 82));
        try {
          const q = encodeURIComponent(`${title} ${artist} official audio`);
          const ytRes = await fetch(`https://www.youtube.com/results?search_query=${q}`, {
            headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0.0.0 Safari/537.36' }
          });
          const ytHtml = await ytRes.text();
          const vidMatch = ytHtml.match(/"videoId":"([A-Za-z0-9_-]{11})"/);
          if (vidMatch) matched.push({ title, artist: artist || 'Spotify', vid: vidMatch[1], genre: 'Spotify Import' });
        } catch (e) {}
      }
      sendProg(`Done! Matched ${matched.length} tracks.`, 100);
      return { name: plName, tracks: matched };
    } catch (e) {
      return { error: 'Import failed: ' + (e.message || 'network error') };
    }
  });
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
