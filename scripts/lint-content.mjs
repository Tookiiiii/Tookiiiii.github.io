#!/usr/bin/env node
/**
 * Automated Markdown & rendered-HTML formatting gate for Senrizan blog.
 * Uses the exact same unified/remark/rehype pipeline as Astro to catch:
 *   - Prose Chinese periods (`。`) outside code/math/URLs
 *   - Unclosed or untagged code fences, and Markdown accidentally put inside text fences
 *   - Unescaped `|` inside inline code on GFM table rows & raw/rendered column mismatches
 *   - Stray `**， ` spaces, misplaced `<strong>`/`<em>` punctuation boundaries
 *   - Literal `**`, `~~`, `` ` ``, `[!TIP]`, `[x](url)`, `| --- |`, `$$`, `\|` leaks
 *   - Literal `` \` `` or `\|` inside inline `<code>`
 *   - KaTeX errors (`.katex-error`) & failed callout blockquotes
 *   - Broken local assets (`/media`, `/audio`, `/img`, `/ren-live`), internal links, and `#anchors`
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import GithubSlugger from 'github-slugger';
import { unified } from 'unified';
import remarkParse from 'remark-parse';
import remarkGfm from 'remark-gfm';
import remarkCjkFriendly from 'remark-cjk-friendly';
import remarkMath from 'remark-math';
import remarkRehype from 'remark-rehype';
import rehypeKatex from 'rehype-katex';
import rehypeStringify from 'rehype-stringify';
import { rehypeTerminalCallouts } from './rehype-terminal-callouts.mjs';
import { tokenizeInlineLine, findProsePeriodLines } from './markdown-safety.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

function getNodeText(node) {
  if (!node) return '';
  if (node.type === 'text') return node.value || '';
  if (Array.isArray(node.children)) return node.children.map(getNodeText).join('');
  return '';
}

function rehypeGithubSlug() {
  return (tree) => {
    const slugger = new GithubSlugger();
    const walk = (node) => {
      if (!node || typeof node !== 'object') return;
      if (node.type === 'element' && /^h[1-6]$/.test(node.tagName)) {
        node.properties = node.properties || {};
        if (!node.properties.id) {
          node.properties.id = slugger.slug(getNodeText(node).trim());
        }
      }
      if (Array.isArray(node.children)) {
        for (const c of node.children) walk(c);
      }
    };
    walk(tree);
  };
}

function splitFrontmatter(raw) {
  const m = String(raw || '').match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!m) return { frontmatter: '', body: String(raw || ''), bodyStartLine: 1 };
  const fmLines = m[0].slice(0, m[0].length - m[2].length).split(/\r?\n/).length - 1;
  return { frontmatter: m[1], body: m[2], bodyStartLine: fmLines + 1 };
}

function decodeEntities(str) {
  return String(str || '')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#x3C;/gi, '<')
    .replace(/&#x26;/gi, '&')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&');
}

function plainText(htmlFrag) {
  return decodeEntities(String(htmlFrag || '').replace(/<[^>]+>/g, ''));
}

function countRawTableCells(line) {
  const s = line.trim();
  const inner = s.replace(/^\|/, '').replace(/(?<!\\)\|$/, '');
  let count = 1;
  for (let i = 0; i < inner.length; i++) {
    if (inner[i] === '\\' && i + 1 < inner.length) {
      i++;
      continue;
    }
    if (inner[i] === '|') count++;
  }
  return count;
}

function isTableSepLine(line) {
  const s = line.trim();
  if (!s.includes('|') || !s.includes('-')) return false;
  return /^\|?\s*:?-{1,}:?\s*(?:\|\s*:?-{1,}:?\s*)+\|?$/.test(s) || /^\|?\s*:?-{3,}:?\s*\|?$/.test(s);
}

const lintProcessor = unified()
  .use(remarkParse)
  .use(remarkGfm)
  .use(remarkCjkFriendly)
  .use(remarkMath)
  .use(remarkRehype, { allowDangerousHtml: true })
  .use(rehypeKatex, { strict: 'ignore', throwOnError: false })
  .use(rehypeTerminalCallouts)
  .use(rehypeGithubSlug)
  .use(rehypeStringify, { allowDangerousHtml: true });

export async function lintMarkdownDocument(relPath, rawText, context = {}) {
  const issues = [];
  const stats = { tables: 0, callouts: 0, mathNodes: 0 };
  const add = (line, rule, detail) => issues.push({ file: relPath, line: line || 1, rule, detail });

  const { frontmatter, body, bodyStartLine } = splitFrontmatter(rawText);
  const fullLines = String(rawText || '').replace(/\r\n/g, '\n').split('\n');
  const bodyLines = body.replace(/\r\n/g, '\n').split('\n');

  // 1. Prose Chinese period check
  for (const hit of findProsePeriodLines(body)) {
    add(bodyStartLine + hit.line - 1, 'CHINESE_PERIOD', `正文含中文句号 (×${hit.count}): ${hit.text.trim().slice(0, 80)}`);
  }

  // 2. Source scan: fences, tables, headings, stray bold space
  let inFence = false;
  let fenceChar = '';
  let fenceLen = 0;
  let fenceLang = '';
  let fenceStartLine = 0;
  let tableHeaderCols = 0;

  for (let i = 0; i < bodyLines.length; i++) {
    const ln = bodyLines[i];
    const lineNo = bodyStartLine + i;

    if (inFence) {
      const closeRe = new RegExp(`^\\s*${fenceChar}{${fenceLen},}\\s*$`);
      if (closeRe.test(ln)) {
        inFence = false;
        fenceChar = '';
        fenceLen = 0;
        fenceLang = '';
      } else if (['text', 'plaintext', 'txt', ''].includes(fenceLang.toLowerCase())) {
        const s = ln.trim();
        if (/^\*\([^)]+\)\*$/.test(s)) {
          add(lineNo, 'MD_SYNTAX_IN_PRE', `纯文本代码块里疑似混入 Markdown 斜体: ${s.slice(0, 80)}`);
        }
        if (/\*\*[\u4e00-\u9fff][^*\n]{1,40}\*\*/.test(s)) {
          add(lineNo, 'MD_SYNTAX_IN_PRE', `纯文本代码块里疑似混入 Markdown 加粗: ${s.slice(0, 80)}`);
        }
      }
      continue;
    }

    const fenceOpen = ln.match(/^\s*(`{3,}|~{3,})(.*)$/);
    if (fenceOpen) {
      const ch = fenceOpen[1][0];
      const len = fenceOpen[1].length;
      const rest = (fenceOpen[2] || '').trim();
      if (!(ch === '`' && rest.includes('`'))) {
        inFence = true;
        fenceChar = ch;
        fenceLen = len;
        fenceLang = rest.split(/\s+/)[0] || '';
        fenceStartLine = lineNo;
        tableHeaderCols = 0;
        if (!fenceLang) {
          add(lineNo, 'UNTAGGED_FENCE', '代码块缺少语言标记（如 text / python / c / bash）');
        }
        continue;
      }
    }

    // Stray space after bold comma: `**， `
    if (ln.includes('**， ')) {
      add(lineNo, 'STRAY_SPACE_AFTER_BOLD_COMMA', `发现多余空格 "**， ": ${ln.trim().slice(0, 90)}`);
    }

    // Heading syntax checks
    if (/^#{1,6}\s*$/.test(ln)) {
      add(lineNo, 'ORPHAN_HEADING', '发现空标题行');
    } else if (/^#{1,6}[^#\s]/.test(ln)) {
      add(lineNo, 'HEADING_NO_SPACE', `标题 # 后缺少空格: ${ln.slice(0, 80)}`);
    }

    // GFM Table checks
    const trimmed = ln.trim();
    if (trimmed.startsWith('|') && trimmed.includes('|')) {
      for (const tok of tokenizeInlineLine(ln)) {
        if (tok.type === 'code' && /(?<!\\)\|/.test(tok.inner || '')) {
          add(lineNo, 'UNESCAPED_PIPE_IN_TABLE_CODE', `表格行内代码含未转义 "|": ${tok.raw}`);
        }
      }
      if (i + 1 < bodyLines.length && isTableSepLine(bodyLines[i + 1]) && tableHeaderCols === 0) {
        tableHeaderCols = countRawTableCells(ln);
      } else if (isTableSepLine(ln)) {
        // separator row
      } else if (tableHeaderCols > 0) {
        const cols = countRawTableCells(ln);
        if (cols !== tableHeaderCols) {
          add(lineNo, 'TABLE_RAW_COL_MISMATCH', `表格行原始列数 ${cols} != 表头 ${tableHeaderCols}: ${trimmed.slice(0, 100)}`);
        }
      }
    } else {
      tableHeaderCols = 0;
    }
  }

  if (inFence) {
    add(fenceStartLine, 'UNCLOSED_FENCE', `第 ${fenceStartLine} 行开启的代码块未闭合`);
  }

  // 3. Render via Astro-identical unified/remark/rehype pipeline
  const html = String(await lintProcessor.process(body));

  // Stats
  stats.tables = (html.match(/<table\b/g) || []).length;
  stats.callouts = (html.match(/term-callout-/g) || []).length;
  stats.mathNodes = (html.match(/class="katex(?:-display)?"/g) || []).length;

  // KaTeX errors
  if (html.includes('katex-error')) {
    const errs = html.match(/<span[^>]*katex-error[^>]*>[^<]*/g) || [];
    for (const e of errs) {
      add(bodyStartLine, 'KATEX_ERROR', `KaTeX 公式渲染报错: ${plainText(e).slice(0, 90)}`);
    }
  }

  // Failed callouts
  for (const bqm of html.matchAll(/<blockquote\b[^>]*>([\s\S]*?)<\/blockquote>/g)) {
    const bt = plainText(bqm[1]).trim();
    if (/^\[!(?:NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]/i.test(bt)) {
      add(bodyStartLine, 'FAILED_CALLOUT', `Callout 未被正确转换: ${bt.slice(0, 90)}`);
    }
  }

  // Rendered table column mismatches
  let tblIdx = 0;
  for (const tm of html.matchAll(/<table\b[^>]*>([\s\S]*?)<\/table>/g)) {
    const rows = [...tm[1].matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/g)].map((m) => m[1]);
    if (rows.length >= 2) {
      const headCols = (rows[0].match(/<th\b/g) || []).length;
      for (let ri = 1; ri < rows.length; ri++) {
        const bodyCols = (rows[ri].match(/<td\b/g) || []).length;
        if (headCols && bodyCols !== headCols) {
          add(bodyStartLine, 'TABLE_RENDERED_COL_MISMATCH', `表格 #${tblIdx} 第 ${ri} 行渲染出 ${bodyCols} 列 != 表头 ${headCols} 列`);
        }
      }
    }
    tblIdx++;
  }

  // Misplaced emphasis punctuation boundaries (outside <pre>)
  const htmlNoPre = html.replace(/<pre\b[\s\S]*?<\/pre>/g, ' ');
  for (const tag of ['strong', 'em']) {
    const re = new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)<\\/${tag}>`, 'g');
    for (const m of htmlNoPre.matchAll(re)) {
      const t = plainText(m[1]).replace(/\s+/g, ' ').trim();
      if (!t) continue;
      if ('，。；、）)】》”’！？：'.includes(t[0])) {
        add(bodyStartLine, 'MISPLACED_EMPHASIS_BOUNDARY', `<${tag}> 开头误包了标点: ${t.slice(0, 80)}`);
      }
      if ('（(【《“‘，、；'.includes(t[t.length - 1])) {
        add(bodyStartLine, 'MISPLACED_EMPHASIS_BOUNDARY', `<${tag}> 结尾误包了标点: ${t.slice(0, 80)}`);
      }
    }
  }

  // Inline <code> literal \` or \|
  for (const cm of htmlNoPre.matchAll(/<code\b[^>]*>([\s\S]*?)<\/code>/g)) {
    const ct = plainText(cm[1]);
    if (ct.includes('\\`')) {
      add(bodyStartLine, 'BS_BACKTICK_IN_CODE', `行内代码残留多余反斜杠反引号: ${ct.slice(0, 80)}`);
    }
    if (ct.includes('\\|')) {
      add(bodyStartLine, 'BS_PIPE_IN_CODE', `行内代码残留多余反斜杠竖线: ${ct.slice(0, 80)}`);
    }
  }

  // Literal Markdown syntax leaks in rendered prose (outside <pre>, <code>, math, script/style)
  const cleanHtml = htmlNoPre
    .replace(/<code\b[^>]*>[\s\S]*?<\/code>/g, ' ')
    .replace(/<math\b[\s\S]*?<\/math>/g, ' ')
    .replace(/<span class="katex-html"[\s\S]*?<\/span><\/span><\/span>/g, ' ')
    .replace(/<script\b[\s\S]*?<\/script>/g, ' ')
    .replace(/<style\b[\s\S]*?<\/style>/g, ' ');

  for (const blk of cleanHtml.split(/<\/?(?:p|li|td|th|h[1-6]|blockquote|div)\b[^>]*>/)) {
    const txt = plainText(blk).replace(/\s+/g, ' ').trim();
    if (!txt) continue;
    if (txt.includes('**')) add(bodyStartLine, 'LITERAL_MD_LEAK', `裸露 "**": ${txt.slice(0, 100)}`);
    if (txt.includes('`')) add(bodyStartLine, 'LITERAL_MD_LEAK', `裸露反引号: ${txt.slice(0, 100)}`);
    if (txt.includes('~~')) add(bodyStartLine, 'LITERAL_MD_LEAK', `裸露 "~~": ${txt.slice(0, 100)}`);
    if (txt.includes('$$')) add(bodyStartLine, 'LITERAL_MD_LEAK', `裸露 "$$": ${txt.slice(0, 100)}`);
    if (txt.includes('\\|')) add(bodyStartLine, 'LITERAL_MD_LEAK', `裸露 "\\|": ${txt.slice(0, 100)}`);
    if (/\[!(?:NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]/i.test(txt)) {
      add(bodyStartLine, 'LITERAL_MD_LEAK', `裸露 Callout 标签: ${txt.slice(0, 100)}`);
    }
    if (/!?\[[^\]]{1,60}\]\((?:https?:\/\/|\/|\.\/|#)[^)]+\)/.test(txt)) {
      add(bodyStartLine, 'LITERAL_MD_LEAK', `裸露 Markdown 链接: ${txt.slice(0, 100)}`);
    }
    if (/\|\s*:?-{3,}:?\s*\|/.test(txt)) {
      add(bodyStartLine, 'LITERAL_MD_LEAK', `未解析表格分隔行: ${txt.slice(0, 100)}`);
    }
  }

  // Heading IDs & in-page `#anchor` validation
  const headingIds = new Set();
  for (const hm of html.matchAll(/<h[1-6]\b[^>]*\bid="([^"]+)"/g)) {
    headingIds.add(hm[1]);
    try { headingIds.add(decodeURIComponent(hm[1])); } catch {}
  }
  for (const am of html.matchAll(/<a\b[^>]*\bhref="#([^"]+)"/g)) {
    const rawHash = am[1];
    let decodedHash = rawHash;
    try { decodedHash = decodeURIComponent(rawHash); } catch {}
    if (!headingIds.has(rawHash) && !headingIds.has(decodedHash)) {
      add(bodyStartLine, 'BROKEN_INPAGE_ANCHOR', `页内锚点找不到对应标题 id: #${decodedHash}`);
    }
  }

  // Local assets & internal /posts/ /logs/ links (when repo context provided)
  if (context.publicDir) {
    const assetMatches = `${frontmatter}\n${body}`.matchAll(/\/(?:media|audio|img|ren-live)\/[^"')\s>]+/g);
    for (const am of assetMatches) {
      const clean = am[0].split('#')[0].split('?')[0];
      const diskPath = path.join(context.publicDir, clean.replace(/^\/+/, ''));
      if (!fs.existsSync(diskPath)) {
        const lnIdx = fullLines.findIndex((l) => l.includes(clean));
        add(lnIdx >= 0 ? lnIdx + 1 : 1, 'BROKEN_LOCAL_ASSET', `本地静态资源不存在: ${clean}`);
      }
    }
  }
  if (context.postIds && context.logIds) {
    for (const lm of html.matchAll(/<a\b[^>]*\bhref="(\/(?:posts|logs)\/[^"#?]+)(?:[#?][^"]*)?"/g)) {
      const href = lm[1];
      const slug = href.replace(/\/+$/, '').split('/').pop();
      if (href.startsWith('/posts/') && slug && slug !== 'posts' && !context.postIds.has(slug)) {
        add(bodyStartLine, 'BROKEN_INTERNAL_LINK', `站内文章链接不存在: ${href}`);
      }
      if (href.startsWith('/logs/') && slug && slug !== 'logs' && !context.logIds.has(slug)) {
        add(bodyStartLine, 'BROKEN_INTERNAL_LINK', `站内日志链接不存在: ${href}`);
      }
    }
  }

  return { issues, stats };
}

function listMdFiles(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((f) => /\.(md|mdx)$/i.test(f))
    .sort()
    .map((f) => path.join(dir, f));
}

async function runCli() {
  const postsDir = path.join(ROOT, 'src/content/posts');
  const logsDir = path.join(ROOT, 'src/content/logs');
  const publicDir = path.join(ROOT, 'public');

  const postFiles = listMdFiles(postsDir);
  const logFiles = listMdFiles(logsDir);
  const postIds = new Set(postFiles.map((f) => path.basename(f, path.extname(f))));
  const logIds = new Set(logFiles.map((f) => path.basename(f, path.extname(f))));
  const ctx = { publicDir, postIds, logIds };

  const allFiles = [...postFiles, ...logFiles];
  const allIssues = [];
  let totalTables = 0;
  let totalCallouts = 0;
  let totalMath = 0;

  for (const fullPath of allFiles) {
    const rel = path.relative(ROOT, fullPath).replace(/\\/g, '/');
    const raw = fs.readFileSync(fullPath, 'utf8');
    const { issues, stats } = await lintMarkdownDocument(rel, raw, ctx);
    allIssues.push(...issues);
    totalTables += stats.tables;
    totalCallouts += stats.callouts;
    totalMath += stats.mathNodes;
  }

  if (allIssues.length > 0) {
    console.error(`✗ lint-content: found ${allIssues.length} formatting issue(s) across ${allFiles.length} files:\n`);
    for (const iss of allIssues) {
      console.error(`  ${iss.file}:${iss.line} [${iss.rule}] ${iss.detail}`);
    }
    process.exit(1);
  }

  console.log(
    `✓ lint-content: ${allFiles.length} files (${totalTables} tables, ${totalCallouts} callouts, ${totalMath} math nodes) — 0 formatting issues`,
  );
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  runCli().catch((err) => {
    console.error('✗ lint-content crashed:', err);
    process.exit(1);
  });
}
