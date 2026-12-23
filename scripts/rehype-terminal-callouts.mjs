/**
 * Zero-dependency rehype plugin converting GitHub-style alert blockquotes
 * (> [!NOTE], > [!TIP], > [!IMPORTANT], > [!WARNING], > [!CAUTION])
 * into Senrizan terminal-style callouts while preserving data-lle/data-src attrs.
 */

const CALLOUT_BADGES = {
  note: 'STDOUT // NOTE',
  tip: 'HINT // TIP',
  important: 'SYS // IMPORTANT',
  warning: 'STDERR // WARNING',
  caution: 'FATAL // CAUTION',
};

const CALLOUT_RE = /^\s*\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\](?:[ \t]+([^\n]*))?(?:\r?\n|$)/i;

function findFirstTextNode(node) {
  if (!node) return null;
  if (node.type === 'text') return node;
  if (Array.isArray(node.children)) {
    for (const child of node.children) {
      const found = findFirstTextNode(child);
      if (found) return found;
    }
  }
  return null;
}

function isWhitespaceOnlyNode(node) {
  if (!node) return true;
  if (node.type === 'text') return !node.value || !node.value.trim();
  if (node.type === 'element' && node.tagName === 'br') return true;
  if (node.type === 'element' && Array.isArray(node.children)) {
    return node.children.every(isWhitespaceOnlyNode);
  }
  return false;
}

function transformBlockquote(node) {
  if (!Array.isArray(node.children)) return;
  const firstPIdx = node.children.findIndex(
    (c) => c.type === 'element' && c.tagName === 'p',
  );
  if (firstPIdx === -1) return;

  const firstP = node.children[firstPIdx];
  const firstText = findFirstTextNode(firstP);
  if (!firstText || typeof firstText.value !== 'string') return;

  const match = firstText.value.match(CALLOUT_RE);
  if (!match) return;

  const kind = match[1].toLowerCase();
  const customTitle = (match[2] || '').trim();
  firstText.value = firstText.value.slice(match[0].length);

  // Strip a stray leading <br> or empty leading whitespace inside first <p>
  if (Array.isArray(firstP.children)) {
    while (firstP.children.length > 0) {
      const head = firstP.children[0];
      if (head.type === 'text' && (!head.value || !head.value.trim())) {
        firstP.children.shift();
      } else if (head.type === 'element' && head.tagName === 'br') {
        firstP.children.shift();
        break;
      } else {
        break;
      }
    }
  }

  if (isWhitespaceOnlyNode(firstP)) {
    node.children.splice(firstPIdx, 1);
  }

  node.properties = node.properties || {};
  const existingCls = Array.isArray(node.properties.className)
    ? node.properties.className
    : typeof node.properties.className === 'string'
      ? node.properties.className.split(/\s+/).filter(Boolean)
      : [];
  node.properties.className = [...existingCls, 'term-callout', `term-callout-${kind}`];

  const titleChildren = [
    {
      type: 'element',
      tagName: 'span',
      properties: { className: ['term-callout-badge'] },
      children: [{ type: 'text', value: CALLOUT_BADGES[kind] || kind.toUpperCase() }],
    },
  ];
  if (customTitle) {
    titleChildren.push({
      type: 'element',
      tagName: 'span',
      properties: {},
      children: [{ type: 'text', value: customTitle }],
    });
  }

  node.children.unshift({
    type: 'element',
    tagName: 'div',
    properties: { className: ['term-callout-title'] },
    children: titleChildren,
  });
}

function walk(node) {
  if (!node || !Array.isArray(node.children)) return;
  for (const child of node.children) {
    if (child.type === 'element' && child.tagName === 'blockquote') {
      transformBlockquote(child);
    }
    walk(child);
  }
}

export function rehypeTerminalCallouts() {
  return (tree) => {
    walk(tree);
  };
}
