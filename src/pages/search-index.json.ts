import fs from 'node:fs';
import path from 'node:path';
import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';
import { buildKnowledgeTree, getCategoryKey, type TreeNode } from '@/data/taxonomy';
import { siteConfig } from '@/config/site';
import friendsData from '@/data/friends.json';
import projectsData from '@/data/projects.json';

export const prerender = true;

interface VfsTreeMeta {
  key: string;
  segment: string;
  label: string;
  icon: string;
  totalCount: number;
  children: VfsTreeMeta[];
}

function toVfsTreeMeta(nodes: TreeNode[]): VfsTreeMeta[] {
  return nodes.map((n) => ({
    key: n.key,
    segment: n.key.split('/').pop() || n.key,
    label: n.label,
    icon: n.icon,
    totalCount: n.totalCount,
    children: toVfsTreeMeta(n.children),
  }));
}

function stripMarkdownExcerpt(body: string | undefined, fallback: string): string {
  const raw = (body || '')
    .replace(/```[\s\S]*?```/g, ' [code] ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/^>\s?/gm, '')
    .replace(/[*_`~]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  const text = raw || fallback || '';
  return text.length > 260 ? `${text.slice(0, 260)}…` : text;
}

function calcRawByteSize(filePath: string | undefined, fallbackBody: string | undefined): number {
  if (filePath) {
    try {
      const abs = path.resolve(process.cwd(), filePath);
      if (fs.existsSync(abs)) {
        return fs.statSync(abs).size;
      }
    } catch {
      // fall back to body byte size
    }
  }
  return Buffer.byteLength(fallbackBody || '', 'utf8');
}

function slugifyFile(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9\u4e00-\u9fa5_-]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'item';
}

export const GET: APIRoute = async () => {
  const rawPosts = (await getCollection('posts', ({ data }) => !data.draft)).sort(
    (a, b) => Number(b.data.pinned) - Number(a.data.pinned) || b.data.date.valueOf() - a.data.date.valueOf(),
  );

  const tree = toVfsTreeMeta(buildKnowledgeTree(rawPosts));

  const fmtBeijingDate = (d: Date): string =>
    new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Shanghai',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(d);

  const posts = rawPosts.map((p) => {
    const catKey = getCategoryKey(p.data.category);
    const vfsDir = `/posts/${catKey}`;
    const filename = `${p.id}.md`;
    return {
      type: 'post' as const,
      id: p.id,
      filename,
      title: p.data.title,
      shortTitle: p.data.shortTitle || p.data.title,
      href: `/posts/${p.id}`,
      rawUrl: `/raw/posts/${p.id}.md`,
      vfsDir,
      vfsPath: `${vfsDir}/${filename}`,
      meta: p.data.category,
      tags: p.data.tags,
      desc: p.data.description,
      excerpt: stripMarkdownExcerpt(p.body, p.data.description),
      bytes: calcRawByteSize(p.filePath, p.body),
      date: fmtBeijingDate(p.data.date),
      pinned: p.data.pinned,
    };
  });

  const rawLogs = (await getCollection('logs')).sort(
    (a, b) => Number(b.data.pinned) - Number(a.data.pinned) || b.data.date.valueOf() - a.data.date.valueOf(),
  );

  const logs = rawLogs.map((l) => {
    const filename = `${l.id}.md`;
    return {
      type: 'log' as const,
      id: l.id,
      filename,
      title: l.data.title,
      href: `/logs/${l.id}`,
      rawUrl: `/raw/logs/${l.id}.md`,
      vfsDir: '/logs',
      vfsPath: `/logs/${filename}`,
      meta: l.data.mood,
      kind: l.data.kind,
      tags: l.data.tags,
      desc: l.data.summary,
      excerpt: stripMarkdownExcerpt(l.body, l.data.summary),
      bytes: calcRawByteSize(l.filePath, l.body),
      date: fmtBeijingDate(l.data.date),
      pinned: l.data.pinned,
    };
  });

  const projects = projectsData.map((pr) => ({
    id: pr.id,
    filename: `${slugifyFile(pr.id)}.txt`,
    name: pr.name,
    repoUrl: pr.repoUrl,
    description: pr.description,
    status: pr.status,
    tags: pr.tags,
  }));

  const friends = friendsData.map((fr) => {
    const baseName = slugifyFile(fr.name || '');
    const safeName = baseName === 'item' && fr.id ? slugifyFile(fr.id) : baseName;
    return {
      id: fr.id,
      filename: `${safeName}.lnk`,
      name: fr.name,
      url: fr.url,
      description: fr.description,
      tag: fr.tag,
    };
  });

  const bgm = siteConfig.bgmTracks.map((tr, i) => {
    const mp3Name = tr.src.split('/').pop() || `${tr.id}.mp3`;
    const lrcName = tr.lrcUrl ? tr.lrcUrl.split('/').pop() || `${tr.id}.lrc` : '';
    return {
      index: i + 1,
      id: tr.id,
      title: tr.title,
      artist: tr.artist,
      src: tr.src,
      lrcUrl: tr.lrcUrl || '',
      mp3Name,
      lrcName,
    };
  });

  const site = {
    title: siteConfig.title,
    subtitle: siteConfig.subtitle,
    handle: siteConfig.handle,
    author: siteConfig.author,
    bio: siteConfig.bio,
    siteUrl: siteConfig.siteUrl,
    buildDate: siteConfig.buildDate,
    github: siteConfig.social.github,
    email: siteConfig.social.gmail || siteConfig.social.email,
    modelId: siteConfig.aiConfig.modelId,
  };

  return new Response(
    JSON.stringify({ posts, logs, tree, projects, friends, bgm, site }),
    {
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'public, max-age=300',
      },
    },
  );
};
