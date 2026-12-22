import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';

export const prerender = true;

export const GET: APIRoute = async () => {
  const posts = (await getCollection('posts', ({ data }) => !data.draft))
    .sort((a, b) => Number(b.data.pinned) - Number(a.data.pinned) || b.data.date.valueOf() - a.data.date.valueOf())
    .map((p) => ({
      type: 'post' as const,
      id: p.id,
      title: p.data.title,
      href: `/posts/${p.id}`,
      meta: p.data.category,
      tags: p.data.tags,
      desc: p.data.description,
      date: p.data.date.toISOString().slice(0, 10),
    }));

  const logs = (await getCollection('logs'))
    .sort((a, b) => Number(b.data.pinned) - Number(a.data.pinned) || b.data.date.valueOf() - a.data.date.valueOf())
    .map((l) => ({
      type: 'log' as const,
      id: l.id,
      title: l.data.title,
      href: `/logs/${l.id}`,
      meta: l.data.mood,
      tags: l.data.tags,
      desc: l.data.summary,
      date: l.data.date.toISOString().slice(0, 10),
    }));

  return new Response(JSON.stringify({ posts, logs }), {
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'public, max-age=300',
    },
  });
};
