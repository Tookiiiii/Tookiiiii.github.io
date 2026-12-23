import fs from 'node:fs';
import path from 'node:path';
import type { APIRoute, GetStaticPaths } from 'astro';
import { getCollection, type CollectionEntry } from 'astro:content';

export const prerender = true;

export const getStaticPaths: GetStaticPaths = async () => {
  const posts = await getCollection('posts', ({ data }) => !data.draft);
  return posts.map((post) => ({
    params: { slug: post.id },
    props: { post },
  }));
};

function buildFallbackMarkdown(post: CollectionEntry<'posts'>): string {
  const d = post.data;
  const frontmatter = [
    '---',
    `title: ${JSON.stringify(d.title)}`,
    `date: ${JSON.stringify(d.date.toISOString())}`,
    `category: ${JSON.stringify(d.category)}`,
    `tags: ${JSON.stringify(d.tags)}`,
    ...(d.description ? [`description: ${JSON.stringify(d.description)}`] : []),
    '---',
  ].join('\n');
  return `${frontmatter}\n\n${post.body ?? ''}\n`;
}

export const GET: APIRoute = async ({ props }) => {
  const { post } = props as { post: CollectionEntry<'posts'> };
  let raw = '';

  if (post.filePath) {
    try {
      const abs = path.resolve(process.cwd(), post.filePath);
      if (fs.existsSync(abs)) {
        raw = fs.readFileSync(abs, 'utf8');
      }
    } catch {
      raw = '';
    }
  }

  if (!raw) {
    raw = buildFallbackMarkdown(post);
  }

  return new Response(raw, {
    headers: {
      'Content-Type': 'text/markdown; charset=utf-8',
      'Cache-Control': 'public, max-age=3600',
    },
  });
};
