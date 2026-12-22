// @ts-check
import { defineConfig } from 'astro/config';
import vercel from '@astrojs/vercel';
import react from '@astrojs/react';
import sitemap from '@astrojs/sitemap';
import { unified } from '@astrojs/markdown-remark';
import tailwindcss from '@tailwindcss/vite';
import remarkCjkFriendly from 'remark-cjk-friendly';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import {
  remarkDevSourceLines,
  rehypeDevSourceLines,
  localLiveEditVitePlugin,
} from './scripts/local-live-edit-plugin.mjs';

const isAstroDev = process.argv.includes('dev');

export default defineConfig({
  site: 'https://tookiii.me',
  output: 'static',
  devToolbar: {
    enabled: false,
  },
  prefetch: {
    prefetchAll: true,
    defaultStrategy: 'hover',
  },
  adapter: vercel({
    imageService: true,
  }),
  integrations: [react(), sitemap()],
  markdown: {
    processor: unified({
      remarkPlugins: isAstroDev
        ? [remarkCjkFriendly, remarkMath, remarkDevSourceLines]
        : [remarkCjkFriendly, remarkMath],
      rehypePlugins: isAstroDev ? [rehypeKatex, rehypeDevSourceLines] : [rehypeKatex],
    }),
    shikiConfig: {
      theme: 'vitesse-dark',
      wrap: false,
      langAlias: {
        vbscript: 'vb',
        brainfuck: 'plaintext',
        renpy: 'python',
      },
    },
  },
  vite: {
    plugins: isAstroDev ? [tailwindcss(), localLiveEditVitePlugin()] : [tailwindcss()],
  },
});
