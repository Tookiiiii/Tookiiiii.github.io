import fs from 'node:fs';
import path from 'node:path';
import type { APIRoute, GetStaticPaths } from 'astro';
import { getCollection, type CollectionEntry } from 'astro:content';

export const prerender = true;

export const getStaticPaths: GetStaticPaths = async () => {
  const logs = await getCollection('logs');
  return logs.map((log) => ({
    params: { slug: log.id },
    props: { log },
  }));
};

function buildFallbackMarkdown(log: CollectionEntry<'logs'>): string {
  const d = log.data;
  const frontmatter = [
    '---',
    `title: ${JSON.stringify(d.title)}`,
    `date: ${JSON.stringify(d.date.toISOString())}`,
    `kind: ${JSON.stringify(d.kind)}`,
    `mood: ${JSON.stringify(d.mood)}`,
    `tags: ${JSON.stringify(d.tags)}`,
    ...(d.summary ? [`summary: ${JSON.stringify(d.summary)}`] : []),
    '---',
  ].join('\n');
  return `${frontmatter}\n\n${log.body ?? ''}\n`;
}

export const GET: APIRoute = async ({ props }) => {
  const { log } = props as { log: CollectionEntry<'logs'> };
  let raw = '';

  if (log.filePath) {
    try {
      const abs = path.resolve(process.cwd(), log.filePath);
      if (fs.existsSync(abs)) {
        raw = fs.readFileSync(abs, 'utf8');
      }
    } catch {
      raw = '';
    }
  }

  if (!raw) {
    raw = buildFallbackMarkdown(log);
  }

  return new Response(raw, {
    headers: {
      'Content-Type': 'text/markdown; charset=utf-8',
      'Cache-Control': 'public, max-age=3600',
    },
  });
};
