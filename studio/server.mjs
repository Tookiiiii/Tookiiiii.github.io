#!/usr/bin/env node
/**
 * 千里山中 // 单仓直改本地控制台服务（仅监听 127.0.0.1，绝不进入 Vercel 生产构建）
 * 功能：
 *  - 直接读写本仓库的 src/data/{site,friends,projects}.json
 *  - 直接读写本仓库的 src/content/posts/*.md 与 src/content/logs/*.md
 *  - 上传图片自动经 sharp 压缩为轻量 WebP 至 public/media/，上传音频/歌词至 public/audio/
 *  - 一键本地构建预检 + 一键 git add / commit / push 推送至 GitHub（实时同步 tookiii.me）
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, execSync, spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { renderSafeMarkdownBlocks } from '../scripts/markdown-safety.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const PORT = Number(process.env.STUDIO_PORT || 4322);
const HOST = '127.0.0.1';

const PATHS = {
  site: path.join(ROOT, 'src/data/site.json'),
  friends: path.join(ROOT, 'src/data/friends.json'),
  projects: path.join(ROOT, 'src/data/projects.json'),
  posts: path.join(ROOT, 'src/content/posts'),
  logs: path.join(ROOT, 'src/content/logs'),
  media: path.join(ROOT, 'public/media'),
  audio: path.join(ROOT, 'public/audio'),
  img: path.join(ROOT, 'public/img'),
  renLive: path.join(ROOT, 'public/ren-live'),
  publicDir: path.join(ROOT, 'public'),
  katexDist: path.join(ROOT, 'node_modules/katex/dist'),
  ui: path.join(__dirname, 'index.html'),
};

fs.mkdirSync(PATHS.posts, { recursive: true });
fs.mkdirSync(PATHS.logs, { recursive: true });
fs.mkdirSync(PATHS.media, { recursive: true });
fs.mkdirSync(PATHS.audio, { recursive: true });
fs.mkdirSync(PATHS.img, { recursive: true });

// =========================================================
// Simple, rock-solid Frontmatter parser & serializer
// =========================================================
function parseFrontmatter(raw) {
  const m = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!m) return { data: {}, body: raw };
  const yaml = m[1];
  const body = m[2];
  const data = {};
  const lines = yaml.split(/\r?\n/);

  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim() || line.trim().startsWith('#')) {
      i++;
      continue;
    }
    const kv = line.match(/^([a-zA-Z0-9_]+):\s*(.*)$/);
    if (!kv) {
      i++;
      continue;
    }
    const key = kv[1];
    let val = kv[2].trim();

    // Multi-line block array (e.g. photos: \n  - src: ... \n    caption: ...)
    if (val === '') {
      const arr = [];
      i++;
      while (i < lines.length && (/^\s+-\s/.test(lines[i]) || /^\s{4,}/.test(lines[i]))) {
        const itemLine = lines[i];
        const objStart = itemLine.match(/^\s+-\s+([a-zA-Z0-9_]+):\s*(.*)$/);
        if (objStart) {
          const obj = {};
          obj[objStart[1]] = parseScalar(objStart[2]);
          i++;
          while (i < lines.length && /^\s{4,}([a-zA-Z0-9_]+):\s*(.*)$/.test(lines[i])) {
            const sub = lines[i].match(/^\s{4,}([a-zA-Z0-9_]+):\s*(.*)$/);
            if (sub) obj[sub[1]] = parseScalar(sub[2]);
            i++;
          }
          arr.push(obj);
        } else {
          const simple = itemLine.match(/^\s+-\s+(.*)$/);
          if (simple) arr.push(parseScalar(simple[1]));
          i++;
        }
      }
      data[key] = arr;
      continue;
    }

    data[key] = parseScalar(val);
    i++;
  }
  return { data, body };
}

function parseScalar(v) {
  const s = v.trim();
  if (s === 'true') return true;
  if (s === 'false') return false;
  if (/^-?\d+(?:\.\d+)?$/.test(s)) return Number(s);
  if (s === '[]') return [];
  if (s.startsWith('[') && s.endsWith(']')) {
    try {
      return JSON.parse(s);
    } catch {
      return s
        .slice(1, -1)
        .split(',')
        .map((x) => parseScalar(x))
        .filter(Boolean);
    }
  }
  if ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith("'") && s.endsWith("'"))) {
    try {
      if (s.startsWith('"')) return JSON.parse(s);
    } catch {}
    return s.slice(1, -1);
  }
  return s;
}

function serializeFrontmatter(data, body) {
  const lines = ['---'];
  for (const [k, v] of Object.entries(data)) {
    if (v === undefined || v === null) continue;
    if (typeof v === 'boolean' || typeof v === 'number') {
      lines.push(`${k}: ${v}`);
    } else if (Array.isArray(v)) {
      if (v.length === 0) {
        lines.push(`${k}: []`);
      } else if (typeof v[0] === 'object' && v[0] !== null) {
        lines.push(`${k}:`);
        for (const item of v) {
          const entries = Object.entries(item).filter(([, iv]) => iv !== undefined && iv !== '');
          entries.forEach(([ik, iv], idx) => {
            lines.push(`${idx === 0 ? '  - ' : '    '}${ik}: ${JSON.stringify(String(iv))}`);
          });
        }
      } else {
        lines.push(`${k}: ${JSON.stringify(v)}`);
      }
    } else {
      lines.push(`${k}: ${JSON.stringify(String(v))}`);
    }
  }
  lines.push('---', '');
  return lines.join('\n') + String(body || '').replace(/\r\n/g, '\n').trim() + '\n';
}

function safeSlug(input) {
  const cleaned = String(input || '')
    .trim()
    .toLowerCase()
    .replace(/\.mdx?$/, '')
    .replace(/[^a-z0-9\u4e00-\u9fa5_-]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return cleaned || `entry-${Date.now()}`;
}

function listCollection(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((f) => f.endsWith('.md') || f.endsWith('.mdx'))
    .map((file) => {
      const raw = fs.readFileSync(path.join(dir, file), 'utf8');
      const { data, body } = parseFrontmatter(raw);
      return {
        slug: file.replace(/\.mdx?$/, ''),
        file,
        data,
        body,
      };
    })
    .sort((a, b) => String(b.data.date || '').localeCompare(String(a.data.date || '')));
}

function sendJson(res, obj, status = 200) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(obj));
}

function readJsonBody(req, maxBytes = 35 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', (c) => {
      total += c.length;
      if (total > maxBytes) {
        reject(new Error('Payload too large'));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => {
      try {
        const text = Buffer.concat(chunks).toString('utf8');
        resolve(text ? JSON.parse(text) : {});
      } catch (e) {
        reject(e);
      }
    });
    req.on('error', reject);
  });
}

function runCmd(cmd) {
  return execSync(cmd, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
}

function getGitInfo() {
  try {
    const inside = runCmd('git rev-parse --is-inside-work-tree');
    if (inside !== 'true') return { isRepo: false };
    const branch = runCmd('git rev-parse --abbrev-ref HEAD');
    let remote = '';
    try {
      remote = runCmd('git remote get-url origin');
    } catch {}
    const statusRaw = runCmd('git status --porcelain');
    const files = statusRaw ? statusRaw.split(/\r?\n/).filter(Boolean) : [];
    let lastCommit = '';
    let recentCommits = [];
    let diffStat = '';
    try {
      lastCommit = runCmd('git log -1 --pretty=format:"%h · %s (%cr)"');
      const hist = runCmd('git log -8 --date=format:"%m-%d %H:%M" --pretty=format:"%h | %ad | %s"');
      recentCommits = hist ? hist.split(/\r?\n/).filter(Boolean) : [];
    } catch {}
    try {
      diffStat = runCmd('git diff --stat');
    } catch {}
    return { isRepo: true, branch, remote, files, lastCommit, recentCommits, diffStat };
  } catch {
    return {
      isRepo: false,
      branch: '',
      remote: '',
      files: [],
      lastCommit: '当前目录尚未初始化 Git（替换进 Tookiiiii.github.io 仓库后即可一键推送！）',
      recentCommits: [],
      diffStat: '',
    };
  }
}

function listMediaWithRefs(posts, logs, site) {
  if (!fs.existsSync(PATHS.media)) return [];
  // Build searchable reference table across all posts, logs, and site.json
  const sources = [];
  for (const p of posts) {
    sources.push({ label: `文章: ${p.data.title || p.slug}`, text: JSON.stringify(p.data) + '\n' + p.body });
  }
  for (const l of logs) {
    sources.push({ label: `纪录: ${l.data.title || l.slug}`, text: JSON.stringify(l.data) + '\n' + l.body });
  }
  sources.push({ label: '站点配置', text: JSON.stringify(site) });

  return fs
    .readdirSync(PATHS.media)
    .filter((f) => /\.(webp|png|jpe?g|gif|svg|avif)$/i.test(f))
    .map((file) => {
      const full = path.join(PATHS.media, file);
      const st = fs.statSync(full);
      const url = `/media/${file}`;
      const encodedUrl = `/media/${encodeURIComponent(file)}`;
      const refs = sources
        .filter((s) => s.text.includes(url) || (encodedUrl !== url && s.text.includes(encodedUrl)))
        .map((s) => s.label);
      return {
        file,
        url,
        sizeKb: Number((st.size / 1024).toFixed(1)),
        mtime: st.mtimeMs,
        refs,
      };
    })
    .sort((a, b) => b.mtime - a.mtime);
}

function getRenLiveStats() {
  if (!fs.existsSync(PATHS.renLive)) return { totalKb: 0, files: [] };
  const files = fs
    .readdirSync(PATHS.renLive)
    .sort()
    .map((f) => {
      const kb = Number((fs.statSync(path.join(PATHS.renLive, f)).size / 1024).toFixed(1));
      return { file: f, sizeKb: kb };
    });
  const totalKb = Number(files.reduce((acc, x) => acc + x.sizeKb, 0).toFixed(1));
  return { totalKb, files };
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.mp3': 'audio/mpeg',
  '.lrc': 'text/plain; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ttf': 'font/ttf',
};

function isAllowedStudioOrigin(req) {
  const secFetchSite = String(req.headers['sec-fetch-site'] || '').toLowerCase();
  if (secFetchSite === 'cross-site') return false;
  const rawOrigin = String(req.headers.origin || req.headers.referer || '').trim();
  if (!rawOrigin) return true;
  try {
    const h = new URL(rawOrigin).hostname.toLowerCase();
    return h === '127.0.0.1' || h === 'localhost' || h === '::1' || h === '[::1]';
  } catch {
    return false;
  }
}

const ALLOWED_AUDIO_EXTS = new Set(['.mp3', '.wav', '.flac', '.ogg', '.m4a', '.lrc']);

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || '/', `http://${HOST}:${PORT}`);
  let pathname;
  try {
    pathname = decodeURIComponent(url.pathname);
  } catch {
    return sendJson(res, { error: 'Invalid URL encoding' }, 400);
  }

  if (['POST', 'PUT', 'DELETE'].includes(req.method || '') && !isAllowedStudioOrigin(req)) {
    return sendJson(res, { error: 'Forbidden cross-origin request' }, 403);
  }

  try {
    // 1. Studio Frontend UI
    if (req.method === 'GET' && pathname === '/') {
      const html = fs.readFileSync(PATHS.ui, 'utf8');
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(html);
      return;
    }

    // 2. Serve local KaTeX dist assets for Studio preview (strictly sandboxed)
    if (req.method === 'GET' && pathname.startsWith('/__studio/katex/')) {
      const relKatex = pathname.slice('/__studio/katex/'.length);
      if (relKatex.includes('..') || relKatex.includes('\\')) {
        res.writeHead(403);
        res.end('Forbidden');
        return;
      }
      const candidate = path.resolve(PATHS.katexDist, relKatex);
      if (candidate.startsWith(PATHS.katexDist + path.sep) && fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
        const ext = path.extname(candidate).toLowerCase();
        res.writeHead(200, {
          'Content-Type': MIME[ext] || 'application/octet-stream',
          'X-Content-Type-Options': 'nosniff',
        });
        fs.createReadStream(candidate).pipe(res);
        return;
      }
      res.writeHead(404);
      res.end('Not found');
      return;
    }

    // 2b. Serve local public/* previews inside Studio
    if (req.method === 'GET' && !pathname.startsWith('/api/')) {
      const candidate = path.resolve(PATHS.publicDir, pathname.replace(/^\/+/, ''));
      if (candidate.startsWith(PATHS.publicDir + path.sep) && fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
        const ext = path.extname(candidate).toLowerCase();
        res.writeHead(200, {
          'Content-Type': MIME[ext] || 'application/octet-stream',
          'X-Content-Type-Options': 'nosniff',
        });
        fs.createReadStream(candidate).pipe(res);
        return;
      }
    }

    // 3. Read all studio state
    if (req.method === 'GET' && pathname === '/api/state') {
      const site = JSON.parse(fs.readFileSync(PATHS.site, 'utf8'));
      const friends = JSON.parse(fs.readFileSync(PATHS.friends, 'utf8'));
      const projects = JSON.parse(fs.readFileSync(PATHS.projects, 'utf8'));
      const posts = listCollection(PATHS.posts);
      const logs = listCollection(PATHS.logs);
      const media = listMediaWithRefs(posts, logs, site);
      const renLive = getRenLiveStats();
      const git = getGitInfo();
      return sendJson(res, { site, friends, projects, posts, logs, media, renLive, git });
    }

    // 3b. Delete an unused/selected media file safely inside public/media/
    if (req.method === 'DELETE' && pathname.startsWith('/api/media/')) {
      const file = path.basename(pathname.slice('/api/media/'.length));
      if (!file || file.includes('..') || file.includes('/') || file.includes('\\')) {
        return sendJson(res, { error: 'Invalid media filename' }, 400);
      }
      const target = path.resolve(PATHS.media, file);
      if (!target.startsWith(PATHS.media + path.sep) || !fs.existsSync(target)) {
        return sendJson(res, { error: 'Media file not found' }, 404);
      }
      fs.unlinkSync(target);
      return sendJson(res, { ok: true, file });
    }

    // 4. Save site.json / friends.json / projects.json
    if (req.method === 'POST' && pathname === '/api/site') {
      const body = await readJsonBody(req);
      fs.writeFileSync(PATHS.site, JSON.stringify(body, null, 2) + '\n', 'utf8');
      return sendJson(res, { ok: true });
    }
    if (req.method === 'POST' && pathname === '/api/friends') {
      const body = await readJsonBody(req);
      fs.writeFileSync(PATHS.friends, JSON.stringify(body, null, 2) + '\n', 'utf8');
      return sendJson(res, { ok: true });
    }
    if (req.method === 'POST' && pathname === '/api/projects') {
      const body = await readJsonBody(req);
      fs.writeFileSync(PATHS.projects, JSON.stringify(body, null, 2) + '\n', 'utf8');
      return sendJson(res, { ok: true });
    }

    function resolveExistingEntryPath(dir, slug) {
      const clean = safeSlug(slug);
      for (const ext of ['.md', '.mdx']) {
        const candidate = path.join(dir, `${clean}${ext}`);
        if (fs.existsSync(candidate)) return candidate;
      }
      return null;
    }

    // 5. Save or delete posts / logs
    if (req.method === 'POST' && (pathname === '/api/posts' || pathname === '/api/logs')) {
      const dir = pathname === '/api/posts' ? PATHS.posts : PATHS.logs;
      const { slug, originalSlug, data, body } = await readJsonBody(req);
      const nextSlug = safeSlug(slug || data?.title);
      const oldFile = originalSlug ? resolveExistingEntryPath(dir, originalSlug) : null;
      const existingNext = resolveExistingEntryPath(dir, nextSlug);
      if (existingNext && (!oldFile || path.resolve(existingNext) !== path.resolve(oldFile))) {
        return sendJson(
          res,
          { error: `Slug "${nextSlug}" 已存在，请更换 Slug 后再保存，避免覆盖现有内容` },
          409,
        );
      }
      const ext = oldFile ? path.extname(oldFile) : '.md';
      const target = path.join(dir, `${nextSlug}${ext}`);
      fs.writeFileSync(target, serializeFrontmatter(data || {}, body || ''), 'utf8');
      if (oldFile && path.resolve(oldFile) !== path.resolve(target) && fs.existsSync(oldFile)) {
        fs.unlinkSync(oldFile);
      }
      return sendJson(res, { ok: true, slug: nextSlug });
    }

    if (req.method === 'DELETE' && (pathname.startsWith('/api/posts/') || pathname.startsWith('/api/logs/'))) {
      const isPost = pathname.startsWith('/api/posts/');
      const dir = isPost ? PATHS.posts : PATHS.logs;
      const target = resolveExistingEntryPath(dir, pathname.split('/').pop());
      if (target && fs.existsSync(target)) fs.unlinkSync(target);
      return sendJson(res, { ok: true });
    }

    // 6. Upload image (auto-compress to WebP with sharp!) or favicon/avatar or audio/lrc
    if (req.method === 'POST' && pathname === '/api/upload') {
      const { filename, dataBase64, kind } = await readJsonBody(req, 45 * 1024 * 1024);
      if (!dataBase64) return sendJson(res, { error: 'Missing file data' }, 400);
      const buf = Buffer.from(dataBase64.replace(/^data:[^;]+;base64,/, ''), 'base64');
      const stamp = new Date().toISOString().replace(/[-:T.Z]/g, '').slice(0, 14);
      const base = safeSlug(path.parse(filename || 'asset').name);

      if (kind === 'favicon') {
        await sharp(buf).resize(128, 128, { fit: 'cover' }).png().toFile(path.join(PATHS.publicDir, 'favicon.png'));
        return sendJson(res, { ok: true, url: `/favicon.png?v=${stamp}` });
      }
      if (kind === 'avatar') {
        const out = path.join(PATHS.img, `avatar-${stamp}.webp`);
        await sharp(buf).resize(400, 400, { fit: 'cover' }).webp({ quality: 86 }).toFile(out);
        return sendJson(res, { ok: true, url: `/img/avatar-${stamp}.webp` });
      }
      if (kind === 'audio') {
        const ext = path.extname(filename || '.mp3').toLowerCase() || '.mp3';
        if (!ALLOWED_AUDIO_EXTS.has(ext)) {
          return sendJson(res, { error: `不支持的音频/歌词后缀: ${ext}` }, 400);
        }
        const outName = `${base}${ext}`;
        fs.writeFileSync(path.join(PATHS.audio, outName), buf);
        return sendJson(res, { ok: true, url: `/audio/${outName}` });
      }

      // Default: compress content/album image cleanly into public/media/*.webp
      const outName = `${stamp}-${base}.webp`;
      const outPath = path.join(PATHS.media, outName);
      await sharp(buf)
        .resize({ width: 1600, withoutEnlargement: true })
        .webp({ quality: 83 })
        .toFile(outPath);
      const kb = (fs.statSync(outPath).size / 1024).toFixed(1);
      return sendJson(res, { ok: true, url: `/media/${outName}`, sizeKb: kb });
    }

    // 6b. Astro-identical XSS-safe Markdown block preview rendering
    if (req.method === 'POST' && pathname === '/api/render-blocks') {
      const { blocks } = await readJsonBody(req, 5 * 1024 * 1024);
      if (!Array.isArray(blocks) || blocks.length > 500) {
        return sendJson(res, { error: 'Invalid blocks payload (max 500)' }, 400);
      }
      const html = await renderSafeMarkdownBlocks(blocks);
      return sendJson(res, { ok: true, html });
    }

    // 6c. Fast automated Markdown formatting lint (lint-content.mjs)
    if (req.method === 'POST' && pathname === '/api/lint') {
      try {
        const out = execFileSync(process.execPath, ['scripts/lint-content.mjs'], {
          cwd: ROOT,
          encoding: 'utf8',
          stdio: ['ignore', 'pipe', 'pipe'],
        }).trim();
        return sendJson(res, { ok: true, output: out });
      } catch (e) {
        const out = `${e.stdout || ''}\n${e.stderr || e.message}`.trim();
        return sendJson(res, { ok: false, output: out }, 400);
      }
    }

    // 7. Git Status, Local Build Check & Direct One-Click Push to GitHub
    if (req.method === 'GET' && pathname === '/api/git/status') {
      return sendJson(res, getGitInfo());
    }

    if (req.method === 'POST' && pathname === '/api/git/build-check') {
      const logs = [];
      try {
        logs.push('$ node scripts/lint-content.mjs');
        logs.push(execFileSync(process.execPath, ['scripts/lint-content.mjs'], { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim());
        logs.push('\n$ npx astro check');
        logs.push(runCmd('npx astro check'));
        logs.push('\n$ npm run build');
        logs.push(runCmd('npm run build'));
        // Clean only dist/ and .vercel/ (NEVER touch .astro/ content cache!)
        for (const tmp of ['dist', '.vercel']) {
          const p = path.join(ROOT, tmp);
          if (fs.existsSync(p)) fs.rmSync(p, { recursive: true, force: true });
        }
        logs.push('\n✓ 预检通过，已自动清理临时 dist/ 与 .vercel/ 目录（保留 .astro/ 缓存）');
        return sendJson(res, { ok: true, output: logs.join('\n') });
      } catch (e) {
        logs.push(`\n❌ 预检失败:\n${e.stdout || ''}\n${e.stderr || e.message}`);
        return sendJson(res, { ok: false, output: logs.join('\n') }, 500);
      }
    }

    if (req.method === 'POST' && pathname === '/api/git/push') {
      const { message } = await readJsonBody(req);
      const git = getGitInfo();
      if (!git.isRepo) {
        return sendJson(
          res,
          { ok: false, output: '当前目录还不是 Git 仓库，替换进原 Tookiiiii.github.io 仓库后即可直接推送到 GitHub！' },
          400,
        );
      }
      const now = new Date();
      const pad2 = (n) => String(n).padStart(2, '0');
      const localStamp = `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())} ${pad2(now.getHours())}:${pad2(now.getMinutes())}`;
      const commitMsg =
        String(message || '').trim() || `update: ${localStamp}`;
      const logs = [];
      try {
        try {
          const lintOut = execFileSync(process.execPath, ['scripts/lint-content.mjs'], {
            cwd: ROOT,
            encoding: 'utf8',
            stdio: ['ignore', 'pipe', 'pipe'],
          }).trim();
          logs.push(`$ node scripts/lint-content.mjs\n${lintOut}`);
        } catch (le) {
          logs.push(`$ node scripts/lint-content.mjs\n${le.stdout || ''}\n${le.stderr || le.message}`);
          return sendJson(res, { ok: false, output: logs.join('\n'), git: getGitInfo() }, 400);
        }
        execFileSync('git', ['add', '-A'], { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
        logs.push('$ git add -A  ✓');
        const st = execFileSync('git', ['status', '--porcelain'], { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
        if (st) {
          const commitOut = execFileSync('git', ['commit', '-m', commitMsg], { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
          logs.push(`$ git commit -m ${JSON.stringify(commitMsg)}\n${commitOut}`);
        } else {
          logs.push('工作区无新改动，尝试直接同步远程...');
        }
        const pushOut = execFileSync('git', ['push'], { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
        logs.push(`$ git push\n${pushOut || 'Everything pushed cleanly!'}`);
        logs.push('\n✅ 已直推 GitHub！Vercel 正在自动构建并更新 https://tookiii.me');
        return sendJson(res, { ok: true, output: logs.join('\n'), git: getGitInfo() });
      } catch (e) {
        logs.push(`\n❌ 执行失败:\n${e.stdout || ''}\n${e.stderr || e.message}`);
        return sendJson(res, { ok: false, output: logs.join('\n'), git: getGitInfo() }, 500);
      }
    }

    res.writeHead(404);
    res.end('Not found');
  } catch (err) {
    sendJson(res, { error: err instanceof Error ? err.message : String(err) }, 500);
  }
});

server.listen(PORT, HOST, () => {
  console.log('');
  console.log('╔══════════════════════════════════════════════════════════╗');
  console.log('║  千里山中 // T00k1 本地直改博客控制台 已启动！            ║');
  console.log(`║  控制台地址 : http://${HOST}:${PORT}                    ║`);
  console.log('║  本地预览   : http://127.0.0.1:4321 (可同时运行 npm dev)  ║');
  console.log('║  特性       : 仅本机可访问 · 直接修改文件 · 一键推 GitHub ║');
  console.log('╚══════════════════════════════════════════════════════════╝');
  console.log('');
  if (process.argv.includes('--open')) {
    const studioUrl = `http://${HOST}:${PORT}`;
    try {
      if (process.platform === 'win32') {
        spawn('cmd', ['/c', 'start', '', studioUrl], { detached: true, stdio: 'ignore' }).unref();
      } else if (process.platform === 'darwin') {
        spawn('open', [studioUrl], { detached: true, stdio: 'ignore' }).unref();
      } else {
        spawn('xdg-open', [studioUrl], { detached: true, stdio: 'ignore' }).unref();
      }
    } catch {}
  }
});

// Optional: if invoked with --with-dev, also spawn astro dev automatically
if (process.argv.includes('--with-dev')) {
  const astroPkg = JSON.parse(
    fs.readFileSync(path.join(ROOT, 'node_modules', 'astro', 'package.json'), 'utf8'),
  );
  const binRel = typeof astroPkg.bin === 'string' ? astroPkg.bin : astroPkg.bin.astro;
  const astroBin = path.join(ROOT, 'node_modules', 'astro', binRel);
  const child = spawn(process.execPath, [astroBin, 'dev', '--port', '4321', '--host', '127.0.0.1'], {
    cwd: ROOT,
    stdio: 'inherit',
  });
  process.on('SIGINT', () => {
    child.kill();
    process.exit(0);
  });
}
