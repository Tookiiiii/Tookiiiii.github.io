import { searchPagefind, sanitizePagefindExcerpt } from './pagefind-client.ts';

let _termInitialized = false;
let _termModuleOpen = () => false;

const CTF_STORAGE_KEY = 'senrizan_term_ctf_solved_v1';
const CTF_FLAG_SHA256 = 'd676041668307a938281939e7227b2b719ad3551045ab1e799dff97f56061737';
const CTF_CIPHER = 'fXFucnVuX2ZhZWhnXzNfYW5tdmVhcmZ7dG55cw==';
const HEX = '0123456789ABCDEF01>_:';

let indexData = null;
let loadingPromise = null;
let vfsRoot = null;
let cwd = '/';
let prevCwd = '/';
let currentPageFile = null;
let lastSyncedPathname = '';
let lastListed = [];
let cmdHistory = [];
let histCursor = -1;
let isOpen = false;
let isAnimating = false;
let fxGen = 0;
let fxRaf = 0;
let titleRaf = 0;
let titleTargetText = '';
let triggerOrigin = null;
let pendingRenQuote = null;
let vvBound = false;

function syncMobileViewport() {
  const { mask, win } = getEls();
  if (!mask || !win) return;
  if (window.innerWidth < 768 && window.visualViewport) {
    const vv = window.visualViewport;
    mask.style.height = `${Math.round(vv.height)}px`;
    mask.style.top = `${Math.round(vv.offsetTop)}px`;
    win.style.height = `${Math.max(220, Math.min(Math.round(vv.height - 24), 560))}px`;
    scrollToBottom();
  } else {
    mask.style.height = '';
    mask.style.top = '';
    win.style.height = '';
  }
}

function bindMobileViewport() {
  if (vvBound || !window.visualViewport) return;
  vvBound = true;
  window.visualViewport.addEventListener('resize', syncMobileViewport);
  window.visualViewport.addEventListener('scroll', syncMobileViewport);
  syncMobileViewport();
}

function unbindMobileViewport() {
  if (vvBound && window.visualViewport) {
    window.visualViewport.removeEventListener('resize', syncMobileViewport);
    window.visualViewport.removeEventListener('scroll', syncMobileViewport);
  }
  vvBound = false;
  const { mask, win } = getEls();
  if (mask) {
    mask.style.height = '';
    mask.style.top = '';
  }
  if (win) {
    win.style.height = '';
  }
}

const COMMAND_NAMES = [
  'help',
  'ls',
  'll',
  'cd',
  'pwd',
  'tree',
  'search',
  'grep',
  'find',
  'cat',
  'open',
  'download',
  'dl',
  'wget',
  'copy',
  'cp',
  'theme',
  'bgm',
  'play',
  'ren',
  'ask',
  'boot',
  'neofetch',
  'whoami',
  'uname',
  'date',
  'echo',
  'history',
  'base64',
  'rot13',
  'rev',
  'xxd',
  'head',
  'wc',
  'submit',
  'clear',
  'exit',
];

function getEls() {
  return {
    mask: document.getElementById('cmd-palette-mask'),
    win: document.getElementById('senrizan-term-window'),
    canvas: document.getElementById('term-fx-canvas'),
    scanline: document.getElementById('term-scanline'),
    input: document.getElementById('cmd-palette-input'),
    log: document.getElementById('term-history-log'),
    screen: document.getElementById('term-screen'),
    title: document.getElementById('term-win-title'),
    prompt: document.getElementById('term-prompt-label'),
    closeBtn: document.getElementById('term-win-close'),
    clearBtn: document.getElementById('term-win-clear'),
    wideBtn: document.getElementById('term-win-wide'),
  };
}

function isReducedMotion() {
  return Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
}

function getFxPalette() {
  const isDark = document.documentElement.dataset.theme === 'dark';
  const isDoppel = document.documentElement.dataset.renDoppel === 'true';
  if (isDoppel) {
    return isDark
      ? { rgb: '192, 132, 252', hi: '243, 232, 255' }
      : { rgb: '139, 92, 246', hi: '233, 213, 255' };
  }
  return isDark
    ? { rgb: '52, 211, 153', hi: '214, 249, 232' }
    : { rgb: '16, 185, 129', hi: '209, 250, 229' };
}

function esc(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function escAttr(s) {
  return esc(s).replace(/"/g, '&quot;');
}

function formatBytes(n) {
  const b = Number(n || 0);
  if (b < 1024) return `${b} B`;
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`;
  return `${(b / (1024 * 1024)).toFixed(2)} MB`;
}

function displayCwd(pathStr) {
  const p = normalizePath(pathStr || cwd);
  return p === '/' ? '~' : `~${p}`;
}

function syncPrompt() {
  const { title, prompt } = getEls();
  const d = displayCwd(cwd);
  const isNarrow = window.innerWidth < 640;
  const segs = normalizePath(cwd).split('/').filter(Boolean);
  const mobileDir = segs.length === 0 ? '~' : `…/${segs[segs.length - 1]}`;
  const compact = isNarrow ? mobileDir : d.length > 34 ? `~…${d.slice(-30)}` : d;
  const fullTitle = `tooki@senrizan: ${d}`;
  titleTargetText = fullTitle;
  if (title && !titleRaf) title.textContent = fullTitle;
  if (prompt) prompt.textContent = isNarrow ? `${compact}$` : `tooki@senrizan:${compact}$`;
}

function scrambleTitle(finalText) {
  const { title } = getEls();
  titleTargetText = finalText;
  if (!title || isReducedMotion()) {
    if (title) title.textContent = finalText;
    return;
  }
  if (titleRaf) cancelAnimationFrame(titleRaf);
  const start = performance.now();
  const dur = 200;
  function tick(now) {
    const target = titleTargetText || finalText;
    const p = Math.min(1, (now - start) / dur);
    const settled = Math.floor(p * target.length);
    let out = '';
    for (let i = 0; i < target.length; i++) {
      const ch = target[i];
      if (i < settled || ch === ' ' || ch === ':' || ch === '/' || ch === '@') out += ch;
      else out += HEX[(Math.floor(now * 0.05) + i * 7) % HEX.length];
    }
    title.textContent = out;
    if (p < 1) titleRaf = requestAnimationFrame(tick);
    else {
      title.textContent = target;
      titleRaf = 0;
    }
  }
  titleRaf = requestAnimationFrame(tick);
}

/* ==================== Path & Virtual Filesystem ==================== */

function normalizePath(rawPath, basePath = '/') {
  let s = String(rawPath || '').trim();
  if (!s || s === '~') return '/';
  if (s.startsWith('~/')) s = '/' + s.slice(2);
  const combined = s.startsWith('/') ? s : `${basePath.replace(/\/+$/, '')}/${s}`;
  const parts = combined.split('/');
  const stack = [];
  for (const part of parts) {
    if (!part || part === '.') continue;
    if (part === '..') stack.pop();
    else stack.push(part);
  }
  return '/' + stack.join('/');
}

function makeDir(name, path, label = '', icon = '📁', opts = {}) {
  return {
    type: 'dir',
    name,
    path,
    label,
    icon,
    hidden: Boolean(opts.hidden),
    webHref: opts.webHref || '',
    children: new Map(),
  };
}

function ensureDir(root, absDirPath, label = '', icon = '📁', opts = {}) {
  const norm = normalizePath(absDirPath);
  if (norm === '/') return root;
  const parts = norm.slice(1).split('/');
  let cur = root;
  let acc = '';
  for (let i = 0; i < parts.length; i++) {
    const seg = parts[i];
    acc += '/' + seg;
    let next = cur.children.get(seg);
    if (!next || next.type !== 'dir') {
      const isLeaf = i === parts.length - 1;
      next = makeDir(seg, acc, isLeaf ? label : '', isLeaf ? icon : '📁', isLeaf ? opts : {});
      cur.children.set(seg, next);
    } else if (i === parts.length - 1) {
      if (label) next.label = label;
      if (icon) next.icon = icon;
      if (opts.webHref) next.webHref = opts.webHref;
      if (opts.hidden) next.hidden = true;
    }
    cur = next;
  }
  return cur;
}

function addFile(dirNode, fileObj) {
  const fullPath = dirNode.path === '/' ? `/${fileObj.name}` : `${dirNode.path}/${fileObj.name}`;
  const node = {
    type: 'file',
    hidden: fileObj.name.startsWith('.'),
    ...fileObj,
    path: fullPath,
  };
  dirNode.children.set(fileObj.name, node);
  return node;
}

function buildVfs(data) {
  const root = makeDir('', '/', '千里山中根目录', '🏠', { webHref: '/' });

  ensureDir(root, '/posts', '全部文章与笔记', '📚', { webHref: '/posts' });
  function mountTree(nodes, parentPath) {
    for (const n of nodes || []) {
      const dirPath = `${parentPath}/${n.segment}`;
      ensureDir(root, dirPath, n.label, n.icon || '📁', { webHref: '/posts' });
      if (n.children && n.children.length) mountTree(n.children, dirPath);
    }
  }
  mountTree(data.tree, '/posts');

  for (const p of data.posts || []) {
    const dir = ensureDir(root, p.vfsDir || '/posts');
    addFile(dir, {
      name: p.filename || `${p.id}.md`,
      kind: 'post',
      id: p.id,
      title: p.title,
      shortTitle: p.shortTitle || p.title,
      meta: p.meta,
      tags: p.tags || [],
      desc: p.desc || '',
      excerpt: p.excerpt || '',
      date: p.date || '',
      size: p.bytes || 0,
      href: p.href,
      rawUrl: p.rawUrl,
      downloadName: p.filename || `${p.id}.md`,
    });
  }

  const logsDir = ensureDir(root, '/logs', 'T的发癫纪录', '⚡', { webHref: '/logs' });
  for (const l of data.logs || []) {
    addFile(logsDir, {
      name: l.filename || `${l.id}.md`,
      kind: 'log',
      id: l.id,
      title: l.title,
      meta: l.meta,
      tags: l.tags || [],
      desc: l.desc || '',
      excerpt: l.excerpt || '',
      date: l.date || '',
      size: l.bytes || 0,
      href: l.href,
      rawUrl: l.rawUrl,
      downloadName: l.filename || `${l.id}.md`,
    });
  }

  const projDir = ensureDir(root, '/projects', '项目仓库', '🛠️', { webHref: '/about' });
  for (const pr of data.projects || []) {
    const content = [
      `# ${pr.name}`,
      `Status : ${pr.status}`,
      `Repo   : ${pr.repoUrl}`,
      `Tags   : ${(pr.tags || []).join(', ')}`,
      '',
      pr.description,
    ].join('\n');
    addFile(projDir, {
      name: pr.filename,
      kind: 'project',
      title: pr.name,
      meta: pr.status,
      tags: pr.tags || [],
      desc: pr.description,
      size: new Blob([content]).size,
      externalUrl: pr.repoUrl,
      content,
      downloadName: pr.filename,
    });
  }

  const friendsDir = ensureDir(root, '/friends', '友链邻居', '🔗', { webHref: '/friends' });
  const friendsSummary = (data.friends || [])
    .map((f) => `[${f.tag || 'LINK'}] ${f.name}  ->  ${f.url}\n       ${f.description}`)
    .join('\n\n');
  addFile(friendsDir, {
    name: 'friends.txt',
    kind: 'virtual',
    title: '全站友链名录',
    desc: '千里山中的邻居们',
    size: new Blob([friendsSummary]).size,
    href: '/friends',
    content: friendsSummary,
    downloadName: 'friends.txt',
  });
  for (const fr of data.friends || []) {
    const content = [
      `Name : ${fr.name}`,
      `Tag  : ${fr.tag}`,
      `URL  : ${fr.url}`,
      `Bio  : ${fr.description}`,
    ].join('\n');
    addFile(friendsDir, {
      name: fr.filename,
      kind: 'friend',
      title: fr.name,
      meta: fr.tag,
      desc: fr.description,
      size: new Blob([content]).size,
      externalUrl: fr.url,
      content,
      downloadName: fr.filename,
    });
  }

  const bgmDir = ensureDir(root, '/bgm', 'BGM 曲库与歌词', '🎧');
  for (const tr of data.bgm || []) {
    addFile(bgmDir, {
      name: tr.mp3Name,
      kind: 'audio',
      title: `${tr.title} — ${tr.artist}`,
      meta: `TRACK #${tr.index}`,
      trackIndex: tr.index - 1,
      rawUrl: tr.src,
      downloadName: tr.mp3Name,
    });
    if (tr.lrcName && tr.lrcUrl) {
      addFile(bgmDir, {
        name: tr.lrcName,
        kind: 'lrc',
        title: `${tr.title} 同步歌词`,
        meta: 'LRC',
        trackIndex: tr.index - 1,
        rawUrl: tr.lrcUrl,
        downloadName: tr.lrcName,
      });
    }
  }

  const s = data.site || {};
  const aboutContent = [
    `# ${s.title || '千里山中'} // ${s.handle || 'T00k1'}`,
    '',
    `Author : ${s.author || 'Tooki'}`,
    `Bio    : ${s.bio || ''}`,
    `Site   : ${s.siteUrl || 'https://tookiii.me'}`,
    `GitHub : ${s.github || ''}`,
    `Email  : ${s.email || ''}`,
    `Since  : ${s.buildDate || '2026-05-10'}`,
    `Model  : ${s.modelId || 'gemini-4-helium'} (Isuzu Ren v5.1)`,
    `Corpus : ${(data.posts || []).length} posts · ${(data.logs || []).length} logs · ${(data.projects || []).length} projects · ${(data.friends || []).length} friends`,
  ].join('\n');

  addFile(root, {
    name: 'about.md',
    kind: 'virtual',
    title: '关于 Tooki 与千里山中',
    size: new Blob([aboutContent]).size,
    href: '/about',
    content: aboutContent,
    downloadName: 'about.md',
  });

  const readmeContent = [
    '# Senrizan Virtual Filesystem',
    '',
    'posts/     多级知识库文章目录（支持 cat 预览 / open 打开 / download 下载原文 .md）',
    'logs/      T的发癫纪录与日常相册',
    'projects/  开源与折腾项目卡片',
    'friends/   友链邻居传送门',
    'bgm/       本地音轨与双语同步歌词（支持 play 点歌 / cat 读词 / download）',
    'about.md   关于本站与作者信息',
    '',
    'Tip: 敲 help 查看完整指令集；试试 ls -a 看看隐藏目录里藏着什么。',
  ].join('\n');

  addFile(root, {
    name: 'README.md',
    kind: 'virtual',
    title: '千里山中终端导览',
    size: new Blob([readmeContent]).size,
    content: readmeContent,
    downloadName: 'README.md',
  });

  const bashrc = [
    '# ~/.bashrc — Senrizan OS',
    'export USER="tooki"',
    'export HOST="senrizan"',
    `export AI_MODEL="${s.modelId || 'gemini-4-helium'}"`,
    'alias ll="ls -l"',
    'alias dl="download"',
    'alias rm="echo Nice try, kernel protected"',
  ].join('\n');
  addFile(root, {
    name: '.bashrc',
    kind: 'virtual',
    hidden: true,
    title: 'Shell 配置',
    size: new Blob([bashrc]).size,
    content: bashrc,
  });

  // Hidden mini-CTF challenge
  const ctfDir = ensureDir(root, '/.ctf', '隐藏逆向小关卡', '🚩', { hidden: true });
  const ctfReadme = [
    '[SENRIZAN MINI-CTF // Lv.1]',
    '恭喜你用 ls -a 摸到了隐藏关卡！',
    '',
    '任务：解开 cipher.txt 里的多层编码，找出真正的 flag{...} 并执行：',
    '  submit <flag>',
    '',
    '提示：本终端自带 base64 -d / rev / rot13 / xxd 等小工具，且原生支持管道 |',
    '      三巡千里目——先 cat cipher.txt 看看，再一层层剥开就行 :)',
  ].join('\n');
  addFile(ctfDir, {
    name: 'readme.txt',
    kind: 'virtual',
    title: '隐藏关卡说明',
    size: new Blob([ctfReadme]).size,
    content: ctfReadme,
  });
  addFile(ctfDir, {
    name: 'cipher.txt',
    kind: 'virtual',
    title: '多层密文样本',
    size: CTF_CIPHER.length,
    content: CTF_CIPHER,
  });
  const ctfHint = '提示链：cat cipher.txt | base64 -d | rev | rot13';
  addFile(ctfDir, {
    name: '.hint',
    kind: 'virtual',
    hidden: true,
    title: '通关锦囊',
    size: new Blob([ctfHint]).size,
    content: ctfHint,
  });

  return root;
}

function getNode(absPath) {
  if (!vfsRoot) return null;
  const norm = normalizePath(absPath);
  if (norm === '/') return vfsRoot;
  const parts = norm.slice(1).split('/');
  let cur = vfsRoot;
  for (const seg of parts) {
    if (!cur || cur.type !== 'dir') return null;
    cur = cur.children.get(seg) || null;
  }
  return cur;
}

function listChildren(dirNode, showHidden = false) {
  if (!dirNode || dirNode.type !== 'dir') return [];
  const arr = Array.from(dirNode.children.values()).filter((n) => showHidden || !n.hidden);
  arr.sort((a, b) => {
    if (a.type !== b.type) return a.type === 'dir' ? -1 : 1;
    if (a.date && b.date && a.date !== b.date) return b.date.localeCompare(a.date);
    return a.name.localeCompare(b.name, 'zh-CN');
  });
  return arr;
}

function resolveTarget(arg, preferDir = false) {
  if (!vfsRoot) return { error: 'filesystem not ready' };
  const raw = String(arg || '').trim();
  if (!raw) return { node: getNode(cwd) };

  // Numeric quick-index from last ls / search output
  if (/^\d+$/.test(raw)) {
    const idx = parseInt(raw, 10) - 1;
    if (idx >= 0 && idx < lastListed.length) {
      const item = lastListed[idx];
      const node = getNode(item.path);
      if (node) return { node };
    }
    return { error: `index #${raw} out of range (run ls or search first)` };
  }

  // Exact path match
  const exactPath = normalizePath(raw, cwd);
  const exactNode = getNode(exactPath);
  if (exactNode) return { node: exactNode };

  // Missing .md / .txt / .lnk extension match
  for (const ext of ['.md', '.txt', '.lnk', '.mp3', '.lrc']) {
    const withExt = getNode(normalizePath(raw + ext, cwd));
    if (withExt) return { node: withExt };
  }

  // Fuzzy prefix/substring match inside parent dir of raw
  const lastSlash = raw.lastIndexOf('/');
  const dirPart = lastSlash >= 0 ? raw.slice(0, lastSlash) || '/' : '';
  const basePart = (lastSlash >= 0 ? raw.slice(lastSlash + 1) : raw).toLowerCase();
  const parentDir = getNode(dirPart ? normalizePath(dirPart, cwd) : cwd);

  if (parentDir && parentDir.type === 'dir' && basePart) {
    const includeHidden = basePart.startsWith('.');
    const children = listChildren(parentDir, includeHidden);
    const filtered = preferDir ? children.filter((c) => c.type === 'dir') : children;

    const prefixHits = filtered.filter((c) => c.name.toLowerCase().startsWith(basePart));
    if (prefixHits.length === 1) return { node: prefixHits[0] };

    const subHits = filtered.filter(
      (c) =>
        c.name.toLowerCase().includes(basePart) ||
        (c.title && c.title.toLowerCase().includes(basePart)) ||
        (c.label && c.label.toLowerCase().includes(basePart)),
    );
    if (subHits.length === 1) return { node: subHits[0] };
    if (subHits.length > 1) {
      return {
        ambiguous: subHits.slice(0, 8),
        error: `ambiguous target "${raw}" (${subHits.length} matches)`,
      };
    }
  }

  // Global fallback by slug for posts/logs if no slash
  if (!raw.includes('/') && !preferDir && indexData) {
    const cleanSlug = raw.replace(/\.md$/i, '').toLowerCase();
    const postHit = (indexData.posts || []).find((p) => p.id.toLowerCase() === cleanSlug);
    if (postHit) {
      const node = getNode(postHit.vfsPath);
      if (node) return { node };
    }
    const logHit = (indexData.logs || []).find((l) => l.id.toLowerCase() === cleanSlug);
    if (logHit) {
      const node = getNode(logHit.vfsPath);
      if (node) return { node };
    }
  }

  return { error: `no such file or directory: ${raw}` };
}

function syncCwdFromLocation(force = false) {
  const p = location.pathname.replace(/\/+$/, '') || '/';
  if (!force && p === lastSyncedPathname) return;
  lastSyncedPathname = p;
  currentPageFile = null;

  if (p === '/' || p === '/about') {
    cwd = '/';
    if (p === '/about') currentPageFile = '/about.md';
  } else if (p === '/posts' || p === '/archive') {
    cwd = '/posts';
  } else if (p.startsWith('/posts/')) {
    const slug = decodeURIComponent(p.slice('/posts/'.length));
    const hit = indexData?.posts?.find((x) => x.id === slug);
    if (hit) {
      cwd = hit.vfsDir || '/posts';
      currentPageFile = hit.vfsPath;
    } else {
      cwd = '/posts';
    }
  } else if (p === '/logs') {
    cwd = '/logs';
  } else if (p.startsWith('/logs/')) {
    const slug = decodeURIComponent(p.slice('/logs/'.length));
    cwd = '/logs';
    currentPageFile = `/logs/${slug}.md`;
  } else if (p === '/friends') {
    cwd = '/friends';
  } else {
    cwd = '/';
  }
  prevCwd = cwd;
  syncPrompt();
}

function loadIndex() {
  if (indexData && vfsRoot) return Promise.resolve(indexData);
  if (loadingPromise) return loadingPromise;
  loadingPromise = fetch('/search-index.json')
    .then((r) => {
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return r.json();
    })
    .then((d) => {
      indexData = d || {};
      vfsRoot = buildVfs(indexData);
      syncCwdFromLocation(true);
      return indexData;
    })
    .catch(() => {
      loadingPromise = null;
      return null;
    });
  return loadingPromise;
}

/* ==================== Bitstream Materialization FX ==================== */

function evalOrtho(x0, y0, bx, by, x1, y1, k) {
  const d1 = Math.hypot(bx - x0, by - y0);
  const d2 = Math.hypot(x1 - bx, y1 - by);
  const tot = d1 + d2 || 1;
  const dist = k * tot;
  if (dist <= d1) {
    const u = d1 > 0 ? dist / d1 : 1;
    return [x0 + (bx - x0) * u, y0 + (by - y0) * u];
  }
  const u = d2 > 0 ? (dist - d1) / d2 : 1;
  return [bx + (x1 - bx) * u, by + (y1 - by) * u];
}

function easeOutExpo(x) {
  return x >= 1 ? 1 : 1 - Math.pow(2, -10 * x);
}

function easeOutCubic(x) {
  return 1 - Math.pow(1 - x, 3);
}

function sampleRectPerimeter(rect, idx, total) {
  const perim = (rect.width + rect.height) * 2;
  let d = ((idx + 0.5) / total) * perim;
  if (d <= rect.width) return { x: rect.left + d, y: rect.top, side: 0 };
  d -= rect.width;
  if (d <= rect.height) return { x: rect.right, y: rect.top + d, side: 1 };
  d -= rect.height;
  if (d <= rect.width) return { x: rect.right - d, y: rect.bottom, side: 2 };
  d -= rect.width;
  return { x: rect.left, y: rect.bottom - d, side: 3 };
}

function stopFx() {
  fxGen++;
  if (fxRaf) {
    cancelAnimationFrame(fxRaf);
    fxRaf = 0;
  }
  const { canvas, win, scanline } = getEls();
  if (canvas) {
    const ctx = canvas.getContext('2d');
    if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
  }
  if (win) {
    win.style.clipPath = '';
    win.style.opacity = '';
    win.style.transform = '';
  }
  if (scanline) {
    scanline.style.opacity = '0';
    scanline.style.transform = '';
  }
  isAnimating = false;
}

function runOpenFx() {
  const { mask, win, canvas, scanline, input } = getEls();
  if (!mask || !win) return;

  stopFx();
  const myGen = fxGen;
  isOpen = true;
  mask.classList.remove('hidden');
  bindMobileViewport();

  // Focus immediately so fast typists never lose a keystroke
  if (input) input.focus({ preventScroll: true });

  if (isReducedMotion() || !canvas) {
    mask.style.opacity = '1';
    syncPrompt();
    return;
  }

  isAnimating = true;
  const W = window.innerWidth;
  const H = window.innerHeight;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(W * dpr);
  canvas.height = Math.round(H * dpr);
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const rect = win.getBoundingClientRect();
  const pal = getFxPalette();

  // Anchor burst origin (header button if available)
  const hdrBtn = document.getElementById('header-terminal-btn');
  const btnRect = hdrBtn ? hdrBtn.getBoundingClientRect() : null;
  const originPt = triggerOrigin || (btnRect && btnRect.width > 0
    ? { x: btnRect.left + btnRect.width * 0.5, y: btnRect.top + btnRect.height * 0.5 }
    : { x: W * 0.86, y: 36 });

  const PACKET_COUNT = 56;
  const packets = [];
  for (let i = 0; i < PACKET_COUNT; i++) {
    const dst = sampleRectPerimeter(rect, i, PACKET_COUNT);
    let sx, sy;
    if (i % 3 === 0) {
      sx = originPt.x + (Math.random() - 0.5) * 44;
      sy = originPt.y + (Math.random() - 0.5) * 20;
    } else if (dst.side === 0) {
      sx = dst.x + (Math.random() - 0.5) * 200;
      sy = -12;
    } else if (dst.side === 1) {
      sx = W + 12;
      sy = dst.y + (Math.random() - 0.5) * 160;
    } else if (dst.side === 2) {
      sx = dst.x + (Math.random() - 0.5) * 200;
      sy = H + 12;
    } else {
      sx = -12;
      sy = dst.y + (Math.random() - 0.5) * 160;
    }
    const horizFirst = i % 2 === 0;
    packets.push({
      x0: sx,
      y0: sy,
      bx: horizFirst ? dst.x : sx,
      by: horizFirst ? sy : dst.y,
      x1: dst.x,
      y1: dst.y,
      delay: (i % 10) * 0.02,
      dur: 0.46 + (i % 5) * 0.055,
      glyph: HEX[(i * 5 + 3) % HEX.length],
    });
  }

  mask.style.opacity = '0';
  win.style.opacity = '0';
  win.style.clipPath = 'inset(0 0 100% 0 round 12px)';
  win.style.transform = 'translate3d(0, 10px, 0)';

  scrambleTitle(`tooki@senrizan: ${displayCwd(cwd)}`);

  const TOTAL_MS = 420;
  const startTs = performance.now();

  function frame(now) {
    if (myGen !== fxGen) return;
    const p = Math.min(1, (now - startTs) / TOTAL_MS);
    mask.style.opacity = String(Math.min(1, p * 2.8));

    ctx.clearRect(0, 0, W, H);
    ctx.font = '600 11px "JetBrains Mono Variable", "JetBrains Mono", Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    // 1. Orthogonal bitstream packets streaming into terminal perimeter
    for (let i = 0; i < packets.length; i++) {
      const pk = packets[i];
      const local = (p - pk.delay) / pk.dur;
      if (local <= 0 || local >= 1.15) continue;
      const k = easeOutCubic(Math.min(1, local));
      const fade = local > 0.82 ? Math.max(0, 1 - (local - 0.82) / 0.33) : Math.min(1, local * 4);
      const [hx, hy] = evalOrtho(pk.x0, pk.y0, pk.bx, pk.by, pk.x1, pk.y1, k);
      const [tx, ty] = evalOrtho(pk.x0, pk.y0, pk.bx, pk.by, pk.x1, pk.y1, Math.max(0, k - 0.22));

      ctx.strokeStyle = `rgba(${pal.rgb}, ${(0.52 * fade).toFixed(3)})`;
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.moveTo(tx, ty);
      ctx.lineTo(hx, hy);
      ctx.stroke();

      ctx.fillStyle = `rgba(${pal.hi}, ${(0.92 * fade).toFixed(3)})`;
      const ch = local < 0.85 ? HEX[(i + Math.floor(now * 0.04)) % HEX.length] : pk.glyph;
      ctx.fillText(ch, hx, hy);
    }

    // 2. Corner solder nodes & laser border trace
    if (p > 0.16 && p < 0.96) {
      const bp = Math.min(1, (p - 0.16) / 0.56);
      const bFade = p > 0.72 ? Math.max(0, 1 - (p - 0.72) / 0.24) : 1;
      const easeB = easeOutExpo(bp);

      ctx.strokeStyle = `rgba(${pal.rgb}, ${(0.78 * bFade).toFixed(3)})`;
      ctx.lineWidth = 1.5;

      // Top & bottom laser split from center
      const hw = rect.width * 0.5 * easeB;
      const cx = rect.left + rect.width * 0.5;
      ctx.beginPath();
      ctx.moveTo(cx - hw, rect.top);
      ctx.lineTo(cx + hw, rect.top);
      ctx.moveTo(cx - hw, rect.bottom);
      ctx.lineTo(cx + hw, rect.bottom);
      ctx.stroke();

      // Left & right downward trace
      const vh = rect.height * easeB;
      ctx.beginPath();
      ctx.moveTo(rect.left, rect.top);
      ctx.lineTo(rect.left, rect.top + vh);
      ctx.moveTo(rect.right, rect.top);
      ctx.lineTo(rect.right, rect.top + vh);
      ctx.stroke();

      // Four glowing corner nodes
      const corners = [
        [rect.left, rect.top],
        [rect.right, rect.top],
        [rect.left, rect.bottom],
        [rect.right, rect.bottom],
      ];
      ctx.fillStyle = `rgba(${pal.hi}, ${(0.95 * bFade).toFixed(3)})`;
      for (const [cx0, cy0] of corners) {
        ctx.fillRect(cx0 - 2.5, cy0 - 2.5, 5, 5);
      }
    }

    // 3. Terminal body top-to-bottom demodulation
    if (p >= 0.22) {
      const rp = easeOutExpo(Math.min(1, (p - 0.22) / 0.78));
      const bottomInset = ((1 - rp) * 100).toFixed(2);
      win.style.clipPath = `inset(0 0 ${bottomInset}% 0 round 12px)`;
      win.style.opacity = String(Math.min(1, rp * 1.45));
      win.style.transform = `translate3d(0, ${((1 - rp) * 10).toFixed(2)}px, 0)`;

      if (scanline) {
        const scanFade = rp < 0.92 ? 0.95 : Math.max(0, (1 - rp) / 0.08);
        scanline.style.opacity = String(scanFade);
        scanline.style.transform = `translate3d(0, ${(rp * rect.height).toFixed(1)}px, 0)`;
      }
    }

    if (p < 1) {
      fxRaf = requestAnimationFrame(frame);
    } else {
      ctx.clearRect(0, 0, W, H);
      win.style.clipPath = '';
      win.style.opacity = '';
      win.style.transform = '';
      if (scanline) {
        scanline.style.opacity = '0';
        scanline.style.transform = '';
      }
      fxRaf = 0;
      isAnimating = false;
    }
  }

  fxRaf = requestAnimationFrame(frame);
}

function runCloseFx(onDone) {
  const { mask, win, canvas, scanline } = getEls();
  if (!mask || !win || !isOpen) {
    if (onDone) onDone();
    return;
  }

  stopFx();
  const myGen = fxGen;
  isOpen = false;
  unbindMobileViewport();

  if (isReducedMotion() || !canvas) {
    mask.classList.add('hidden');
    mask.style.opacity = '';
    if (onDone) onDone();
    return;
  }

  isAnimating = true;
  const W = window.innerWidth;
  const H = window.innerHeight;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(W * dpr);
  canvas.height = Math.round(H * dpr);
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const rect = win.getBoundingClientRect();
  const pal = getFxPalette();

  const PACKET_COUNT = 28;
  const packets = [];
  for (let i = 0; i < PACKET_COUNT; i++) {
    const src = sampleRectPerimeter(rect, i, PACKET_COUNT);
    let ex, ey;
    if (src.side === 0) {
      ex = src.x + (Math.random() - 0.5) * 140;
      ey = Math.max(-12, src.y - 140);
    } else if (src.side === 1) {
      ex = Math.min(W + 12, src.x + 180);
      ey = src.y + (Math.random() - 0.5) * 120;
    } else if (src.side === 2) {
      ex = src.x + (Math.random() - 0.5) * 140;
      ey = Math.min(H + 12, src.y + 140);
    } else {
      ex = Math.max(-12, src.x - 180);
      ey = src.y + (Math.random() - 0.5) * 120;
    }
    const horizFirst = i % 2 === 1;
    packets.push({
      x0: src.x,
      y0: src.y,
      bx: horizFirst ? ex : src.x,
      by: horizFirst ? src.y : ey,
      x1: ex,
      y1: ey,
      glyph: HEX[(i * 3 + 1) % HEX.length],
    });
  }

  const TOTAL_MS = 210;
  const startTs = performance.now();

  function frame(now) {
    if (myGen !== fxGen) return;
    const p = Math.min(1, (now - startTs) / TOTAL_MS);
    const k = easeOutCubic(p);

    mask.style.opacity = String(Math.max(0, 1 - p * 1.15));
    const pinch = (k * 48).toFixed(2);
    win.style.clipPath = `inset(${pinch}% 0 ${pinch}% 0 round 12px)`;
    win.style.opacity = String(Math.max(0, 1 - k * 1.3));
    win.style.transform = `translate3d(0, ${(-k * 6).toFixed(2)}px, 0)`;

    if (scanline) {
      scanline.style.opacity = String(Math.max(0, 1 - p));
      scanline.style.transform = `translate3d(0, ${(rect.height * 0.5).toFixed(1)}px, 0)`;
    }

    ctx.clearRect(0, 0, W, H);
    ctx.font = '600 11px "JetBrains Mono Variable", "JetBrains Mono", Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const fade = Math.max(0, 1 - p);
    for (let i = 0; i < packets.length; i++) {
      const pk = packets[i];
      const [hx, hy] = evalOrtho(pk.x0, pk.y0, pk.bx, pk.by, pk.x1, pk.y1, k);
      const [tx, ty] = evalOrtho(pk.x0, pk.y0, pk.bx, pk.by, pk.x1, pk.y1, Math.max(0, k - 0.28));
      ctx.strokeStyle = `rgba(${pal.rgb}, ${(0.4 * fade).toFixed(3)})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(tx, ty);
      ctx.lineTo(hx, hy);
      ctx.stroke();

      ctx.fillStyle = `rgba(${pal.hi}, ${(0.85 * fade).toFixed(3)})`;
      ctx.fillText(pk.glyph, hx, hy);
    }

    if (p < 1) {
      fxRaf = requestAnimationFrame(frame);
    } else {
      ctx.clearRect(0, 0, W, H);
      win.style.clipPath = '';
      win.style.opacity = '';
      win.style.transform = '';
      if (scanline) {
        scanline.style.opacity = '0';
        scanline.style.transform = '';
      }
      mask.classList.add('hidden');
      mask.style.opacity = '';
      fxRaf = 0;
      isAnimating = false;
      if (onDone) onDone();
    }
  }

  fxRaf = requestAnimationFrame(frame);
}

/* ==================== Terminal Output Helpers ==================== */

function scrollToBottom() {
  const { screen } = getEls();
  if (screen) requestAnimationFrame(() => (screen.scrollTop = screen.scrollHeight));
}

function appendOutput(cmdText, bodyHtml, promptDirSnapshot) {
  const { log } = getEls();
  if (!log) return null;
  const block = document.createElement('div');
  block.className = 'space-y-1.5';
  if (cmdText !== null) {
    const line = document.createElement('div');
    line.className = 'flex items-baseline gap-2';
    const d = promptDirSnapshot || displayCwd(cwd);
    const compact = d.length > 34 ? `~…${d.slice(-30)}` : d;
    line.innerHTML = `<span class="text-[var(--term-bright)] font-semibold shrink-0">tooki@senrizan:${esc(compact)}$</span><span class="text-[var(--term-text)] break-all">${esc(cmdText)}</span>`;
    block.appendChild(line);
  }
  let outEl = null;
  if (bodyHtml !== null && bodyHtml !== '') {
    outEl = document.createElement('div');
    outEl.className = 'pl-2.5 border-l border-[var(--term-dim)] text-[var(--term-text)]/92';
    outEl.innerHTML = bodyHtml;
    block.appendChild(outEl);
  }
  log.appendChild(block);
  while (log.children.length > 48) log.removeChild(log.firstChild);
  scrollToBottom();
  return outEl;
}

function highlightMatch(text, query) {
  const raw = String(text ?? '');
  if (!query) return esc(raw);
  const escapedQ = String(query).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  try {
    const re = new RegExp(`(${escapedQ})`, 'ig');
    return raw
      .split(re)
      .map((part, idx) =>
        idx % 2 === 1 ? `<mark class="term-match-mark">${esc(part)}</mark>` : esc(part),
      )
      .join('');
  } catch {
    return esc(raw);
  }
}

function navigate(href) {
  if (!href) return;
  runCloseFx(() => {
    const tmp = document.createElement('a');
    tmp.href = href;
    tmp.style.display = 'none';
    document.body.appendChild(tmp);
    tmp.click();
    tmp.remove();
  });
}

function applyTheme(pref) {
  if (typeof window.__applySenrizanTheme === 'function') {
    return window.__applySenrizanTheme(pref, {
      x: window.innerWidth * 0.5,
      y: window.innerHeight * 0.45,
    });
  }
  const mq = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)');
  const resolved = pref === 'auto' ? (mq && mq.matches ? 'dark' : 'light') : pref;
  try {
    if (pref === 'auto') localStorage.removeItem('senrizan_theme');
    else localStorage.setItem('senrizan_theme', pref);
  } catch {}
  document.documentElement.dataset.theme = resolved;
  if (typeof window.__syncSenrizanThemeColor === 'function') {
    window.__syncSenrizanThemeColor();
  }
  window.dispatchEvent(new CustomEvent('senrizan:theme', { detail: { theme: resolved, pref } }));
  return { pref, resolved };
}

function currentThemePref() {
  try {
    const s = localStorage.getItem('senrizan_theme');
    if (s === 'light' || s === 'dark') return s;
  } catch {}
  return 'auto';
}

function isCtfSolved() {
  try {
    return localStorage.getItem(CTF_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

/* ==================== Tokenizer & Pipeline Parsing ==================== */

function splitByOperator(line, op) {
  const parts = [];
  let cur = '';
  let quote = '';
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quote) {
      if (ch === quote) quote = '';
      cur += ch;
    } else if (ch === '"' || ch === "'") {
      quote = ch;
      cur += ch;
    } else if (op === '&&' && ch === '&' && line[i + 1] === '&') {
      parts.push(cur.trim());
      cur = '';
      i++;
    } else if (op === '|' && ch === '|' && line[i + 1] !== '|' && line[i - 1] !== '|') {
      parts.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  if (cur.trim()) parts.push(cur.trim());
  return parts;
}

function tokenize(segment) {
  const tokens = [];
  let cur = '';
  let quote = '';
  for (let i = 0; i < segment.length; i++) {
    const ch = segment[i];
    if (quote) {
      if (ch === quote) quote = '';
      else cur += ch;
    } else if (ch === '"' || ch === "'") {
      quote = ch;
    } else if (/\s/.test(ch)) {
      if (cur) {
        tokens.push(cur);
        cur = '';
      }
    } else {
      cur += ch;
    }
  }
  if (cur) tokens.push(cur);
  return tokens;
}

/* ==================== Encoding / Crypto Mini-Tools ==================== */

function rot13(str) {
  return String(str).replace(/[A-Za-z]/g, (c) => {
    const base = c <= 'Z' ? 65 : 97;
    return String.fromCharCode(((c.charCodeAt(0) - base + 13) % 26) + base);
  });
}

function toBase64(str) {
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  bytes.forEach((b) => (bin += String.fromCharCode(b)));
  return btoa(bin);
}

function fromBase64(str) {
  const clean = String(str).replace(/\s+/g, '');
  const bin = atob(clean);
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

function toHexDump(str) {
  const bytes = new TextEncoder().encode(str);
  const lines = [];
  for (let off = 0; off < bytes.length; off += 16) {
    const chunk = bytes.slice(off, off + 16);
    const hex = Array.from(chunk)
      .map((b) => b.toString(16).padStart(2, '0'))
      .join(' ')
      .padEnd(47, ' ');
    const ascii = Array.from(chunk)
      .map((b) => (b >= 32 && b < 127 ? String.fromCharCode(b) : '.'))
      .join('');
    lines.push(`${off.toString(16).padStart(8, '0')}: ${hex}  ${ascii}`);
  }
  return lines.join('\n');
}

function fromHex(str) {
  const lines = String(str).split(/\r?\n/);
  const looksLikeDump = lines.some((l) => /^[0-9a-fA-F]{4,8}:\s/.test(l));
  let hexText = String(str);
  if (looksLikeDump) {
    hexText = lines
      .map((line) => {
        const m = line.match(/^[0-9a-fA-F]{4,8}:\s+([0-9a-fA-F]{2,4}(?: [0-9a-fA-F]{2,4})*)(?:\s{2,}.*)?$/);
        return m ? m[1] : '';
      })
      .join('');
  }
  const clean = hexText.replace(/[^0-9a-fA-F]/g, '');
  if (!clean || clean.length % 2 !== 0) throw new Error('odd hex length');
  const bytes = new Uint8Array(clean.length / 2);
  for (let i = 0; i < bytes.length; i++) {
    bytes[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return new TextDecoder().decode(bytes);
}

function sha256HexSync(input) {
  const bytes = new TextEncoder().encode(String(input ?? ''));
  const K = new Uint32Array([
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ]);
  const bitLen = bytes.length * 8;
  const paddedLen = Math.ceil((bytes.length + 9) / 64) * 64;
  const buf = new Uint8Array(paddedLen);
  buf.set(bytes);
  buf[bytes.length] = 0x80;
  const dv = new DataView(buf.buffer);
  dv.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
  dv.setUint32(paddedLen - 4, bitLen >>> 0, false);

  let h0 = 0x6a09e667;
  let h1 = 0xbb67ae85;
  let h2 = 0x3c6ef372;
  let h3 = 0xa54ff53a;
  let h4 = 0x510e527f;
  let h5 = 0x9b05688c;
  let h6 = 0x1f83d9ab;
  let h7 = 0x5be0cd19;
  const w = new Uint32Array(64);
  const ror = (v, n) => (v >>> n) | (v << (32 - n));

  for (let off = 0; off < paddedLen; off += 64) {
    for (let i = 0; i < 16; i++) w[i] = dv.getUint32(off + i * 4, false);
    for (let i = 16; i < 64; i++) {
      const s0 = ror(w[i - 15], 7) ^ ror(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = ror(w[i - 2], 17) ^ ror(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }
    let a = h0, b = h1, c = h2, d = h3, e = h4, f = h5, g = h6, h = h7;
    for (let i = 0; i < 64; i++) {
      const S1 = ror(e, 6) ^ ror(e, 11) ^ ror(e, 25);
      const ch = (e & f) ^ (~e & g);
      const t1 = (h + S1 + ch + K[i] + w[i]) >>> 0;
      const S0 = ror(a, 2) ^ ror(a, 13) ^ ror(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const t2 = (S0 + maj) >>> 0;
      h = g; g = f; f = e; e = (d + t1) >>> 0;
      d = c; c = b; b = a; a = (t1 + t2) >>> 0;
    }
    h0 = (h0 + a) >>> 0; h1 = (h1 + b) >>> 0; h2 = (h2 + c) >>> 0; h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0; h5 = (h5 + f) >>> 0; h6 = (h6 + g) >>> 0; h7 = (h7 + h) >>> 0;
  }
  return [h0, h1, h2, h3, h4, h5, h6, h7].map((v) => v.toString(16).padStart(8, '0')).join('');
}

async function verifyCtfFlag(candidate) {
  if (window.crypto && window.crypto.subtle) {
    const buf = new TextEncoder().encode(candidate);
    const hashBuf = await window.crypto.subtle.digest('SHA-256', buf);
    const hex = Array.from(new Uint8Array(hashBuf))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
    return hex === CTF_FLAG_SHA256;
  }
  return sha256HexSync(candidate) === CTF_FLAG_SHA256;
}

function extractPipedDocContext(rawText) {
  let title = '';
  let body = String(rawText || '');
  const fmMatch = body.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
  if (fmMatch) {
    const titleMatch = fmMatch[1].match(/^title:\s*["']?([^\r\n"']+)["']?\s*$/m);
    if (titleMatch && titleMatch[1]) title = titleMatch[1].trim().slice(0, 120);
    body = body.slice(fmMatch[0].length);
  }
  body = body.replace(/\r\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  if (!title) {
    const hMatch = body.match(/^#\s+([^\r\n]+)/m);
    if (hMatch && hMatch[1]) title = hMatch[1].trim().slice(0, 120);
  }
  if (body.length > 1450) {
    const headings = Array.from(body.matchAll(/^#{2,3}\s+(.+)$/gm))
      .map((m) => `- ${m[1].trim()}`)
      .slice(0, 18);
    const outline = headings.length ? `\n\n[文章小节大纲]\n${headings.join('\n')}` : '';
    const headBudget = Math.max(400, 1450 - outline.length);
    body = `${body.slice(0, headBudget).trimEnd()}${outline}`.slice(0, 1450);
  }
  return { selection: body, pageTitle: title };
}

/* ==================== Single Command Executor ==================== */

async function fetchNodeRawText(node) {
  if (typeof node.content === 'string') return node.content;
  if (node.rawUrl) {
    const res = await fetch(node.rawUrl);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.text();
  }
  return '';
}

function resolveCurrentOrArgFile(arg) {
  if (!arg || arg === '.') {
    if (currentPageFile) {
      const n = getNode(currentPageFile);
      if (n) return { node: n };
    }
    return { error: null, missingArg: true };
  }
  return resolveTarget(arg, false);
}

async function runStage(tokens, stdin, ctx) {
  if (!tokens.length) return { text: '', html: '' };
  const op = tokens[0].toLowerCase();
  const args = tokens.slice(1);

  if (op === 'help' || op === '?') {
    const html = `
      <div class="space-y-2.5 text-xs">
        <div class="text-[var(--term-bright)] font-semibold">Senrizan Terminal v2 // 指令手册</div>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-1">
          <div class="sm:col-span-2 text-[11px] uppercase tracking-wider text-[var(--term-muted)] pt-1">// 目录与文件系统</div>
          <div><span class="text-[var(--term-accent)]">ls [路径] [-l] [-a]</span> <span class="text-[var(--term-muted)]">- 列出目录与文件（ll 同 ls -l）</span></div>
          <div><span class="text-[var(--term-accent)]">cd [路径]</span> <span class="text-[var(--term-muted)]">- 切换目录（支持 .. / ~ / -）</span></div>
          <div><span class="text-[var(--term-accent)]">pwd</span> <span class="text-[var(--term-muted)]">- 打印当前完整路径</span></div>
          <div><span class="text-[var(--term-accent)]">tree [路径] [-L n]</span> <span class="text-[var(--term-muted)]">- 树形展开目录</span></div>

          <div class="sm:col-span-2 text-[11px] uppercase tracking-wider text-[var(--term-muted)] pt-1.5">// 搜索、阅读与原文下载</div>
          <div><span class="text-[var(--term-accent)]">search &lt;关键词&gt;</span> <span class="text-[var(--term-muted)]">- 全站搜索文章/日志/项目/友链</span></div>
          <div><span class="text-[var(--term-accent)]">cat &lt;文件|序号&gt; [--raw]</span> <span class="text-[var(--term-muted)]">- 预览摘要或原始全文</span></div>
          <div><span class="text-[var(--term-accent)]">open &lt;文件|目录|序号&gt;</span> <span class="text-[var(--term-muted)]">- 跳转到对应网页或外链</span></div>
          <div><span class="text-[var(--term-accent)]">download [文件|序号]</span> <span class="text-[var(--term-muted)]">- 下载 .md / .lrc / .mp3（别名 dl）</span></div>
          <div><span class="text-[var(--term-accent)]">copy [文件|序号]</span> <span class="text-[var(--term-muted)]">- 复制整篇 Markdown 到剪贴板</span></div>

          <div class="sm:col-span-2 text-[11px] uppercase tracking-wider text-[var(--term-muted)] pt-1.5">// 站点控制与极客工具</div>
          <div><span class="text-[var(--term-accent)]">theme [light|dark|auto]</span> <span class="text-[var(--term-muted)]">- 切换站点明暗主题</span></div>
          <div><span class="text-[var(--term-accent)]">bgm [play|pause|next|prev|list]</span> <span class="text-[var(--term-muted)]">- 控制 BGM 播放器</span></div>
          <div><span class="text-[var(--term-accent)]">ren &lt;问题&gt; / cat f | ren</span> <span class="text-[var(--term-muted)]">- 终端内向五十铃怜提问</span></div>
          <div><span class="text-[var(--term-accent)]">boot [0|1|2|3]</span> <span class="text-[var(--term-muted)]">- 重播 T00k1 开屏动画</span></div>
          <div><span class="text-[var(--term-accent)]">neofetch / whoami / history</span> <span class="text-[var(--term-muted)]">- 站点名片与历史命令</span></div>
          <div><span class="text-[var(--term-accent)]">base64 / rot13 / rev / xxd</span> <span class="text-[var(--term-muted)]">- 内置编解码与管道</span></div>
          <div><span class="text-[var(--term-accent)]">submit &lt;flag&gt;</span> <span class="text-[var(--term-muted)]">- 提交隐藏 CTF 彩蛋 Flag</span></div>
          <div><span class="text-[var(--term-accent)]">clear / exit</span> <span class="text-[var(--term-muted)]">- 清屏 / 关闭终端</span></div>
        </div>
        <div class="text-[11px] text-[var(--term-muted)] pt-1">
          快捷键：Tab 路径与命令补全 · ↑↓ 历史命令 · Ctrl+L 清屏 · Ctrl+C 中断 · 支持 <span class="text-[var(--term-accent)]">|</span> 管道与 <span class="text-[var(--term-accent)]">&amp;&amp;</span> 串联 · ls/search 输出可直接点击或按序号操作
        </div>
      </div>`;
    return { html, text: 'Senrizan Terminal v2 help' };
  }

  if (op === 'clear' || op === 'cls') {
    const { log } = getEls();
    if (log) log.innerHTML = '';
    return { silent: true, text: '' };
  }

  if (op === 'exit' || op === 'quit' || op === 'q') {
    runCloseFx();
    return { silent: true, text: '' };
  }

  if (op === 'pwd') {
    const text = cwd;
    return { text, html: `<span class="text-[var(--term-bright)]">${esc(text)}</span>` };
  }

  if (op === 'whoami') {
    const text = 'tooki (Senrizan Observatory // CTF Reverse & Crypto)';
    return { text, html: esc(text) };
  }

  if (op === 'uname') {
    const text = args.includes('-a')
      ? 'SenrizanOS tookiii.me 7.0.0-astro #v2 SMP x86_64 RenLive/5.1 CyberCanvas/300Hz'
      : 'SenrizanOS';
    return { text, html: esc(text) };
  }

  if (op === 'date') {
    const text = new Date().toLocaleString('zh-CN', { hour12: false });
    return { text, html: esc(text) };
  }

  if (op === 'echo') {
    const text = args.join(' ');
    return { text, html: esc(text) };
  }

  if (op === 'history') {
    const lines = cmdHistory.map((h, i) => `${String(i + 1).padStart(3, ' ')}  ${h}`);
    const text = lines.join('\n') || '(empty)';
    return {
      text,
      html: `<pre class="whitespace-pre-wrap font-term text-xs">${esc(text)}</pre>`,
    };
  }

  if (op === 'cd') {
    const raw = args[0] || '~';
    if (raw === '-') {
      const tmp = cwd;
      cwd = prevCwd;
      prevCwd = tmp;
      syncPrompt();
      return { text: cwd, html: `<span class="text-[var(--term-muted)]">${esc(displayCwd(cwd))}</span>` };
    }
    const resolved = resolveTarget(raw, true);
    if (resolved.error) {
      const extra = resolved.ambiguous
        ? `<div class="mt-1 text-[var(--term-muted)]">${resolved.ambiguous.map((n) => esc(n.name)).join('  ')}</div>`
        : '';
      return {
        ok: false,
        text: `cd: ${resolved.error}`,
        html: `<span class="text-[var(--term-err)]">cd: ${esc(resolved.error)}</span>${extra}`,
      };
    }
    if (resolved.node.type !== 'dir') {
      return {
        ok: false,
        text: `cd: not a directory: ${raw}`,
        html: `<span class="text-[var(--term-err)]">cd: not a directory: ${esc(raw)}</span> <span class="text-[var(--term-muted)]">(试试 open 或 cat)</span>`,
      };
    }
    prevCwd = cwd;
    cwd = resolved.node.path;
    syncPrompt();
    return { text: '', html: '' };
  }

  if (op === 'ls' || op === 'll') {
    let showLong = op === 'll';
    let showHidden = false;
    let pathArg = '';
    for (const a of args) {
      if (a.startsWith('-')) {
        if (a.includes('l')) showLong = true;
        if (a.includes('a')) showHidden = true;
      } else if (!pathArg) {
        pathArg = a;
      }
    }
    const resolved = pathArg ? resolveTarget(pathArg, false) : { node: getNode(cwd) };
    if (resolved.error) {
      return {
        ok: false,
        text: `ls: ${resolved.error}`,
        html: `<span class="text-[var(--term-err)]">ls: ${esc(resolved.error)}</span>`,
      };
    }
    const target = resolved.node;
    const items = target.type === 'dir' ? listChildren(target, showHidden) : [target];
    lastListed = items.map((n) => ({ path: n.path, type: n.type }));

    if (!items.length) {
      return { text: '(empty directory)', html: `<span class="text-[var(--term-muted)]">(空目录)</span>` };
    }

    const plainLines = [];
    const htmlRows = items.map((n, idx) => {
      const num = String(idx + 1).padStart(2, '0');
      const isDir = n.type === 'dir';
      const dispName = isDir ? `${n.name}/` : n.name;
      const note = isDir ? `${n.icon ? n.icon + ' ' : ''}${n.label || ''}`.trim() : n.shortTitle || n.title || '';
      const sizeStr = isDir ? `${n.children.size} items` : n.size ? formatBytes(n.size) : n.meta || '';

      if (showLong) {
        const mode = isDir ? 'drwxr-xr-x' : n.kind === 'audio' ? '-rwxr--r--' : '-rw-r--r--';
        const dateStr = (n.date || '----------').padEnd(10, ' ');
        plainLines.push(`${mode}  ${sizeStr.padStart(8, ' ')}  ${dateStr}  ${dispName}  ${note}`);
        return `<div class="flex items-baseline gap-2.5 py-0.5 leading-snug">
          <span class="text-[var(--term-muted)]/60 shrink-0">[${num}]</span>
          <span class="hidden sm:inline text-[var(--term-muted)]/75 shrink-0">${mode}</span>
          <span class="hidden sm:inline text-[var(--term-muted)] shrink-0 w-16 text-right tabular-nums">${esc(sizeStr)}</span>
          <span class="hidden md:inline text-[var(--term-muted)]/85 shrink-0 tabular-nums">${esc(n.date || '----------')}</span>
          <button type="button" data-vfs-action="${isDir ? 'cd' : 'open'}" data-vfs-path="${escAttr(n.path)}" class="term-link-btn shrink-0 font-semibold ${isDir ? 'text-[var(--term-dir)]' : 'text-[var(--term-bright)]'}">${esc(dispName)}</button>
          ${note ? `<span class="text-[var(--term-muted)] truncate">${esc(note)}</span>` : ''}
        </div>`;
      }

      plainLines.push(`[${num}] ${dispName}${note ? '  # ' + note : ''}`);
      return `<div class="flex items-baseline gap-2.5 py-0.5 leading-snug">
        <span class="text-[var(--term-muted)]/60 shrink-0">[${num}]</span>
        <button type="button" data-vfs-action="${isDir ? 'cd' : 'open'}" data-vfs-path="${escAttr(n.path)}" class="term-link-btn shrink-0 font-semibold ${isDir ? 'text-[var(--term-dir)]' : 'text-[var(--term-text)]'}">${esc(dispName)}</button>
        ${note ? `<span class="text-[var(--term-muted)] truncate">${esc(note)}</span>` : ''}
      </div>`;
    });

    const header = `<div class="text-[11px] text-[var(--term-muted)] mb-1">${esc(displayCwd(target.path))} (${items.length})</div>`;
    return {
      text: plainLines.join('\n'),
      html: `${header}<div class="space-y-0.5">${htmlRows.join('')}</div>`,
    };
  }

  if (op === 'tree') {
    let showHidden = false;
    let maxDepth = 3;
    let pathArg = '';
    for (let i = 0; i < args.length; i++) {
      const a = args[i];
      if (a === '-a') showHidden = true;
      else if (a === '-L' && args[i + 1]) {
        maxDepth = Math.max(1, Math.min(6, parseInt(args[++i], 10) || 3));
      } else if (!a.startsWith('-') && !pathArg) {
        pathArg = a;
      }
    }
    const resolved = pathArg ? resolveTarget(pathArg, false) : { node: getNode(cwd) };
    if (resolved.error || resolved.node.type !== 'dir') {
      const msg = resolved.error || `not a directory: ${pathArg}`;
      return { ok: false, text: `tree: ${msg}`, html: `<span class="text-[var(--term-err)]">tree: ${esc(msg)}</span>` };
    }
    const rootNode = resolved.node;
    const linesPlain = [displayCwd(rootNode.path)];
    const linesHtml = [`<div class="text-[var(--term-dir)] font-semibold">${esc(displayCwd(rootNode.path))}</div>`];
    let dirsCount = 0;
    let filesCount = 0;

    function walk(node, prefix, depth) {
      if (depth > maxDepth) return;
      const kids = listChildren(node, showHidden);
      kids.forEach((child, idx) => {
        const isLast = idx === kids.length - 1;
        const branch = isLast ? '└── ' : '├── ';
        const nextPrefix = prefix + (isLast ? '    ' : '│   ');
        if (child.type === 'dir') {
          dirsCount++;
          const label = child.label ? `  (${child.label})` : '';
          linesPlain.push(`${prefix}${branch}${child.name}/${label}`);
          linesHtml.push(
            `<div><span class="text-[var(--term-muted)]/60 whitespace-pre">${esc(prefix + branch)}</span><button type="button" data-vfs-action="cd" data-vfs-path="${escAttr(child.path)}" class="term-link-btn text-[var(--term-dir)] font-semibold">${esc(child.name)}/</button>${child.label ? `<span class="text-[var(--term-muted)]"> ${esc(child.label)}</span>` : ''}</div>`,
          );
          walk(child, nextPrefix, depth + 1);
        } else {
          filesCount++;
          linesPlain.push(`${prefix}${branch}${child.name}`);
          linesHtml.push(
            `<div><span class="text-[var(--term-muted)]/60 whitespace-pre">${esc(prefix + branch)}</span><button type="button" data-vfs-action="open" data-vfs-path="${escAttr(child.path)}" class="term-link-btn text-[var(--term-text)]">${esc(child.name)}</button></div>`,
          );
        }
      });
    }
    walk(rootNode, '', 1);
    const summary = `${dirsCount} directories, ${filesCount} files`;
    linesPlain.push('', summary);
    linesHtml.push(`<div class="text-[11px] text-[var(--term-muted)] pt-1">${esc(summary)}</div>`);
    return { text: linesPlain.join('\n'), html: `<div class="leading-snug">${linesHtml.join('')}</div>` };
  }

  if (op === 'search' || op === 'find' || (op === 'grep' && stdin === null)) {
    const query = args.join(' ').trim();
    if (!query) {
      return {
        ok: false,
        text: `usage: ${op} <keyword>`,
        html: `<span class="text-[var(--term-muted)]">用法：<span class="text-[var(--term-accent)]">${esc(op)} &lt;关键词&gt;</span>（例如 <span class="text-[var(--term-accent)]">search sm4</span> 或 <span class="text-[var(--term-accent)]">search 逆向</span>）</span>`,
      };
    }
    const q = query.toLowerCase();
    const hits = [];

    for (const p of indexData?.posts || []) {
      const hay = `${p.title} ${p.id} ${p.meta} ${(p.tags || []).join(' ')} ${p.desc} ${p.excerpt || ''} ${p.vfsPath}`.toLowerCase();
      if (hay.includes(q)) {
        hits.push({ kind: 'POST', title: p.title, path: p.vfsPath, date: p.date, sub: p.meta });
      }
    }
    for (const l of indexData?.logs || []) {
      const hay = `${l.title} ${l.id} ${l.meta} ${(l.tags || []).join(' ')} ${l.desc} ${l.excerpt || ''}`.toLowerCase();
      if (hay.includes(q)) {
        hits.push({ kind: 'LOG', title: l.title, path: l.vfsPath, date: l.date, sub: l.meta });
      }
    }
    for (const pr of indexData?.projects || []) {
      const hay = `${pr.name} ${pr.id} ${(pr.tags || []).join(' ')} ${pr.description}`.toLowerCase();
      if (hay.includes(q)) {
        hits.push({ kind: 'PROJ', title: pr.name, path: `/projects/${pr.filename}`, date: pr.status, sub: (pr.tags || []).slice(0, 2).join(' · ') });
      }
    }
    for (const fr of indexData?.friends || []) {
      const hay = `${fr.name} ${fr.tag} ${fr.description} ${fr.url}`.toLowerCase();
      if (hay.includes(q)) {
        hits.push({ kind: 'LINK', title: fr.name, path: `/friends/${fr.filename}`, date: fr.tag, sub: fr.description });
      }
    }

    // Merge Pagefind full-text body search (searches all 340k+ chars beyond 260-char excerpt)
      const pfHits = await searchPagefind(query, { limit: 20, markClass: 'term-match-mark' });
      let usedFullText = false;
      const hitByPath = new Map(hits.map((h) => [h.path, h]));
      if (pfHits && pfHits.length > 0) {
        for (const pf of pfHits) {
          if (pf.type === 'post') {
            const p = (indexData?.posts || []).find((it) => it.id === pf.slug);
            const path = p ? p.vfsPath : `/posts/${pf.slug}.md`;
            const existing = hitByPath.get(path);
            const snippetHtml = pf.excerptRaw ? sanitizePagefindExcerpt(pf.excerptRaw, 'term-match-mark') : '';
            if (existing) {
              if (!existing.snippetHtml && snippetHtml) existing.snippetHtml = snippetHtml;
              usedFullText = true;
            } else {
              const entry = {
                kind: 'POST',
                title: p?.title || pf.title,
                path,
                date: p?.date || pf.date,
                sub: p?.meta || pf.category,
                snippetHtml,
              };
              hits.push(entry);
              hitByPath.set(path, entry);
              usedFullText = true;
            }
          } else if (pf.type === 'log') {
            const l = (indexData?.logs || []).find((it) => it.id === pf.slug);
            const path = l ? l.vfsPath : `/logs/${pf.slug}.md`;
            const existing = hitByPath.get(path);
            const snippetHtml = pf.excerptRaw ? sanitizePagefindExcerpt(pf.excerptRaw, 'term-match-mark') : '';
            if (existing) {
              if (!existing.snippetHtml && snippetHtml) existing.snippetHtml = snippetHtml;
              usedFullText = true;
            } else {
              const entry = {
                kind: 'LOG',
                title: l?.title || pf.title,
                path,
                date: l?.date || pf.date,
                sub: l?.meta || '',
                snippetHtml,
              };
              hits.push(entry);
              hitByPath.set(path, entry);
              usedFullText = true;
            }
          }
        }
      }

      const top = hits.slice(0, 20);
      lastListed = top.map((h) => ({ path: h.path, type: 'file' }));

      if (!top.length) {
        return {
          ok: false,
          text: `search: no matches for "${query}"`,
          html: `<span class="text-[var(--term-muted)]">未命中 <span class="text-[var(--term-accent)]">"${esc(query)}"</span> — 可试试 <span class="text-[var(--term-accent)]">ren ${esc(query)}</span> 直接问五十铃怜</span>`,
        };
      }

      const plain = top.map((h, i) => `[${String(i + 1).padStart(2, '0')}] [${h.kind}] ${h.title}  (${h.path})`).join('\n');
      const rows = top
        .map((h, i) => {
          const num = String(i + 1).padStart(2, '0');
          return `<div class="py-1 border-b border-[var(--term-dim)]/50 last:border-b-0">
            <div class="flex items-baseline gap-2">
              <span class="text-[var(--term-muted)]/60 shrink-0">[${num}]</span>
              <span class="px-1 rounded text-[10px] font-bold bg-[rgba(var(--term-rgb),0.14)] text-[var(--term-accent)] shrink-0">${h.kind}</span>
              <button type="button" data-vfs-action="open" data-vfs-path="${escAttr(h.path)}" class="term-link-btn text-[var(--term-bright)] font-medium truncate">${highlightMatch(h.title, query)}</button>
              <span class="hidden sm:inline text-[11px] text-[var(--term-muted)] shrink-0 ml-auto tabular-nums">${esc(h.date)}</span>
            </div>
            <div class="pl-8 text-[11px] text-[var(--term-muted)]/85 truncate">${highlightMatch(h.path, query)}</div>
            ${h.snippetHtml ? `<div class="pl-8 mt-0.5 text-[11px] text-[var(--term-text)]/80 line-clamp-2 leading-snug">${h.snippetHtml}</div>` : ''}
          </div>`;
        })
        .join('');
      const foot = `<div class="text-[11px] text-[var(--term-muted)] pt-1">${usedFullText ? '全文' : ''}共命中 ${hits.length} 条${hits.length > 20 ? '（显示前 20 条）' : ''} · 点击打开，或敲 <span class="text-[var(--term-accent)]">open 1</span> / <span class="text-[var(--term-accent)]">dl 1</span></div>`;
      return { text: plain, html: `${rows}${foot}` };
  }

  // Pipeline grep when stdin is present
  if (op === 'grep' && stdin !== null) {
    const invert = args.includes('-v');
    const pattern = args.filter((a) => !a.startsWith('-')).join(' ');
    if (!pattern) return { text: stdin, html: `<pre class="whitespace-pre-wrap font-term text-xs">${esc(stdin)}</pre>` };
    const q = pattern.toLowerCase();
    const matched = String(stdin)
      .split('\n')
      .filter((line) => {
        const ok = line.toLowerCase().includes(q);
        return invert ? !ok : ok;
      });
    const text = matched.join('\n');
    return {
      text,
      html: matched.length
        ? `<pre class="whitespace-pre-wrap font-term text-xs">${matched.map((l) => highlightMatch(l, pattern)).join('\n')}</pre>`
        : `<span class="text-[var(--term-muted)]">(grep: 0 matches)</span>`,
    };
  }

  if (op === 'head') {
    const src = stdin !== null ? String(stdin) : '';
    const nArg = args.find((a) => /^-?\d+$/.test(a));
    const n = Math.max(1, Math.min(200, Math.abs(parseInt(nArg || '10', 10))));
    const text = src.split('\n').slice(0, n).join('\n');
    return { text, html: `<pre class="whitespace-pre-wrap font-term text-xs">${esc(text)}</pre>` };
  }

  if (op === 'wc') {
    const src = stdin !== null ? String(stdin) : '';
    const lines = src ? src.split('\n').length : 0;
    const words = src.trim() ? src.trim().split(/\s+/).length : 0;
    const bytes = new Blob([src]).size;
    const text = args.includes('-l') ? `${lines}` : `${lines} lines  ${words} words  ${bytes} bytes`;
    return { text, html: esc(text) };
  }

  if (op === 'base64') {
    const decode = args.includes('-d') || args.includes('--decode');
    const payload = args.filter((a) => a !== '-d' && a !== '--decode').join(' ') || (stdin ?? '');
    if (!payload.trim()) return { ok: false, text: 'usage: base64 [-d] <text>', html: `<span class="text-[var(--term-muted)]">usage: base64 [-d] &lt;text&gt;</span>` };
    try {
      const out = decode ? fromBase64(payload.trim()) : toBase64(payload);
      return { text: out, html: `<pre class="whitespace-pre-wrap break-all font-term text-xs text-[var(--term-bright)]">${esc(out)}</pre>` };
    } catch {
      return { ok: false, text: 'base64: invalid input', html: `<span class="text-[var(--term-err)]">base64: invalid base64 input</span>` };
    }
  }

  if (op === 'rot13') {
    const payload = args.join(' ') || (stdin ?? '');
    if (!payload.trim()) return { ok: false, text: 'usage: rot13 <text>', html: `<span class="text-[var(--term-muted)]">usage: rot13 &lt;text&gt;</span>` };
    const out = rot13(payload);
    return { text: out, html: `<pre class="whitespace-pre-wrap break-all font-term text-xs text-[var(--term-bright)]">${esc(out)}</pre>` };
  }

  if (op === 'rev') {
    const payload = args.join(' ') || (stdin ?? '');
    if (!payload) return { ok: false, text: 'usage: rev <text>', html: `<span class="text-[var(--term-muted)]">usage: rev &lt;text&gt;</span>` };
    const out = String(payload)
      .split('\n')
      .map((line) => Array.from(line).reverse().join(''))
      .join('\n');
    return { text: out, html: `<pre class="whitespace-pre-wrap break-all font-term text-xs text-[var(--term-bright)]">${esc(out)}</pre>` };
  }

  if (op === 'xxd') {
    const reverse = args.includes('-r');
    const payload = args.filter((a) => a !== '-r').join(' ') || (stdin ?? '');
    if (!payload) return { ok: false, text: 'usage: xxd [-r] <text>', html: `<span class="text-[var(--term-muted)]">usage: xxd [-r] &lt;text&gt;</span>` };
    try {
      const out = reverse ? fromHex(payload) : toHexDump(payload);
      return { text: out, html: `<pre class="whitespace-pre-wrap break-all font-term text-xs">${esc(out)}</pre>` };
    } catch {
      return { ok: false, text: 'xxd: invalid hex', html: `<span class="text-[var(--term-err)]">xxd: invalid hex string</span>` };
    }
  }

  if (op === 'cat') {
    const wantRaw = args.includes('--raw') || args.includes('-r');
    const targetArg = args.find((a) => !a.startsWith('-')) || '';
    if (!targetArg) {
      return { ok: false, text: 'usage: cat <file> [--raw]', html: `<span class="text-[var(--term-muted)]">用法：<span class="text-[var(--term-accent)]">cat &lt;文件|序号&gt; [--raw]</span></span>` };
    }
    if (/^flag(\.txt)?$/i.test(targetArg)) {
      const msg = `flag{t00k1_nice_try_check_ls_-a}  — 真正的隐藏关卡藏在 ls -a 里哦 :)`;
      return {
        text: msg,
        html: `<span class="text-[var(--term-accent)] font-bold">flag{t00k1_nice_try}</span> <span class="text-[var(--term-muted)]">— 真正的隐藏小关卡藏在 <span class="text-[var(--term-bright)]">ls -a</span> 里哦 :)</span>`,
      };
    }
    const resolved = resolveTarget(targetArg, false);
    if (resolved.error) {
      return { ok: false, text: `cat: ${resolved.error}`, html: `<span class="text-[var(--term-err)]">cat: ${esc(resolved.error)}</span>` };
    }
    const node = resolved.node;
    if (node.type === 'dir') {
      return { ok: false, text: `cat: ${node.name}: Is a directory`, html: `<span class="text-[var(--term-err)]">cat: ${esc(node.name)}: Is a directory</span>` };
    }
    if (node.kind === 'audio') {
      return {
        ok: false,
        text: `[binary audio] ${node.name}`,
        html: `<span class="text-[var(--term-muted)]">二进制音轨 <span class="text-[var(--term-bright)]">${esc(node.name)}</span> (${esc(node.title)}) — 可用 <span class="text-[var(--term-accent)]">play ${node.trackIndex + 1}</span> 播放或 <span class="text-[var(--term-accent)]">dl ${esc(node.name)}</span> 下载</span>`,
      };
    }
    if (node.kind === 'lrc' || ((node.kind === 'post' || node.kind === 'log') && (wantRaw || ctx.isPiped))) {
      try {
        const rawText = await fetchNodeRawText(node);
        const clipped = ctx.isPiped ? rawText : rawText.length > 6000 ? `${rawText.slice(0, 6000)}\n\n... [truncated, use download ${node.name} for full file]` : rawText;
        return {
          text: rawText,
          html: `<pre class="whitespace-pre-wrap break-words font-term text-xs leading-relaxed">${esc(clipped)}</pre>`,
        };
      } catch (e) {
        return { ok: false, text: `cat: failed to read ${node.name}`, html: `<span class="text-[var(--term-err)]">cat: 读取失败 (${esc(e?.message || 'network')})</span>` };
      }
    }
    if (node.kind === 'post' || node.kind === 'log') {
      const metaLines = [
        `# ${node.title}`,
        `Path : ${node.path}`,
        `Date : ${node.date}   Size : ${formatBytes(node.size)}`,
        `Cat  : ${node.meta}   Tags : ${(node.tags || []).join(', ') || '-'}`,
        '',
        node.desc || node.excerpt || '',
      ].join('\n');
      const html = `<div class="space-y-1.5">
        <div class="text-[var(--term-bright)] font-semibold">${esc(node.title)}</div>
        <div class="text-[11px] text-[var(--term-muted)]">${esc(node.path)} · ${esc(node.date)} · ${formatBytes(node.size)} · ${esc(node.meta)}</div>
        ${node.desc ? `<div class="text-[var(--term-text)]/90">${esc(node.desc)}</div>` : ''}
        ${node.excerpt && node.excerpt !== node.desc ? `<div class="text-[var(--term-muted)]/90 text-[11.5px] leading-relaxed">${esc(node.excerpt)}</div>` : ''}
        <div class="text-[11px] text-[var(--term-muted)] pt-1 flex flex-wrap gap-3">
          <button type="button" data-vfs-action="open" data-vfs-path="${escAttr(node.path)}" class="term-link-btn text-[var(--term-accent)]">[open 打开精装页]</button>
          <button type="button" data-vfs-action="download" data-vfs-path="${escAttr(node.path)}" class="term-link-btn text-[var(--term-accent)]">[download 下载 .md]</button>
          <button type="button" data-vfs-action="copy" data-vfs-path="${escAttr(node.path)}" class="term-link-btn text-[var(--term-accent)]">[copy 复制原文]</button>
        </div>
      </div>`;
      return { text: metaLines, html };
    }
    const content = node.content || '';
    return {
      text: content,
      html: `<pre class="whitespace-pre-wrap break-words font-term text-xs leading-relaxed">${esc(content)}</pre>`,
    };
  }

  if (op === 'open') {
    const arg = args[0] || '';
    if (!arg) {
      return { ok: false, text: 'usage: open <file|dir|index>', html: `<span class="text-[var(--term-muted)]">用法：<span class="text-[var(--term-accent)]">open &lt;文件|目录|序号&gt;</span></span>` };
    }
    const resolved = resolveTarget(arg, false);
    if (resolved.error) {
      return { ok: false, text: `open: ${resolved.error}`, html: `<span class="text-[var(--term-err)]">open: ${esc(resolved.error)}</span>` };
    }
    const node = resolved.node;
    if (node.kind === 'audio' && typeof node.trackIndex === 'number') {
      window.__SENRIZAN_BGM__?.playIndex?.(node.trackIndex);
      return { text: `playing ${node.title}`, html: `bgm: 正在播放 <span class="text-[var(--term-bright)]">${esc(node.title)}</span> ♪` };
    }
    if (node.externalUrl) {
      window.open(node.externalUrl, '_blank', 'noopener,noreferrer');
      return { text: `opened ${node.externalUrl}`, html: `已在新标签打开 <span class="text-[var(--term-bright)]">${esc(node.externalUrl)}</span>` };
    }
    const href = node.href || node.webHref;
    if (href) {
      navigate(href);
      return { text: `opening ${href}`, html: `opening <span class="text-[var(--term-bright)]">${esc(href)}</span> ...` };
    }
    return runStage(['cat', node.path], null, ctx);
  }

  if (op === 'download' || op === 'dl' || op === 'wget') {
    const arg = args[0] || '';
    const resolved = resolveCurrentOrArgFile(arg);
    if (resolved.missingArg) {
      return {
        ok: false,
        text: 'usage: download <file|index>',
        html: `<span class="text-[var(--term-muted)]">用法：<span class="text-[var(--term-accent)]">download &lt;文件|序号&gt;</span>（在文章页内直接敲 <span class="text-[var(--term-accent)]">download</span> 可直接下载当前文章）</span>`,
      };
    }
    if (resolved.error) {
      return { ok: false, text: `download: ${resolved.error}`, html: `<span class="text-[var(--term-err)]">download: ${esc(resolved.error)}</span>` };
    }
    const node = resolved.node;
    if (node.type === 'dir') {
      return { ok: false, text: `download: ${node.name} is a directory`, html: `<span class="text-[var(--term-err)]">download: ${esc(node.name)} 是目录，请指定具体文件</span>` };
    }

    const outEl = appendOutput(
      ctx.rawLineForStreaming,
      `<div class="text-[var(--term-muted)]">fetching <span class="text-[var(--term-bright)]">${esc(node.name)}</span> ...</div><div class="text-[var(--term-accent)]">[██░░░░░░░░]  20%</div>`,
      ctx.promptDir,
    );
    ctx.alreadyPrinted = true;

    try {
      let blob;
      if (node.rawUrl) {
        const res = await fetch(node.rawUrl);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        if (outEl) {
          outEl.innerHTML = `<div class="text-[var(--term-muted)]">fetching <span class="text-[var(--term-bright)]">${esc(node.name)}</span> ...</div><div class="text-[var(--term-accent)]">[███████░░░]  70%</div>`;
        }
        blob = await res.blob();
      } else {
        blob = new Blob([node.content || ''], { type: 'text/plain;charset=utf-8' });
      }

      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = node.downloadName || node.name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);

      if (outEl) {
        outEl.innerHTML = `<div class="text-[var(--term-bright)]">[██████████] 100%  ${esc(node.downloadName || node.name)} <span class="text-[var(--term-muted)]">(${formatBytes(blob.size)}) — saved</span></div>`;
      }
      scrollToBottom();
      return { silent: true, text: `downloaded ${node.name}` };
    } catch (e) {
      if (outEl) {
        outEl.innerHTML = `<span class="text-[var(--term-err)]">download: failed (${esc(e?.message || 'network')})</span>`;
      }
      return { ok: false, silent: true, text: 'download failed' };
    }
  }

  if (op === 'copy' || op === 'cp') {
    const arg = args[0] || '';
    const resolved = resolveCurrentOrArgFile(arg);
    if (resolved.missingArg) {
      return {
        ok: false,
        text: 'usage: copy <file|index>',
        html: `<span class="text-[var(--term-muted)]">用法：<span class="text-[var(--term-accent)]">copy &lt;文件|序号&gt;</span>（文章页内直接敲 <span class="text-[var(--term-accent)]">copy</span> 可一键复制当前全文 Markdown）</span>`,
      };
    }
    if (resolved.error || resolved.node.type === 'dir' || resolved.node.kind === 'audio') {
      const msg = resolved.error || `cannot copy binary/directory: ${resolved.node?.name}`;
      return { ok: false, text: `copy: ${msg}`, html: `<span class="text-[var(--term-err)]">copy: ${esc(msg)}</span>` };
    }
    try {
      const raw = await fetchNodeRawText(resolved.node);
      await navigator.clipboard.writeText(raw);
      const text = `copied ${resolved.node.name} (${formatBytes(new Blob([raw]).size)}) to clipboard`;
      return { text, html: `<span class="text-[var(--term-bright)]">✓ ${esc(text)}</span>` };
    } catch {
      return { ok: false, text: 'copy: clipboard unavailable', html: `<span class="text-[var(--term-err)]">copy: 剪贴板写入被浏览器拦截，请改用 download</span>` };
    }
  }

  if (op === 'theme') {
    const arg = (args[0] || '').toLowerCase();
    const nextPref =
      arg === 'light' || arg === 'dark' || arg === 'auto'
        ? arg
        : currentThemePref() === 'auto'
          ? 'light'
          : currentThemePref() === 'light'
            ? 'dark'
            : 'auto';
    const res = applyTheme(nextPref);
    const text = `theme -> ${res.pref.toUpperCase()} (${res.resolved})`;
    return { text, html: `theme: <span class="text-[var(--term-bright)]">${res.pref.toUpperCase()}</span> <span class="text-[var(--term-muted)]">(${res.resolved})</span>` };
  }

  if (op === 'bgm' || op === 'play') {
    const api = window.__SENRIZAN_BGM__;
    const sub = op === 'play' ? 'play' : (args[0] || 'toggle').toLowerCase();
    const rest = op === 'play' ? args.join(' ').trim() : args.slice(1).join(' ').trim();

    if (sub === 'list' || sub === 'ls') {
      const tracks = api?.list?.() || indexData?.bgm || [];
      const curIdx = api?.current?.()?.index ?? -1;
      const rows = tracks.map((t, i) => {
        const mark = i === curIdx ? '▶' : ' ';
        return `${mark} [${i + 1}] ${t.title} — ${t.artist}`;
      });
      const text = rows.join('\n') || '(no tracks)';
      return {
        text,
        html: `<div class="space-y-0.5">${tracks
          .map((t, i) => {
            const isCur = i === curIdx;
            return `<div class="${isCur ? 'text-[var(--term-bright)] font-semibold' : 'text-[var(--term-text)]'}">${isCur ? '▶' : '&nbsp;'} [${i + 1}] ${esc(t.title)} <span class="text-[var(--term-muted)]">— ${esc(t.artist)}</span></div>`;
          })
          .join('')}</div>`,
      };
    }

    if (sub === 'next' || sub === 'n') {
      if (api?.next) api.next();
      else document.getElementById('bgm-next')?.click();
      return { text: 'bgm: next track', html: 'bgm: 已切换至下一曲 ⏭' };
    }
    if (sub === 'prev' || sub === 'p') {
      if (api?.prev) api.prev();
      else document.getElementById('bgm-prev')?.click();
      return { text: 'bgm: previous track', html: 'bgm: 已切换至上一曲 ⏮' };
    }
    if (sub === 'pause' || sub === 'stop') {
      if (api?.pause) api.pause();
      return { text: 'bgm: paused', html: 'bgm: 已暂停播放 ❚❚' };
    }
    if (sub === 'play' || /^\d+$/.test(sub)) {
      const query = /^\d+$/.test(sub) ? sub : rest;
      const tracks = api?.list?.() || indexData?.bgm || [];
      if (!query) {
        if (api?.play) api.play();
        else document.getElementById('bgm-play-btn')?.click();
        return { text: 'bgm: playing', html: 'bgm: 开始播放 ♪' };
      }
      let targetIdx = -1;
      if (/^\d+$/.test(query)) {
        targetIdx = parseInt(query, 10) - 1;
      } else {
        const q = query.toLowerCase();
        targetIdx = tracks.findIndex((t) => `${t.title} ${t.artist} ${t.src || ''}`.toLowerCase().includes(q));
      }
      if (targetIdx >= 0 && targetIdx < tracks.length && api?.playIndex) {
        api.playIndex(targetIdx);
        const t = tracks[targetIdx];
        return {
          text: `bgm: playing ${t.title}`,
          html: `bgm: 正在播放 <span class="text-[var(--term-bright)]">[${targetIdx + 1}] ${esc(t.title)}</span> <span class="text-[var(--term-muted)]">— ${esc(t.artist)}</span> ♪`,
        };
      }
      return { ok: false, text: `bgm: track not found "${query}"`, html: `<span class="text-[var(--term-err)]">bgm: 未找到曲目 "${esc(query)}"，敲 bgm list 查看歌单</span>` };
    }

    if (api?.toggle) api.toggle();
    else document.getElementById('bgm-play-btn')?.click();
    return { text: 'bgm: toggled', html: 'bgm: 已切换播放/暂停 ♪' };
  }

  if (op === 'ren' || op === 'ask') {
    if (args[0] === '--mascot') {
      if (window.innerWidth < 768) {
        return {
          text: 'ren: mascot is desktop-only; ask directly in terminal!',
          html: `<span class="text-[var(--term-muted)]">手机端为了专注阅读隐藏了右下角看板娘，直接敲 <span class="text-[var(--term-accent)]">ren &lt;问题&gt;</span> 就可以在终端里和她聊哦 🍀</span>`,
        };
      }
      const promptText = args.slice(1).join(' ').trim();
      runCloseFx(() => {
        window.dispatchEvent(
          new CustomEvent('ren:ask', {
            detail: {
              prompt: promptText,
              pageTitle: document.title,
              autoSend: Boolean(promptText),
            },
          }),
        );
      });
      return { silent: true, text: '' };
    }

    const userPrompt = args.join(' ').trim();
    const pipedText = typeof stdin === 'string' ? stdin.trim() : '';
    const pendingQuote = !pipedText && pendingRenQuote ? pendingRenQuote : null;
    if (pendingQuote) pendingRenQuote = null;

    if (!userPrompt && !pipedText && !pendingQuote) {
      return {
        ok: false,
        text: 'usage: ren <question>  |  cat sm4.md | ren [question]',
        html: `<span class="text-[var(--term-muted)]">用法：<span class="text-[var(--term-accent)]">ren &lt;问题&gt;</span> 或管道 <span class="text-[var(--term-accent)]">cat sm4.md | ren 帮我总结核心流程</span></span>`,
      };
    }

    const finalPrompt = userPrompt || '请帮我总结并通俗解释这段内容的核心要点';
    let selection = '';
    let pageTitle = (document.querySelector('main h1')?.textContent || document.title || '').trim().slice(0, 120);
    if (pipedText) {
      const extracted = extractPipedDocContext(pipedText);
      selection = extracted.selection;
      if (extracted.pageTitle) pageTitle = extracted.pageTitle;
    } else if (pendingQuote) {
      selection = (pendingQuote.selection || '').trim().slice(0, 1450);
      if (pendingQuote.pageTitle) pageTitle = pendingQuote.pageTitle.trim().slice(0, 120);
    }

    ctx.alreadyPrinted = true;
    return await askRenInTerminal({
      prompt: finalPrompt,
      selection,
      pageTitle,
      cmdLabel: ctx.rawLineForStreaming,
      promptDir: ctx.promptDir,
    });
  }

  if (op === 'boot') {
    const modeRaw = args[0];
    const modeNum = modeRaw !== undefined && /^[0-3]$/.test(modeRaw) ? parseInt(modeRaw, 10) : undefined;
    runCloseFx(() => {
      if (typeof window.replaySenrizanLoader === 'function') {
        window.replaySenrizanLoader(modeNum);
      }
    });
    return { silent: true, text: '' };
  }

  if (op === 'submit') {
    const candidate = args.join(' ').trim();
    if (!candidate) {
      return { ok: false, text: 'usage: submit flag{...}', html: `<span class="text-[var(--term-muted)]">用法：<span class="text-[var(--term-accent)]">submit flag&#123;...&#125;</span></span>` };
    }
    if (await verifyCtfFlag(candidate)) {
      try {
        localStorage.setItem(CTF_STORAGE_KEY, '1');
      } catch {}
      window.dispatchEvent(
        new CustomEvent('ren:celebrate', {
          detail: {
            reply: '……哇！你、你居然把藏在终端里的隐藏 flag 给解出来啦！不愧是能看穿三巡先的高手呢，请收下这朵四叶草……🍀✨',
            mood: 'happy',
          },
        }),
      );
      return {
        text: `ACCEPTED: ${candidate}`,
        html: `<div class="inline-block rounded-md border border-[var(--term-accent)] bg-[rgba(var(--term-rgb),0.08)] px-3.5 py-2 shadow-[inset_0_0_0_2px_var(--term-bg),inset_0_0_0_3px_var(--term-dim)]">
          <div class="text-[var(--term-bright)] font-bold tracking-wide">✓ FLAG ACCEPTED // SENRIZAN MINI-CTF Lv.1</div>
          <div class="text-[var(--term-text)]/90 text-[11.5px] mt-0.5">「ここから先は、みんながくれた一巡先や」</div>
        </div>
        <div class="text-[11px] text-[var(--term-muted)] mt-1.5">已解锁 neofetch 彩蛋徽章 · 五十铃怜正在角落为你鼓掌 🍀</div>`,
      };
    }
    return {
      ok: false,
      text: 'wrong flag',
      html: `<span class="text-[var(--term-err)]">✗ Flag 不匹配</span> <span class="text-[var(--term-muted)]">— 提示：检查 <span class="text-[var(--term-accent)]">ls -a</span> 里的隐藏目录</span>`,
    };
  }

  if (op === 'neofetch') {
    const postsN = indexData?.posts?.length || 0;
    const logsN = indexData?.logs?.length || 0;
    const theme = document.documentElement.dataset.theme || 'light';
    const doppel = document.documentElement.dataset.renDoppel === 'true';
    const solved = isCtfSolved();
    const s = indexData?.site || {};
    const art = [
      '  _____ ___   ___  _    _ ',
      ' |_   _/ _ \\ / _ \\| | _/ |',
      '   | || | | | | | | |/ / |',
      '   | || |_| | |_| |   <| |',
      '   |_| \\___/ \\___/|_|\\_\\_|',
    ].join('\n');
    const info = [
      ['Host', 'tookiii.me (千里山中)'],
      ['Stack', 'Astro 7 · Tailwind 4 · React 19'],
      ['Mascot', `Isuzu Ren v5.1 (${s.modelId || 'gemini-4-helium'})`],
      ['Corpus', `${postsN} posts · ${logsN} logs · ${(indexData?.bgm || []).length} bgm`],
      ['Theme', `${theme.toUpperCase()}${doppel ? ' // DOPPEL' : ''}`],
      ['CWD', displayCwd(cwd)],
      ['CTF', solved ? 'SOLVED 🚩 (3 turns ahead)' : 'LOCKED (try ls -a)'],
    ];
    const plain = info.map(([k, v]) => `${k}: ${v}`).join('\n');
    const html = `<div class="flex flex-col sm:flex-row gap-4 py-1">
      <pre class="text-[var(--term-accent)] leading-tight text-[11px] select-none shrink-0">${esc(art)}</pre>
      <div class="space-y-0.5 text-xs">
        ${info
          .map(
            ([k, v]) =>
              `<div><span class="text-[var(--term-bright)] font-semibold">${esc(k.padEnd(7, ' '))}</span><span class="text-[var(--term-muted)]">: </span><span>${esc(v)}</span></div>`,
          )
          .join('')}
      </div>
    </div>`;
    return { text: plain, html };
  }

  if (op === 'sudo' || op === 'rm') {
    const text =
      op === 'sudo'
        ? 'tooki is not in the sudoers file. 五十铃怜已记入小本本。'
        : 'rm: cannot remove: 千里山中只读文件系统，禁止删库跑路。';
    return { ok: false, text, html: `<span class="text-[var(--term-warn)]">${esc(text)}</span>` };
  }

  return {
    ok: false,
    text: `command not found: ${op}`,
    html: `<span class="text-[var(--term-err)]">command not found: ${esc(op)}</span> <span class="text-[var(--term-muted)]">— 输入 <span class="text-[var(--term-accent)]">help</span> 查看可用指令</span>`,
  };
}

async function executeCommandLine(rawLine, echoCmd = true) {
  const line = String(rawLine || '').trim();
  if (!line) return;

  if (cmdHistory[cmdHistory.length - 1] !== line) {
    cmdHistory.push(line);
    if (cmdHistory.length > 60) cmdHistory.shift();
  }
  histCursor = cmdHistory.length;

  if (!vfsRoot) {
    await loadIndex();
  }

  const promptDirSnapshot = displayCwd(cwd);
  const chains = splitByOperator(line, '&&');
  let anyPrinted = false;

  for (const chainSeg of chains) {
    const pipes = splitByOperator(chainSeg, '|');
    let stdin = null;
    let lastRes = { text: '', html: '', silent: false };
    let chainFailed = false;

    for (let i = 0; i < pipes.length; i++) {
      const tokens = tokenize(pipes[i]);
      const ctx = {
        isPiped: i < pipes.length - 1,
        rawLineForStreaming: echoCmd && !anyPrinted ? line : null,
        promptDir: promptDirSnapshot,
        alreadyPrinted: false,
      };
      lastRes = await runStage(tokens, stdin, ctx);
      if (ctx.alreadyPrinted) anyPrinted = true;
      if (lastRes && lastRes.ok === false) {
        chainFailed = true;
        break;
      }
      stdin = lastRes.text ?? '';
    }

    if (!lastRes.silent) {
      const bodyHtml = lastRes.html !== undefined ? lastRes.html : lastRes.text ? `<pre class="whitespace-pre-wrap font-term text-xs">${esc(lastRes.text)}</pre>` : '';
      appendOutput(echoCmd && !anyPrinted ? line : null, bodyHtml, promptDirSnapshot);
      anyPrinted = true;
    }
    if (chainFailed) break;
  }
}

/* ==================== Smart Tab Autocomplete ==================== */

function commonPrefix(list) {
  if (!list.length) return '';
  let pref = list[0];
  for (let i = 1; i < list.length; i++) {
    while (pref && !list[i].startsWith(pref)) pref = pref.slice(0, -1);
  }
  return pref;
}

function handleTabComplete() {
  const { input } = getEls();
  if (!input) return;
  const val = input.value;
  const cursorAtEnd = input.selectionStart === val.length;
  if (!cursorAtEnd) return;

  const lastSepIdx = Math.max(val.lastIndexOf('&&'), val.lastIndexOf('|'));
  const prefixBeforeOp = lastSepIdx >= 0 ? val.slice(0, lastSepIdx + (val[lastSepIdx] === '&' ? 2 : 1)) : '';
  const activeSeg = lastSepIdx >= 0 ? val.slice(prefixBeforeOp.length) : val;
  const leadingSpace = activeSeg.match(/^\s*/)?.[0] || '';
  const trimmedLeft = activeSeg.slice(leadingSpace.length);

  const parts = trimmedLeft.split(/\s+/);
  const endsWithSpace = /\s$/.test(activeSeg);

  // Complete command name
  if (parts.length <= 1 && !endsWithSpace) {
    const frag = (parts[0] || '').toLowerCase();
    const hits = COMMAND_NAMES.filter((c) => c.startsWith(frag));
    if (hits.length === 1) {
      input.value = `${prefixBeforeOp}${leadingSpace}${hits[0]} `;
    } else if (hits.length > 1) {
      const cp = commonPrefix(hits);
      if (cp.length > frag.length) {
        input.value = `${prefixBeforeOp}${leadingSpace}${cp}`;
      } else {
        appendOutput(val, `<div class="text-[var(--term-muted)] flex flex-wrap gap-x-4 gap-y-1">${hits.map((h) => `<span>${esc(h)}</span>`).join('')}</div>`);
      }
    }
    return;
  }

  const cmd = parts[0].toLowerCase();
  const argFrag = endsWithSpace ? '' : parts[parts.length - 1];
  const beforeArg = endsWithSpace ? val : val.slice(0, val.length - argFrag.length);

  // Subcommand completions
  if (cmd === 'theme') {
    const opts = ['light', 'dark', 'auto'].filter((x) => x.startsWith(argFrag.toLowerCase()));
    if (opts.length === 1) input.value = `${beforeArg}${opts[0]}`;
    return;
  }
  if (cmd === 'bgm') {
    const opts = ['play', 'pause', 'next', 'prev', 'list'].filter((x) => x.startsWith(argFrag.toLowerCase()));
    if (opts.length === 1) input.value = `${beforeArg}${opts[0]} `;
    return;
  }
  if (cmd === 'boot') {
    const opts = ['0', '1', '2', '3'].filter((x) => x.startsWith(argFrag));
    if (opts.length === 1) input.value = `${beforeArg}${opts[0]}`;
    return;
  }

  // VFS path completion
  if (!vfsRoot) return;
  const slashIdx = argFrag.lastIndexOf('/');
  const dirText = slashIdx >= 0 ? argFrag.slice(0, slashIdx + 1) : '';
  const nameFrag = slashIdx >= 0 ? argFrag.slice(slashIdx + 1) : argFrag;
  const parentPath = dirText ? normalizePath(dirText, cwd) : cwd;
  const parentNode = getNode(parentPath);
  if (!parentNode || parentNode.type !== 'dir') return;

  const showHidden = nameFrag.startsWith('.');
  let kids = listChildren(parentNode, showHidden);
  if (cmd === 'cd') kids = kids.filter((k) => k.type === 'dir');

  const lowerFrag = nameFrag.toLowerCase();
  const matches = kids.filter((k) => k.name.toLowerCase().startsWith(lowerFrag));
  if (!matches.length) return;

  if (matches.length === 1) {
    const m = matches[0];
    const suffix = m.type === 'dir' ? '/' : ' ';
    input.value = `${beforeArg}${dirText}${m.name}${suffix}`;
  } else {
    const names = matches.map((m) => m.name);
    const cp = commonPrefix(names);
    if (cp.length > nameFrag.length) {
      input.value = `${beforeArg}${dirText}${cp}`;
    } else {
      appendOutput(
        val,
        `<div class="flex flex-wrap gap-x-4 gap-y-1">${matches
          .map((m) => `<span class="${m.type === 'dir' ? 'text-[var(--term-dir)]' : 'text-[var(--term-text)]'}">${esc(m.name)}${m.type === 'dir' ? '/' : ''}</span>`)
          .join('')}</div>`,
      );
    }
  }
}

/* ==================== Open / Close Public API ==================== */

function openPalette(originPt) {
  if (isOpen) return;
  triggerOrigin = originPt || null;
  syncCwdFromLocation(false);
  syncPrompt();
  loadIndex();
  runOpenFx();
}

function closePalette() {
  if (!isOpen && !isAnimating) return;
  runCloseFx();
}

function moodBadgeStyle(mood) {
  const m = String(mood || 'normal').toLowerCase();
  if (m === 'shy') return 'background:rgba(244,114,182,0.16);color:#f9a8d4;border:1px solid rgba(244,114,182,0.35)';
  if (m === 'doppel') return 'background:rgba(192,132,252,0.18);color:#d8b4fe;border:1px solid rgba(192,132,252,0.42)';
  if (m === 'sleepy') return 'background:rgba(56,189,248,0.16);color:#7dd3fc;border:1px solid rgba(56,189,248,0.35)';
  if (m === 'shock') return 'background:rgba(251,191,36,0.16);color:#fcd34d;border:1px solid rgba(251,191,36,0.35)';
  if (m === 'happy' || m === 'battle') return 'background:rgba(52,211,153,0.18);color:#6ee7b7;border:1px solid rgba(52,211,153,0.42)';
  return 'background:rgba(var(--term-rgb),0.14);color:var(--term-accent);border:1px solid rgba(var(--term-rgb),0.3)';
}

async function askRenInTerminal({ prompt, selection, pageTitle, cmdLabel, promptDir }) {
  const outEl = appendOutput(
    cmdLabel,
    `<div class="flex items-center gap-2 text-[var(--term-muted)]"><span class="px-1.5 py-0.5 rounded text-[10px] font-bold" style="${moodBadgeStyle('normal')}">[ren · thinking]</span><span>……正在翻笔记思考中...</span></div>`,
    promptDir || displayCwd(cwd),
  );

  let reply = '……那个、信号好像微微抖了一下，稍后再试一次好不好？🍀';
  let mood = 'normal';
  let ok = false;

  try {
    const res = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: prompt,
        context: {
          purity: 100,
          isDoppel: document.documentElement.dataset.renDoppel === 'true',
          isNight: new Date().getHours() >= 23 || new Date().getHours() < 6,
          action: 'chat',
          ...(selection ? { selection, pageTitle } : {}),
        },
      }),
    });

    if (res.status === 429) {
      mood = 'shy';
      reply = '……慢、慢一点啦，我刚说完上一句还有点喘不过气呢，稍等几秒再问我好不好？';
    } else if (res.ok) {
      const data = await res.json();
      reply = data?.reply || '……嗯，我有在认真听哦。';
      mood = data?.mood || 'normal';
      ok = true;
    }
  } catch {
    mood = 'normal';
    reply = '……那个、信号好像微微抖了一下，稍后再试一次好不好？🍀';
  }

  if (outEl && outEl.isConnected) {
    const chars = Array.from(String(reply));
    outEl.innerHTML = `<div class="leading-relaxed"><span class="inline-block mr-2 align-baseline px-1.5 py-0.5 rounded text-[10px] font-bold" style="${moodBadgeStyle(mood)}">[ren · ${esc(mood)}]</span><span class="ren-type-target text-[var(--term-text)] break-words"></span></div>`;
    const span = outEl.querySelector('.ren-type-target');
    if (span) {
      if (isReducedMotion() || chars.length <= 2) {
        span.textContent = reply;
        scrollToBottom();
      } else {
        await new Promise((resolve) => {
          let i = 0;
          function step() {
            if (!outEl.isConnected || !span.isConnected) {
              resolve();
              return;
            }
            i = Math.min(chars.length, i + (chars.length > 140 ? 2 : 1));
            span.textContent = chars.slice(0, i).join('');
            if (i % 8 === 0 || i === chars.length) scrollToBottom();
            if (i < chars.length) setTimeout(step, 16);
            else resolve();
          }
          step();
        });
      }
    }
  }

  return { ok, silent: true, text: reply };
}

function openRenInTerm(opts) {
  const detail = opts || {};
  const sel = String(detail.selection || '').trim().slice(0, 1450);
  const title = String(detail.pageTitle || document.title || '').trim().slice(0, 120);
  const prompt = String(detail.prompt || '').trim();
  openPalette();
  if (detail.autoSend) {
    setTimeout(() => {
      void askRenInTerminal({
        prompt: prompt || '怜，能帮我通俗解释一下这段话的核心意思吗？',
        selection: sel,
        pageTitle: title,
        cmdLabel: `ren ${prompt || '解释选中内容'}`,
        promptDir: displayCwd(cwd),
      });
    }, 180);
  } else {
    pendingRenQuote = sel ? { selection: sel, pageTitle: title } : null;
    if (sel) {
      const preview = sel.length > 90 ? `${sel.slice(0, 90)}…` : sel;
      appendOutput(
        null,
        `<div class="text-[11px] text-[var(--term-muted)]">[引用上下文] “${esc(preview)}” — 输入问题并回车即可问怜</div>`,
        displayCwd(cwd),
      );
    }
    const { input } = getEls();
    if (input) {
      input.value = 'ren ';
      requestAnimationFrame(() => input.setSelectionRange(input.value.length, input.value.length));
    }
  }
};



/* ==================== DOM Event Wiring ==================== */

function bindElements() {
  const { mask, win, input, screen, closeBtn, clearBtn, wideBtn } = getEls();
  if (!mask || mask.dataset.bound === '1') return;
  mask.dataset.bound = '1';

  mask.addEventListener('click', (e) => {
    if (e.target === mask) closePalette();
  });

  if (closeBtn) closeBtn.addEventListener('click', () => closePalette());
  if (clearBtn) {
    clearBtn.addEventListener('click', () => {
      const { log } = getEls();
      if (log) log.innerHTML = '';
      input?.focus({ preventScroll: true });
    });
  }
  if (wideBtn && win) {
    wideBtn.addEventListener('click', () => {
      win.classList.toggle('is-wide');
      input?.focus({ preventScroll: true });
    });
  }

  if (screen) {
    screen.addEventListener('click', (e) => {
      const btn = e.target instanceof Element ? e.target.closest('[data-vfs-action]') : null;
      if (btn) {
        const act = btn.getAttribute('data-vfs-action');
        const p = btn.getAttribute('data-vfs-path');
        if (act === 'cd' && p) {
          void executeCommandLine(`cd "${p}" && ls`, true);
        } else if (act === 'open' && p) {
          void executeCommandLine(`open "${p}"`, true);
        } else if (act === 'download' && p) {
          void executeCommandLine(`download "${p}"`, true);
        } else if (act === 'copy' && p) {
          void executeCommandLine(`copy "${p}"`, true);
        }
        input?.focus({ preventScroll: true });
        return;
      }
      // Clicking empty stdout focuses the prompt without ruining text selection
      const sel = window.getSelection();
      if (!sel || !sel.toString()) {
        input?.focus({ preventScroll: true });
      }
    });
  }

  if (input) {
    input.addEventListener('keydown', (e) => {
      if (e.isComposing) return;

      if (e.ctrlKey && e.key.toLowerCase() === 'l') {
        e.preventDefault();
        const { log } = getEls();
        if (log) log.innerHTML = '';
        return;
      }

      if (e.ctrlKey && e.key.toLowerCase() === 'c') {
        e.preventDefault();
        appendOutput(`${input.value}^C`, '');
        input.value = '';
        return;
      }

      if (e.key === 'Tab') {
        e.preventDefault();
        handleTabComplete();
        return;
      }

      if (e.key === 'ArrowUp') {
        e.preventDefault();
        if (cmdHistory.length) {
          histCursor = Math.max(0, histCursor - 1);
          input.value = cmdHistory[histCursor] || '';
          requestAnimationFrame(() => input.setSelectionRange(input.value.length, input.value.length));
        }
        return;
      }

      if (e.key === 'ArrowDown') {
        e.preventDefault();
        if (cmdHistory.length) {
          histCursor = Math.min(cmdHistory.length, histCursor + 1);
          input.value = cmdHistory[histCursor] || '';
          requestAnimationFrame(() => input.setSelectionRange(input.value.length, input.value.length));
        }
        return;
      }

      if (e.key === 'Enter') {
        e.preventDefault();
        const raw = input.value;
        input.value = '';
        if (!raw.trim()) {
          appendOutput('', '');
          return;
        }
        void executeCommandLine(raw, true);
      }
    });
  }
}

export function initTerminalEngine() {
  if (_termInitialized) return;
  _termInitialized = true;
  _termModuleOpen = () => isOpen || isAnimating;
  bindElements();
  syncCwdFromLocation(false);
  document.addEventListener('astro:page-load', () => {
    bindElements();
    syncCwdFromLocation(false);
  });
}

export function isTerminalOpen() {
  return _termModuleOpen();
}

export { openPalette, closePalette, loadIndex as preloadIndex, openRenInTerm };
