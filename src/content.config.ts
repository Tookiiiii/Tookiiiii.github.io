import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

const parseBeijingDate = (val: unknown): unknown => {
  if (typeof val === 'string') {
    const trimmed = val.trim();
    const mDateTime = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}(?::\d{2})?)$/.exec(trimmed);
    if (mDateTime) {
      const timePart = mDateTime[2].length === 5 ? `${mDateTime[2]}:00` : mDateTime[2];
      return new Date(`${mDateTime[1]}T${timePart}+08:00`);
    }
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
      return new Date(`${trimmed}T00:00:00+08:00`);
    }
  }
  return val;
};

const beijingDate = z.preprocess(parseBeijingDate, z.coerce.date());

const posts = defineCollection({
  loader: glob({ pattern: '**/*.{md,mdx}', base: './src/content/posts' }),
  schema: z.object({
    title: z.string(),
    date: beijingDate,
    updated: beijingDate.optional(),
    category: z.string().default('CTF'),
    tags: z.array(z.string()).default([]),
    description: z.string().default(''),
    cover: z.string().optional(),
    coverPosition: z.string().default('50% 20%'),
    shortTitle: z.string().optional(),
    order: z.number().optional(),
    draft: z.boolean().default(false),
    pinned: z.boolean().default(false),
  }),
});

/** T的发癫纪录：碎碎念 / 日记 / 相册图集统一内容流 */
const logs = defineCollection({
  loader: glob({ pattern: '**/*.{md,mdx}', base: './src/content/logs' }),
  schema: z.object({
    title: z.string(),
    date: beijingDate,
    kind: z.enum(['rant', 'diary', 'album']).default('rant'),
    mood: z.string().default('⚡ 发癫中'),
    tags: z.array(z.string()).default([]),
    summary: z.string().default(''),
    photos: z
      .array(
        z.object({
          src: z.string(),
          caption: z.string().optional(),
          position: z.string().optional(),
        }),
      )
      .default([]),
    pinned: z.boolean().default(false),
  }),
});

export const collections = { posts, logs };
