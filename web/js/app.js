    // ── STATE (with full localStorage persistence) ──
    let songs = store.get('flavify_songs_v5', null) || DEFAULT_SONGS.slice();
    const state = {
      idx: -1,
      playing: false,
      vol: store.get('flavify_vol', 75),
      muted: false,
      shuffle: store.get('flavify_shuffle', false),
      repeat: store.get('flavify_repeat', 'off'),
      speed: 1,
      vizMode: store.get('flavify_viz', 'inline'),
      searchProxy: store.get('flavify_search_proxy', ''),
      ytApiKey: store.get('flavify_yt_key', ''),
      radioSeed: null,
      profile: store.get('flavify_profile_v1', {
        name: 'Paul',
        bio: 'OPM & Chill Listener',
        avatarGrad: 'linear-gradient(135deg,#e63946,#ff6b6b)',
        avatarImg: '',
        showHugot: true,
        compactGrid: false
      }),
      liked: new Set(store.get('flavify_liked_v4', [])),
      recent: store.get('flavify_recent_v4', []),
      playlists: store.get('flavify_playlists_v4', [
        { id: 'pl-hugot', name: 'Late Night Hugot', vids: ['P1pwbnzbe7g', 'sKa8HtWgOxk', 'DmVjmzOmUO4', 'xizg1-0JmiA'] },
        { id: 'pl-chill', name: 'OPM Chill & R&B', vids: ['LLqDfGFMJbk', 'yI8c_LYcoHI', 'aJakSXHZROo', 'XToA-1dZYWA'] }
      ]),
      userQueue: [],
      searchHistory: store.get('flavify_search_hist', []),
      playCount: store.get('flavify_play_count', 0),
      genreFilter: 'All',
      sortBy: 'default',
      activePlaylistId: null,
      artistIdxs: [],
      ytReady: false,
      pendingLoad: null,
      progInt: null,
      vizInt: null,
      sleepInt: null,
      sleepMode: '0',
      sleepEndMs: 0,
      lyricsLines: [],
      lyricsTrackVid: null,
      lyricsAnim: store.get('flavify_lyr_anim', 'karaoke'),
      lyricsFont: store.get('flavify_lyr_font', 'sans'),
      lyricOffsets: store.get('flavify_lyr_offsets', {}),
      hudOpen: false,
      hudLocked: false,
      pipWin: null,
      desktopOverlayOpen: false,
      activeLyricIdx: -1,
      lyricCandidates: [],
      lyricCandIdx: 0,
      lastYtTime: 0,
      lastYtPerf: 0,
      lyrRafId: null,
      aiRecognizer: null,
      aiListening: false,
      lyr3d: store.get('flavify_lyr_3d', {
        tiltX: 14, tiltY: -12, tiltZ: 0, size: 26,
        pureOnly: true, depth3d: true, showNext: true
      })
    };

    let ytP = null;
    let viewHist = ['home'];
    let quoteIdx = 0;
    let quoteInt = null;
    let actionTargetIdx = -1;
    let searchTimer = null;
    let searchToken = 0;

    function persist() {
      store.set('flavify_songs_v5', songs);
      store.set('flavify_liked_v4', [...state.liked]);
      store.set('flavify_recent_v4', state.recent);
      store.set('flavify_playlists_v4', state.playlists);
      store.set('flavify_vol', state.vol);
      store.set('flavify_shuffle', state.shuffle);
      store.set('flavify_repeat', state.repeat);
      store.set('flavify_viz', state.vizMode);
      store.set('flavify_search_hist', state.searchHistory);
      store.set('flavify_play_count', state.playCount);
    }

    function primaryArtist(artistStr) {
      return String(artistStr || '').split(' feat.')[0].split(' & ')[0].split(' and ')[0].trim();
    }
    function artistPhoto(name) {
      return ARTIST_PHOTOS[name] || songs.find(s => primaryArtist(s.artist) === name)?.cover || FALLBACK_ART;
    }

    // ── TOASTS ──
    function showToast(msg) {
      const box = document.getElementById('toastContainer');
      const el = document.createElement('div');
      el.className = 'toast';
      el.textContent = msg;
      box.appendChild(el);
      setTimeout(() => { el.style.opacity = '0'; el.style.transition = 'opacity 0.25s'; setTimeout(() => el.remove(), 260); }, 2500);
    }

    // ── YOUTUBE IFRAME PLAYER ──
    (function loadYT() {
      const s = document.createElement('script');
      s.src = 'https://www.youtube.com/iframe_api';
      document.head.appendChild(s);
    })();

    window.onYouTubeIframeAPIReady = function () {
      ytP = new YT.Player('yt-player', {
        height: '100%', width: '100%',
        playerVars: { autoplay: 0, controls: 1, enablejsapi: 1, modestbranding: 1, rel: 0, fs: 1, origin: window.location.origin },
        events: {
          onReady: () => {
            state.ytReady = true;
            setVol(state.vol);
            if (state.pendingLoad !== null) {
              const p = state.pendingLoad;
              state.pendingLoad = null;
              loadTrack(p.idx, p.auto);
            }
          },
          onStateChange: (e) => {
            if (e.data === YT.PlayerState.ENDED) handleEnd();
            else if (e.data === YT.PlayerState.PLAYING) { state.playing = true; updPlay(); startProg(); }
            else if (e.data === YT.PlayerState.PAUSED) { state.playing = false; updPlay(); stopProg(); }
          },
          onError: () => {
            showToast('Track unavailable on YouTube — skipping…');
            setTimeout(nextTrack, 1200);
          }
        }
      });
    };

    // ── PLAYBACK ENGINE ──
    function loadTrack(i, auto = true) {
      if (i < 0 || i >= songs.length) return;
      if (!state.ytReady || !ytP || !ytP.loadVideoById) {
        state.pendingLoad = { idx: i, auto };
        updateTrackUI(i);
        showToast('Loading player…');
        return;
      }
      state.idx = i;
      const s = songs[i];
      state.recent = [s.vid, ...state.recent.filter(v => v !== s.vid)].slice(0, 12);
      if (auto) state.playCount++;
      persist();
      updateTrackUI(i);
      renderRecent();
      renderQueue();
      renderLibraryStats();

      if (auto) { ytP.loadVideoById(s.vid); state.playing = true; }
      else { ytP.cueVideoById(s.vid); state.playing = false; }
      if (state.speed !== 1 && ytP.setPlaybackRate) setTimeout(() => { try { ytP.setPlaybackRate(state.speed); } catch (e) {} }, 350);
      updPlay();
      setupMediaSession();
      if (document.getElementById('view-lyrics').classList.contains('active') || state.hudOpen || state.pipWin || state.desktopOverlayOpen) loadLyricsForCurrent();
    }

    function updateTrackUI(i) {
      const s = songs[i];
      if (!s) return;
      document.querySelectorAll('.tcard.playing,.greet-card.playing,.track-row.playing').forEach(el => el.classList.remove('playing'));
      document.querySelectorAll(`[data-vid="${CSS.escape(s.vid)}"]`).forEach(el => el.classList.add('playing'));

      ['pCoverImg', 'npArt', 'heroArtImg'].forEach(id => {
        const el = document.getElementById(id);
        if (el) { el.src = s.cover || FALLBACK_ART; el.onerror = () => { el.src = FALLBACK_ART; }; }
      });
      ['pTitle', 'npTitle'].forEach(id => { const el = document.getElementById(id); if (el) el.textContent = s.title; });
      ['pArtist', 'npArtist'].forEach(id => { const el = document.getElementById(id); if (el) el.textContent = s.artist; });
      document.getElementById('vidTitle').textContent = s.title;
      document.getElementById('vidSub').textContent = s.artist;
      document.getElementById('heroEyebrow').textContent = 'Now Playing';
      document.getElementById('heroTitle').textContent = s.title;
      document.getElementById('heroSub').textContent = `${s.artist}${s.genre ? ' · ' + s.genre : ''}`;
      applyDynamicMood(s);
      updLike();
    }

    function applyDynamicMood(s) {
      const root = document.documentElement;
      if (!s || state.profile?.dynamicGlow === false) {
        root.style.removeProperty('--dyn-accent');
        root.style.removeProperty('--dyn-accent2');
        return;
      }
      const pa = primaryArtist(s.artist);
      let pair = ARTIST_MOOD_COLORS[pa];
      if (!pair) {
        const hue = (s.vid.split('').reduce((a, c) => a + c.charCodeAt(0), 0) * 37) % 360;
        pair = [`hsl(${hue}, 78%, 56%)`, `hsl(${(hue + 28) % 360}, 85%, 66%)`];
      }
      root.style.setProperty('--dyn-accent', pair[0]);
      root.style.setProperty('--dyn-accent2', pair[1]);
    }

    function playPause() {
      if (state.idx === -1) { loadTrack(0, true); return; }
      if (!state.ytReady || !ytP) return;
      state.playing ? ytP.pauseVideo() : ytP.playVideo();
    }

    function nextTrack() {
      if (state.userQueue.length > 0) {
        const nextVid = state.userQueue.shift();
        const found = songs.findIndex(s => s.vid === nextVid);
        renderQueue();
        if (found !== -1) { loadTrack(found, true); return; }
      }
      if (!songs.length) return;
      if (state.shuffle) {
        let n = state.idx;
        if (songs.length > 1) { while (n === state.idx) n = Math.floor(Math.random() * songs.length); }
        loadTrack(n, true);
      } else {
        const next = (state.idx + 1) % songs.length;
        if (state.repeat === 'off' && next === 0 && state.idx === songs.length - 1) {
          state.playing = false; updPlay(); stopProg(); return;
        }
        loadTrack(next, true);
      }
    }

    function prevTrack() {
      if (state.ytReady && ytP?.getCurrentTime && ytP.getCurrentTime() > 3) { ytP.seekTo(0, true); return; }
      if (!songs.length) return;
      loadTrack((state.idx - 1 + songs.length) % songs.length, true);
    }

    function handleEnd() {
      if (state.sleepMode === 'eot') {
        clearSleepTimer();
        state.playing = false; updPlay(); stopProg();
        showToast('Sleep timer: stopped at end of track');
        return;
      }
      if (state.repeat === 'one' && state.idx >= 0) {
        ytP.loadVideoById(songs[state.idx].vid);
        state.playing = true; updPlay(); startProg();
      } else {
        nextTrack();
      }
    }

    function setVol(v) {
      state.vol = Math.max(0, Math.min(100, v));
      state.muted = state.vol === 0;
      if (state.ytReady && ytP?.setVolume) {
        ytP.setVolume(state.vol);
        if (state.vol > 0 && ytP.unMute) ytP.unMute();
      }
      document.getElementById('volFill').style.width = state.vol + '%';
      document.getElementById('volSlider').value = state.vol;
      updVolIcon();
      persist();
    }

    function toggleMute() {
      state.muted = !state.muted;
      if (state.ytReady && ytP) state.muted ? ytP.mute() : ytP.unMute();
      document.getElementById('volFill').style.width = (state.muted ? 0 : state.vol) + '%';
      updVolIcon();
    }

    function updVolIcon() {
      const v = state.muted ? 0 : state.vol;
      const el = document.getElementById('volIcon');
      if (v === 0) el.innerHTML = '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/>';
      else if (v < 50) el.innerHTML = '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 010 7.07"/>';
      else el.innerHTML = '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M19.07 4.93a10 10 0 010 14.14M15.54 8.46a5 5 0 010 7.07"/>';
    }

    function startProg() {
      clearInterval(state.progInt);
      state.progInt = setInterval(updProg, 250);
      startLyricRaf();
    }
    function stopProg() {
      clearInterval(state.progInt);
      stopLyricRaf();
    }
    function startLyricRaf() {
      if (state.lyrRafId) cancelAnimationFrame(state.lyrRafId);
      const loop = () => {
        if (state.playing && state.ytReady && state.lastYtPerf > 0) {
          const interp = state.lastYtTime + ((performance.now() - state.lastYtPerf) / 1000) * (state.speed || 1);
          syncLyricsHighlight(interp);
        }
        state.lyrRafId = requestAnimationFrame(loop);
      };
      state.lyrRafId = requestAnimationFrame(loop);
    }
    function stopLyricRaf() {
      if (state.lyrRafId) { cancelAnimationFrame(state.lyrRafId); state.lyrRafId = null; }
    }
    function updProg() {
      if (!state.ytReady || !ytP?.getCurrentTime) return;
      try {
        const cur = ytP.getCurrentTime(), dur = ytP.getDuration();
        state.lastYtTime = cur; state.lastYtPerf = performance.now();
        if (!dur) return;
        const pct = Math.min(100, (cur / dur) * 100);
        ['progFill', 'npProgFill', 'mobProgFill'].forEach(id => { const el = document.getElementById(id); if (el) el.style.width = pct + '%'; });
        ['seekBar', 'npSeek', 'mobSeek'].forEach(id => { const el = document.getElementById(id); if (el) el.value = pct; });
        ['timeCurr', 'npTimeCurr'].forEach(id => { document.getElementById(id).textContent = fmtTime(cur); });
        ['timeTotal', 'npTimeTotal'].forEach(id => { document.getElementById(id).textContent = fmtTime(dur); });
        syncLyricsHighlight(cur);
      } catch (e) {}
    }
    function seekToPct(pct) {
      if (!state.ytReady || !ytP?.getDuration) return;
      const target = (pct / 100) * ytP.getDuration();
      ytP.seekTo(target, true);
      state.lastYtTime = target; state.lastYtPerf = performance.now();
    }

    function updPlay() {
      const p = state.playing;
      const playSvg = '<polygon points="6 3 20 12 6 21 6 3"/>';
      const pauseSvg = '<rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/>';
      document.getElementById('playIcon').innerHTML = p ? pauseSvg : playSvg;
      document.getElementById('npPlayIcon').innerHTML = p ? pauseSvg : playSvg;
      document.getElementById('pCover').classList.toggle('playing', p);
      document.getElementById('npArtWrap').classList.toggle('pulse', p && state.vizMode === 'pulse');
      updateVizState();
    }

    function updateVizState() {
      const viz = document.getElementById('pInlineViz');
      const showInline = state.playing && state.vizMode === 'inline';
      viz.classList.toggle('show', showInline);
      clearInterval(state.vizInt);
      if (showInline) {
        state.vizInt = setInterval(() => {
          viz.querySelectorAll('span').forEach(bar => {
            bar.style.height = (20 + Math.random() * 80) + '%';
          });
        }, 120);
      }
      document.getElementById('npArtWrap').classList.toggle('pulse', state.playing && state.vizMode === 'pulse');
    }

    function updLike() {
      const cur = songs[state.idx];
      const liked = cur ? state.liked.has(cur.vid) : false;
      const btn = document.getElementById('btnLike');
      btn.classList.toggle('on', liked);
      const path = btn.querySelector('path');
      if (path) path.style.fill = liked ? 'currentColor' : 'none';
      document.getElementById('likedCountBadge').textContent = state.liked.size;
    }

    function toggleLikeByIdx(i, ev) {
      const s = songs[i]; if (!s) return;
      const was = state.liked.has(s.vid);
      if (was) state.liked.delete(s.vid);
      else {
        state.liked.add(s.vid);
        if (ev) spawnHearts(ev);
      }
      persist();
      updLike();
      if (document.getElementById('view-liked').classList.contains('active')) renderLikedView();
      if (state.genreFilter === 'Liked') renderTracks();
      renderLibraryStats();
      showToast(was ? `Removed "${s.title}" from Liked` : `Liked "${s.title}"`);
    }

    function spawnHearts(e) {
      const rect = (e.currentTarget || e.target).getBoundingClientRect();
      const cx = rect.left + rect.width / 2, cy = rect.top + rect.height / 2;
      for (let i = 0; i < 5; i++) {
        const h = document.createElement('span');
        h.className = 'float-heart';
        h.textContent = '♥';
        h.style.cssText = `left:${cx}px;top:${cy}px;--fh-x:${(Math.random()-0.5)*34}px;--fh-y:${-(42+Math.random()*40)}px;--fh-s:${13+Math.random()*7}px;--fh-d:${0.6+Math.random()*0.3}s`;
        document.body.appendChild(h);
        setTimeout(() => h.remove(), 950);
      }
    }

    function updShuffleRepeatUI() {
      ['btnShuffle', 'npShuffle'].forEach(id => document.getElementById(id).classList.toggle('on', state.shuffle));
      ['btnRepeat', 'npRepeat'].forEach(id => {
        const el = document.getElementById(id);
        el.classList.toggle('on', state.repeat !== 'off');
        const svg = el.querySelector('svg');
        if (state.repeat === 'one') {
          svg.innerHTML = '<polyline points="17 1 21 5 17 9"/><path d="M3 11V9a4 4 0 014-4h14"/><polyline points="7 23 3 19 7 15"/><path d="M21 13v2a4 4 0 01-4 4H3"/><text x="12" y="14.5" text-anchor="middle" font-size="8.5" font-weight="800" fill="currentColor" stroke="none">1</text>';
        } else {
          svg.innerHTML = '<polyline points="17 1 21 5 17 9"/><path d="M3 11V9a4 4 0 014-4h14"/><polyline points="7 23 3 19 7 15"/><path d="M21 13v2a4 4 0 01-4 4H3"/>';
        }
      });
    }

    // ── RENDERING COMPONENTS ──
    function createTrackCard(s, i, addMode = false) {
      const d = document.createElement('div');
      d.className = 'tcard' + (!addMode && state.idx === i ? ' playing' : '');
      d.dataset.vid = s.vid;
      const cover = s.cover || ytThumb(s.vid);
      d.innerHTML = `
        <div class="tc-cover">
          <img src="${esc(cover)}" alt="${esc(s.title)}" loading="lazy" />
          ${s.genre ? `<span class="tc-genre">${esc(s.genre)}</span>` : ''}
          <span class="tc-now">Playing</span>
          <button class="tc-play" title="${addMode ? 'Add & Play' : 'Play'}">
            ${addMode
              ? '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.6"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>'
              : '<svg width="16" height="16" viewBox="0 0 24 24" fill="#fff"><polygon points="6 3 20 12 6 21 6 3"/></svg>'}
          </button>
        </div>
        <div class="tc-footer">
          <div class="tc-info">
            <div class="tc-title">${esc(s.title)}</div>
            <div class="tc-artist"><span class="mini-eq"><span></span><span></span><span></span></span>${esc(s.artist)}</div>
          </div>
          ${!addMode ? '<button class="tc-more" title="More options">⋮</button>' : ''}
        </div>
      `;
      const img = d.querySelector('img');
      img.onerror = () => { img.src = FALLBACK_ART; };
      d.querySelector('.tc-play').addEventListener('click', ev => {
        ev.stopPropagation();
        if (addMode) addAndPlay(s);
        else state.idx === i ? playPause() : loadTrack(i, true);
      });
      const more = d.querySelector('.tc-more');
      if (more) more.addEventListener('click', ev => { ev.stopPropagation(); openTrackActions(i); });
      d.addEventListener('click', () => {
        if (addMode) addAndPlay(s);
        else state.idx === i ? playPause() : loadTrack(i, true);
      });
      if (!addMode && i >= 0) {
        d.addEventListener('contextmenu', ev => { ev.preventDefault(); openCtxMenu(ev, i); });
      }
      return d;
    }

    function createTrackRow(s, i, pos, removeCb = null) {
      const row = document.createElement('div');
      row.className = 'track-row' + (state.idx === i ? ' playing' : '');
      row.dataset.vid = s.vid;
      const isLiked = state.liked.has(s.vid);
      row.innerHTML = `
        <span class="tr-num">${pos + 1}</span>
        <div class="tr-img"><img src="${esc(s.cover || ytThumb(s.vid))}" alt="" loading="lazy" /></div>
        <div class="tr-meta">
          <span class="tr-title"><span class="mini-eq"><span></span><span></span><span></span></span>${esc(s.title)}</span>
          <span class="tr-sub">${esc(s.artist)}${s.genre ? ' · ' + esc(s.genre) : ''}</span>
        </div>
        <div class="tr-actions">
          <button class="tr-act-btn ${isLiked ? 'liked' : ''}" data-act="like" title="Like">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="${isLiked ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2"><path d="M20.84 4.61a5.5 5.5 0 00-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 00-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 000-7.78z"/></svg>
          </button>
          <button class="tr-act-btn" data-act="queue" title="Add to Queue">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
          </button>
          ${removeCb ? '<button class="tr-act-btn" data-act="remove" title="Remove from playlist">✕</button>' : ''}
          <button class="tr-act-btn" data-act="more" title="More">⋮</button>
        </div>
      `;
      row.querySelector('img').onerror = function () { this.src = FALLBACK_ART; };
      row.querySelector('[data-act="like"]').addEventListener('click', ev => {
        ev.stopPropagation(); toggleLikeByIdx(i, ev);
        const nowLiked = state.liked.has(s.vid);
        ev.currentTarget.classList.toggle('liked', nowLiked);
        ev.currentTarget.querySelector('svg').setAttribute('fill', nowLiked ? 'currentColor' : 'none');
      });
      row.querySelector('[data-act="queue"]').addEventListener('click', ev => {
        ev.stopPropagation(); enqueueTrack(s.vid, false);
      });
      if (removeCb) {
        row.querySelector('[data-act="remove"]').addEventListener('click', ev => { ev.stopPropagation(); removeCb(); });
      }
      row.querySelector('[data-act="more"]').addEventListener('click', ev => { ev.stopPropagation(); openTrackActions(i); });
      row.addEventListener('click', () => state.idx === i ? playPause() : loadTrack(i, true));
      row.addEventListener('contextmenu', ev => { ev.preventDefault(); openCtxMenu(ev, i); });
      return row;
    }

    function renderHome() {
      const h = new Date().getHours();
      const greet = h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
      if (state.idx === -1) {
        const pName = state.profile?.name ? `, ${state.profile.name}` : '';
        document.getElementById('heroTitle').textContent = `${greet}${pName} — Your Music, Your Vibe`;
        const hImg = document.getElementById('heroArtImg');
        hImg.onerror = () => { hImg.src = FALLBACK_ART; };
        hImg.src = songs[0]?.cover || FALLBACK_ART;
      }
      const artistCount = new Set(songs.map(s => primaryArtist(s.artist))).size;
      document.getElementById('catalogSummary').textContent = `${songs.length} tracks · ${artistCount} artists`;

      const gb = document.getElementById('greetBand');
      gb.innerHTML = '';
      const seenA = new Set();
      const quickPicks = [];
      songs.forEach((s, i) => {
        const pa = primaryArtist(s.artist);
        if (!seenA.has(pa) && quickPicks.length < 6) { seenA.add(pa); quickPicks.push({ s, i }); }
      });
      quickPicks.forEach(({ s, i }) => {
        const d = document.createElement('div');
        d.className = 'greet-card' + (state.idx === i ? ' playing' : '');
        d.dataset.vid = s.vid;
        d.innerHTML = `
          <div class="gc-img"><img src="${esc(s.cover)}" alt="" loading="lazy"/></div>
          <div class="gc-meta"><span class="gc-title">${esc(s.title)}</span><span class="gc-artist">${esc(s.artist)}</span></div>
          <button class="gc-play" title="Play"><svg width="14" height="14" viewBox="0 0 24 24" fill="#fff"><polygon points="6 3 20 12 6 21 6 3"/></svg></button>
        `;
        d.querySelector('img').onerror = function () { this.src = FALLBACK_ART; };
        d.addEventListener('click', () => state.idx === i ? playPause() : loadTrack(i, true));
        gb.appendChild(d);
      });

      renderArtists();
      renderTracks();
      renderRecent();
    }

    function renderArtists() {
      const g = document.getElementById('artistGrid');
      g.innerHTML = '';
      const map = {};
      songs.forEach((s, i) => {
        const k = primaryArtist(s.artist);
        if (!map[k]) map[k] = { name: k, idxs: [] };
        map[k].idxs.push(i);
      });
      Object.values(map).forEach(a => {
        const d = document.createElement('div');
        d.className = 'acard';
        const photo = artistPhoto(a.name);
        d.innerHTML = `
          <div class="ac-avatar"><img src="${esc(photo)}" alt="${esc(a.name)}" loading="lazy"/></div>
          <div class="ac-name">${esc(a.name)}</div>
          <div class="ac-role">${a.idxs.length} track${a.idxs.length !== 1 ? 's' : ''}</div>
        `;
        d.querySelector('img').onerror = function () { this.src = FALLBACK_ART; };
        d.addEventListener('click', () => openArtist(a));
        g.appendChild(d);
      });
    }

    function renderTracks() {
      const g = document.getElementById('trackGrid');
      g.innerHTML = '';
      let list = songs.map((s, i) => ({ s, i }));
      if (state.genreFilter === 'Liked') list = list.filter(x => state.liked.has(x.s.vid));
      else if (state.genreFilter !== 'All') list = list.filter(x => x.s.genre === state.genreFilter);

      if (state.sortBy === 'title') list.sort((a, b) => a.s.title.localeCompare(b.s.title));
      else if (state.sortBy === 'artist') list.sort((a, b) => a.s.artist.localeCompare(b.s.artist));

      if (!list.length) {
        g.innerHTML = '<div class="empty-state" style="grid-column:1/-1">No tracks match this filter yet.</div>';
        return;
      }
      list.forEach(({ s, i }) => g.appendChild(createTrackCard(s, i)));
    }

    function renderRecent() {
      const g = document.getElementById('recentGrid');
      g.innerHTML = '';
      const items = state.recent.map(v => songs.findIndex(s => s.vid === v)).filter(i => i !== -1);
      if (!items.length) {
        g.innerHTML = '<div class="empty-state" style="grid-column:1/-1">Play any track to start building your listening history.</div>';
        return;
      }
      items.slice(0, 8).forEach(i => g.appendChild(createTrackCard(songs[i], i)));
    }

    // ── DAILY HUGOT ──
    function renderQuote() {
      const q = QUOTES[quoteIdx];
      document.getElementById('hugotText').textContent = `"${q.text}"`;
      document.getElementById('hugotAuthor').textContent = `— ${q.author}`;
      document.getElementById('hugotCounter').textContent = `${quoteIdx + 1} / ${QUOTES.length}`;
      clearInterval(quoteInt);
      quoteInt = setInterval(() => { quoteIdx = (quoteIdx + 1) % QUOTES.length; renderQuote(); }, 11000);
    }

    // ── QUEUE ──
    function enqueueTrack(vid, playNext = false) {
      const s = songs.find(x => x.vid === vid);
      if (!s) return;
      if (playNext) state.userQueue.unshift(vid);
      else state.userQueue.push(vid);
      renderQueue();
      showToast(playNext ? `Playing "${s.title}" next` : `Added "${s.title}" to queue`);
    }

    // ── SONG RADIO (SMART AUTO-MIX) ──
    function startSongRadio(seedIdx) {
      const seed = songs[seedIdx];
      if (!seed) return;
      const seedArtist = primaryArtist(seed.artist);
      const scored = songs
        .map((s, i) => ({ s, i, score: (s.vid === seed.vid ? -999 : (primaryArtist(s.artist) === seedArtist ? 3 : 0) + (s.genre && s.genre === seed.genre ? 2.5 : 0) + Math.random() * 2.2) }))
        .filter(x => x.i !== seedIdx)
        .sort((a, b) => b.score - a.score)
        .slice(0, 12);
      state.radioSeed = { title: seed.title, artist: seed.artist };
      state.userQueue = scored.map(x => x.s.vid);
      loadTrack(seedIdx, true);
      renderQueue();
      document.getElementById('queuePanel').classList.add('open');
      showToast(`Started Song Radio for "${seed.title}"`);
    }

    function stopSongRadio() {
      state.radioSeed = null;
      renderQueue();
      showToast('Song Radio stopped');
    }

    // ── SHAREABLE PLAYLIST LINKS (URL HASH) ──
    let pendingSharedPl = null;
    function encodePlaylistHash(pl) {
      const payload = JSON.stringify({ n: pl.name, v: pl.vids.slice(0, 40) });
      const b64 = btoa(unescape(encodeURIComponent(payload))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
      return '#playlist=' + b64;
    }
    function decodePlaylistHash(hash) {
      if (!hash || !hash.startsWith('#playlist=')) return null;
      try {
        const b64 = hash.slice('#playlist='.length).replace(/-/g, '+').replace(/_/g, '/');
        const json = decodeURIComponent(escape(atob(b64)));
        const obj = JSON.parse(json);
        if (obj && typeof obj.n === 'string' && Array.isArray(obj.v) && obj.v.length) return obj;
      } catch (e) {}
      return null;
    }
    function checkSharedPlaylistHash() {
      const decoded = decodePlaylistHash(window.location.hash);
      if (!decoded) return;
      pendingSharedPl = decoded;
      document.getElementById('spTitle').textContent = decoded.n;
      const matched = decoded.v.map(vid => songs.find(s => s.vid === vid) || { title: `YouTube Track (${vid})`, artist: 'YouTube', vid, cover: ytThumb(vid), genre: 'YouTube' });
      document.getElementById('spSub').textContent = `${matched.length} track${matched.length !== 1 ? 's' : ''} shared via Flavify link`;
      const box = document.getElementById('spTrackPreview');
      box.innerHTML = '';
      matched.forEach(s => {
        const d = document.createElement('div');
        d.className = 'sheet-item';
        d.style.cursor = 'default';
        d.innerHTML = `<div style="width:34px;height:34px;border-radius:6px;overflow:hidden;flex-shrink:0"><img src="${esc(s.cover)}" alt=""/></div><div style="min-width:0"><div style="font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(s.title)}</div><div style="font-size:1.1rem;color:var(--t2)">${esc(s.artist)}</div></div>`;
        box.appendChild(d);
      });
      openModal('sharedPlaylistModal');
    }

    function renderQueue() {
      const nowBox = document.getElementById('queueNow');
      const uBox = document.getElementById('userQueueList');
      const aBox = document.getElementById('autoQueueList');
      const clearBtn = document.getElementById('btnClearQueue');
      const badge = document.getElementById('queueBadge');

      const rb = document.getElementById('radioBanner');
      if (rb) {
        rb.style.display = state.radioSeed ? 'flex' : 'none';
        if (state.radioSeed) document.getElementById('radioSeedLabel').textContent = `${state.radioSeed.title} · ${state.radioSeed.artist}`;
      }
      badge.textContent = state.userQueue.length;
      badge.classList.toggle('show', state.userQueue.length > 0);
      clearBtn.style.display = state.userQueue.length ? 'inline-block' : 'none';

      nowBox.innerHTML = '';
      if (state.idx >= 0 && songs[state.idx]) {
        const s = songs[state.idx];
        nowBox.innerHTML = `<div class="q-item now"><div class="q-img"><img src="${esc(s.cover)}" alt=""/></div><div class="q-meta"><div class="q-title" style="color:var(--accent2)">${esc(s.title)}</div><div class="q-artist">${esc(s.artist)}</div></div></div>`;
      } else {
        nowBox.innerHTML = '<div style="font-size:1.25rem;color:var(--t3);padding:6px">Nothing playing yet</div>';
      }

      uBox.innerHTML = '';
      if (!state.userQueue.length) {
        uBox.innerHTML = '<div style="font-size:1.25rem;color:var(--t3);padding:6px">Queue is empty. Tap + on any song to queue it.</div>';
      } else {
        state.userQueue.forEach((vid, pos) => {
          const idx = songs.findIndex(x => x.vid === vid);
          if (idx === -1) return;
          const s = songs[idx];
          const el = document.createElement('div');
          el.className = 'q-item';
          el.innerHTML = `<div class="q-img"><img src="${esc(s.cover)}" alt=""/></div><div class="q-meta"><div class="q-title">${esc(s.title)}</div><div class="q-artist">${esc(s.artist)}</div></div><button class="q-rm" data-q="up" title="Move up" ${pos === 0 ? 'style="opacity:.3"' : ''}>↑</button><button class="q-rm" data-q="dn" title="Move down" ${pos === state.userQueue.length - 1 ? 'style="opacity:.3"' : ''}>↓</button><button class="q-rm" data-q="rm" title="Remove">✕</button>`;
          el.querySelector('[data-q="up"]').addEventListener('click', ev => {
            ev.stopPropagation();
            if (pos > 0) { [state.userQueue[pos - 1], state.userQueue[pos]] = [state.userQueue[pos], state.userQueue[pos - 1]]; renderQueue(); }
          });
          el.querySelector('[data-q="dn"]').addEventListener('click', ev => {
            ev.stopPropagation();
            if (pos < state.userQueue.length - 1) { [state.userQueue[pos + 1], state.userQueue[pos]] = [state.userQueue[pos], state.userQueue[pos + 1]]; renderQueue(); }
          });
          el.querySelector('[data-q="rm"]').addEventListener('click', ev => { ev.stopPropagation(); state.userQueue.splice(pos, 1); renderQueue(); });
          el.addEventListener('click', () => { state.userQueue.splice(pos, 1); loadTrack(idx, true); });
          uBox.appendChild(el);
        });
      }

      aBox.innerHTML = '';
      const start = state.idx >= 0 ? state.idx : -1;
      for (let step = 1; step <= Math.min(12, songs.length); step++) {
        const idx = (start + step) % songs.length;
        if (idx === state.idx) continue;
        const s = songs[idx];
        const el = document.createElement('div');
        el.className = 'q-item';
        el.innerHTML = `<div class="q-img"><img src="${esc(s.cover)}" alt=""/></div><div class="q-meta"><div class="q-title">${esc(s.title)}</div><div class="q-artist">${esc(s.artist)}</div></div>`;
        el.addEventListener('click', () => loadTrack(idx, true));
        aBox.appendChild(el);
      }
    }

    // ── PLAYLISTS & LIBRARY ──
    function renderSidebarPlaylists() {
      const box = document.getElementById('sidebarPlaylists');
      box.innerHTML = '';
      state.playlists.forEach(pl => {
        const d = document.createElement('div');
        d.className = 'pl-nav-item' + (state.activePlaylistId === pl.id && document.getElementById('view-playlist').classList.contains('active') ? ' active' : '');
        d.innerHTML = `<div class="pl-dot"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M9 18V5l12-2v13"/></svg></div><span class="pl-nav-name">${esc(pl.name)}</span><span class="pl-nav-count">${pl.vids.length}</span>`;
        d.addEventListener('click', () => openPlaylist(pl.id));
        box.appendChild(d);
      });
    }

    function openPlaylist(id) {
      const pl = state.playlists.find(p => p.id === id);
      if (!pl) return;
      state.activePlaylistId = id;
      const idxs = pl.vids.map(v => songs.findIndex(s => s.vid === v)).filter(i => i !== -1);
      const art = document.getElementById('plHeroArt');
      art.innerHTML = idxs.length
        ? `<img src="${esc(songs[idxs[0]].cover)}" alt="" />`
        : '<svg width="52" height="52" viewBox="0 0 24 24" fill="none" stroke="var(--accent)" stroke-width="2"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>';
      document.getElementById('plHeroName').textContent = pl.name;
      document.getElementById('plHeroStats').textContent = `${idxs.length} track${idxs.length !== 1 ? 's' : ''}`;
      const list = document.getElementById('plTrackList');
      list.innerHTML = '';
      if (!idxs.length) {
        list.innerHTML = '<div class="empty-state">This playlist is empty. Tap ⋮ on any song to add it here.</div>';
      } else {
        idxs.forEach((si, pos) => {
          list.appendChild(createTrackRow(songs[si], si, pos, () => {
            pl.vids = pl.vids.filter(v => v !== songs[si].vid);
            persist(); renderSidebarPlaylists(); openPlaylist(id);
            showToast(`Removed from "${pl.name}"`);
          }));
        });
      }
      document.getElementById('plPlayAll').onclick = () => {
        if (!idxs.length) return;
        state.userQueue = idxs.slice(1).map(i => songs[i].vid);
        loadTrack(idxs[0], true);
      };
      document.getElementById('plShuffleAll').onclick = () => {
        if (!idxs.length) return;
        const sh = idxs.slice().sort(() => Math.random() - 0.5);
        state.userQueue = sh.slice(1).map(i => songs[i].vid);
        loadTrack(sh[0], true);
      };
      document.getElementById('plShareBtn').onclick = () => {
        if (!pl.vids.length) { showToast('Add at least one song before sharing'); return; }
        const hash = encodePlaylistHash(pl);
        const shareUrl = `${window.location.origin}${window.location.pathname}${hash}`;
        try { window.history.replaceState(null, '', hash); } catch (e) {}
        if (navigator.clipboard?.writeText) {
          navigator.clipboard.writeText(shareUrl).then(() => showToast('Shareable playlist link copied!')).catch(() => showToast('Playlist hash updated in URL'));
        } else {
          const ta = document.createElement('textarea'); ta.value = shareUrl; document.body.appendChild(ta); ta.select();
          try { document.execCommand('copy'); showToast('Shareable playlist link copied!'); } catch (e) { showToast('Playlist hash updated in URL'); }
          ta.remove();
        }
      };
      document.getElementById('plRenameBtn').onclick = () => {
        document.getElementById('renamePlaylistInput').value = pl.name;
        openModal('renamePlaylistModal');
        setTimeout(() => document.getElementById('renamePlaylistInput').focus(), 80);
      };
      document.getElementById('plDeleteBtn').onclick = () => {
        state.playlists = state.playlists.filter(p => p.id !== id);
        persist(); renderSidebarPlaylists(); showView('library');
        showToast(`Deleted playlist "${pl.name}"`);
      };
      showView('playlist');
      renderSidebarPlaylists();
    }

    function renderLibraryStats() {
      const box = document.getElementById('libStatsGrid');
      if (!box) return;
      box.innerHTML = `
        <div class="stat-card"><div class="stat-val">${songs.length}</div><div class="stat-lbl">Songs in Library</div></div>
        <div class="stat-card"><div class="stat-val">${state.liked.size}</div><div class="stat-lbl">Liked Songs</div></div>
        <div class="stat-card"><div class="stat-val">${state.playlists.length}</div><div class="stat-lbl">Custom Playlists</div></div>
        <div class="stat-card"><div class="stat-val">${state.playCount}</div><div class="stat-lbl">Session Plays</div></div>
      `;
    }

    function renderLibraryView() {
      renderLibraryStats();
      const pg = document.getElementById('libPlaylistsGrid');
      pg.innerHTML = '';
      state.playlists.forEach(pl => {
        const firstSong = pl.vids.map(v => songs.find(s => s.vid === v)).find(Boolean);
        const d = document.createElement('div');
        d.className = 'tcard';
        d.innerHTML = `
          <div class="tc-cover" style="display:flex;align-items:center;justify-content:center;background:linear-gradient(135deg,var(--accent-soft),var(--surface))">
            ${firstSong ? `<img src="${esc(firstSong.cover)}" alt=""/>` : '<svg width="42" height="42" viewBox="0 0 24 24" fill="none" stroke="var(--accent)" stroke-width="2"><path d="M9 18V5l12-2v13"/></svg>'}
          </div>
          <div class="tc-title">${esc(pl.name)}</div>
          <div class="tc-artist">${pl.vids.length} song${pl.vids.length !== 1 ? 's' : ''}</div>
        `;
        d.addEventListener('click', () => openPlaylist(pl.id));
        pg.appendChild(d);
      });

      const list = document.getElementById('libraryList');
      list.innerHTML = '';
      songs.forEach((s, i) => list.appendChild(createTrackRow(s, i, i)));
    }

    function renderLikedView() {
      const idxs = [...state.liked].map(v => songs.findIndex(s => s.vid === v)).filter(i => i !== -1);
      document.getElementById('likedHeroStats').textContent = `${idxs.length} song${idxs.length !== 1 ? 's' : ''}`;
      const list = document.getElementById('likedList');
      list.innerHTML = '';
      if (!idxs.length) {
        list.innerHTML = '<div class="empty-state">No liked songs yet. Tap the heart icon on any track!</div>';
      } else {
        idxs.forEach((si, pos) => list.appendChild(createTrackRow(songs[si], si, pos)));
      }
      document.getElementById('likedPlayAll').onclick = () => {
        if (!idxs.length) return;
        state.userQueue = idxs.slice(1).map(i => songs[i].vid);
        loadTrack(idxs[0], true);
      };
      document.getElementById('likedShuffleAll').onclick = () => {
        if (!idxs.length) return;
        const sh = idxs.slice().sort(() => Math.random() - 0.5);
        state.userQueue = sh.slice(1).map(i => songs[i].vid);
        loadTrack(sh[0], true);
      };
    }

    function openArtist(a) {
      document.getElementById('artistHeroArt').innerHTML = `<img src="${esc(artistPhoto(a.name))}" alt="${esc(a.name)}" />`;
      document.getElementById('artistHeroName').textContent = a.name;
      document.getElementById('artistHeroStats').textContent = `${a.idxs.length} track${a.idxs.length !== 1 ? 's' : ''}`;
      const list = document.getElementById('artistTrackList');
      list.innerHTML = '';
      a.idxs.forEach((si, pos) => list.appendChild(createTrackRow(songs[si], si, pos)));
      state.artistIdxs = a.idxs;
      document.getElementById('artistPlayBtn').onclick = () => {
        if (!a.idxs.length) return;
        state.userQueue = a.idxs.slice(1).map(i => songs[i].vid);
        loadTrack(a.idxs[0], true);
      };
      document.getElementById('artistShuffleBtn').onclick = () => {
        if (!a.idxs.length) return;
        const sh = a.idxs.slice().sort(() => Math.random() - 0.5);
        state.userQueue = sh.slice(1).map(i => songs[i].vid);
        loadTrack(sh[0], true);
      };
      showView('artist');
    }

    // ── LYRICS ENGINE (LRCLIB free public API) ──
    function parseLRC(lrcText) {
      const out = [];
      lrcText.split('\n').forEach(line => {
        const m = line.match(/\[(\d+):(\d+(?:\.\d+)?)\](.*)/);
        if (m) out.push({ time: parseInt(m[1], 10) * 60 + parseFloat(m[2]), text: m[3].trim() });
      });
      return out.filter(l => l.text);
    }

    async function loadLyricsForCurrent() {
      const body = document.getElementById('lyricsBody');
      if (state.idx === -1 || !songs[state.idx]) {
        document.getElementById('lyricsTitle').textContent = 'Select a song to view lyrics';
        document.getElementById('lyricsArtist').textContent = '—';
        document.getElementById('lyricsCover').src = FALLBACK_ART;
        body.innerHTML = '<div class="empty-state">Play any track to load synchronized or plain lyrics.</div>';
        return;
      }
      const s = songs[state.idx];
      document.getElementById('lyricsTitle').textContent = s.title;
      document.getElementById('lyricsArtist').textContent = s.artist;
      document.getElementById('lyricsCover').src = s.cover || FALLBACK_ART;
      state.lyricsTrackVid = s.vid;
      updateSyncOffsetUI();
      state.lyricsLines = [];
      body.innerHTML = '<div style="display:flex;flex-direction:column;gap:14px;padding:8px 0">' + [72,58,84,48,76,62,68,52].map(w => `<div class="skel-block skel-line" style="width:${w}%;height:18px"></div>`).join('') + '</div>';

      const cleanArtist = primaryArtist(s.artist);
      try {
        const url = `https://lrclib.net/api/search?track_name=${encodeURIComponent(s.title)}&artist_name=${encodeURIComponent(cleanArtist)}`;
        const r = await fetch(url);
        if (!r.ok) throw new Error('HTTP ' + r.status);
        const list = await r.json();
        if (state.lyricsTrackVid !== s.vid) return;
        const ytDur = (state.ytReady && ytP?.getDuration) ? ytP.getDuration() : 0;
        const syncedList = (Array.isArray(list) ? list : []).filter(x => x.syncedLyrics);
        syncedList.sort((a, b) => {
          const da = ytDur && a.duration ? Math.abs(a.duration - ytDur) : 999;
          const db = ytDur && b.duration ? Math.abs(b.duration - ytDur) : 999;
          return da - db;
        });
        state.lyricCandidates = syncedList;
        state.lyricCandIdx = 0;
        const altBtn = document.getElementById('btnLyrAlt');
        if (altBtn) {
          altBtn.style.display = syncedList.length > 1 ? 'inline-flex' : 'none';
          altBtn.textContent = `Version 1/${syncedList.length}`;
        }

        const match = syncedList[0] || (Array.isArray(list) ? list.find(x => x.plainLyrics) : null);

        if (match?.syncedLyrics) {
          applySyncedCandidate(match, ytDur);
        } else if (match?.plainLyrics) {
          body.innerHTML = `<div class="lyric-plain">${esc(match.plainLyrics)}</div>`;
        } else {
          body.innerHTML = `<div class="empty-state">Lyrics not found in LRCLIB for "${esc(s.title)}".<a class="btn-ghost" target="_blank" rel="noopener" href="https://www.google.com/search?q=${encodeURIComponent(s.title + ' ' + cleanArtist + ' lyrics')}">Search Lyrics on Google →</a></div>`;
        }
      } catch (e) {
        body.innerHTML = `<div class="empty-state">Could not reach the lyrics service right now.<a class="btn-ghost" target="_blank" rel="noopener" href="https://www.google.com/search?q=${encodeURIComponent(s.title + ' ' + cleanArtist + ' lyrics')}">Search Lyrics on Google →</a></div>`;
      }
    }

    function applySyncedCandidate(match, ytDur) {
      const body = document.getElementById('lyricsBody');
      const s = songs[state.idx];
      state.lyricsLines = parseLRC(match.syncedLyrics);
      // Auto-estimate intro offset if user hasn't saved a manual offset and YouTube MV is longer than studio track
      if (s && state.lyricOffsets[s.vid] === undefined && ytDur > 0 && match.duration > 0) {
        const diff = ytDur - match.duration;
        if (diff > 2.5 && diff < 25) {
          const est = Math.round((-diff * 0.45) * 4) / 4;
          state.lyricOffsets[s.vid] = est;
          store.set('flavify_lyr_offsets', state.lyricOffsets);
          updateSyncOffsetUI();
        }
      }
      body.innerHTML = '';
      state.lyricsLines.forEach((l, idx) => {
        const row = document.createElement('div');
        row.className = 'lyric-row';
        const p = document.createElement('div');
        p.className = 'lyric-line';
        p.dataset.lidx = idx;
        p.textContent = l.text;
        p.addEventListener('click', () => {
          if (state.ytReady && ytP?.seekTo) {
            const target = Math.max(0, l.time - getCurOffset());
            ytP.seekTo(target, true);
            state.lastYtTime = target; state.lastYtPerf = performance.now();
          }
        });
        const alignBtn = document.createElement('button');
        alignBtn.className = 'lyr-align-btn';
        alignBtn.textContent = 'Sync here';
        alignBtn.title = 'Click right when you hear this line to lock sync';
        alignBtn.addEventListener('click', ev => { ev.stopPropagation(); alignToLine(idx); });
        row.appendChild(p);
        row.appendChild(alignBtn);
        body.appendChild(row);
      });
    }

    function alignToLine(lineIdx) {
      const s = songs[state.idx];
      const line = state.lyricsLines[lineIdx];
      if (!s || !line || !state.ytReady || !ytP?.getCurrentTime) {
        showToast('Play the song first to sync lyrics');
        return;
      }
      const cur = ytP.getCurrentTime();
      const newOff = Math.max(-30, Math.min(30, Math.round((line.time - cur) * 100) / 100));
      state.lyricOffsets[s.vid] = newOff;
      store.set('flavify_lyr_offsets', state.lyricOffsets);
      state.lastYtTime = cur; state.lastYtPerf = performance.now();
      updateSyncOffsetUI();
      syncLyricsHighlight(cur);
      showToast(`Locked sync to "${line.text.slice(0, 26)}…" (${newOff >= 0 ? '+' : ''}${newOff.toFixed(2)}s)`);
    }

    // ── AI LISTEN & AUTO-SYNC (Web Speech Recognition + Fuzzy Lyric Matching) ──
    function normalizeWords(str) {
      return String(str || '').toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(w => w.length >= 2);
    }

    function matchTranscriptToLyric(transcript) {
      const heard = normalizeWords(transcript);
      if (heard.length < 2 || !state.lyricsLines.length) return null;
      let bestIdx = -1, bestScore = 0;
      const heardSet = new Set(heard);
      state.lyricsLines.forEach((l, idx) => {
        const lw = normalizeWords(l.text);
        if (!lw.length) return;
        let hits = 0;
        lw.forEach(w => { if (heardSet.has(w)) hits++; });
        const score = hits / Math.max(2, Math.min(heard.length, lw.length));
        if (hits >= 2 && score > bestScore) { bestScore = score; bestIdx = idx; }
      });
      return bestScore >= 0.45 ? { idx: bestIdx, score: bestScore } : null;
    }

    function toggleAiListenSync() {
      const btn = document.getElementById('btnAiSync');
      if (state.aiListening && state.aiRecognizer) {
        try { state.aiRecognizer.stop(); } catch (e) {}
        state.aiListening = false;
        btn.classList.remove('listening');
        btn.textContent = 'AI Listen Sync';
        return;
      }
      if (!state.lyricsLines.length || state.idx < 0) {
        showToast('Play a track with synced lyrics first');
        return;
      }
      const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (!SR) {
        showToast('Mic AI Sync needs Chrome/Edge — use "Tap: Vocals Start" or hover any line → Sync here');
        return;
      }
      try {
        const rec = new SR();
        rec.continuous = true;
        rec.interimResults = true;
        rec.lang = 'en-US';
        state.aiRecognizer = rec;
        state.aiListening = true;
        btn.classList.add('listening');
        btn.textContent = 'Listening… (Stop)';
        showToast('AI listening to vocals — play on speakers to auto-sync!');
        rec.onresult = e => {
          const last = e.results[e.results.length - 1];
          const text = last?.[0]?.transcript || '';
          const hit = matchTranscriptToLyric(text);
          if (hit) {
            alignToLine(hit.idx);
            try { rec.stop(); } catch (err) {}
          }
        };
        rec.onerror = () => {
          state.aiListening = false;
          btn.classList.remove('listening');
          btn.textContent = 'AI Listen Sync';
          showToast('Mic unavailable — tap "Tap: Vocals Start" or hover any line → Sync here');
        };
        rec.onend = () => {
          state.aiListening = false;
          btn.classList.remove('listening');
          btn.textContent = 'AI Listen Sync';
        };
        rec.start();
        setTimeout(() => { if (state.aiListening) { try { rec.stop(); } catch (e) {} } }, 18000);
      } catch (e) {
        state.aiListening = false;
        btn.classList.remove('listening');
        btn.textContent = 'AI Listen Sync';
        showToast('Could not start mic — use "Tap: Vocals Start" instead');
      }
    }

    function getCurOffset() {
      const s = songs[state.idx];
      return s ? (state.lyricOffsets[s.vid] || 0) : 0;
    }

    function updateSyncOffsetUI() {
      const off = getCurOffset();
      const el = document.getElementById('lyrSyncVal');
      if (el) el.textContent = `${off >= 0 ? '+' : ''}${off.toFixed(2)}s`;
    }

    function renderAnimatedText(el, text, prog, mode) {
      el.classList.remove('anim-karaoke', 'anim-wordpop', 'anim-blur', 'anim-typewriter', 'anim-wave');
      el.classList.add('anim-' + mode);
      if (mode === 'karaoke') {
        el.style.setProperty('--line-prog', Math.round(prog * 100) + '%');
        if (el.dataset.raw !== text) { el.textContent = text; el.dataset.raw = text; }
      } else if (mode === 'wordpop') {
        const words = text.split(/\s+/).filter(Boolean);
        if (el.dataset.raw !== text || el.dataset.mode !== 'wordpop') {
          el.innerHTML = words.map(w => `<span class="lyr-word">${esc(w)}</span>`).join('');
          el.dataset.raw = text; el.dataset.mode = 'wordpop';
        }
        const litCount = Math.max(1, Math.ceil(prog * words.length));
        el.querySelectorAll('.lyr-word').forEach((wEl, idx) => wEl.classList.toggle('lit', idx < litCount));
      } else if (mode === 'typewriter') {
        const chars = Math.max(1, Math.ceil(prog * text.length));
        el.innerHTML = `${esc(text.slice(0, chars))}<span class="type-cursor"></span>`;
        el.dataset.raw = ''; el.dataset.mode = 'typewriter';
      } else {
        if (el.dataset.raw !== text || el.dataset.mode !== mode) { el.textContent = text; el.dataset.raw = text; el.dataset.mode = mode; }
      }
    }

    function syncLyricsHighlight(curSec) {
      const hasDisplay = document.getElementById('view-lyrics').classList.contains('active') || state.hudOpen || state.pipWin || state.desktopOverlayOpen;
      if (!hasDisplay) return;
      const s = songs[state.idx];
      if (s) {
        const tl = document.getElementById('hudTrackLabel');
        if (tl) tl.textContent = `${s.title} · ${s.artist}`;
      }
      if (!state.lyricsLines.length) return;

      const adj = curSec + getCurOffset();
      let active = -1;
      for (let i = 0; i < state.lyricsLines.length; i++) {
        if (adj >= state.lyricsLines[i].time) active = i;
        else break;
      }
      state.activeLyricIdx = active;

      const curLine = active >= 0 ? state.lyricsLines[active] : null;
      const nextLine = (active + 1 < state.lyricsLines.length) ? state.lyricsLines[active + 1] : null;
      const lineDur = curLine ? Math.max(1.2, (nextLine ? nextLine.time - curLine.time : 4.5)) : 1;
      const prog = curLine ? Math.max(0, Math.min(1, (adj - curLine.time) / lineDur)) : 0;

      // 1. Update main Lyrics View
      if (document.getElementById('view-lyrics').classList.contains('active')) {
        document.querySelectorAll('#lyricsBody .lyric-line').forEach((el, idx) => {
          const isAct = idx === active;
          if (isAct) {
            const newlyActive = !el.classList.contains('active');
            el.classList.add('active');
            renderAnimatedText(el, curLine.text, prog, state.lyricsAnim);
            if (newlyActive) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
          } else {
            if (el.classList.contains('active')) {
              el.classList.remove('active');
              el.style.removeProperty('--line-prog');
              el.textContent = state.lyricsLines[idx].text;
              el.dataset.raw = state.lyricsLines[idx].text;
              el.dataset.mode = '';
            }
          }
        });
      }

      // 2. Update In-App Floating HUD
      if (state.hudOpen) {
        const hudAct = document.getElementById('hudActiveLine');
        const hudNxt = document.getElementById('hudNextLine');
        if (curLine) {
          renderAnimatedText(hudAct, curLine.text, prog, state.lyricsAnim);
          hudNxt.textContent = nextLine ? nextLine.text : '';
        } else {
          hudAct.textContent = '♪ …';
          hudNxt.textContent = state.lyricsLines[0]?.text || '';
        }
      }

      // 3. Update Always-on-Top PiP Window (over other apps)
      if (state.pipWin && !state.pipWin.closed) {
        const pDoc = state.pipWin.document;
        const pTrack = pDoc.getElementById('pipTrack');
        const pAct = pDoc.getElementById('pipActive');
        const pNxt = pDoc.getElementById('pipNext');
        const pOff = pDoc.getElementById('pipOffVal');
        if (pTrack && s) pTrack.textContent = `${s.title} — ${s.artist}`;
        if (pOff) pOff.textContent = `${getCurOffset() >= 0 ? '+' : ''}${getCurOffset().toFixed(2)}s`;
        if (pAct) {
          if (curLine) renderAnimatedText(pAct, curLine.text, prog, state.lyricsAnim);
          else pAct.textContent = '♪ …';
        }
        if (pNxt) pNxt.textContent = nextLine ? nextLine.text : (curLine ? '' : (state.lyricsLines[0]?.text || ''));
        const acc = getComputedStyle(document.documentElement).getPropertyValue('--dyn-accent').trim() || '#e63946';
        const acc2 = getComputedStyle(document.documentElement).getPropertyValue('--dyn-accent2').trim() || '#ff6b6b';
        pDoc.documentElement.style.setProperty('--dyn-accent', acc);
        pDoc.documentElement.style.setProperty('--dyn-accent2', acc2);
        pDoc.documentElement.style.setProperty('--tx', (state.lyr3d.tiltX || 0) + 'deg');
        pDoc.documentElement.style.setProperty('--ty', (state.lyr3d.tiltY || 0) + 'deg');
        pDoc.documentElement.style.setProperty('--tz', (state.lyr3d.tiltZ || 0) + 'deg');
        pDoc.documentElement.style.setProperty('--sz', Math.min(34, state.lyr3d.size || 24) + 'px');
        if (pNxt) pNxt.style.display = state.lyr3d.showNext === false ? 'none' : '';
      }
      if (window.flavifyDesktop && state.desktopOverlayOpen) {
        const acc = getComputedStyle(document.documentElement).getPropertyValue('--dyn-accent').trim() || '#e63946';
        const acc2 = getComputedStyle(document.documentElement).getPropertyValue('--dyn-accent2').trim() || '#ff6b6b';
        window.flavifyDesktop.sendLyricFrame({
          track: s ? `${s.title} — ${s.artist}` : 'Flavify',
          text: curLine ? curLine.text : '♪ …',
          nextText: nextLine ? nextLine.text : '',
          prog, anim: state.lyricsAnim, font: state.lyricsFont,
          tiltX: state.lyr3d.tiltX, tiltY: state.lyr3d.tiltY, tiltZ: state.lyr3d.tiltZ,
          size: state.lyr3d.size, depth3d: state.lyr3d.depth3d !== false, showNext: state.lyr3d.showNext !== false,
          accent: acc, accent2: acc2
        });
      }
    }

    function applyLyricsStyle() {
      const body = document.getElementById('lyricsBody');
      const hud = document.getElementById('lyricsHud');
      const modes = ['anim-karaoke', 'anim-wordpop', 'anim-blur', 'anim-typewriter', 'anim-wave'];
      const fonts = ['font-sans', 'font-serif', 'font-mono'];
      if (body) { body.classList.remove(...modes, ...fonts); body.classList.add('anim-' + state.lyricsAnim, 'font-' + state.lyricsFont); }
      if (hud) { hud.classList.remove(...fonts); hud.classList.add('font-' + state.lyricsFont); }
      const names = { karaoke: 'Karaoke', wordpop: 'Word Pop', blur: 'Blur', typewriter: 'Typewriter', wave: 'Wave' };
      const hb = document.getElementById('hudAnimCycle');
      if (hb) hb.textContent = names[state.lyricsAnim] || 'Karaoke';
      const as = document.getElementById('lyrAnimSelect'); if (as) as.value = state.lyricsAnim;
      const fs = document.getElementById('lyrFontSelect'); if (fs) fs.value = state.lyricsFont;
      store.set('flavify_lyr_anim', state.lyricsAnim);
      store.set('flavify_lyr_font', state.lyricsFont);
    }

    async function openPipLyrics() {
      if (window.flavifyDesktop) {
        const isOpen = await window.flavifyDesktop.toggleOverlay();
        state.desktopOverlayOpen = !!isOpen;
        if (state.desktopOverlayOpen && state.idx >= 0 && state.lyricsTrackVid !== songs[state.idx]?.vid) loadLyricsForCurrent();
        showToast(state.desktopOverlayOpen ? 'PC Game 3D Overlay ON (Ctrl+Shift+K move, Ctrl+Shift+L hide)' : 'PC Game Overlay hidden');
        return;
      }
      if (!('documentPictureInPicture' in window)) {
        toggleLyricsHud(true);
        showToast('Always-on-top PiP requires Chrome/Edge desktop — opened Floating HUD instead!');
        return;
      }
      if (state.pipWin && !state.pipWin.closed) { state.pipWin.focus(); return; }
      try {
        const pipWin = await window.documentPictureInPicture.requestWindow({ width: 440, height: 196 });
        state.pipWin = pipWin;
        const d = pipWin.document;
        d.title = 'Flavify — Live Lyrics';
        d.head.innerHTML = `<style>
          *{box-sizing:border-box;margin:0;padding:0}
          :root{--dyn-accent:#e63946;--dyn-accent2:#ff6b6b}
          body{font-family:Inter,-apple-system,sans-serif;background:radial-gradient(circle at 15% 0%,color-mix(in srgb,var(--dyn-accent) 28%,#0b0b14),#090910 78%);color:#fff;height:100vh;display:flex;flex-direction:column;justify-content:space-between;padding:12px 16px;overflow:hidden;user-select:none}
          .top{display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:11px;color:rgba(255,255,255,.65);font-weight:600}
          .track{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
          .mid{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;gap:6px;padding:6px 0}
          .mid{perspective:700px}
          #pip3d{transform:rotateX(var(--tx,14deg)) rotateY(var(--ty,-12deg)) rotateZ(var(--tz,0deg));transition:transform .25s ease;display:flex;flex-direction:column;gap:5px;align-items:center}
          .top,.bot{opacity:0;transition:opacity .2s ease}
          body:hover .top,body:hover .bot{opacity:1}
          #pipActive{font-size:var(--sz,24px);font-weight:800;line-height:1.28;color:#fff;text-shadow:0 2px 0 rgba(0,0,0,.7),0 4px 12px rgba(0,0,0,.9),0 0 24px color-mix(in srgb,var(--dyn-accent) 65%,transparent)}
          #pipActive.anim-karaoke{background:linear-gradient(90deg,var(--dyn-accent2) var(--line-prog,0%),rgba(255,255,255,.32) var(--line-prog,0%));-webkit-background-clip:text;background-clip:text;color:transparent}
          .lyr-word{display:inline-block;margin-right:.26em;opacity:.34;transform:translateY(2px);transition:all .16s ease}
          .lyr-word.lit{opacity:1;transform:translateY(0) scale(1.04);color:#fff;text-shadow:0 0 12px var(--dyn-accent)}
          .type-cursor{display:inline-block;width:2px;height:1em;background:var(--dyn-accent2);margin-left:3px;vertical-align:-2px}
          #pipNext{font-size:13px;color:rgba(255,255,255,.45);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%}
          .bot{display:flex;align-items:center;justify-content:space-between;gap:6px}
          button{cursor:pointer;border:1px solid rgba(255,255,255,.14);background:rgba(255,255,255,.08);color:#fff;border-radius:99px;padding:4px 10px;font-size:12px;font-weight:600}
          button:hover{background:rgba(255,255,255,.18)}
        </style>`;
        d.body.innerHTML = `
          <div class="top"><span class="track" id="pipTrack">Flavify Live Lyrics</span><span id="pipOffVal">0.00s</span></div>
          <div class="mid"><div id="pip3d"><div id="pipActive">Play a song in Flavify…</div><div id="pipNext"></div></div></div>
          <div class="bot">
            <div style="display:flex;gap:5px"><button id="pPrev">⏮</button><button id="pPlay">⏯</button><button id="pNext">⏭</button></div>
            <div style="display:flex;gap:5px"><button id="pSyncM">-0.25s</button><button id="pSyncP">+0.25s</button></div>
          </div>`;
        d.getElementById('pPrev').addEventListener('click', prevTrack);
        d.getElementById('pPlay').addEventListener('click', playPause);
        d.getElementById('pNext').addEventListener('click', nextTrack);
        d.getElementById('pSyncM').addEventListener('click', () => adjustLyricOffset(-0.25));
        d.getElementById('pSyncP').addEventListener('click', () => adjustLyricOffset(0.25));
        pipWin.addEventListener('pagehide', () => { state.pipWin = null; });
        if (state.idx >= 0 && state.lyricsTrackVid !== songs[state.idx]?.vid) loadLyricsForCurrent();
        showToast('Floating PiP Lyrics opened — stays on top of other apps!');
      } catch (e) {
        toggleLyricsHud(true);
        showToast('Opened In-App Floating Lyrics HUD');
      }
    }

    function toggleLyricsHud(force) {
      state.hudOpen = typeof force === 'boolean' ? force : !state.hudOpen;
      document.getElementById('lyricsHud').classList.toggle('open', state.hudOpen);
      document.getElementById('btnLyricsHudToggle').classList.toggle('on', state.hudOpen);
      if (state.hudOpen && state.idx >= 0 && state.lyricsTrackVid !== songs[state.idx]?.vid) loadLyricsForCurrent();
    }

    function adjustLyricOffset(delta) {
      const s = songs[state.idx];
      if (!s) { showToast('Play a track first to adjust sync'); return; }
      const cur = state.lyricOffsets[s.vid] || 0;
      const next = delta === 0 ? 0 : Math.max(-5, Math.min(5, Math.round((cur + delta) * 100) / 100));
      state.lyricOffsets[s.vid] = next;
      store.set('flavify_lyr_offsets', state.lyricOffsets);
      updateSyncOffsetUI();
      showToast(`Lyrics sync: ${next >= 0 ? '+' : ''}${next.toFixed(2)}s`);
    }

    function exportLyricCard() {
      const s = songs[state.idx];
      if (!s) { showToast('Play a track first'); return; }
      const lineText = (state.activeLyricIdx >= 0 && state.lyricsLines[state.activeLyricIdx]?.text)
        || state.lyricsLines[0]?.text
        || s.title;
      const c = document.createElement('canvas'); c.width = 1080; c.height = 1080;
      const ctx = c.getContext('2d');
      const acc = getComputedStyle(document.documentElement).getPropertyValue('--dyn-accent').trim() || '#e63946';
      const acc2 = getComputedStyle(document.documentElement).getPropertyValue('--dyn-accent2').trim() || '#ff6b6b';
      const g = ctx.createLinearGradient(0, 0, 1080, 1080);
      g.addColorStop(0, '#120a18'); g.addColorStop(0.55, acc); g.addColorStop(1, '#090910');
      ctx.fillStyle = g; ctx.fillRect(0, 0, 1080, 1080);
      ctx.fillStyle = 'rgba(10,10,18,0.68)';
      ctx.beginPath(); ctx.roundRect(72, 72, 936, 936, 44); ctx.fill();
      ctx.fillStyle = acc2; ctx.font = '700 32px Inter, sans-serif';
      ctx.fillText('FLAVIFY · LYRIC CARD', 132, 168);
      ctx.fillStyle = '#ffffff'; ctx.font = '800 58px Plus Jakarta Sans, Inter, sans-serif';
      const words = ('“' + lineText + '”').split(' ');
      let line = '', y = 390;
      words.forEach(w => {
        const test = line ? line + ' ' + w : w;
        if (ctx.measureText(test).width > 800 && line) { ctx.fillText(line, 132, y); line = w; y += 78; }
        else line = test;
      });
      if (line) ctx.fillText(line, 132, y);
      ctx.fillStyle = '#ffffff'; ctx.font = '700 38px Inter, sans-serif';
      ctx.fillText(s.title, 132, 870);
      ctx.fillStyle = 'rgba(255,255,255,0.72)'; ctx.font = '500 30px Inter, sans-serif';
      ctx.fillText(s.artist, 132, 918);
      const a = document.createElement('a');
      a.href = c.toDataURL('image/png');
      a.download = `flavify-lyric-${s.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.png`;
      a.click();
      showToast('Lyric card PNG downloaded!');
    }

    // ── SEARCH (Local + YouTube Mirrors + Direct URL/ID Paste) ──
    const YT_MIRRORS = [
      { host: 'https://pipedapi.kavin.rocks', kind: 'piped' },
      { host: 'https://pipedapi.adminforge.de', kind: 'piped' },
      { host: 'https://pipedapi.ducks.party', kind: 'piped' },
      { host: 'https://api.piped.private.coffee', kind: 'piped' },
      { host: 'https://inv.nadeko.net', kind: 'invidious' },
      { host: 'https://invidious.nerdvpn.de', kind: 'invidious' }
    ];

    function extractYTVideoId(str) {
      const m = String(str || '').trim().match(/(?:youtube\.com\/watch\?[^\s]*v=|youtu\.be\/|youtube\.com\/embed\/|youtube\.com\/shorts\/)([a-zA-Z0-9_-]{11})|^([a-zA-Z0-9_-]{11})$/);
      return m ? (m[1] || m[2]) : null;
    }

    async function fetchJSON(url, ms = 6500) {
      const ctl = new AbortController();
      const t = setTimeout(() => ctl.abort(), ms);
      try {
        const r = await fetch(url, { signal: ctl.signal });
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return await r.json();
      } finally { clearTimeout(t); }
    }

    async function searchYouTubeMirrors(q) {
      // 1. PC Desktop (Electron): Direct native YouTube search with ZERO CORS and ZERO API key!
      if (window.flavifyDesktop?.searchYouTube) {
        try {
          const items = await window.flavifyDesktop.searchYouTube(q);
          if (Array.isArray(items) && items.length) {
            return { items: items.map(it => ({ ...it, cover: ytThumb(it.vid), genre: 'YouTube' })), err: false };
          }
        } catch (e) {}
      }
      // 2. Optional YouTube Data API v3 Key (works reliably on GitHub Pages)
      if (state.ytApiKey) {
        try {
          const d = await fetchJSON(`https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&videoEmbeddable=true&maxResults=16&q=${encodeURIComponent(q)}&key=${encodeURIComponent(state.ytApiKey)}`, 7000);
          const items = (d.items || []).map(it => {
            const id = it?.id?.videoId;
            return id && it.snippet ? { title: it.snippet.title.trim(), artist: (it.snippet.channelTitle || 'YouTube').trim(), cover: ytThumb(id), vid: id, genre: 'YouTube' } : null;
          }).filter(Boolean);
          if (items.length) return { items, err: false };
        } catch (e) {}
      }
      // 3. Optional Custom Cloudflare Worker Proxy
      if (state.searchProxy) {
        try {
          const sep = state.searchProxy.includes('?') ? '&' : '?';
          const d = await fetchJSON(`${state.searchProxy}${sep}q=${encodeURIComponent(q)}`, 7000);
          const list = Array.isArray(d) ? d : (d.items || []);
          const items = list.map(it => {
            const id = it.vid || it.videoId || it.id?.videoId;
            const title = it.title || it.snippet?.title;
            const artist = it.artist || it.author || it.snippet?.channelTitle || 'YouTube';
            return id && title ? { title: String(title).trim(), artist: String(artist).trim(), cover: ytThumb(id), vid: id, genre: 'YouTube' } : null;
          }).filter(Boolean);
          if (items.length) return { items, err: false };
        } catch (e) {}
      }
      for (const m of YT_MIRRORS) {
        try {
          if (m.kind === 'piped') {
            const d = await fetchJSON(`${m.host}/search?q=${encodeURIComponent(q)}&filter=videos`);
            const items = (d.items || []).map(it => {
              const id = extractYTVideoId(it.url);
              return id && it.title ? { title: it.title.trim(), artist: (it.uploaderName || 'YouTube').trim(), cover: ytThumb(id), vid: id, genre: 'YouTube' } : null;
            }).filter(Boolean);
            if (items.length) return { items, err: false };
          } else {
            const d = await fetchJSON(`${m.host}/api/v1/search?q=${encodeURIComponent(q)}&type=video`);
            const items = (Array.isArray(d) ? d : []).filter(it => it?.videoId && it?.title && !it.liveNow).map(it => ({
              title: it.title.trim(), artist: (it.author || 'YouTube').trim(), cover: ytThumb(it.videoId), vid: it.videoId, genre: 'YouTube'
            }));
            if (items.length) return { items, err: false };
          }
        } catch (e) {}
      }
      return { items: [], err: true };
    }

    async function addFromYouTubeId(vid) {
      showToast('Fetching YouTube track…');
      let track = { title: `YouTube Track (${vid})`, artist: 'YouTube', cover: ytThumb(vid), vid, genre: 'YouTube' };
      try {
        const r = await fetch(`https://www.youtube.com/oembed?url=${encodeURIComponent('https://www.youtube.com/watch?v=' + vid)}&format=json`);
        if (r.ok) {
          const d = await r.json();
          track.title = d.title || track.title;
          track.artist = d.author_name || track.artist;
        }
      } catch (e) {}
      addAndPlay(track);
    }

    function addAndPlay(s) {
      const ex = songs.findIndex(x => x.vid === s.vid);
      if (ex !== -1) { loadTrack(ex, true); return; }
      songs.push(s);
      persist();
      renderHome();
      fetch('./catalog.json', { cache: 'no-store' })
        .then(r => r.ok ? r.json() : null)
        .then(cat => {
          if (!cat || !Array.isArray(cat.songs)) return;
          if (cat.artistPhotos) Object.assign(ARTIST_PHOTOS, cat.artistPhotos);
          const existing = new Set(songs.map(s => s.vid));
          let added = 0;
          cat.songs.forEach(s => { if (s.vid && !existing.has(s.vid)) { songs.push({ ...s, cover: ytThumb(s.vid) }); existing.add(s.vid); added++; } });
          if (added) { persist(); renderHome(); }
        }).catch(() => {});
      loadTrack(songs.length - 1, true);
      showToast(`Added "${s.title}" to library`);
    }

    function renderSearchHistory() {
      const box = document.getElementById('searchHistory');
      box.innerHTML = '';
      const cleanHist = state.searchHistory.filter(q => q && q.length >= 2 && !/^https?:\/\//i.test(q)).slice(0, 6);
      cleanHist.forEach(q => {
        const b = document.createElement('button');
        b.className = 'pill';
        b.textContent = q;
        b.addEventListener('click', () => {
          document.getElementById('searchInput').value = q;
          document.getElementById('searchClear').classList.add('show');
          runSearch(q);
        });
        box.appendChild(b);
      });
    }

    async function runSearch(raw, saveHist = false) {
      const q = String(raw || '').trim();
      const grid = document.getElementById('searchGrid');
      const info = document.getElementById('searchInfo');
      grid.innerHTML = '';
      if (!q) { info.textContent = 'Type a song or artist, or paste any YouTube link / video ID to stream instantly.'; return; }

      if (/open\.spotify\.com\/playlist\//i.test(q)) {
        document.getElementById('spotifyUrlInput').value = q;
        openModal('spotifyModal');
        info.textContent = 'Spotify playlist link detected — click Import Playlist!';
        return;
      }
      const directId = extractYTVideoId(q);
      if (directId) { addFromYouTubeId(directId); return; }

      if (saveHist && q.length >= 2 && !/^https?:\/\//i.test(q)) {
        state.searchHistory = [q, ...state.searchHistory.filter(x => x.toLowerCase() !== q.toLowerCase())].slice(0, 8);
        persist(); renderSearchHistory();
      }

      const token = ++searchToken;
      const qL = q.toLowerCase();
      const local = songs.filter(s => s.title.toLowerCase().includes(qL) || s.artist.toLowerCase().includes(qL) || (s.genre || '').toLowerCase().includes(qL));
      local.forEach(s => grid.appendChild(createTrackCard(s, songs.indexOf(s))));

      info.innerHTML = `<span class="spinner"></span>Searching library & YouTube for "${esc(q)}"…`;
      const skels = [];
      for (let k = 0; k < 4; k++) {
        const sk = document.createElement('div');
        sk.className = 'skel-card';
        sk.innerHTML = '<div class="skel-block skel-art"></div><div class="skel-block skel-line" style="width:78%"></div><div class="skel-block skel-line" style="width:52%"></div>';
        grid.appendChild(sk);
        skels.push(sk);
      }
      const res = await searchYouTubeMirrors(q);
      if (token !== searchToken) return;
      skels.forEach(sk => sk.remove());

      if (res.items.length) {
        const existingVids = new Set(local.map(x => x.vid));
        res.items.filter(x => !existingVids.has(x.vid)).slice(0, 14).forEach(s => grid.appendChild(createTrackCard(s, -1, true)));
        info.innerHTML = `<span class="yt-badge">YouTube</span> Showing ${local.length} library + ${res.items.length} YouTube results`;
      } else {
        const ytSearchUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`;
        info.innerHTML = local.length
          ? `Found ${local.length} match${local.length !== 1 ? 'es' : ''} in your library. Public YouTube mirrors are currently rate-limited on web — <a href="${ytSearchUrl}" target="_blank" rel="noopener" style="color:var(--accent2);text-decoration:underline">open YouTube search</a> and paste any link here, or add a YouTube API key in Settings.`
          : `No local matches for "${esc(q)}". Public YouTube mirrors are currently blocked on web — <a href="${ytSearchUrl}" target="_blank" rel="noopener" style="color:var(--accent2);text-decoration:underline">find it on YouTube</a> and paste the link here, or use Flavify PC Desktop for built-in search.`;
      }
    }

    function renderCats() {
      const g = document.getElementById('catGrid');
      g.innerHTML = '';
      CATS.forEach(c => {
        const d = document.createElement('div');
        d.className = 'cat-card';
        d.style.background = c.bg;
        d.innerHTML = `<span>${esc(c.label)}</span><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.75)" stroke-width="2"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>`;
        d.addEventListener('click', () => {
          document.getElementById('searchInput').value = c.query;
          document.getElementById('searchClear').classList.add('show');
          showView('search');
          runSearch(c.query);
        });
        g.appendChild(d);
      });
    }

    // ── TRACK ACTION MODAL ──
    function openTrackActions(i) {
      const s = songs[i]; if (!s) return;
      actionTargetIdx = i;
      document.getElementById('taTitle').textContent = s.title;
      document.getElementById('taArtist').textContent = s.artist;
      document.getElementById('taToggleLike').textContent = state.liked.has(s.vid) ? 'Remove from Liked Songs' : 'Add to Liked Songs';
      const plBox = document.getElementById('taPlaylistChoices');
      plBox.innerHTML = '';
      state.playlists.forEach(pl => {
        const has = pl.vids.includes(s.vid);
        const btn = document.createElement('button');
        btn.className = 'sheet-item';
        btn.textContent = `${has ? '✓ ' : '+ '}${pl.name}`;
        btn.addEventListener('click', () => {
          if (has) { pl.vids = pl.vids.filter(v => v !== s.vid); showToast(`Removed from "${pl.name}"`); }
          else { pl.vids.push(s.vid); showToast(`Added to "${pl.name}"`); }
          persist(); renderSidebarPlaylists(); closeModal('trackActionModal');
        });
        plBox.appendChild(btn);
      });
      openModal('trackActionModal');
    }

    // ── SLEEP TIMER ──
    function clearSleepTimer() {
      clearInterval(state.sleepInt);
      state.sleepMode = '0';
      state.sleepEndMs = 0;
      document.getElementById('sleepStatusLabel').textContent = '';
      document.querySelectorAll('#sleepOptions .opt-chip').forEach(c => c.classList.toggle('active', c.dataset.sleep === '0'));
    }

    function setSleepTimer(mode) {
      clearSleepTimer();
      state.sleepMode = mode;
      document.querySelectorAll('#sleepOptions .opt-chip').forEach(c => c.classList.toggle('active', c.dataset.sleep === mode));
      if (mode === '0') { showToast('Sleep timer off'); return; }
      if (mode === 'eot') {
        document.getElementById('sleepStatusLabel').textContent = '· End of track';
        showToast('Will pause after current track');
        return;
      }
      const mins = parseInt(mode, 10);
      state.sleepEndMs = Date.now() + mins * 60000;
      const tick = () => {
        const rem = state.sleepEndMs - Date.now();
        if (rem <= 0) {
          clearSleepTimer();
          if (state.playing && ytP?.pauseVideo) ytP.pauseVideo();
          showToast('Sleep timer ended — playback paused');
        } else {
          const m = Math.ceil(rem / 60000);
          document.getElementById('sleepStatusLabel').textContent = `· ${m}m left`;
        }
      };
      tick();
      state.sleepInt = setInterval(tick, 10000);
      showToast(`Sleep timer set for ${mins} minutes`);
    }

    // ── MODALS & VIEWS ──
    function openModal(id) { document.getElementById(id)?.classList.add('open'); }
    function closeModal(id) { document.getElementById(id)?.classList.remove('open'); }

    function showView(v) {
      document.querySelectorAll('.view').forEach(el => el.classList.remove('active'));
      document.querySelectorAll('.nav-btn,.mob-nav-btn').forEach(el => el.classList.remove('active'));
      const el = document.getElementById(`view-${v}`);
      if (el) el.classList.add('active');
      document.querySelectorAll(`[data-view="${v}"]`).forEach(b => b.classList.add('active'));
      if (viewHist[viewHist.length - 1] !== v) viewHist.push(v);
      document.getElementById('mainContent').scrollTo({ top: 0, behavior: 'smooth' });
      document.getElementById('sidebar').classList.remove('open');

      if (v === 'library') renderLibraryView();
      if (v === 'liked') renderLikedView();
      if (v === 'lyrics') loadLyricsForCurrent();
      if (v === 'search') renderSearchHistory();
    }

    function setupMediaSession() {
      if (!('mediaSession' in navigator) || state.idx < 0) return;
      const s = songs[state.idx];
      try {
        navigator.mediaSession.metadata = new MediaMetadata({
          title: s.title, artist: s.artist, album: 'Flavify OPM',
          artwork: [{ src: s.cover, sizes: '480x360', type: 'image/jpeg' }]
        });
        navigator.mediaSession.setActionHandler('play', () => ytP?.playVideo());
        navigator.mediaSession.setActionHandler('pause', () => ytP?.pauseVideo());
        navigator.mediaSession.setActionHandler('nexttrack', nextTrack);
        navigator.mediaSession.setActionHandler('previoustrack', prevTrack);
      } catch (e) {}
    }

    // ── THEME SWITCHER ──
    const THEMES = ['theme-dark','theme-ocean','theme-forest','theme-sunset','theme-midnight','theme-emerald','theme-coral','theme-aurora','theme-lava'];
    function applyTheme(t) {
      if (!THEMES.includes(t)) t = 'theme-dark';
      document.body.classList.remove(...THEMES);
      document.body.classList.add(t);
      store.set('flavify_theme', t);
      document.querySelectorAll('.theme-option').forEach(el => el.classList.toggle('active', el.dataset.theme === t));
    }

    // ── INIT & EVENT WIRING ──
    document.addEventListener('DOMContentLoaded', () => {
      applyTheme(store.get('flavify_theme', 'theme-dark'));
      document.getElementById('pCoverImg').src = FALLBACK_ART;
      document.getElementById('npArt').src = FALLBACK_ART;
      document.getElementById('lyricsCover').src = FALLBACK_ART;

      renderHome();
      renderQuote();
      renderCats();
      renderSidebarPlaylists();
      renderQueue();
      updLike();
      updShuffleRepeatUI();
      setVol(state.vol);
      document.querySelectorAll('#vizOptions .opt-chip').forEach(c => c.classList.toggle('active', c.dataset.viz === state.vizMode));

      // Navigation
      document.querySelectorAll('[data-view]').forEach(b => b.addEventListener('click', () => showView(b.dataset.view)));
      document.getElementById('logoHome').addEventListener('click', () => showView('home'));
      document.getElementById('navBack').addEventListener('click', () => { if (viewHist.length > 1) { viewHist.pop(); showView(viewHist[viewHist.length - 1]); } });
      document.getElementById('mobMenuBtn').addEventListener('click', () => document.getElementById('sidebar').classList.toggle('open'));

      // Hero actions
      document.getElementById('heroPlayBtn').addEventListener('click', () => state.idx === -1 ? loadTrack(0, true) : playPause());
      document.getElementById('heroShuffleBtn').addEventListener('click', () => {
        state.shuffle = true; updShuffleRepeatUI(); persist();
        loadTrack(Math.floor(Math.random() * songs.length), true);
      });
      document.getElementById('heroInfoBtn').addEventListener('click', () => openModal('infoModal'));

      // Genre & Sort
      document.querySelectorAll('#genreFilterBar .pill').forEach(p => {
        p.addEventListener('click', () => {
          state.genreFilter = p.dataset.genre;
          document.querySelectorAll('#genreFilterBar .pill').forEach(x => x.classList.toggle('active', x === p));
          renderTracks();
        });
      });
      document.getElementById('sortSelect').addEventListener('change', e => { state.sortBy = e.target.value; renderTracks(); });

      // Quotes
      document.getElementById('quotePrev').addEventListener('click', () => { quoteIdx = (quoteIdx - 1 + QUOTES.length) % QUOTES.length; renderQuote(); });
      document.getElementById('quoteNext').addEventListener('click', () => { quoteIdx = (quoteIdx + 1) % QUOTES.length; renderQuote(); });
      document.getElementById('quoteCopy').addEventListener('click', () => {
        const text = `"${QUOTES[quoteIdx].text}" — ${QUOTES[quoteIdx].author}`;
        if (navigator.clipboard?.writeText) {
          navigator.clipboard.writeText(text).then(() => showToast('Quote copied!')).catch(() => fallbackCopy(text));
        } else fallbackCopy(text);
      });
      function fallbackCopy(txt) {
        const ta = document.createElement('textarea'); ta.value = txt; document.body.appendChild(ta); ta.select();
        try { document.execCommand('copy'); showToast('Quote copied!'); } catch (e) {}
        ta.remove();
      }

      // Player controls
      ['btnPlay', 'npPlay'].forEach(id => document.getElementById(id).addEventListener('click', playPause));
      ['btnNext', 'npNext'].forEach(id => document.getElementById(id).addEventListener('click', nextTrack));
      ['btnPrev', 'npPrev'].forEach(id => document.getElementById(id).addEventListener('click', prevTrack));
      ['btnShuffle', 'npShuffle'].forEach(id => document.getElementById(id).addEventListener('click', () => {
        state.shuffle = !state.shuffle; updShuffleRepeatUI(); persist();
        showToast(state.shuffle ? 'Shuffle on' : 'Shuffle off');
      }));
      ['btnRepeat', 'npRepeat'].forEach(id => document.getElementById(id).addEventListener('click', () => {
        state.repeat = state.repeat === 'off' ? 'all' : state.repeat === 'all' ? 'one' : 'off';
        updShuffleRepeatUI(); persist();
        showToast(state.repeat === 'off' ? 'Repeat off' : state.repeat === 'all' ? 'Repeat all' : 'Repeat one');
      }));

      ['seekBar', 'npSeek', 'mobSeek'].forEach(id => document.getElementById(id).addEventListener('input', e => seekToPct(parseFloat(e.target.value))));
      document.getElementById('volSlider').addEventListener('input', e => setVol(parseInt(e.target.value, 10)));
      document.getElementById('btnMute').addEventListener('click', toggleMute);
      document.getElementById('btnLike').addEventListener('click', ev => { if (state.idx >= 0) toggleLikeByIdx(state.idx, ev); });

      // Now Playing & Queue
      document.getElementById('pCover').addEventListener('click', () => document.getElementById('npPanel').classList.add('open'));
      document.getElementById('pTitle').addEventListener('click', () => document.getElementById('npPanel').classList.add('open'));
      document.getElementById('btnExpandNP').addEventListener('click', () => document.getElementById('npPanel').classList.toggle('open'));
      document.getElementById('npClose').addEventListener('click', () => document.getElementById('npPanel').classList.remove('open'));
      document.getElementById('npLyricsBtn').addEventListener('click', () => { document.getElementById('npPanel').classList.remove('open'); showView('lyrics'); });
      document.getElementById('npVideoBtn').addEventListener('click', () => { document.getElementById('npPanel').classList.remove('open'); openVideo(false); });
      document.getElementById('npQueueBtn').addEventListener('click', () => { document.getElementById('queuePanel').classList.add('open'); renderQueue(); });
      document.getElementById('npAudioBtn').addEventListener('click', () => openModal('audioModal'));
      document.getElementById('npAddPlBtn').addEventListener('click', () => { if (state.idx >= 0) openTrackActions(state.idx); });

      ['queueToggleBtn', 'mobQueueBtn'].forEach(id => document.getElementById(id).addEventListener('click', () => {
        document.getElementById('queuePanel').classList.toggle('open'); renderQueue();
      }));
      document.getElementById('queueClose').addEventListener('click', () => document.getElementById('queuePanel').classList.remove('open'));
      document.getElementById('btnClearQueue').addEventListener('click', () => { state.userQueue = []; renderQueue(); showToast('Queue cleared'); });

      document.getElementById('btnLyricsBar').addEventListener('click', () => showView('lyrics'));
      document.getElementById('lyricsRefreshBtn').addEventListener('click', loadLyricsForCurrent);
      applyLyricsStyle();
      document.getElementById('lyrAnimSelect').addEventListener('change', e => { state.lyricsAnim = e.target.value; applyLyricsStyle(); });
      document.getElementById('lyrFontSelect').addEventListener('change', e => { state.lyricsFont = e.target.value; applyLyricsStyle(); });
      document.getElementById('lyrSyncMinus').addEventListener('click', () => adjustLyricOffset(-0.25));
      document.getElementById('lyrSyncPlus').addEventListener('click', () => adjustLyricOffset(0.25));
      document.getElementById('lyrSyncVal').addEventListener('click', () => adjustLyricOffset(0));
      document.getElementById('btnLyricsHudToggle').addEventListener('click', () => toggleLyricsHud());
      document.getElementById('btnLyricsPip').addEventListener('click', openPipLyrics);
      document.getElementById('btnLyricsCard').addEventListener('click', exportLyricCard);
      document.getElementById('btnAiSync').addEventListener('click', toggleAiListenSync);
      document.getElementById('btnTapFirstLine').addEventListener('click', () => alignToLine(0));
      document.getElementById('btnLyrAlt').addEventListener('click', () => {
        if (state.lyricCandidates.length < 2) return;
        state.lyricCandIdx = (state.lyricCandIdx + 1) % state.lyricCandidates.length;
        const ytDur = (state.ytReady && ytP?.getDuration) ? ytP.getDuration() : 0;
        const s = songs[state.idx];
        if (s) delete state.lyricOffsets[s.vid];
        applySyncedCandidate(state.lyricCandidates[state.lyricCandIdx], ytDur);
        updateSyncOffsetUI();
        document.getElementById('btnLyrAlt').textContent = `Version ${state.lyricCandIdx + 1}/${state.lyricCandidates.length}`;
        showToast(`Switched to LRCLIB version ${state.lyricCandIdx + 1} of ${state.lyricCandidates.length}`);
      });
      document.getElementById('hudPipBtn').addEventListener('click', openPipLyrics);
      function apply3dLyrics() {
        const cfg = state.lyr3d;
        const hud = document.getElementById('lyricsHud');
        const inner = document.getElementById('hud3dInner');
        const act = document.getElementById('hudActiveLine');
        const nxt = document.getElementById('hudNextLine');
        if (hud) hud.classList.toggle('pure-only', cfg.pureOnly !== false);
        if (inner) {
          inner.style.setProperty('--tilt-x', cfg.tiltX + 'deg');
          inner.style.setProperty('--tilt-y', cfg.tiltY + 'deg');
          inner.style.setProperty('--tilt-z', cfg.tiltZ + 'deg');
        }
        if (act) {
          act.style.fontSize = (cfg.size || 26) + 'px';
          act.classList.toggle('depth-3d', cfg.depth3d !== false);
        }
        if (nxt) nxt.style.display = cfg.showNext === false ? 'none' : '';
        // Sync sliders & toggles
        const setS = (id, vid, val, unit) => {
          const s = document.getElementById(id), v = document.getElementById(vid);
          if (s) s.value = val;
          if (v) v.textContent = val + unit;
        };
        setS('tiltXSlider', 'tiltXVal', cfg.tiltX, '°');
        setS('tiltYSlider', 'tiltYVal', cfg.tiltY, '°');
        setS('tiltZSlider', 'tiltZVal', cfg.tiltZ, '°');
        setS('hudSizeSlider', 'hudSizeVal', cfg.size, 'px');
        const syncPill = (id, on) => { const el = document.getElementById(id); if (el) { el.classList.toggle('active', on); el.textContent = on ? 'On' : 'Off'; } };
        syncPill('lyrPureToggle', cfg.pureOnly !== false);
        syncPill('lyrDepthToggle', cfg.depth3d !== false);
        syncPill('lyrNextToggle', cfg.showNext !== false);
        store.set('flavify_lyr_3d', cfg);
      }
      apply3dLyrics();

      const LYR_3D_PRESETS = {
        flat:  { tiltX: 0,  tiltY: 0,   tiltZ: 0 },
        stage: { tiltX: 14, tiltY: -12, tiltZ: 0 },
        isoL:  { tiltX: 18, tiltY: 24,  tiltZ: -4 },
        isoR:  { tiltX: 18, tiltY: -24, tiltZ: 4 },
        crawl: { tiltX: 38, tiltY: 0,   tiltZ: 0 },
        hero:  { tiltX: -12, tiltY: 16, tiltZ: -3 }
      };
      ['hud3dBtn', 'btnOpen3dStudio'].forEach(id => {
        document.getElementById(id).addEventListener('click', () => {
          if (!state.hudOpen) toggleLyricsHud(true);
          apply3dLyrics();
          openModal('lyrics3dModal');
        });
      });
      document.getElementById('btnPreview3dHud').addEventListener('click', () => toggleLyricsHud());
      document.querySelectorAll('#lyr3dPresets .opt-chip').forEach(btn => {
        btn.addEventListener('click', () => {
          const p = LYR_3D_PRESETS[btn.dataset.preset];
          if (!p) return;
          Object.assign(state.lyr3d, p);
          document.querySelectorAll('#lyr3dPresets .opt-chip').forEach(x => x.classList.toggle('active', x === btn));
          apply3dLyrics();
        });
      });
      [['tiltXSlider', 'tiltX'], ['tiltYSlider', 'tiltY'], ['tiltZSlider', 'tiltZ'], ['hudSizeSlider', 'size']].forEach(([sid, key]) => {
        document.getElementById(sid).addEventListener('input', e => {
          state.lyr3d[key] = parseInt(e.target.value, 10);
          document.querySelectorAll('#lyr3dPresets .opt-chip').forEach(x => x.classList.remove('active'));
          apply3dLyrics();
        });
      });
      document.getElementById('lyrPureToggle').addEventListener('click', () => { state.lyr3d.pureOnly = state.lyr3d.pureOnly === false ? true : false; apply3dLyrics(); });
      document.getElementById('lyrDepthToggle').addEventListener('click', () => { state.lyr3d.depth3d = state.lyr3d.depth3d === false ? true : false; apply3dLyrics(); });
      document.getElementById('lyrNextToggle').addEventListener('click', () => { state.lyr3d.showNext = state.lyr3d.showNext === false ? true : false; apply3dLyrics(); });
      document.getElementById('hudCloseBtn').addEventListener('click', () => toggleLyricsHud(false));
      document.getElementById('hudAnimCycle').addEventListener('click', () => {
        const order = ['karaoke', 'wordpop', 'blur', 'typewriter', 'wave'];
        state.lyricsAnim = order[(order.indexOf(state.lyricsAnim) + 1) % order.length];
        applyLyricsStyle();
        showToast(`Lyrics animation: ${state.lyricsAnim}`);
      });
      document.getElementById('hudLockBtn').addEventListener('click', function () {
        state.hudLocked = !state.hudLocked;
        document.getElementById('lyricsHud').classList.toggle('locked', state.hudLocked);
        this.classList.toggle('on', state.hudLocked);
        this.textContent = state.hudLocked ? 'Locked' : 'Unlock';
      });
      (function initHudDrag() {
        const hud = document.getElementById('lyricsHud');
        const bar = document.getElementById('hudDragBar');
        let drag = false, sx = 0, sy = 0, sl = 0, st = 0;
        const pt = e => e.touches ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : { x: e.clientX, y: e.clientY };
        const start = e => {
          if (state.hudLocked || e.target.closest('button')) return;
          drag = true; const p = pt(e); sx = p.x; sy = p.y;
          const r = hud.getBoundingClientRect(); sl = r.left; st = r.top;
          hud.style.transform = 'none'; hud.style.bottom = 'auto';
          hud.style.left = sl + 'px'; hud.style.top = st + 'px';
        };
        const move = e => {
          if (!drag) return;
          const p = pt(e);
          hud.style.left = Math.max(8, Math.min(window.innerWidth - hud.offsetWidth - 8, sl + (p.x - sx))) + 'px';
          hud.style.top = Math.max(8, Math.min(window.innerHeight - hud.offsetHeight - 8, st + (p.y - sy))) + 'px';
        };
        const end = () => { drag = false; };
        bar.addEventListener('mousedown', start); bar.addEventListener('touchstart', start, { passive: true });
        document.addEventListener('mousemove', move); document.addEventListener('touchmove', move, { passive: true });
        document.addEventListener('mouseup', end); document.addEventListener('touchend', end);
      })();

      // Video overlay
      function openVideo(mini = true) {
        if (state.idx === -1) { showToast('Play a track first to watch its video'); return; }
        const vo = document.getElementById('vidOverlay');
        vo.classList.add('open');
        vo.classList.toggle('mini', mini);
        document.getElementById('btnVideo').classList.add('on');
      }
      function closeVideo() {
        const vo = document.getElementById('vidOverlay');
        vo.classList.remove('open', 'mini');
        document.getElementById('btnVideo').classList.remove('on');
      }
      document.getElementById('btnVideo').addEventListener('click', () => {
        const vo = document.getElementById('vidOverlay');
        if (vo.classList.contains('open')) closeVideo();
        else openVideo(true);
      });
      document.getElementById('vidModeToggle').addEventListener('click', () => document.getElementById('vidOverlay').classList.toggle('mini'));
      document.getElementById('vidClose').addEventListener('click', closeVideo);

      // Theme Picker
      document.getElementById('themeToggle').addEventListener('click', e => {
        e.stopPropagation(); document.getElementById('themePicker').classList.toggle('open');
      });
      document.querySelectorAll('.theme-option').forEach(o => o.addEventListener('click', () => {
        applyTheme(o.dataset.theme); document.getElementById('themePicker').classList.remove('open');
      }));
      document.addEventListener('click', () => document.getElementById('themePicker').classList.remove('open'));

      // Modals
      document.getElementById('btnAudioSettings').addEventListener('click', () => openModal('audioModal'));
      document.getElementById('btnShortcuts').addEventListener('click', () => openModal('infoModal'));
      ['btnNewPlaylist', 'libNewPlaylistBtn'].forEach(id => document.getElementById(id).addEventListener('click', () => {
        document.getElementById('playlistNameInput').value = '';
        openModal('playlistModal');
        setTimeout(() => document.getElementById('playlistNameInput').focus(), 80);
      }));
      document.getElementById('confirmCreatePlaylist').addEventListener('click', () => {
        const name = document.getElementById('playlistNameInput').value.trim();
        if (!name) { showToast('Enter a playlist name'); return; }
        const id = 'pl-' + Date.now();
        state.playlists.push({ id, name, vids: [] });
        persist(); renderSidebarPlaylists(); closeModal('playlistModal');
        openPlaylist(id); showToast(`Created playlist "${name}"`);
      });

      document.getElementById('confirmRenamePlaylist').addEventListener('click', () => {
        const pl = state.playlists.find(p => p.id === state.activePlaylistId);
        const newName = document.getElementById('renamePlaylistInput').value.trim();
        if (!pl || !newName) { showToast('Enter a playlist name'); return; }
        pl.name = newName;
        persist(); renderSidebarPlaylists(); openPlaylist(pl.id); closeModal('renamePlaylistModal');
        showToast(`Renamed to "${newName}"`);
      });

      const importInput = document.getElementById('importLibInput');
      document.getElementById('btnImportLib').addEventListener('click', () => importInput.click());
      importInput.addEventListener('change', e => {
        const file = e.target.files?.[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => {
          try {
            const data = JSON.parse(reader.result);
            if (Array.isArray(data.songs) && data.songs.length) {
              const existing = new Set(songs.map(s => s.vid));
              data.songs.forEach(s => { if (s?.vid && s?.title && !existing.has(s.vid)) { songs.push({ ...s, cover: s.cover || ytThumb(s.vid) }); existing.add(s.vid); } });
            }
            if (Array.isArray(data.liked)) data.liked.forEach(v => state.liked.add(v));
            if (Array.isArray(data.playlists)) {
              const pIds = new Set(state.playlists.map(p => p.id));
              data.playlists.forEach(p => { if (p?.id && p?.name && Array.isArray(p.vids) && !pIds.has(p.id)) { state.playlists.push(p); pIds.add(p.id); } });
            }
            persist(); renderHome(); renderSidebarPlaylists(); renderLibraryView(); updLike();
            showToast('Library imported successfully!');
          } catch (err) { showToast('Invalid JSON backup file'); }
          importInput.value = '';
        };
        reader.readAsText(file);
      });

      // Mini-video S/M/L size cycle & drag-to-move
      const vidSizes = [{ k: 'S', w: 280 }, { k: 'M', w: 360 }, { k: 'L', w: 480 }];
      let vidSizeIdx = 1;
      document.getElementById('vidSizeCycle').addEventListener('click', () => {
        const vo = document.getElementById('vidOverlay');
        if (!vo.classList.contains('mini')) vo.classList.add('mini');
        vidSizeIdx = (vidSizeIdx + 1) % vidSizes.length;
        vo.style.width = Math.min(vidSizes[vidSizeIdx].w, window.innerWidth - 20) + 'px';
        document.getElementById('vidSizeCycle').textContent = vidSizes[vidSizeIdx].k;
      });
      (function initVidDrag() {
        const vo = document.getElementById('vidOverlay');
        const hd = document.getElementById('vidHeader');
        let drag = false, sx = 0, sy = 0, sl = 0, sb = 0;
        const pt = e => e.touches ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : { x: e.clientX, y: e.clientY };
        const start = e => {
          if (!vo.classList.contains('mini') || e.target.closest('button')) return;
          drag = true; const p = pt(e); sx = p.x; sy = p.y;
          const r = vo.getBoundingClientRect(); sl = r.left; sb = window.innerHeight - r.bottom;
        };
        const move = e => {
          if (!drag) return;
          const p = pt(e);
          const nl = Math.max(8, Math.min(window.innerWidth - vo.offsetWidth - 8, sl + (p.x - sx)));
          const nb = Math.max(90, Math.min(window.innerHeight - vo.offsetHeight - 8, sb - (p.y - sy)));
          vo.style.left = nl + 'px'; vo.style.right = 'auto'; vo.style.bottom = nb + 'px'; vo.style.top = 'auto';
        };
        const end = () => { drag = false; };
        hd.addEventListener('mousedown', start); hd.addEventListener('touchstart', start, { passive: true });
        document.addEventListener('mousemove', move); document.addEventListener('touchmove', move, { passive: true });
        document.addEventListener('mouseup', end); document.addEventListener('touchend', end);
      })();

      // Mobile touch gestures (swipe player bar left/right to skip, swipe NP down to close)
      (function initTouchGestures() {
        const pb = document.getElementById('playerBar');
        let tx = 0, ty = 0;
        pb.addEventListener('touchstart', e => { tx = e.touches[0].clientX; ty = e.touches[0].clientY; }, { passive: true });
        pb.addEventListener('touchend', e => {
          const dx = e.changedTouches[0].clientX - tx, dy = e.changedTouches[0].clientY - ty;
          if (Math.abs(dx) > 65 && Math.abs(dy) < 40) { dx < 0 ? nextTrack() : prevTrack(); }
        }, { passive: true });
        const np = document.getElementById('npPanel');
        np.addEventListener('touchstart', e => { ty = e.touches[0].clientY; }, { passive: true });
        np.addEventListener('touchend', e => { if (e.changedTouches[0].clientY - ty > 95) np.classList.remove('open'); }, { passive: true });
      })();

      // ── SPOTIFY PLAYLIST IMPORTER ──
      document.getElementById('btnImportSpotify').addEventListener('click', () => {
        document.getElementById('spotifyProgressWrap').style.display = 'none';
        openModal('spotifyModal');
        setTimeout(() => document.getElementById('spotifyUrlInput').focus(), 80);
      });

      function finishImportedPlaylist(plName, importedTracks) {
        if (!importedTracks.length) {
          showToast('No matching YouTube tracks found');
          return;
        }
        const vids = [];
        importedTracks.forEach(t => {
          if (!t.vid) return;
          let ex = songs.find(s => s.vid === t.vid);
          if (!ex) {
            songs.push({ title: t.title, artist: t.artist, genre: t.genre || 'Spotify Import', vid: t.vid, cover: ytThumb(t.vid) });
          }
          if (!vids.includes(t.vid)) vids.push(t.vid);
        });
        const id = 'pl-' + Date.now();
        state.playlists.push({ id, name: plName || 'Spotify Playlist', vids });
        persist(); renderHome(); renderSidebarPlaylists(); renderLibraryView();
        closeModal('spotifyModal');
        openPlaylist(id);
        showToast(`Imported "${plName}" (${vids.length} songs) — lyrics load automatically on play!`);
      }

      document.getElementById('btnRunSpotifyImport').addEventListener('click', async () => {
        const url = (document.getElementById('spotifyUrlInput').value || '').trim();
        const manual = (document.getElementById('manualTrackLines').value || '').trim();
        const progWrap = document.getElementById('spotifyProgressWrap');
        const progTxt = document.getElementById('spotifyProgressText');
        const progBar = document.getElementById('spotifyProgressBar');
        const btn = document.getElementById('btnRunSpotifyImport');

        // Path A: PC Desktop (Electron) direct Spotify playlist URL import (no CORS, no API key!)
        if (url && window.flavifyDesktop?.importSpotifyPlaylist) {
          btn.disabled = true;
          progWrap.style.display = 'block';
          progTxt.textContent = 'Reading Spotify playlist…';
          progBar.style.width = '10%';
          try {
            const res = await window.flavifyDesktop.importSpotifyPlaylist(url);
            if (res?.error) { showToast(res.error); }
            else { finishImportedPlaylist(res.name, res.tracks || []); }
          } catch (e) { showToast('Spotify import failed — make sure the playlist is Public'); }
          btn.disabled = false;
          progWrap.style.display = 'none';
          return;
        }

        // Path B: Manual track list (Title - Artist) for Web preview
        if (manual) {
          const lines = manual.split(/\r?\n/).map(l => l.trim()).filter(Boolean).slice(0, 25);
          const plName = (document.getElementById('manualPlName').value || '').trim() || 'Imported Mix';
          btn.disabled = true;
          progWrap.style.display = 'block';
          const found = [];
          for (let i = 0; i < lines.length; i++) {
            const parts = lines[i].split(/\s+[-–—]\s+/);
            const title = parts[0] || lines[i];
            const artist = parts[1] || '';
            progTxt.textContent = `Matching ${i + 1}/${lines.length}: ${title}…`;
            progBar.style.width = Math.round(((i + 1) / lines.length) * 100) + '%';
            const local = songs.find(s => s.title.toLowerCase() === title.toLowerCase());
            if (local) { found.push(local); continue; }
            const res = await searchYouTubeMirrors(`${title} ${artist} audio`);
            if (res.items?.[0]) found.push({ title, artist: artist || res.items[0].artist, vid: res.items[0].vid, genre: 'Spotify Import' });
          }
          btn.disabled = false;
          progWrap.style.display = 'none';
          finishImportedPlaylist(plName, found);
          return;
        }

        if (url) {
          showToast('Direct Spotify URL import runs in Flavify PC Desktop (no CORS). On Web, paste tracks below!');
        } else {
          showToast('Paste a Spotify playlist URL or song list first');
        }
      });

      document.getElementById('btnExportLib').addEventListener('click', () => {
        const data = JSON.stringify({ songs, liked: [...state.liked], playlists: state.playlists }, null, 2);
        const blob = new Blob([data], { type: 'application/json' });
        const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'flavify-library.json'; a.click();
        showToast('Library exported as JSON');
      });

      // Audio modal controls
      document.querySelectorAll('#speedOptions .opt-chip').forEach(btn => {
        btn.addEventListener('click', () => {
          state.speed = parseFloat(btn.dataset.speed);
          if (state.ytReady && ytP?.setPlaybackRate) ytP.setPlaybackRate(state.speed);
          document.querySelectorAll('#speedOptions .opt-chip').forEach(b => b.classList.toggle('active', b === btn));
          showToast(`Speed set to ${state.speed}×`);
        });
      });
      document.querySelectorAll('#sleepOptions .opt-chip').forEach(btn => {
        btn.addEventListener('click', () => setSleepTimer(btn.dataset.sleep));
      });
      document.querySelectorAll('#vizOptions .opt-chip').forEach(btn => {
        btn.addEventListener('click', () => {
          state.vizMode = btn.dataset.viz;
          document.querySelectorAll('#vizOptions .opt-chip').forEach(b => b.classList.toggle('active', b === btn));
          persist(); updateVizState();
        });
      });

      // Track Action Modal buttons
      document.getElementById('taPlayNow').addEventListener('click', () => { if (actionTargetIdx >= 0) loadTrack(actionTargetIdx, true); closeModal('trackActionModal'); });
      document.getElementById('taPlayNext').addEventListener('click', () => { if (actionTargetIdx >= 0) enqueueTrack(songs[actionTargetIdx].vid, true); closeModal('trackActionModal'); });
      document.getElementById('taStartRadio').addEventListener('click', () => { if (actionTargetIdx >= 0) startSongRadio(actionTargetIdx); closeModal('trackActionModal'); });
      document.getElementById('npRadioBtn').addEventListener('click', () => { if (state.idx >= 0) { document.getElementById('npPanel').classList.remove('open'); startSongRadio(state.idx); } else showToast('Play a track first'); });
      document.getElementById('btnStopRadio').addEventListener('click', stopSongRadio);

      const ytKeyInput = document.getElementById('ytKeyInput');
      if (ytKeyInput) ytKeyInput.value = state.ytApiKey || '';
      document.getElementById('saveYtKeyBtn').addEventListener('click', () => {
        const val = (ytKeyInput.value || '').trim();
        state.ytApiKey = val;
        store.set('flavify_yt_key', val);
        showToast(val ? 'YouTube API key saved!' : 'YouTube API key cleared');
      });
      const proxyInput = document.getElementById('searchProxyInput');
      if (proxyInput) proxyInput.value = state.searchProxy || '';
      document.getElementById('saveProxyBtn').addEventListener('click', () => {
        const val = (proxyInput.value || '').trim();
        state.searchProxy = val;
store.set('flavify_search_proxy', val);
        showToast(val ? 'Custom search proxy saved' : 'Cleared custom proxy (using built-in mirrors)');
      });

      // Cloud Sync (Optional Supabase REST)
      const syncCfg = store.get('flavify_sync_cfg', { url: '', key: '', id: '' });
      const updSyncStatus = () => {
        const el = document.getElementById('syncStatusText');
        if (el) el.textContent = (syncCfg.url && syncCfg.key && syncCfg.id)
          ? `Connected profile: ${syncCfg.id}`
          : 'Mode: Local browser storage only';
      };
      document.getElementById('btnCloudSync').addEventListener('click', () => {
        document.getElementById('syncUrlInput').value = syncCfg.url || '';
        document.getElementById('syncKeyInput').value = syncCfg.key || '';
        document.getElementById('syncIdInput').value = syncCfg.id || '';
        updSyncStatus();
        openModal('cloudSyncModal');
      });
      function readSyncInputs() {
        syncCfg.url = (document.getElementById('syncUrlInput').value || '').trim().replace(/\/+$/, '');
        syncCfg.key = (document.getElementById('syncKeyInput').value || '').trim();
        syncCfg.id = (document.getElementById('syncIdInput').value || '').trim();
        store.set('flavify_sync_cfg', syncCfg);
        updSyncStatus();
        return !!(syncCfg.url && syncCfg.key && syncCfg.id);
      }
      document.getElementById('btnSyncSaveCfg').addEventListener('click', () => {
        readSyncInputs();
        showToast('Cloud sync settings saved');
      });
      document.getElementById('btnSyncPush').addEventListener('click', async () => {
        if (!readSyncInputs()) { showToast('Fill in Supabase URL, Anon Key, and Sync ID'); return; }
        try {
          const payload = {
            id: syncCfg.id,
            data: { songs, liked: [...state.liked], playlists: state.playlists, theme: store.get('flavify_theme', 'theme-dark') },
            updated_at: new Date().toISOString()
          };
          const r = await fetch(`${syncCfg.url}/rest/v1/flavify_profiles`, {
            method: 'POST',
            headers: {
              'apikey': syncCfg.key,
              'Authorization': `Bearer ${syncCfg.key}`,
              'Content-Type': 'application/json',
              'Prefer': 'resolution=merge-duplicates'
            },
            body: JSON.stringify(payload)
          });
          if (!r.ok) throw new Error('HTTP ' + r.status);
          showToast('Pushed library to cloud!');
        } catch (e) { showToast('Cloud push failed — check Supabase URL/table'); }
      });
      document.getElementById('btnSyncPull').addEventListener('click', async () => {
        if (!readSyncInputs()) { showToast('Fill in Supabase URL, Anon Key, and Sync ID'); return; }
        try {
          const r = await fetch(`${syncCfg.url}/rest/v1/flavify_profiles?id=eq.${encodeURIComponent(syncCfg.id)}&select=data`, {
            headers: { 'apikey': syncCfg.key, 'Authorization': `Bearer ${syncCfg.key}` }
          });
          if (!r.ok) throw new Error('HTTP ' + r.status);
          const rows = await r.json();
          const d = rows?.[0]?.data;
          if (!d) { showToast('No cloud backup found for this Sync ID'); return; }
          if (Array.isArray(d.songs) && d.songs.length) songs = d.songs.map(s => ({ ...s, cover: s.cover || ytThumb(s.vid) }));
          if (Array.isArray(d.liked)) state.liked = new Set(d.liked);
          if (Array.isArray(d.playlists)) state.playlists = d.playlists;
          if (d.theme) applyTheme(d.theme);
          persist(); renderHome(); renderSidebarPlaylists(); renderLibraryView(); updLike();
          showToast('Pulled library from cloud!');
        } catch (e) { showToast('Cloud pull failed — check Supabase URL/key'); }
      });
      // ── PROFILE SETTINGS ──
      function applyProfile() {
        const p = state.profile;
        const initials = (p.name || 'P').trim().slice(0, 2).toUpperCase();
        const topBtn = document.getElementById('btnProfile');
        const lgAv = document.getElementById('profAvatarPreview');
        [topBtn, lgAv].forEach(el => {
          if (!el) return;
          if (p.avatarImg) {
            el.style.background = 'var(--card)';
            el.innerHTML = `<img src="${p.avatarImg}" alt="Profile" />`;
          } else {
            el.style.background = p.avatarGrad || 'linear-gradient(135deg,var(--accent),var(--accent2))';
            el.textContent = initials;
          }
        });
        const hSect = document.getElementById('hugotSection');
        if (hSect) hSect.style.display = p.showHugot !== false ? '' : 'none';
        document.body.classList.toggle('compact-grid', !!p.compactGrid);
        if (state.idx === -1) {
          const h = new Date().getHours();
          const g = h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
          document.getElementById('heroTitle').textContent = `${g}${p.name ? ', ' + p.name : ''} — Your Music, Your Vibe`;
        }
      }

      function topGenre() {
        const counts = {};
        const pool = [...state.liked, ...state.recent];
        pool.forEach(vid => {
          const s = songs.find(x => x.vid === vid);
          if (s?.genre) counts[s.genre] = (counts[s.genre] || 0) + 1;
        });
        const top = Object.entries(counts).sort((a, b) => b[1] - a[1])[0];
        return top ? top[0] : 'OPM';
      }

      function openProfileModal() {
        const p = state.profile;
        document.getElementById('profNameInput').value = p.name || '';
        document.getElementById('profBioInput').value = p.bio || '';
        document.getElementById('profPreviewName').textContent = p.name || 'Paul';
        document.getElementById('profPreviewBio').textContent = p.bio || 'OPM & Chill Listener';
        document.querySelectorAll('#avatarSwatches .av-swatch').forEach(sw => sw.classList.toggle('active', sw.dataset.grad === p.avatarGrad));
        const ht = document.getElementById('prefHugotToggle');
        ht.classList.toggle('active', p.showHugot !== false);
        ht.textContent = p.showHugot !== false ? 'On' : 'Off';
        const ct = document.getElementById('prefCompactToggle');
        ct.classList.toggle('active', !!p.compactGrid);
        ct.textContent = p.compactGrid ? 'On' : 'Off';
        document.getElementById('profStatsBar').textContent = `Liked: ${state.liked.size} · Playlists: ${state.playlists.length} · Session Plays: ${state.playCount} · Top Vibe: ${topGenre()}`;
        // Dynamic Glow toggle in Profile Settings
      const glowToggle = document.getElementById('prefGlowToggle');
      if (glowToggle) {
        const syncGlowBtn = () => {
          const on = state.profile.dynamicGlow !== false;
          glowToggle.classList.toggle('active', on);
          glowToggle.textContent = on ? 'On' : 'Off';
        };
        syncGlowBtn();
        glowToggle.addEventListener('click', () => {
          state.profile.dynamicGlow = state.profile.dynamicGlow === false ? true : false;
          store.set('flavify_profile_v1', state.profile);
          syncGlowBtn();
          applyDynamicMood(state.idx >= 0 ? songs[state.idx] : null);
        });
      }

      // Seek Preview Tooltip on desktop & Now Playing progress bars
      function bindSeekTooltip(trackId, tipId) {
        const tr = document.getElementById(trackId);
        const tip = document.getElementById(tipId);
        if (!tr || !tip) return;
        tr.addEventListener('mousemove', e => {
          const r = tr.getBoundingClientRect();
          const ratio = Math.max(0, Math.min(1, (e.clientX - r.left) / Math.max(1, r.width)));
          tip.style.left = (ratio * 100) + '%';
          const dur = (state.ytReady && ytP?.getDuration) ? ytP.getDuration() : 0;
          tip.textContent = dur > 0 ? fmtTime(ratio * dur) : Math.round(ratio * 100) + '%';
          tip.classList.add('visible');
        });
        tr.addEventListener('mouseleave', () => tip.classList.remove('visible'));
      }
      bindSeekTooltip('mainProgTrack', 'mainSeekTip');
      bindSeekTooltip('npProgTrack', 'npSeekTip');

      // Desktop Right-Click Context Menu
      const ctxMenu = document.getElementById('ctxMenu');
      let ctxTrackIdx = -1;
      window.openCtxMenu = function (ev, idx) {
        const s = songs[idx];
        if (!s) return;
        ctxTrackIdx = idx;
        document.getElementById('ctxTitle').textContent = s.title;
        document.getElementById('ctxArtist').textContent = s.artist;
        document.getElementById('ctxLike').textContent = state.liked.has(s.vid) ? '♡ Remove from Liked' : '♥ Add to Liked';
        ctxMenu.classList.add('open');
        const mw = ctxMenu.offsetWidth || 215, mh = ctxMenu.offsetHeight || 270;
        const x = Math.min(ev.clientX, window.innerWidth - mw - 10);
        const y = Math.min(ev.clientY, window.innerHeight - mh - 10);
        ctxMenu.style.left = Math.max(8, x) + 'px';
        ctxMenu.style.top = Math.max(8, y) + 'px';
      };
      const closeCtx = () => ctxMenu.classList.remove('open');
      document.addEventListener('click', closeCtx);
      document.addEventListener('scroll', closeCtx, true);
      document.addEventListener('keydown', e => { if (e.key === 'Escape') closeCtx(); });

      document.getElementById('ctxPlay').addEventListener('click', () => { if (ctxTrackIdx >= 0) loadTrack(ctxTrackIdx, true); closeCtx(); });
      document.getElementById('ctxPlayNext').addEventListener('click', () => { if (ctxTrackIdx >= 0) enqueueTrack(songs[ctxTrackIdx].vid, true); closeCtx(); });
      document.getElementById('ctxQueue').addEventListener('click', () => { if (ctxTrackIdx >= 0) enqueueTrack(songs[ctxTrackIdx].vid, false); closeCtx(); });
      document.getElementById('ctxRadio').addEventListener('click', () => { if (ctxTrackIdx >= 0) startSongRadio(ctxTrackIdx); closeCtx(); });
      document.getElementById('ctxLike').addEventListener('click', () => { if (ctxTrackIdx >= 0) toggleLikeByIdx(ctxTrackIdx); closeCtx(); });
      document.getElementById('ctxPlaylist').addEventListener('click', () => { if (ctxTrackIdx >= 0) openTrackActions(ctxTrackIdx); closeCtx(); });
      document.getElementById('ctxCopyLink').addEventListener('click', () => {
        if (ctxTrackIdx < 0) return;
        const url = `https://youtu.be/${songs[ctxTrackIdx].vid}`;
        if (navigator.clipboard?.writeText) {
          navigator.clipboard.writeText(url).then(() => showToast('YouTube link copied!')).catch(() => showToast(url));
        } else {
          const ta = document.createElement('textarea'); ta.value = url; document.body.appendChild(ta); ta.select();
          try { document.execCommand('copy'); showToast('YouTube link copied!'); } catch (e) {}
          ta.remove();
        }
        closeCtx();
      });

      applyProfile();
        openModal('profileModal');
      }

      document.getElementById('btnProfile').addEventListener('click', openProfileModal);
      document.getElementById('profNameInput').addEventListener('input', e => {
        document.getElementById('profPreviewName').textContent = e.target.value.trim() || 'Paul';
      });
      document.getElementById('profBioInput').addEventListener('input', e => {
        document.getElementById('profPreviewBio').textContent = e.target.value.trim() || 'OPM & Chill Listener';
      });
      document.querySelectorAll('#avatarSwatches .av-swatch').forEach(sw => {
        sw.addEventListener('click', () => {
          state.profile.avatarGrad = sw.dataset.grad;
          state.profile.avatarImg = '';
          document.querySelectorAll('#avatarSwatches .av-swatch').forEach(x => x.classList.toggle('active', x === sw));
          applyProfile();
        });
      });
      const avIn = document.getElementById('avatarFileInput');
      document.getElementById('btnUploadAvatar').addEventListener('click', () => avIn.click());
      document.getElementById('btnClearAvatar').addEventListener('click', () => {
        state.profile.avatarImg = '';
        applyProfile();
        showToast('Switched to initials avatar');
      });
      avIn.addEventListener('change', e => {
        const file = e.target.files?.[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => {
          const img = new Image();
          img.onload = () => {
            const c = document.createElement('canvas'); c.width = 160; c.height = 160;
            const ctx = c.getContext('2d');
            const minS = Math.min(img.width, img.height);
            ctx.drawImage(img, (img.width - minS) / 2, (img.height - minS) / 2, minS, minS, 0, 0, 160, 160);
            state.profile.avatarImg = c.toDataURL('image/jpeg', 0.85);
            store.set('flavify_profile_v1', state.profile);
            applyProfile();
            showToast('Profile photo updated!');
          };
          img.src = reader.result;
        };
        reader.readAsDataURL(file);
        avIn.value = '';
      });
      document.getElementById('prefHugotToggle').addEventListener('click', function () {
        state.profile.showHugot = state.profile.showHugot === false ? true : false;
        this.classList.toggle('active', state.profile.showHugot);
        this.textContent = state.profile.showHugot ? 'On' : 'Off';
        store.set('flavify_profile_v1', state.profile);
        applyProfile();
      });
      document.getElementById('prefCompactToggle').addEventListener('click', function () {
        state.profile.compactGrid = !state.profile.compactGrid;
        this.classList.toggle('active', state.profile.compactGrid);
        this.textContent = state.profile.compactGrid ? 'On' : 'Off';
        store.set('flavify_profile_v1', state.profile);
        applyProfile();
      });
      document.getElementById('btnSaveProfile').addEventListener('click', () => {
        state.profile.name = document.getElementById('profNameInput').value.trim() || 'Paul';
        state.profile.bio = document.getElementById('profBioInput').value.trim() || 'OPM & Chill Listener';
        store.set('flavify_profile_v1', state.profile);
        applyProfile();
        closeModal('profileModal');
        showToast(`Profile saved for ${state.profile.name}`);
      });
      let resetArmed = false;
      document.getElementById('btnResetProfile').addEventListener('click', function () {
        if (!resetArmed) {
          resetArmed = true;
          this.textContent = 'Click again to confirm';
          setTimeout(() => { resetArmed = false; this.textContent = 'Reset Defaults'; }, 3500);
          return;
        }
        resetArmed = false;
        this.textContent = 'Reset Defaults';
        state.profile = { name: 'Paul', bio: 'OPM & Chill Listener', avatarGrad: 'linear-gradient(135deg,#e63946,#ff6b6b)', avatarImg: '', showHugot: true, compactGrid: false };
        store.set('flavify_profile_v1', state.profile);
        applyProfile();
        openProfileModal();
        showToast('Profile reset to defaults');
      });
      applyProfile();

      document.getElementById('spPlayBtn').addEventListener('click', () => {
        if (!pendingSharedPl) return;
        const idxs = pendingSharedPl.v.map(vid => {
          let i = songs.findIndex(s => s.vid === vid);
          if (i === -1) { songs.push({ title: `YouTube Track (${vid})`, artist: 'YouTube', vid, cover: ytThumb(vid), genre: 'YouTube' }); i = songs.length - 1; }
          return i;
        });
        persist(); renderHome();
        state.userQueue = idxs.slice(1).map(i => songs[i].vid);
        if (idxs.length) loadTrack(idxs[0], true);
        closeModal('sharedPlaylistModal');
        try { window.history.replaceState(null, '', window.location.pathname); } catch (e) {}
      });
      document.getElementById('spSaveBtn').addEventListener('click', () => {
        if (!pendingSharedPl) return;
        const id = 'pl-' + Date.now();
        state.playlists.push({ id, name: pendingSharedPl.n, vids: pendingSharedPl.v.slice() });
        persist(); renderSidebarPlaylists(); closeModal('sharedPlaylistModal');
        openPlaylist(id);
        showToast(`Saved "${pendingSharedPl.n}" to your playlists`);
        try { window.history.replaceState(null, '', window.location.pathname); } catch (e) {}
      });
      window.addEventListener('hashchange', checkSharedPlaylistHash);
      checkSharedPlaylistHash();
      document.getElementById('taAddQueue').addEventListener('click', () => { if (actionTargetIdx >= 0) enqueueTrack(songs[actionTargetIdx].vid, false); closeModal('trackActionModal'); });
      document.getElementById('taToggleLike').addEventListener('click', () => { if (actionTargetIdx >= 0) toggleLikeByIdx(actionTargetIdx); closeModal('trackActionModal'); });
      document.getElementById('taViewLyrics').addEventListener('click', () => {
        if (actionTargetIdx >= 0 && actionTargetIdx !== state.idx) loadTrack(actionTargetIdx, true);
        closeModal('trackActionModal'); showView('lyrics');
      });
      document.getElementById('taOpenYT').addEventListener('click', () => {
        if (actionTargetIdx >= 0 && actionTargetIdx !== state.idx) loadTrack(actionTargetIdx, true);
        closeModal('trackActionModal'); openVideo(false);
      });

      // Modal close buttons & backdrop click
      document.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', () => closeModal(b.dataset.close)));
      document.querySelectorAll('.modal-overlay').forEach(ov => ov.addEventListener('click', e => { if (e.target === ov) ov.classList.remove('open'); }));

      // Search input
      const sIn = document.getElementById('searchInput');
      const sClr = document.getElementById('searchClear');
      sIn.addEventListener('focus', () => { if (!document.getElementById('view-search').classList.contains('active')) showView('search'); });
      sIn.addEventListener('input', () => {
        sClr.classList.toggle('show', !!sIn.value);
        clearTimeout(searchTimer);
        searchTimer = setTimeout(() => runSearch(sIn.value), 320);
      });
      sIn.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); clearTimeout(searchTimer); runSearch(sIn.value, true); } });
      sClr.addEventListener('click', () => { sIn.value = ''; sClr.classList.remove('show'); runSearch(''); sIn.focus(); });

      // Keyboard shortcuts
      document.addEventListener('keydown', e => {
        const tag = document.activeElement?.tagName?.toLowerCase();
        if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        switch (e.key) {
          case ' ': e.preventDefault(); playPause(); break;
          case 'ArrowRight':
            e.preventDefault();
            if (e.shiftKey && state.ytReady && ytP?.getCurrentTime) ytP.seekTo(ytP.getCurrentTime() + 5, true);
            else nextTrack();
            break;
          case 'ArrowLeft':
            e.preventDefault();
            if (e.shiftKey && state.ytReady && ytP?.getCurrentTime) ytP.seekTo(Math.max(0, ytP.getCurrentTime() - 5), true);
            else prevTrack();
            break;
          case 'ArrowUp': e.preventDefault(); setVol(state.vol + 5); break;
          case 'ArrowDown': e.preventDefault(); setVol(state.vol - 5); break;
          case '/': e.preventDefault(); showView('search'); sIn.focus(); break;
          case 'l': case 'L': if (state.idx >= 0) toggleLikeByIdx(state.idx); break;
          case 'm': case 'M': toggleMute(); break;
          case 's': case 'S': state.shuffle = !state.shuffle; updShuffleRepeatUI(); persist(); showToast(state.shuffle ? 'Shuffle on' : 'Shuffle off'); break;
          case 'r': case 'R': state.repeat = state.repeat === 'off' ? 'all' : state.repeat === 'all' ? 'one' : 'off'; updShuffleRepeatUI(); persist(); showToast(`Repeat: ${state.repeat}`); break;
          case 'q': case 'Q': document.getElementById('queuePanel').classList.toggle('open'); renderQueue(); break;
          case 'v': case 'V': document.getElementById('btnVideo').click(); break;
          case 'y': case 'Y': showView('lyrics'); break;
          case '?': document.getElementById('infoModal').classList.toggle('open'); break;
        }
      });
    });

if (window.flavifyDesktop) {
  window.flavifyDesktop.onControl(action => {
    if (action === 'playpause') playPause();
    else if (action === 'next') nextTrack();
    else if (action === 'prev') prevTrack();
    else if (action === 'overlay-opened') {
      state.desktopOverlayOpen = true;
      if (state.idx >= 0 && state.lyricsTrackVid !== songs[state.idx]?.vid) loadLyricsForCurrent();
    } else if (action === 'overlay-closed') {
      state.desktopOverlayOpen = false;
    }
  });
  window.flavifyDesktop.onSpotifyProgress(p => {
    const t = document.getElementById('spotifyProgressText');
    const b = document.getElementById('spotifyProgressBar');
    if (t && p?.message) t.textContent = p.message;
    if (b && typeof p?.pct === 'number') b.style.width = p.pct + '%';
  });
}
