/**
 * Zero-dependency Shiki transformer for Senrizan blog:
 *   1. Meta line-range highlight: ```c {2,4-6}
 *   2. Trailing marker comments: // [!code ++]  |  # [!code --]  |  // [!code highlight]
 */

function parseHighlightMeta(rawMeta) {
  const set = new Set();
  if (!rawMeta || typeof rawMeta !== 'string') return set;
  const match = rawMeta.match(/\{([\d,\s-]+)\}/);
  if (!match) return set;
  for (const part of match[1].split(',')) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const range = trimmed.match(/^(\d+)\s*-\s*(\d+)$/);
    if (range) {
      const start = Number(range[1]);
      const end = Number(range[2]);
      if (Number.isFinite(start) && Number.isFinite(end) && end >= start) {
        for (let i = start; i <= Math.min(end, start + 500); i++) set.add(i);
      }
    } else if (/^\d+$/.test(trimmed)) {
      set.add(Number(trimmed));
    }
  }
  return set;
}

const MARKER_RE = /(?:\/\/|#|\/\*|--)\s*\[!code\s+(\+\+|--|highlight)\]\s*(?:\*\/)?\s*$/;

function getLineText(node) {
  let out = '';
  for (const child of node.children || []) {
    if (child.type === 'text') {
      out += child.value || '';
    } else if (child.children) {
      out += getLineText(child);
    }
  }
  return out;
}

function collectTextNodes(node, list = []) {
  for (const child of node.children || []) {
    if (child.type === 'text') list.push(child);
    else if (child.children) collectTextNodes(child, list);
  }
  return list;
}

function stripTrailingMarker(node, markerLen) {
  const textNodes = collectTextNodes(node);
  let remaining = markerLen;
  for (let i = textNodes.length - 1; i >= 0 && remaining > 0; i--) {
    const tn = textNodes[i];
    const val = tn.value || '';
    if (val.length <= remaining) {
      remaining -= val.length;
      tn.value = '';
    } else {
      tn.value = val.slice(0, val.length - remaining);
      remaining = 0;
    }
  }
  // Trim trailing horizontal whitespace left right before removed comment
  for (let i = textNodes.length - 1; i >= 0; i--) {
    const tn = textNodes[i];
    if (!tn.value) continue;
    tn.value = tn.value.replace(/[ \t]+$/, '');
    if (tn.value) break;
  }
}

export function senrizanShikiTransformer() {
  return {
    name: 'senrizan-code-enhance',
    preprocess() {
      const rawMeta = this.options?.meta?.__raw || '';
      this.meta = this.meta || {};
      this.meta._senrizanHighlights = parseHighlightMeta(rawMeta);
      this.meta._hasDiff = false;
    },
    line(node, line) {
      const hl = this.meta?._senrizanHighlights;
      const clsList = Array.isArray(node.properties?.class)
        ? node.properties.class
        : typeof node.properties?.class === 'string'
          ? node.properties.class.split(/\s+/).filter(Boolean)
          : [];

      const text = getLineText(node);
      const match = text.match(MARKER_RE);
      if (match) {
        const kind = match[1];
        stripTrailingMarker(node, match[0].length);
        if (kind === '++') {
          clsList.push('diff', 'add');
          if (this.meta) this.meta._hasDiff = true;
        } else if (kind === '--') {
          clsList.push('diff', 'remove');
          if (this.meta) this.meta._hasDiff = true;
        } else if (kind === 'highlight') {
          clsList.push('highlighted');
        }
      }

      if (hl && hl.has(line) && !clsList.includes('highlighted')) {
        clsList.push('highlighted');
      }

      node.properties = node.properties || {};
      node.properties.class = clsList;
    },
    pre(node) {
      if (this.meta?._hasDiff) {
        node.properties = node.properties || {};
        const clsList = Array.isArray(node.properties.class)
          ? node.properties.class
          : typeof node.properties.class === 'string'
            ? node.properties.class.split(/\s+/).filter(Boolean)
            : [];
        if (!clsList.includes('has-diff')) clsList.push('has-diff');
        node.properties.class = clsList;
      }
    },
  };
}
