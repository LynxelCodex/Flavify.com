const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('flavifyDesktop', {
  isDesktop: true,
  toggleOverlay: () => ipcRenderer.invoke('flavify:toggle-overlay'),
  sendLyricFrame: (payload) => ipcRenderer.send('flavify:lyric-frame', payload),
  onLyricFrame: (cb) => ipcRenderer.on('flavify:lyric-frame', (_e, data) => cb(data)),
  onDragMode: (cb) => ipcRenderer.on('flavify:drag-mode', (_e, movable) => cb(movable)),
  onControl: (cb) => ipcRenderer.on('flavify:control', (_e, action) => cb(action)),
  searchYouTube: (query) => ipcRenderer.invoke('flavify:search-youtube', query),
  importSpotifyPlaylist: (url) => ipcRenderer.invoke('flavify:import-spotify', url),
  onSpotifyProgress: (cb) => ipcRenderer.on('flavify:spotify-progress', (_e, data) => cb(data))
});
