export function initBgmPlayer() {
  if (window.__SENRIZAN_BGM_BOOTED__) return;
  window.__SENRIZAN_BGM_BOOTED__ = true;

  const dock = document.getElementById('bgm-terminal-dock');
  const audio = document.getElementById('bgm-audio');
  if (!dock || !audio) return;

  let tracks = [];
  try {
    tracks = JSON.parse(dock.dataset.tracks || '[]');
  } catch {}
  if (!tracks.length) return;

  const playBtn = document.getElementById('bgm-play-btn');
  const prevBtn = document.getElementById('bgm-prev');
  const nextBtn = document.getElementById('bgm-next');
  const expandBtn = document.getElementById('bgm-expand-btn');
  const chevronBtn = document.getElementById('bgm-drawer-chevron');
  const drawer = document.getElementById('bgm-drawer');
  const miniTitle = document.getElementById('bgm-mini-title');
  const miniSub = document.getElementById('bgm-mini-sub');
  const miniProgress = document.getElementById('bgm-mini-progress');
  const deckTitle = document.getElementById('bgm-deck-title');
  const deckArtist = document.getElementById('bgm-deck-artist');
  const formatBadge = document.getElementById('bgm-format-badge');
  const transToggle = document.getElementById('bgm-trans-toggle');
  const tabLyrics = document.getElementById('bgm-tab-lyrics');
  const tabList = document.getElementById('bgm-tab-list');
  const lyricsPanel = document.getElementById('bgm-lyrics-panel');
  const lyricsList = document.getElementById('bgm-lyrics-list');
  const playlistPanel = document.getElementById('bgm-playlist-panel');
  const seekTrack = document.getElementById('bgm-seek-track');
  const seekFill = document.getElementById('bgm-seek-fill');
  const seekThumb = document.getElementById('bgm-seek-thumb');
  const timeCur = document.getElementById('bgm-time-cur');
  const timeDur = document.getElementById('bgm-time-dur');
  const modeBtn = document.getElementById('bgm-mode-btn');
  const muteBtn = document.getElementById('bgm-mute-btn');
  const volTrack = document.getElementById('bgm-vol-track');
  const volFill = document.getElementById('bgm-vol-fill');
  const volThumb = document.getElementById('bgm-vol-thumb');
  const volLabel = document.getElementById('bgm-vol-label');
  const eqBars = document.getElementById('bgm-eq-bars');
  const vizCanvas = document.getElementById('bgm-viz');
  const vizStatus = document.getElementById('bgm-viz-status');
  const trackItems = Array.from(dock.querySelectorAll('.bgm-track-item'));

  const STORAGE_VOL = 'senrizan_bgm_vol_v2';
  const STORAGE_MODE = 'senrizan_bgm_mode_v2';
  const STORAGE_TRANS = 'senrizan_bgm_trans_v2';
  const MODES = [
    { id: 'loop', label: '↻ LOOP' },
    { id: 'single', label: '↺ ONE' },
    { id: 'shuffle', label: '⇄ SHUF' },
  ];

  let idx = 0;
  let loadedSrc = '';
  let lyrics = [];
  let activeLyricIdx = -1;
  let lyricRowEls = [];
  let userScrollUntil = 0;
  let isDraggingSeek = false;
  let lastNonZeroVol = 0.65;
  let modeIdx = 0;
  let showTrans = true;
  let activeTab = 'lyrics';
  const lrcCache = new Map();

  // Restore persisted prefs
  try {
    const savedVol = parseFloat(localStorage.getItem(STORAGE_VOL) || '');
    if (Number.isFinite(savedVol) && savedVol >= 0 && savedVol <= 1) {
      audio.volume = savedVol;
      if (savedVol > 0) lastNonZeroVol = savedVol;
    } else {
      audio.volume = 0.65;
    }
    const savedMode = localStorage.getItem(STORAGE_MODE);
    const foundMode = MODES.findIndex((m) => m.id === savedMode);
    if (foundMode >= 0) modeIdx = foundMode;
    if (localStorage.getItem(STORAGE_TRANS) === '0') showTrans = false;
  } catch {
    audio.volume = 0.65;
  }

  function getFormatLabel(src) {
    const m = String(src || '').match(/\.([a-z0-9]+)(?:\?|$)/i);
    return m ? m[1].toUpperCase() : 'AUDIO';
  }

  function fmtTime(sec) {
    if (!Number.isFinite(sec) || sec < 0) return '00:00';
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  function syncVolumeUI() {
    const v = audio.muted ? 0 : audio.volume;
    const pct = Math.round(v * 100);
    volFill.style.width = `${pct}%`;
    volThumb.style.left = `${pct}%`;
    volLabel.textContent = `${pct}%`;
    volTrack.setAttribute('aria-valuenow', String(pct));
    muteBtn.textContent = v === 0 ? '🔇' : v < 0.4 ? '🔉' : '🔊';
  }

  function setVolume(val) {
    const clamped = Math.max(0, Math.min(1, val));
    audio.muted = false;
    audio.volume = clamped;
    if (clamped > 0.02) lastNonZeroVol = clamped;
    try {
      localStorage.setItem(STORAGE_VOL, clamped.toFixed(2));
    } catch {}
    syncVolumeUI();
  }

  function syncModeUI() {
    modeBtn.textContent = MODES[modeIdx].label;
    try {
      localStorage.setItem(STORAGE_MODE, MODES[modeIdx].id);
    } catch {}
  }

  function syncTransUI() {
    dock.classList.toggle('hide-trans', !showTrans);
    transToggle.style.opacity = showTrans ? '1' : '0.45';
    try {
      localStorage.setItem(STORAGE_TRANS, showTrans ? '1' : '0');
    } catch {}
  }

  function syncProgressUI(pct) {
    const clamped = Math.max(0, Math.min(100, pct));
    const str = `${clamped.toFixed(2)}%`;
    seekFill.style.width = str;
    seekThumb.style.left = str;
    miniProgress.style.width = str;
    seekTrack.setAttribute('aria-valuenow', String(Math.round(clamped)));
  }

  // =========================================================
  // Dual-mode Adaptive Bilingual LRC Parser
  // Supports:
  //  1) Same-timestamp bilingual LRC ([01:12] orig + [01:12] trans)
  //  2) End-timestamp interleaved bilingual LRC (ZEAL of proud style:
  //     translation shares next lyric line's start timestamp)
  //  3) Standard single-language LRC + skips NetEase JSON credit lines
  // =========================================================
  const hasKana = (s) => /[\u3040-\u30ff\u31f0-\u31ff]/.test(s);
  const hasCjk = (s) => /[\u4e00-\u9fff]/.test(s);
  const isLatinOnly = (s) => !hasCjk(s) && /[A-Za-z]/.test(s);
  const isCreditLine = (s) => /^(作?词|作?曲|编曲|演唱|制作人|Lyricist|Composer)\s*[:：]/i.test(s);
  const looksLikeZhTrans = (s) => hasCjk(s) && !hasKana(s) && !isCreditLine(s);

  function parseLrc(text) {
    const raw = [];
    const tagRe = /\[(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?\]/g;
    let order = 0;

    for (const line of String(text || '').split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('{')) continue;

      const times = [];
      tagRe.lastIndex = 0;
      let m;
      let lastEnd = 0;
      while ((m = tagRe.exec(trimmed)) !== null) {
        const min = parseInt(m[1], 10);
        const sec = parseInt(m[2], 10);
        const ms = m[3] ? parseInt(m[3].padEnd(3, '0'), 10) : 0;
        times.push(min * 60 + sec + ms / 1000);
        lastEnd = tagRe.lastIndex;
      }
      if (!times.length) continue;

      const content = trimmed.slice(lastEnd).trim();
      if (!content) continue;

      for (const t of times) {
        raw.push({ time: t, text: content, order: order++ });
      }
    }

    raw.sort((a, b) => (a.time !== b.time ? a.time - b.time : a.order - b.order));

    // Group entries sharing identical timestamp (within 5ms)
    const groups = [];
    for (const item of raw) {
      const prevGroup = groups[groups.length - 1];
      if (prevGroup && Math.abs(prevGroup.time - item.time) < 0.005) {
        prevGroup.lines.push(item.text);
      } else {
        groups.push({ time: item.time, lines: [item.text] });
      }
    }

    const entries = [];
    for (const g of groups) {
      if (g.lines.length >= 2) {
        const [first, second, ...rest] = g.lines;
        const prevEntry = entries[entries.length - 1];
        const prevCanReceiveTrans =
          prevEntry && !prevEntry.trans && !isCreditLine(prevEntry.text) && prevEntry.time > 0.5;

        if (
          prevCanReceiveTrans &&
          looksLikeZhTrans(first) &&
          (hasKana(second) || isLatinOnly(second))
        ) {
          // Interleaved end-timestamp translation belongs to previous lyric line
          prevEntry.trans = first;
          entries.push({
            time: g.time,
            text: second,
            trans: rest.length ? rest.join(' ') : '',
          });
        } else {
          // Standard same-timestamp bilingual pair
          entries.push({
            time: g.time,
            text: first,
            trans: [second, ...rest].join(' '),
          });
        }
      } else {
        entries.push({ time: g.time, text: g.lines[0], trans: '' });
      }
    }

    return entries;
  }

  function renderLyricsPanel() {
    lyricsList.innerHTML = '';
    lyricRowEls = [];
    activeLyricIdx = -1;

    const hasAnyTrans = lyrics.some((item) => Boolean(item.trans));
    transToggle.classList.toggle('hidden', !hasAnyTrans);

    if (!lyrics.length) {
      const t = tracks[idx];
      const empty = document.createElement('p');
      empty.className = 'text-[11px] text-[var(--text-muted)] py-14';
      empty.textContent = `♪ ${t.title} — ${t.artist}`;
      lyricsList.appendChild(empty);
      return;
    }

    // Top & bottom spacers so first/last lines can scroll neatly to center
    const topPad = document.createElement('div');
    topPad.className = 'h-12';
    lyricsList.appendChild(topPad);

    lyrics.forEach((item) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'bgm-lrc-row';
      btn.title = `跳转到 ${fmtTime(item.time)}`;

      const mainSpan = document.createElement('span');
      mainSpan.className = 'bgm-lrc-main';
      mainSpan.textContent = item.text;
      btn.appendChild(mainSpan);

      if (item.trans) {
        const transSpan = document.createElement('span');
        transSpan.className = 'bgm-lrc-trans';
        transSpan.textContent = item.trans;
        btn.appendChild(transSpan);
      }

      btn.addEventListener('click', async () => {
        userScrollUntil = 0;
        ensureAudioVisualizer();
        if (!loadedSrc) {
          await selectTrack(idx, false);
        }
        try {
          audio.currentTime = item.time;
          if (audio.paused) {
            await audio.play();
          }
        } catch {}
      });

      lyricsList.appendChild(btn);
      lyricRowEls.push(btn);
    });

    const bottomPad = document.createElement('div');
    bottomPad.className = 'h-14';
    lyricsList.appendChild(bottomPad);
  }

  function updateActiveLyric(curTime, forceScroll) {
    if (!lyrics.length) return;
    let nextIdx = -1;
    for (let i = 0; i < lyrics.length; i++) {
      if (curTime + 0.12 >= lyrics[i].time) nextIdx = i;
      else break;
    }
    if (nextIdx === activeLyricIdx && !forceScroll) return;

    if (activeLyricIdx >= 0 && lyricRowEls[activeLyricIdx]) {
      lyricRowEls[activeLyricIdx].classList.remove('is-active');
    }
    activeLyricIdx = nextIdx;

    if (activeLyricIdx >= 0) {
      const entry = lyrics[activeLyricIdx];
      const rowEl = lyricRowEls[activeLyricIdx];
      if (rowEl) {
        rowEl.classList.add('is-active');
        if (
          !drawer.classList.contains('hidden') &&
          activeTab === 'lyrics' &&
          (forceScroll || performance.now() > userScrollUntil)
        ) {
          const targetTop =
            rowEl.offsetTop - lyricsPanel.clientHeight * 0.5 + rowEl.clientHeight * 0.5;
          lyricsPanel.scrollTo({ top: Math.max(0, targetTop), behavior: forceScroll ? 'auto' : 'smooth' });
        }
      }
      miniSub.textContent =
        showTrans && entry.trans ? `${entry.text} · ${entry.trans}` : entry.text;
    }
  }

  let lyricsReqId = 0;

  async function loadLyrics(track) {
    const reqId = ++lyricsReqId;
    lyrics = [];
    if (!track.lrcUrl) {
      renderLyricsPanel();
      return;
    }
    if (lrcCache.has(track.lrcUrl)) {
      lyrics = lrcCache.get(track.lrcUrl);
      renderLyricsPanel();
      updateActiveLyric(audio.currentTime || 0, true);
      return;
    }
    lyricsList.innerHTML =
      '<p class="text-[11px] text-[var(--text-muted)] py-14 font-term">LOADING LYRICS...</p>';
    try {
      const res = await fetch(track.lrcUrl);
      if (reqId !== lyricsReqId) return;
      if (!res.ok) {
        renderLyricsPanel();
        return;
      }
      const txt = await res.text();
      if (reqId !== lyricsReqId) return;
      const parsed = parseLrc(txt);
      lrcCache.set(track.lrcUrl, parsed);
      lyrics = parsed;
    } catch {
      if (reqId !== lyricsReqId) return;
    }
    if (reqId !== lyricsReqId) return;
    renderLyricsPanel();
    updateActiveLyric(audio.currentTime || 0, true);
  }

  // =========================================================
  // Real-time Web Audio Spectrum Visualizer (32 bars + peak dots)
  // =========================================================
  let audioCtx = null;
  let analyser = null;
  let freqData = null;
  let vizConnected = false;
  let vizRaf = 0;
  const BAR_COUNT = 32;
  const peaks = new Float32Array(BAR_COUNT);
  const smoothed = new Float32Array(BAR_COUNT);

  function ensureAudioVisualizer() {
    if (vizConnected) {
      if (audioCtx && audioCtx.state === 'suspended') {
        audioCtx.resume().catch(() => {});
      }
      return;
    }
    const Ctx = window.AudioContext || window['webkitAudioContext'];
    if (!Ctx) return;
    try {
      audioCtx = new Ctx();
      const source = audioCtx.createMediaElementSource(audio);
      analyser = audioCtx.createAnalyser();
      analyser.fftSize = 128;
      analyser.smoothingTimeConstant = 0.78;
      source.connect(analyser);
      analyser.connect(audioCtx.destination);
      freqData = new Uint8Array(analyser.frequencyBinCount);
      vizConnected = true;
    } catch {
      analyser = null;
    }
  }

  let vizW = 0;
  let vizH = 0;
  let vizDpr = 1;
  let vizCtx = null;
  let cachedRgb = '52, 211, 153';
  let cachedBright = '#4ade80';

  function refreshVizTheme() {
    const cs = getComputedStyle(document.documentElement);
    cachedRgb = (cs.getPropertyValue('--accent-rgb') || '52, 211, 153').trim();
    cachedBright = (cs.getPropertyValue('--accent-bright') || '#4ade80').trim();
  }

  function refreshVizSize() {
    if (!vizCanvas || drawer.classList.contains('hidden')) return;
    const rect = vizCanvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    vizDpr = Math.min(window.devicePixelRatio || 1, 2);
    vizW = rect.width;
    vizH = rect.height;
    const tw = Math.floor(vizW * vizDpr);
    const th = Math.floor(vizH * vizDpr);
    if (vizCanvas.width !== tw || vizCanvas.height !== th) {
      vizCanvas.width = tw;
      vizCanvas.height = th;
    }
    if (!vizCtx) vizCtx = vizCanvas.getContext('2d');
  }

  refreshVizTheme();
  window.addEventListener('senrizan:theme', () => {
    refreshVizTheme();
    if (!drawer.classList.contains('hidden')) startVizLoop();
  });
  window.addEventListener('ren:mood', () => {
    requestAnimationFrame(() => {
      refreshVizTheme();
      if (!drawer.classList.contains('hidden')) startVizLoop();
    });
  });
  window.addEventListener('resize', () => {
    if (!drawer.classList.contains('hidden')) {
      refreshVizSize();
      startVizLoop();
    }
  }, { passive: true });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && vizRaf) {
      cancelAnimationFrame(vizRaf);
      vizRaf = 0;
    } else if (!document.hidden && !drawer.classList.contains('hidden')) {
      startVizLoop();
    }
  });

  function drawSpectrumFrame(now) {
    if (document.hidden || !vizCanvas || drawer.classList.contains('hidden')) {
      vizRaf = 0;
      return;
    }
    if (vizW <= 0 || vizH <= 0 || !vizCtx) {
      refreshVizSize();
    }
    const playing = !audio.paused;
    let maxPeak = 0;

    if (vizCtx && vizW > 0 && vizH > 0) {
      const ctx = vizCtx;
      ctx.setTransform(vizDpr, 0, 0, vizDpr, 0, 0);
      const w = vizW;
      const h = vizH;
      ctx.clearRect(0, 0, w, h);

      if (playing && analyser && freqData) {
        analyser.getByteFrequencyData(freqData);
      }

      const gap = 3;
      const barW = Math.max(2, (w - 16 - gap * (BAR_COUNT - 1)) / BAR_COUNT);
      const startX = 8;

      for (let i = 0; i < BAR_COUNT; i++) {
        let level = 0.06;
        if (playing) {
          if (analyser && freqData) {
            const bin = Math.min(freqData.length - 1, Math.floor((i / BAR_COUNT) * 44) + 1);
            level = Math.max(0.08, Math.pow(freqData[bin] / 255, 1.08));
          } else {
            level =
              0.16 +
              Math.abs(Math.sin(now * 0.0055 + i * 0.45) * Math.cos(now * 0.003 + i * 0.22)) *
                0.68;
          }
        } else {
          level = 0.08;
        }

        smoothed[i] += (level - smoothed[i]) * (playing ? 0.34 : 0.16);
        if (smoothed[i] > peaks[i]) peaks[i] = smoothed[i];
        else peaks[i] = Math.max(smoothed[i], peaks[i] - 0.016);
        if (peaks[i] > maxPeak) maxPeak = peaks[i];

        const bh = Math.max(2, smoothed[i] * (h - 8));
        const x = startX + i * (barW + gap);
        const y = h - 3 - bh;

        ctx.fillStyle = `rgba(${cachedRgb}, ${(playing ? 0.42 + smoothed[i] * 0.52 : 0.26).toFixed(2)})`;
        ctx.fillRect(x, y, barW, bh);

        const py = h - 4 - peaks[i] * (h - 8);
        ctx.fillStyle = cachedBright;
        ctx.globalAlpha = playing ? 0.9 : 0.35;
        ctx.fillRect(x, Math.max(2, py - 1.5), barW, 1.5);
        ctx.globalAlpha = 1;
      }
    }

    // Auto-sleep at 0% CPU/GPU once paused bars settle back to baseline
    if (!playing && maxPeak <= 0.095) {
      vizRaf = 0;
      return;
    }
    vizRaf = requestAnimationFrame(drawSpectrumFrame);
  }

  function startVizLoop() {
    if (document.hidden || drawer.classList.contains('hidden')) return;
    refreshVizSize();
    refreshVizTheme();
    if (!vizRaf) {
      vizRaf = requestAnimationFrame(drawSpectrumFrame);
    }
  }

  // =========================================================
  // Track State, Media Session & Controls
  // =========================================================
  function updateMediaSession() {
    if (!('mediaSession' in navigator)) return;
    const t = tracks[idx];
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: t.title,
        artist: t.artist,
        album: '千里山中 // BGM',
      });
      navigator.mediaSession.playbackState = audio.paused ? 'paused' : 'playing';
    } catch {}
  }

  function highlightActiveTrack() {
    const t = tracks[idx];
    miniTitle.textContent = t.title;
    deckTitle.textContent = t.title;
    deckArtist.textContent = t.artist;
    formatBadge.textContent = getFormatLabel(t.src);
    if (audio.paused || activeLyricIdx < 0) {
      miniSub.textContent = t.artist;
    }
    trackItems.forEach((btn, i) => {
      const numEl = btn.querySelector('.bgm-track-num');
      if (i === idx) {
        btn.style.borderColor = 'var(--border-mid)';
        btn.style.background = 'rgba(var(--accent-rgb), 0.14)';
        btn.style.color = 'var(--accent-bright)';
        if (numEl) numEl.textContent = audio.paused ? String(i + 1).padStart(2, '0') : '▶';
      } else {
        btn.style.borderColor = 'transparent';
        btn.style.background = 'transparent';
        btn.style.color = 'var(--text-body)';
        if (numEl) numEl.textContent = String(i + 1).padStart(2, '0');
      }
    });
    updateMediaSession();
  }

  function getNextTrackIndex(step) {
    const mode = MODES[modeIdx].id;
    if (mode === 'shuffle' && tracks.length > 1) {
      let pick = idx;
      while (pick === idx) {
        pick = Math.floor(Math.random() * tracks.length);
      }
      return pick;
    }
    return (idx + step + tracks.length) % tracks.length;
  }

  async function selectTrack(nextIdx, autoplay) {
    idx = (nextIdx + tracks.length) % tracks.length;
    const t = tracks[idx];
    activeLyricIdx = -1;
    syncProgressUI(0);
    timeCur.textContent = '00:00';
    timeDur.textContent = '00:00';
    highlightActiveTrack();

    if (loadedSrc !== t.src) {
      audio.src = t.src;
      loadedSrc = t.src;
    }
    void loadLyrics(t);
    if (autoplay) {
      ensureAudioVisualizer();
      try {
        await audio.play();
      } catch {}
    }
  }

  function syncPlayState() {
    const playing = !audio.paused;
    playBtn.textContent = playing ? '❚❚' : '▶';
    eqBars.classList.toggle('bgm-eq-paused', !playing);
    vizStatus.textContent = playing ? (analyser ? 'LIVE FFT' : 'SYNTH VIZ') : 'STANDBY';
    highlightActiveTrack();
    if (playing) startVizLoop();
    window.dispatchEvent(
      new CustomEvent('bgm:state', { detail: { playing, track: tracks[idx] } }),
    );
  }

  function setTab(tab) {
    activeTab = tab;
    const isLyrics = tab === 'lyrics';
    lyricsPanel.classList.toggle('hidden', !isLyrics);
    playlistPanel.classList.toggle('hidden', isLyrics);
    tabLyrics.classList.toggle('bgm-tab-active', isLyrics);
    tabList.classList.toggle('bgm-tab-active', !isLyrics);
    if (isLyrics) {
      updateActiveLyric(audio.currentTime || 0, true);
    }
  }

  function toggleDrawer() {
    const hidden = drawer.classList.toggle('hidden');
    chevronBtn.textContent = hidden ? '▲' : '▼';
    if (!hidden) {
      startVizLoop();
      if (activeTab === 'lyrics') {
        requestAnimationFrame(() => updateActiveLyric(audio.currentTime || 0, true));
      }
    }
  }

  // Bind interactive slider helper (click + drag)
  function bindCustomSlider(trackEl, onMove, onEnd) {
    const calcRatio = (clientX) => {
      const rect = trackEl.getBoundingClientRect();
      if (!rect.width) return 0;
      return Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    };
    trackEl.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      trackEl.setPointerCapture(e.pointerId);
      onMove(calcRatio(e.clientX));
    });
    trackEl.addEventListener('pointermove', (e) => {
      if (!trackEl.hasPointerCapture(e.pointerId)) return;
      onMove(calcRatio(e.clientX));
    });
    const finish = (e) => {
      if (!trackEl.hasPointerCapture(e.pointerId)) return;
      trackEl.releasePointerCapture(e.pointerId);
      if (onEnd) onEnd(calcRatio(e.clientX));
    };
    trackEl.addEventListener('pointerup', finish);
    trackEl.addEventListener('pointercancel', finish);
  }

  bindCustomSlider(
    seekTrack,
    (ratio) => {
      isDraggingSeek = true;
      syncProgressUI(ratio * 100);
      if (audio.duration) {
        timeCur.textContent = fmtTime(ratio * audio.duration);
      }
    },
    (ratio) => {
      if (audio.duration) {
        audio.currentTime = ratio * audio.duration;
        updateActiveLyric(audio.currentTime, true);
      }
      isDraggingSeek = false;
    },
  );

  bindCustomSlider(
    volTrack,
    (ratio) => {
      setVolume(ratio);
    },
    null,
  );

  // Keyboard accessibility for seek & volume sliders
  seekTrack.addEventListener('keydown', (e) => {
    const dur = audio.duration || 0;
    if (!dur) return;
    let next = audio.currentTime;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') next -= 5;
    else if (e.key === 'ArrowRight' || e.key === 'ArrowUp') next += 5;
    else if (e.key === 'PageDown') next -= 15;
    else if (e.key === 'PageUp') next += 15;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = dur;
    else return;
    e.preventDefault();
    const clamped = Math.max(0, Math.min(dur, next));
    audio.currentTime = clamped;
    timeCur.textContent = fmtTime(clamped);
    syncProgressUI((clamped / dur) * 100);
    updateActiveLyric(clamped, true);
  });

  volTrack.addEventListener('keydown', (e) => {
    const cur = audio.muted ? 0 : audio.volume;
    let next = cur;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') next -= 0.05;
    else if (e.key === 'ArrowRight' || e.key === 'ArrowUp') next += 0.05;
    else if (e.key === 'PageDown') next -= 0.15;
    else if (e.key === 'PageUp') next += 0.15;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = 1;
    else return;
    e.preventDefault();
    setVolume(next);
  });

  // Pause auto-scroll briefly when user manually browses lyrics
  const markManualScroll = () => {
    userScrollUntil = performance.now() + 2800;
  };
  lyricsPanel.addEventListener('wheel', markManualScroll, { passive: true });
  lyricsPanel.addEventListener('touchstart', markManualScroll, { passive: true });

  playBtn.addEventListener('click', async () => {
    ensureAudioVisualizer();
    if (!loadedSrc) {
      await selectTrack(idx, true);
      return;
    }
    if (audio.paused) {
      try {
        await audio.play();
      } catch {}
    } else {
      audio.pause();
    }
  });

  prevBtn.addEventListener('click', () => selectTrack(getNextTrackIndex(-1), true));
  document.getElementById('bgm-prev-mobile')?.addEventListener('click', () => selectTrack(getNextTrackIndex(-1), true));
  document.getElementById('bgm-next-mobile')?.addEventListener('click', () => selectTrack(getNextTrackIndex(1), true));
  nextBtn.addEventListener('click', () => selectTrack(getNextTrackIndex(1), true));
  expandBtn.addEventListener('click', toggleDrawer);
  chevronBtn.addEventListener('click', toggleDrawer);
  tabLyrics.addEventListener('click', () => setTab('lyrics'));
  tabList.addEventListener('click', () => setTab('list'));

  transToggle.addEventListener('click', () => {
    showTrans = !showTrans;
    syncTransUI();
    if (activeLyricIdx >= 0 && lyrics[activeLyricIdx]) {
      const entry = lyrics[activeLyricIdx];
      miniSub.textContent =
        showTrans && entry.trans ? `${entry.text} · ${entry.trans}` : entry.text;
    }
  });

  modeBtn.addEventListener('click', () => {
    modeIdx = (modeIdx + 1) % MODES.length;
    syncModeUI();
  });

  muteBtn.addEventListener('click', () => {
    if (audio.muted || audio.volume === 0) {
      audio.muted = false;
      audio.volume = lastNonZeroVol || 0.65;
    } else {
      audio.muted = true;
    }
    syncVolumeUI();
  });

  trackItems.forEach((btn, i) => {
    btn.addEventListener('click', () => {
      selectTrack(i, true);
      setTab('lyrics');
    });
  });

  audio.addEventListener('play', syncPlayState);
  audio.addEventListener('pause', syncPlayState);
  audio.addEventListener('loadedmetadata', () => {
    timeDur.textContent = fmtTime(audio.duration || 0);
  });
  audio.addEventListener('ended', () => {
    if (MODES[modeIdx].id === 'single') {
      audio.currentTime = 0;
      audio.play().catch(() => {});
    } else {
      selectTrack(getNextTrackIndex(1), true);
    }
  });

  audio.addEventListener('timeupdate', () => {
    const cur = audio.currentTime;
    const dur = audio.duration || 0;
    if (!isDraggingSeek) {
      timeCur.textContent = fmtTime(cur);
      if (dur > 0) {
        timeDur.textContent = fmtTime(dur);
        syncProgressUI((cur / dur) * 100);
      }
    }
    updateActiveLyric(cur, false);
  });

  if ('mediaSession' in navigator) {
    try {
      navigator.mediaSession.setActionHandler('play', () => {
        if (window.__SENRIZAN_BGM__) {
          window.__SENRIZAN_BGM__.play();
        } else {
          audio.play().catch(() => {});
        }
      });
      navigator.mediaSession.setActionHandler('pause', () => audio.pause());
      navigator.mediaSession.setActionHandler('previoustrack', () =>
        selectTrack(getNextTrackIndex(-1), true),
      );
      navigator.mediaSession.setActionHandler('nexttrack', () =>
        selectTrack(getNextTrackIndex(1), true),
      );
    } catch {}
  }

  window.__SENRIZAN_BGM__ = {
    list: () => tracks.map((t, i) => ({ index: i, title: t.title, artist: t.artist, src: t.src })),
    current: () => ({ index: idx, playing: !audio.paused, track: tracks[idx] }),
    playIndex: (i) => {
      if (typeof i === 'number' && i >= 0 && i < tracks.length) {
        void selectTrack(i, true);
      }
    },
    play: () => {
      if (!loadedSrc) {
        void selectTrack(idx, true);
        return;
      }
      ensureAudioVisualizer();
      audio.play().catch(() => {});
    },
    pause: () => audio.pause(),
    toggle: () => {
      if (audio.paused) {
        if (!loadedSrc) void selectTrack(idx, true);
        else {
          ensureAudioVisualizer();
          audio.play().catch(() => {});
        }
      } else {
        audio.pause();
      }
    },
    next: () => void selectTrack(getNextTrackIndex(1), true),
    prev: () => void selectTrack(getNextTrackIndex(-1), true),
  };

  syncVolumeUI();
  syncModeUI();
  syncTransUI();
  highlightActiveTrack();

}
