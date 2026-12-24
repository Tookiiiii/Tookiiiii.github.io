/**
 * Shared single-source-of-truth helpers for Markdown safety in Senrizan blog:
 *   1. Multi-backtick / math / URL aware inline tokenizer (`tokenizeInlineLine`)
 *   2. Safe Chinese period counter & cleaner (`countProsePeriodsSafe`, `stripProsePeriodsSafe`)
 *      that protects indented code fences, multi-backtick inline code, math blocks, link URLs,
 *      and avoids creating `**， ` stray spaces or trailing commas trapped inside `**...**`.
 *   3. Astro-identical, XSS-safe Markdown preview renderer (`renderSafeMarkdown`, `renderSafeMarkdownBlocks`)
 */
import { unified } from 'unified';
import remarkParse from 'remark-parse';
import remarkGfm from 'remark-gfm';
import remarkCjkFriendly from 'remark-cjk-friendly';
import remarkMath from 'remark-math';
import remarkRehype from 'remark-rehype';
import rehypeKatex from 'rehype-katex';
import rehypeStringify from 'rehype-stringify';
import { rehypeTerminalCallouts } from './rehype-terminal-callouts.mjs';

const SAFE_URL_RE = /^(?:https?:\/\/|\/(?!\/)|\.\/|\.\.\/|#)/i;

/**
 * Tokenize a single Markdown line into prose vs protected inline spans
 * (`code`, `math`, `url`). Handles arbitrary backtick run lengths (`...`, ``...``).
 */
export function tokenizeInlineLine(line) {
  const s = String(line ?? '');
  const tokens = [];
  let buf = '';
  let i = 0;

  const flushProse = () => {
    if (buf) {
      tokens.push({ type: 'prose', raw: buf });
      buf = '';
    }
  };

  while (i < s.length) {
    const ch = s[i];

    // 1. Inline code span (matches exact backtick run length `k`)
    if (ch === '`') {
      let k = 0;
      while (i + k < s.length && s[i + k] === '`') k++;
      let j = i + k;
      let closeIdx = -1;
      while (j < s.length) {
        if (s[j] === '`') {
          let m = 0;
          while (j + m < s.length && s[j + m] === '`') m++;
          if (m === k) {
            closeIdx = j;
            break;
          }
          j += m;
        } else {
          j++;
        }
      }
      if (closeIdx !== -1) {
        flushProse();
        const raw = s.slice(i, closeIdx + k);
        const inner = s.slice(i + k, closeIdx);
        tokens.push({ type: 'code', raw, inner, ticks: k });
        i = closeIdx + k;
        continue;
      }
      // Unmatched backtick run — emit literally as prose
      buf += s.slice(i, i + k);
      i += k;
      continue;
    }

    // 2. Escaped character (e.g. \$, \`)
    if (ch === '\\' && i + 1 < s.length) {
      buf += s.slice(i, i + 2);
      i += 2;
      continue;
    }

    // 3. Inline/single-line display math: $$...$$ or $...$
    if (ch === '$') {
      if (s[i + 1] === '$') {
        const close = s.indexOf('$$', i + 2);
        if (close !== -1) {
          flushProse();
          tokens.push({ type: 'math', raw: s.slice(i, close + 2) });
          i = close + 2;
          continue;
        }
      } else if (i + 1 < s.length && !/\s/.test(s[i + 1])) {
        let j = i + 1;
        let found = -1;
        while (j < s.length) {
          if (s[j] === '\\' && j + 1 < s.length) {
            j += 2;
            continue;
          }
          if (s[j] === '$') {
            if (!/\s/.test(s[j - 1])) {
              found = j;
              break;
            }
            break;
          }
          j++;
        }
        if (found !== -1) {
          flushProse();
          tokens.push({ type: 'math', raw: s.slice(i, found + 1) });
          i = found + 1;
          continue;
        }
      }
    }

    // 4. Markdown link/image destination: `](...)` (supports one level of balanced parens)
    if (ch === ']' && s[i + 1] === '(') {
      let j = i + 2;
      let depth = 1;
      while (j < s.length && depth > 0) {
        if (s[j] === '\\' && j + 1 < s.length) {
          j += 2;
          continue;
        }
        if (s[j] === '(') depth++;
        else if (s[j] === ')') depth--;
        j++;
      }
      if (depth === 0) {
        buf += ']';
        flushProse();
        tokens.push({ type: 'url', raw: s.slice(i + 1, j) });
        i = j;
        continue;
      }
    }

    buf += ch;
    i++;
  }

  flushProse();
  return tokens;
}

/**
 * Walk body lines while tracking fenced code blocks (at ANY indentation)
 * and multi-line `$$` display math blocks.
 */
function walkBodyLines(body, onLine) {
  const lines = String(body || '').replace(/\r\n/g, '\n').split('\n');
  let inFence = false;
  let fenceChar = '';
  let fenceLen = 0;
  let inDisplayMath = false;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    if (inFence) {
      const closeRe = new RegExp(`^\\s*${fenceChar}{${fenceLen},}\\s*$`);
      onLine(line, i, 'fence');
      if (closeRe.test(line)) {
        inFence = false;
        fenceChar = '';
        fenceLen = 0;
      }
      continue;
    }

    if (inDisplayMath) {
      onLine(line, i, 'math-block');
      if (/^\s*\$\$\s*$/.test(line)) inDisplayMath = false;
      continue;
    }

    const fenceOpen = line.match(/^\s*(`{3,}|~{3,})(.*)$/);
    if (fenceOpen) {
      const ch = fenceOpen[1][0];
      const len = fenceOpen[1].length;
      // Ignore single-line backtick spans like ```inline code``` on one line
      const rest = fenceOpen[2] || '';
      if (ch === '`' && rest.includes('`')) {
        onLine(line, i, 'prose-line');
        continue;
      }
      inFence = true;
      fenceChar = ch;
      fenceLen = len;
      onLine(line, i, 'fence');
      continue;
    }

    if (/^\s*\$\$\s*$/.test(line)) {
      inDisplayMath = true;
      onLine(line, i, 'math-block');
      continue;
    }

    onLine(line, i, 'prose-line');
  }

  return lines;
}

/**
 * Safely count Chinese full stops (`。`) in prose only (skips indented code fences,
 * multi-backtick inline code, inline/block math, and link URLs).
 */
export function countProsePeriodsSafe(body) {
  let count = 0;
  walkBodyLines(body, (line, _idx, kind) => {
    if (kind !== 'prose-line' || !line.includes('。')) return;
    for (const tok of tokenizeInlineLine(line)) {
      if (tok.type !== 'prose') continue;
      const hits = tok.raw.match(/。/g);
      if (hits) count += hits.length;
    }
  });
  return count;
}

/**
 * Return exact 1-based line numbers containing prose `。` (skips code/math/URLs).
 */
export function findProsePeriodLines(body) {
  const hits = [];
  walkBodyLines(body, (line, idx, kind) => {
    if (kind !== 'prose-line' || !line.includes('。')) return;
    let n = 0;
    for (const tok of tokenizeInlineLine(line)) {
      if (tok.type !== 'prose') continue;
      const m = tok.raw.match(/。/g);
      if (m) n += m.length;
    }
    if (n > 0) hits.push({ line: idx + 1, count: n, text: line });
  });
  return hits;
}

/**
 * Safely strip prose Chinese full stops (`。`) without touching code fences
 * (including indented fences inside lists), multi-backtick inline code, math,
 * or link destinations. Also strips trailing `。` before closing `**`/`*`
 * and cleans any `**， ` stray space artifact caused by period replacement.
 */
export function stripProsePeriodsSafe(body) {
  let removed = 0;
  const outLines = [];

  walkBodyLines(body, (line, _idx, kind) => {
    if (kind !== 'prose-line' || !line.includes('。')) {
      outLines.push(line);
      return;
    }
    const tokens = tokenizeInlineLine(line);
    // Find last token index that has non-whitespace content
    let lastContentIdx = -1;
    for (let t = tokens.length - 1; t >= 0; t--) {
      if (tokens[t].raw.trim()) {
        lastContentIdx = t;
        break;
      }
    }

    const rebuilt = tokens.map((tok, ti) => {
      if (tok.type !== 'prose' || !tok.raw.includes('。')) return tok.raw;
      const hits = tok.raw.match(/。/g);
      if (hits) removed += hits.length;
      let val = tok.raw;
      if (ti === lastContentIdx) {
        // Remove end-of-line period even when wrapped right before closing ** or *
        val = val.replace(/。(?=(?:\*{1,2})?\s*$)/g, '');
      }
      // Replace remaining mid-line periods with Chinese comma, dropping space right after `**，`
      val = val.replace(/。/g, '，');
      val = val.replace(/\*\*，[ \t]+/g, '**，');
      return val;
    });

    outLines.push(rebuilt.join(''));
  });

  return { nextBody: outLines.join('\n'), removed };
}

/**
 * Rehype sanitizer for Studio preview: enforces safe URL schemes, strips event
 * handlers, and adds `target="_blank" rel="noopener noreferrer"` for external links.
 */
function rehypeSanitizePreview() {
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'element' && node.properties) {
      for (const key of Object.keys(node.properties)) {
        if (/^on/i.test(key)) {
          delete node.properties[key];
        }
      }
      if (node.tagName === 'a') {
        const href = String(node.properties.href ?? '').trim();
        if (!href || !SAFE_URL_RE.test(href)) {
          delete node.properties.href;
        } else if (/^https?:\/\//i.test(href)) {
          node.properties.target = '_blank';
          node.properties.rel = 'noopener noreferrer';
        }
      } else if (node.tagName === 'img') {
        const src = String(node.properties.src ?? '').trim();
        if (!src || !SAFE_URL_RE.test(src)) {
          delete node.properties.src;
        }
      }
    }
    if (Array.isArray(node.children)) {
      for (const child of node.children) walk(child);
    }
  };
  return (tree) => walk(tree);
}

const previewProcessor = unified()
  .use(remarkParse)
  .use(remarkGfm)
  .use(remarkCjkFriendly)
  .use(remarkMath)
  .use(remarkRehype) // allowDangerousHtml: false — raw <script> etc. are safely stripped
  .use(rehypeKatex, { strict: 'ignore', throwOnError: false })
  .use(rehypeTerminalCallouts)
  .use(rehypeSanitizePreview)
  .use(rehypeStringify);

/**
 * Render Markdown with the exact same remark/rehype pipeline as Astro (minus Shiki),
 * strictly sanitized for local Studio preview.
 */
export async function renderSafeMarkdown(markdown) {
  const vfile = await previewProcessor.process(String(markdown ?? ''));
  return String(vfile);
}

export async function renderSafeMarkdownBlocks(blocks) {
  if (!Array.isArray(blocks)) return [];
  return Promise.all(blocks.map((b) => renderSafeMarkdown(String(b ?? ''))));
}
