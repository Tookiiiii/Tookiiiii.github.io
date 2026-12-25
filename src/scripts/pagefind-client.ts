export interface PagefindHit {
  url: string;
  slug: string;
  type: 'post' | 'log';
  title: string;
  category: string;
  date: string;
  excerptRaw: string;
  excerptHtml: string;
}

interface PagefindRawResult {
  data: () => Promise<{
    url?: string;
    excerpt?: string;
    meta?: Record<string, string>;
  }>;
}

interface PagefindApi {
  init: () => Promise<void>;
  search: (
    query: string,
    opts?: { filters?: Record<string, string> },
  ) => Promise<{ results: PagefindRawResult[] }>;
}

let pfPromise: Promise<PagefindApi | null> | null = null;

function escHtml(s: string): string {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function sanitizePagefindExcerpt(rawExcerpt: string, markClass = 'term-match-mark'): string {
  const safeClass = escHtml(markClass);
  const parts = String(rawExcerpt || '').split(/(<mark>[\s\S]*?<\/mark>)/gi);
  return parts
    .map((part) => {
      const m = part.match(/^<mark>([\s\S]*?)<\/mark>$/i);
      if (m) return `<mark class="${safeClass}">${escHtml(m[1])}</mark>`;
      return escHtml(part);
    })
    .join('');
}

function extractSlugFromUrl(url: string, typeHint?: string): string {
  const clean = String(url || '').split('#')[0].split('?')[0];
  const m = clean.match(/^\/(?:posts|logs)\/([^/]+?)(?:\/index\.html)?\/?$/);
  if (m) return decodeURIComponent(m[1]);
  if (typeHint === 'log') {
    const ml = clean.match(/\/logs\/([^/]+)/);
    if (ml) return decodeURIComponent(ml[1]);
  }
  return clean.replace(/^\/+|\/+$|\/index\.html$/g, '');
}

async function getPagefind(): Promise<PagefindApi | null> {
  if (!pfPromise) {
    pfPromise = (async () => {
      try {
        const url = '/pagefind/pagefind.js';
        const mod = (await import(/* @vite-ignore */ url)) as PagefindApi;
        if (mod && typeof mod.search === 'function') {
          if (typeof mod.init === 'function') {
            await mod.init();
          }
          return mod;
        }
        pfPromise = null;
        return null;
      } catch {
        pfPromise = null;
        return null;
      }
    })();
  }
  return pfPromise;
}

export async function searchPagefind(
  query: string,
  opts: { type?: 'post' | 'log'; limit?: number; markClass?: string } = {},
): Promise<PagefindHit[] | null> {
  const q = String(query || '').trim();
  if (!q) return [];
  const pf = await getPagefind();
  if (!pf) return null;

  try {
    const searchOpts = opts.type ? { filters: { type: opts.type } } : undefined;
    const res = await pf.search(q, searchOpts);
    const limit = Math.max(1, Math.min(50, opts.limit ?? 20));
    const slice = (res?.results || []).slice(0, limit);
    const datas = await Promise.all(slice.map((r) => r.data()));
    const markClass = opts.markClass ?? 'pf-match-mark';

    return datas.map((d) => {
      const url = d.url || '';
      const rawType = d.meta?.type || (url.startsWith('/logs/') ? 'log' : 'post');
      const type: 'post' | 'log' = rawType === 'log' ? 'log' : 'post';
      const slug = d.meta?.slug || extractSlugFromUrl(url, type);
      const excerptRaw = d.excerpt || '';
      return {
        url,
        slug,
        type,
        title: d.meta?.title || slug,
        category: d.meta?.category || '',
        date: d.meta?.date || '',
        excerptRaw,
        excerptHtml: sanitizePagefindExcerpt(excerptRaw, markClass),
      };
    });
  } catch {
    return null;
  }
}
