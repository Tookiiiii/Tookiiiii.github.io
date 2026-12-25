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
import { senrizanShikiTransformer } from './scripts/shiki-senrizan-transformer.mjs';
import { rehypeTerminalCallouts } from './scripts/rehype-terminal-callouts.mjs';
import { pagefindDevVitePlugin } from './scripts/vite-pagefind-dev.mjs';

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
      rehypePlugins: isAstroDev
        ? [rehypeKatex, rehypeTerminalCallouts, rehypeDevSourceLines]
        : [rehypeKatex, rehypeTerminalCallouts],
    }),
    shikiConfig: {
      theme: 'vitesse-dark',
      wrap: false,
      transformers: [senrizanShikiTransformer()],
      langAlias: {
        vbscript: 'vb',
        brainfuck: 'plaintext',
        renpy: 'python',
      },
    },
  },
  vite: {
    plugins: isAstroDev
      ? [tailwindcss(), localLiveEditVitePlugin(), pagefindDevVitePlugin()]
      : [tailwindcss()],
  },
});
