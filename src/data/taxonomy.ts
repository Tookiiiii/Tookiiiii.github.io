import type { CollectionEntry } from 'astro:content';

export type PostEntry = CollectionEntry<'posts'>;

export interface TreeLeaf {
  id: string;
  title: string;
  shortTitle: string;
  date: Date;
  order?: number;
  pinned: boolean;
  categoryKey: string;
}

export interface TreeNode {
  key: string;
  label: string;
  icon: string;
  rank: number;
  defaultOpen: boolean;
  children: TreeNode[];
  posts: TreeLeaf[];
  totalCount: number;
}

interface SegmentMeta {
  key: string;
  label: string;
  icon: string;
  rank: number;
  defaultOpen?: boolean;
}

/**
 * 规范化映射：兼容现有文章的英文/简写 category，无需强改旧 Frontmatter，
 * 新增任何自定义 "A / B" 分类也会自动生成对应树枝。
 */
const CATEGORY_ROUTE_MAP: Record<string, SegmentMeta[]> = {
  // CTF 安全笔记体系
  'ctf / basics': [
    { key: 'ctf', label: 'CTF 安全笔记', icon: '🚩', rank: 10, defaultOpen: true },
    { key: 'ctf/basics', label: '入门历程', icon: '🌱', rank: 10, defaultOpen: false },
  ],
  'ctf / 入门基础': [
    { key: 'ctf', label: 'CTF 安全笔记', icon: '🚩', rank: 10, defaultOpen: true },
    { key: 'ctf/basics', label: '入门历程', icon: '🌱', rank: 10, defaultOpen: false },
  ],
  'ctf / reverse': [
    { key: 'ctf', label: 'CTF 安全笔记', icon: '🚩', rank: 10, defaultOpen: true },
    { key: 'ctf/reverse', label: '逆向体系', icon: '🎯', rank: 20, defaultOpen: true },
  ],
  'ctf / 逆向工程': [
    { key: 'ctf', label: 'CTF 安全笔记', icon: '🚩', rank: 10, defaultOpen: true },
    { key: 'ctf/reverse', label: '逆向体系', icon: '🎯', rank: 20, defaultOpen: true },
  ],
  'ctf / reverse / practice': [
    { key: 'ctf', label: 'CTF 安全笔记', icon: '🚩', rank: 10, defaultOpen: true },
    { key: 'ctf/reverse', label: '逆向体系', icon: '🎯', rank: 20, defaultOpen: true },
    { key: 'ctf/reverse/practice', label: '逆向实践', icon: '🛠️', rank: 90, defaultOpen: true },
  ],
  'ctf / 逆向工程 / 实践': [
    { key: 'ctf', label: 'CTF 安全笔记', icon: '🚩', rank: 10, defaultOpen: true },
    { key: 'ctf/reverse', label: '逆向体系', icon: '🎯', rank: 20, defaultOpen: true },
    { key: 'ctf/reverse/practice', label: '逆向实践', icon: '🛠️', rank: 90, defaultOpen: true },
  ],
  'ctf / crypto': [
    { key: 'ctf', label: 'CTF 安全笔记', icon: '🚩', rank: 10, defaultOpen: true },
    { key: 'ctf/crypto', label: '密码学', icon: '🔐', rank: 30, defaultOpen: false },
  ],
  'ctf / 密码学': [
    { key: 'ctf', label: 'CTF 安全笔记', icon: '🚩', rank: 10, defaultOpen: true },
    { key: 'ctf/crypto', label: '密码学', icon: '🔐', rank: 30, defaultOpen: false },
  ],
  'ctf / web': [
    { key: 'ctf', label: 'CTF 安全笔记', icon: '🚩', rank: 10, defaultOpen: true },
    { key: 'ctf/web-misc', label: 'Web 与杂项', icon: '🌐', rank: 40, defaultOpen: false },
  ],
  'ctf / misc': [
    { key: 'ctf', label: 'CTF 安全笔记', icon: '🚩', rank: 10, defaultOpen: true },
    { key: 'ctf/web-misc', label: 'Web 与杂项', icon: '🌐', rank: 40, defaultOpen: false },
  ],
  'ctf / web & misc': [
    { key: 'ctf', label: 'CTF 安全笔记', icon: '🚩', rank: 10, defaultOpen: true },
    { key: 'ctf/web-misc', label: 'Web 与杂项', icon: '🌐', rank: 40, defaultOpen: false },
  ],
  'ctf / ai security': [
    { key: 'ctf', label: 'CTF 安全笔记', icon: '🚩', rank: 10, defaultOpen: true },
    { key: 'ctf/ai-sec', label: 'AI 安全', icon: '🤖', rank: 50, defaultOpen: false },
  ],
  'ctf / ai 安全': [
    { key: 'ctf', label: 'CTF 安全笔记', icon: '🚩', rank: 10, defaultOpen: true },
    { key: 'ctf/ai-sec', label: 'AI 安全', icon: '🤖', rank: 50, defaultOpen: false },
  ],
  'ctf / pwn': [
    { key: 'ctf', label: 'CTF 安全笔记', icon: '🚩', rank: 10, defaultOpen: true },
    { key: 'ctf/pwn', label: '二进制安全 (Pwn)', icon: '🐞', rank: 60, defaultOpen: false },
  ],
  'ctf / writeup': [
    { key: 'ctf', label: 'CTF 安全笔记', icon: '🚩', rank: 10, defaultOpen: true },
    { key: 'ctf/writeup', label: '比赛与刷题 WP', icon: '🏆', rank: 70, defaultOpen: false },
  ],
  'ctf / official': [
    { key: 'ctf', label: 'CTF 安全笔记', icon: '🚩', rank: 10, defaultOpen: true },
    { key: 'ctf/official', label: '招新与命题官解', icon: '✍️', rank: 75, defaultOpen: false },
  ],
  'ctf / 命题官解': [
    { key: 'ctf', label: 'CTF 安全笔记', icon: '🚩', rank: 10, defaultOpen: true },
    { key: 'ctf/official', label: '招新与命题官解', icon: '✍️', rank: 75, defaultOpen: false },
  ],
  'ctf / appendix': [
    { key: 'ctf', label: 'CTF 安全笔记', icon: '🚩', rank: 10, defaultOpen: true },
    { key: 'ctf/appendix', label: '附录与速查', icon: '📚', rank: 85, defaultOpen: false },
  ],
  'ctf / 附录': [
    { key: 'ctf', label: 'CTF 安全笔记', icon: '🚩', rank: 10, defaultOpen: true },
    { key: 'ctf/appendix', label: '附录与速查', icon: '📚', rank: 85, defaultOpen: false },
  ],
  'ctf': [
    { key: 'ctf', label: 'CTF 安全笔记', icon: '🚩', rank: 10, defaultOpen: true },
    { key: 'ctf/misc', label: '综合笔记', icon: '📝', rank: 90, defaultOpen: false },
  ],

  // 开发与折腾体系
  'dev / blog': [
    { key: 'dev', label: '开发与折腾', icon: '🛠️', rank: 20, defaultOpen: true },
    { key: 'dev/blog', label: '建站与工程', icon: '⚡', rank: 10, defaultOpen: false },
  ],
  'ai / audio': [
    { key: 'dev', label: '开发与折腾', icon: '🛠️', rank: 20, defaultOpen: true },
    { key: 'dev/audio', label: 'AI 音频翻唱', icon: '🎧', rank: 20, defaultOpen: false },
  ],
  'ai / agent': [
    { key: 'dev', label: '开发与折腾', icon: '🛠️', rank: 20, defaultOpen: true },
    { key: 'dev/agent', label: 'AI Agent & Bot', icon: '✨', rank: 30, defaultOpen: false },
  ],
  'debug / windows': [
    { key: 'dev', label: '开发与折腾', icon: '🛠️', rank: 20, defaultOpen: true },
    { key: 'dev/debug', label: '系统与驱动排障', icon: '🔧', rank: 40, defaultOpen: false },
  ],
};

function slugifySegment(seg: string): string {
  return seg
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '-')
    .replace(/[^a-z0-9\u4e00-\u9fa5_-]/g, '');
}

export function resolveCategorySegments(rawCategory: string): SegmentMeta[] {
  const normalized = rawCategory
    .split('/')
    .map((s) => s.trim())
    .filter(Boolean)
    .join(' / ')
    .toLowerCase();

  const mapped = CATEGORY_ROUTE_MAP[normalized];
  if (mapped) {
    return mapped.filter((x): x is SegmentMeta => Boolean(x));
  }

  const parts = rawCategory
    .split('/')
    .map((s) => s.trim())
    .filter(Boolean);

  if (parts.length === 0) {
    return [{ key: 'uncategorized', label: '未分类', icon: '📄', rank: 99, defaultOpen: false }];
  }

  const segments: SegmentMeta[] = [];
  let accKey = '';
  parts.forEach((part, i) => {
    const slug = slugifySegment(part) || `cat-${i}`;
    accKey = accKey ? `${accKey}/${slug}` : slug;
    segments.push({
      key: accKey,
      label: part,
      icon: i === 0 ? '📁' : '📄',
      rank: 50 + i,
      defaultOpen: i === 0,
    });
  });
  return segments;
}

export function getCategoryKey(rawCategory: string): string {
  const segs = resolveCategorySegments(rawCategory);
  return segs[segs.length - 1]?.key ?? 'uncategorized';
}

export function getCategoryBreadcrumb(rawCategory: string): { key: string; label: string; icon: string }[] {
  return resolveCategorySegments(rawCategory).map((s) => ({
    key: s.key,
    label: s.label,
    icon: s.icon,
  }));
}

/**
 * 知识树内文章排序：优先按显式 `order` 升序，否则按写作日期 `date` 升序
 * （沿着大一入门 → 进阶的真实学习顺序排布）。
 */
function compareTreeLeaves(a: TreeLeaf, b: TreeLeaf): number {
  const oa = a.order ?? Number.MAX_SAFE_INTEGER;
  const ob = b.order ?? Number.MAX_SAFE_INTEGER;
  if (oa !== ob) return oa - ob;
  return a.date.valueOf() - b.date.valueOf();
}

export function buildKnowledgeTree(posts: PostEntry[]): TreeNode[] {
  const rootMap = new Map<string, TreeNode>();

  for (const post of posts) {
    const segs = resolveCategorySegments(post.data.category);
    let currentList = rootMap;
    let parentNode: TreeNode | null = null;

    for (const seg of segs) {
      let node = currentList.get(seg.key);
      if (!node) {
        node = {
          key: seg.key,
          label: seg.label,
          icon: seg.icon,
          rank: seg.rank,
          defaultOpen: seg.defaultOpen ?? false,
          children: [],
          posts: [],
          totalCount: 0,
        };
        currentList.set(seg.key, node);
        if (parentNode) {
          parentNode.children.push(node);
        }
      }
      parentNode = node;
      // Use a temporary child lookup by key
      const childMap = new Map<string, TreeNode>();
      for (const ch of node.children) childMap.set(ch.key, ch);
      currentList = childMap;
    }

    if (parentNode) {
      parentNode.posts.push({
        id: post.id,
        title: post.data.title,
        shortTitle: post.data.shortTitle || post.data.title,
        date: post.data.date,
        order: post.data.order,
        pinned: post.data.pinned,
        categoryKey: parentNode.key,
      });
    }
  }

  function finalize(node: TreeNode): number {
    node.posts.sort(compareTreeLeaves);
    node.children.sort((a, b) => a.rank - b.rank || a.label.localeCompare(b.label, 'zh-CN'));
    let total = node.posts.length;
    for (const ch of node.children) {
      total += finalize(ch);
    }
    node.totalCount = total;
    return total;
  }

  const roots = Array.from(rootMap.values()).sort(
    (a, b) => a.rank - b.rank || a.label.localeCompare(b.label, 'zh-CN'),
  );
  for (const r of roots) finalize(r);
  return roots;
}

export function flattenKnowledgeTree(nodes: TreeNode[]): TreeLeaf[] {
  const out: TreeLeaf[] = [];
  function walk(list: TreeNode[]) {
    for (const n of list) {
      for (const p of n.posts) out.push(p);
      walk(n.children);
    }
  }
  walk(nodes);
  return out;
}

export function getTreeNeighborsFromFlat(
  flat: TreeLeaf[],
  currentId: string,
): { prev: TreeLeaf | null; next: TreeLeaf | null; sameSectionPrev: boolean; sameSectionNext: boolean } {
  const idx = flat.findIndex((p) => p.id === currentId);
  if (idx === -1) {
    return { prev: null, next: null, sameSectionPrev: false, sameSectionNext: false };
  }
  const cur = flat[idx];
  const prev = idx > 0 ? flat[idx - 1] : null;
  const next = idx < flat.length - 1 ? flat[idx + 1] : null;
  return {
    prev,
    next,
    sameSectionPrev: Boolean(prev && prev.categoryKey === cur.categoryKey),
    sameSectionNext: Boolean(next && next.categoryKey === cur.categoryKey),
  };
}

export function getTreeNeighbors(
  posts: PostEntry[],
  currentId: string,
): { prev: TreeLeaf | null; next: TreeLeaf | null; sameSectionPrev: boolean; sameSectionNext: boolean } {
  const tree = buildKnowledgeTree(posts);
  const flat = flattenKnowledgeTree(tree);
  return getTreeNeighborsFromFlat(flat, currentId);
}
