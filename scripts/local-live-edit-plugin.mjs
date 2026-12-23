/**
 * 千里山中 // Dev-Only On-Page Live Editor Backend & AST Line Mapper
 *
 * 仅在 `astro dev` 本地开发态挂载：
 *  1. remarkDevSourceLines / rehypeDevSourceLines：把每个顶级 Markdown 块在正文里的精确 1-based 起止行号
 *     (data-md-start / data-md-end / data-md-type) 注入到渲染出的真实 DOM 节点上。
 *  2. localLiveEditVitePlugin：仅监听 127.0.0.1 / ::1 的开发中间件 `/__local_edit/*`，
 *     直接在真实预览网页里支持按行号无损修改 .md、修改 Frontmatter、粘图压缩 WebP、以及一键 git push。
 *  3. `astro build` 生产构建中完全不加载，零字节进入 Vercel 线上站点。
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, execSync } from 'node:child_process';
import sharp from 'sharp';

const ROOT = process.cwd();
const COLLECTIONS = {
  posts: path.join(ROOT, 'src', 'content', 'posts'),
  logs: path.join(ROOT, 'src', 'content', 'logs'),
};
const MEDIA_DIR = path.join(ROOT, 'public', 'media');

/**
 * Remark 插件：给所有顶级 Markdown AST 节点打上精确正文行号
 */
export function remarkDevSourceLines() {
  return (tree) => {
    if (!tree || !Array.isArray(tree.children)) return;
    for (const node of tree.children) {
      const start = node?.position?.start?.line;
      const end = node?.position?.end?.line;
      if (!start || !end) continue;
      node.data = node.data || {};
      node.data.hProperties = {
        ...(node.data.hProperties || {}),
        'data-md-start': String(start),
        'data-md-end': String(end),
        'data-md-type': String(node.type || 'block'),
      };
    }
  };
}

/**
 * Rehype 插件：兜底补齐经过 Shiki / KaTeX 等转换后仍保留 position 的顶级元素行号
 */
export function rehypeDevSourceLines() {
  return (tree) => {
    if (!tree || !Array.isArray(tree.children)) return;
    for (const node of tree.children) {
      if (!node || node.type !== 'element') continue;
      node.properties = node.properties || {};
      if (node.properties['data-md-start'] || node.properties.dataMdStart) continue;
      const start = node?.position?.start?.line;
      const end = node?.position?.end?.line;
      if (start && end) {
        node.properties['data-md-start'] = String(start);
        node.properties['data-md-end'] = String(end);
        node.properties['data-md-type'] = String(node.tagName || 'block');
      }
    }
  };
}

// ---------- Frontmatter helpers (preserve raw YAML on body-only edits) ----------

function splitFrontmatterRaw(raw) {
  const normalized = raw.replace(/\r\n/g, '\n');
  const m = normalized.match(/^(---\n[\s\S]*?\n---)(\n*)([\s\S]*)$/);
  if (!m) return { fmBlock: '', sep: '', yaml: '', body: normalized };
  const fmBlock = m[1];
  const yaml = fmBlock.replace(/^---\n/, '').replace(/\n---$/, '');
  return { fmBlock, sep: m[2] || '\n\n', yaml, body: m[3] };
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
        .filter((x) => x !== '');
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

function parseYamlData(yaml) {
  const data = {};
  const lines = String(yaml || '').split('\n');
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
    const val = kv[2].trim();
    if (val === '') {
      const arr = [];
      i++;
      while (i < lines.length && (/^\s+-\s/.test(lines[i]) || /^\s{4,}/.test(lines[i]))) {
        const objStart = lines[i].match(/^\s+-\s+([a-zA-Z0-9_]+):\s*(.*)$/);
        if (objStart) {
          const obj = { [objStart[1]]: parseScalar(objStart[2]) };
          i++;
          while (i < lines.length && /^\s{4,}([a-zA-Z0-9_]+):\s*(.*)$/.test(lines[i])) {
            const sub = lines[i].match(/^\s{4,}([a-zA-Z0-9_]+):\s*(.*)$/);
            if (sub) obj[sub[1]] = parseScalar(sub[2]);
            i++;
          }
          arr.push(obj);
        } else {
          const simple = lines[i].match(/^\s+-\s+(.*)$/);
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
  return data;
}

function serializeYamlData(data) {
  const lines = ['---'];
  for (const [k, v] of Object.entries(data)) {
    if (v === undefined || v === null || v === '') continue;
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
  lines.push('---');
  return lines.join('\n');
}

function resolveDocPath(collection, slug) {
  const baseDir = COLLECTIONS[collection];
  if (!baseDir) throw new Error(`Invalid collection: ${collection}`);
  const cleanSlug = String(slug || '').replace(/^\/+|\/+$/g, '');
  if (!cleanSlug || cleanSlug.includes('..') || cleanSlug.includes('\\')) {
    throw new Error(`Invalid slug: ${slug}`);
  }
  for (const ext of ['.md', '.mdx']) {
    const full = path.resolve(baseDir, `${cleanSlug}${ext}`);
    if (full.startsWith(baseDir) && fs.existsSync(full)) return full;
  }
  throw new Error(`Document not found: ${collection}/${cleanSlug}`);
}

function isLocalClient(req) {
  const addr = req.socket?.remoteAddress || '';
  return addr === '127.0.0.1' || addr === '::1' || addr === '::ffff:127.0.0.1';
}

function sendJson(res, obj, status = 200) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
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
    if (runCmd('git rev-parse --is-inside-work-tree') !== 'true') return { isRepo: false, files: [] };
    const branch = runCmd('git rev-parse --abbrev-ref HEAD');
    const statusRaw = runCmd('git status --porcelain');
    const files = statusRaw ? statusRaw.split(/\r?\n/).filter(Boolean) : [];
    let lastCommit = '';
    try {
      lastCommit = runCmd('git log -1 --pretty=format:"%h · %s (%cr)"');
    } catch {}
    return { isRepo: true, branch, files, lastCommit };
  } catch {
    return { isRepo: false, branch: '', files: [], lastCommit: '' };
  }
}

function countProsePeriods(body) {
  const lines = String(body || '').replace(/\r\n/g, '\n').split('\n');
  let inFence = false;
  let fenceChar = '';
  let fenceLen = 0;
  let count = 0;
  for (const line of lines) {
    const m = line.match(/^(`{3,}|~{3,})/);
    if (!inFence && m) {
      inFence = true;
      fenceChar = m[1][0];
      fenceLen = m[1].length;
      continue;
    }
    if (inFence) {
      if (new RegExp(`^${fenceChar}{${fenceLen},}\\s*$`).test(line)) inFence = false;
      continue;
    }
    const hits = line.match(/。/g);
    if (hits) count += hits.length;
  }
  return count;
}

function stripProsePeriods(body) {
  const lines = String(body || '').replace(/\r\n/g, '\n').split('\n');
  let inFence = false;
  let fenceChar = '';
  let fenceLen = 0;
  let removed = 0;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const m = line.match(/^(`{3,}|~{3,})/);
    if (!inFence && m) {
      inFence = true;
      fenceChar = m[1][0];
      fenceLen = m[1].length;
      continue;
    }
    if (inFence) {
      if (new RegExp(`^${fenceChar}{${fenceLen},}\\s*$`).test(line)) inFence = false;
      continue;
    }
    const hits = line.match(/。/g);
    if (hits) {
      removed += hits.length;
      lines[i] = line.replace(/。(?=\s*$)/g, '').replace(/。/g, '，');
    }
  }
  return { nextBody: lines.join('\n'), removed };
}

/**
 * Vite Dev-Only Middleware Plugin: `/__local_edit/*`
 */
export function localLiveEditVitePlugin() {
  return {
    name: 'senrizan-local-live-edit',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (!req.url || !req.url.startsWith('/__local_edit/')) return next();

        if (!isLocalClient(req)) {
          return sendJson(res, { error: 'Forbidden: localhost only' }, 403);
        }
        if (req.method === 'POST') {
          const secFetchSite = String(req.headers['sec-fetch-site'] || '').toLowerCase();
          if (secFetchSite === 'cross-site') {
            return sendJson(res, { error: 'Forbidden cross-origin request' }, 403);
          }
          const rawOrigin = String(req.headers.origin || req.headers.referer || '').trim();
          if (rawOrigin) {
            try {
              const h = new URL(rawOrigin).hostname.toLowerCase();
              if (h !== '127.0.0.1' && h !== 'localhost' && h !== '::1' && h !== '[::1]') {
                return sendJson(res, { error: 'Forbidden cross-origin request' }, 403);
              }
            } catch {
              return sendJson(res, { error: 'Forbidden cross-origin request' }, 403);
            }
          }
        }

        const url = new URL(req.url, 'http://127.0.0.1');
        const pathname = url.pathname;

        try {
          // 1. Read document raw body & frontmatter
          if (req.method === 'GET' && pathname === '/__local_edit/doc') {
            const collection = url.searchParams.get('collection') || 'posts';
            const slug = url.searchParams.get('slug') || '';
            const fullPath = resolveDocPath(collection, slug);
            const raw = fs.readFileSync(fullPath, 'utf8');
            const { yaml, body } = splitFrontmatterRaw(raw);
            const data = parseYamlData(yaml);
            const lines = body.split('\n');
            return sendJson(res, {
              ok: true,
              collection,
              slug,
              relPath: path.relative(ROOT, fullPath).replace(/\\/g, '/'),
              data,
              body,
              lineCount: lines.length,
              periodCount: countProsePeriods(body),
            });
          }

          // 2. Patch exact 1-based line range in body (preserves exact YAML frontmatter!)
          if (req.method === 'POST' && pathname === '/__local_edit/patch') {
            const { collection = 'posts', slug, mode = 'replace', startLine, endLine, content = '' } =
              await readJsonBody(req);
            const fullPath = resolveDocPath(collection, slug);
            const raw = fs.readFileSync(fullPath, 'utf8');
            const { fmBlock, sep, body } = splitFrontmatterRaw(raw);
            const lines = body.replace(/\r\n/g, '\n').split('\n');

            let nextBody = body;
            let removedPeriods = 0;

            if (mode === 'clean-periods') {
              const cleaned = stripProsePeriods(body);
              nextBody = cleaned.nextBody;
              removedPeriods = cleaned.removed;
            } else if (mode === 'full-body') {
              nextBody = String(content).replace(/\r\n/g, '\n').replace(/\s+$/, '') + '\n';
            } else if (mode === 'append') {
              const clean = String(content).replace(/\r\n/g, '\n').trim();
              nextBody = body.replace(/\s+$/, '') + (body.trim() ? '\n\n' : '') + clean + '\n';
            } else {
              const s = Math.max(1, Number(startLine) || 1);
              const e = Math.max(s, Number(endLine) || s);
              const idx0 = s - 1;
              const delCount = Math.min(lines.length - idx0, e - s + 1);
              const replLines = String(content).replace(/\r\n/g, '\n').split('\n');

              if (mode === 'replace') {
                lines.splice(idx0, delCount, ...replLines);
              } else if (mode === 'insert-before') {
                lines.splice(idx0, 0, ...replLines, '');
              } else if (mode === 'insert-after') {
                lines.splice(idx0 + delCount, 0, '', ...replLines);
              } else if (mode === 'delete') {
                let extra = 0;
                if (lines[idx0 + delCount] === '') extra = 1;
                lines.splice(idx0, delCount + extra);
              } else {
                return sendJson(res, { error: `Unknown patch mode: ${mode}` }, 400);
              }
              nextBody = lines.join('\n').replace(/\n{3,}/g, '\n\n').replace(/\s+$/, '') + '\n';
            }

            const finalText = fmBlock ? `${fmBlock}${sep}${nextBody}` : nextBody;
            fs.writeFileSync(fullPath, finalText, 'utf8');

            return sendJson(res, {
              ok: true,
              removedPeriods,
              periodCount: countProsePeriods(nextBody),
              git: getGitInfo(),
            });
          }

          // 3. Update frontmatter fields only (preserves exact body!)
          if (req.method === 'POST' && pathname === '/__local_edit/meta') {
            const { collection = 'posts', slug, patch = {} } = await readJsonBody(req);
            const fullPath = resolveDocPath(collection, slug);
            const raw = fs.readFileSync(fullPath, 'utf8');
            const { yaml, sep, body } = splitFrontmatterRaw(raw);
            const merged = { ...parseYamlData(yaml), ...patch };
            // Allow clearing optional fields when explicitly set to empty string / null
            for (const optKey of ['shortTitle', 'order', 'cover', 'summary']) {
              if (patch[optKey] === '' || patch[optKey] === null) delete merged[optKey];
            }
            const nextFm = serializeYamlData(merged);
            fs.writeFileSync(fullPath, `${nextFm}${sep || '\n\n'}${body.replace(/^\n+/, '')}`, 'utf8');
            return sendJson(res, { ok: true, data: merged, git: getGitInfo() });
          }

          // 4. Upload clipboard/selected image -> auto WebP into public/media/
          if (req.method === 'POST' && pathname === '/__local_edit/upload') {
            const { filename = 'paste.png', dataBase64 } = await readJsonBody(req, 45 * 1024 * 1024);
            if (!dataBase64) return sendJson(res, { error: 'Missing image data' }, 400);
            fs.mkdirSync(MEDIA_DIR, { recursive: true });
            const buf = Buffer.from(dataBase64.replace(/^data:[^;]+;base64,/, ''), 'base64');
            const stamp = new Date().toISOString().replace(/[-:T.Z]/g, '').slice(0, 14);
            const base = path
              .parse(filename)
              .name.toLowerCase()
              .replace(/[^a-z0-9\u4e00-\u9fa5_-]+/g, '-')
              .replace(/^-+|-+$/g, '') || 'img';
            const outName = `${stamp}-${base}.webp`;
            const outPath = path.join(MEDIA_DIR, outName);
            await sharp(buf)
              .resize({ width: 1600, withoutEnlargement: true })
              .webp({ quality: 83 })
              .toFile(outPath);
            const sizeKb = (fs.statSync(outPath).size / 1024).toFixed(1);
            return sendJson(res, { ok: true, url: `/media/${outName}`, sizeKb });
          }

          // 5. Git status / build-check / push right from real preview page
          if (req.method === 'GET' && pathname === '/__local_edit/git/status') {
            return sendJson(res, getGitInfo());
          }

          if (req.method === 'POST' && pathname === '/__local_edit/git/check') {
            const logs = [];
            try {
              logs.push('$ npx astro check');
              logs.push(runCmd('npx astro check'));
              logs.push('\n✓ 类型与内容校验通过！');
              return sendJson(res, { ok: true, output: logs.join('\n') });
            } catch (e) {
              logs.push(`\n❌ 预检失败:\n${e.stdout || ''}\n${e.stderr || e.message}`);
              return sendJson(res, { ok: false, output: logs.join('\n') }, 500);
            }
          }

          if (req.method === 'POST' && pathname === '/__local_edit/git/push') {
            const { message } = await readJsonBody(req);
            const git = getGitInfo();
            if (!git.isRepo) {
              return sendJson(res, { ok: false, output: '当前目录不是 Git 仓库' }, 400);
            }
            const now = new Date();
            const pad2 = (n) => String(n).padStart(2, '0');
            const localStamp = `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())} ${pad2(now.getHours())}:${pad2(now.getMinutes())}`;
            const commitMsg =
              String(message || '').trim() || `update: ${localStamp}`;
            const logs = [];
            try {
              execFileSync('git', ['add', '-A'], { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
              logs.push('$ git add -A  ✓');
              const st = execFileSync('git', ['status', '--porcelain'], { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
              if (st) {
                const commitOut = execFileSync('git', ['commit', '-m', commitMsg], { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
                logs.push(`$ git commit -m ${JSON.stringify(commitMsg)}\n${commitOut}`);
              } else {
                logs.push('工作区无新改动，直接尝试推送...');
              }
              const pushOut = execFileSync('git', ['push'], { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
              logs.push(`$ git push\n${pushOut || 'Everything pushed cleanly!'}`);
              logs.push('\n✅ 已直接推送到 GitHub！Vercel 正在自动更新 https://tookiii.me');
              return sendJson(res, { ok: true, output: logs.join('\n'), git: getGitInfo() });
            } catch (e) {
              logs.push(`\n❌ 推送失败:\n${e.stdout || ''}\n${e.stderr || e.message}`);
              return sendJson(res, { ok: false, output: logs.join('\n'), git: getGitInfo() }, 500);
            }
          }

          return sendJson(res, { error: 'Unknown endpoint' }, 404);
        } catch (err) {
          return sendJson(res, { error: err instanceof Error ? err.message : String(err) }, 500);
        }
      });
    },
  };
}
