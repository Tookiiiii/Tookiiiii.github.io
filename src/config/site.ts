import rawSite from '@/data/site.json';

export interface LocalTrack {
  id: string;
  title: string;
  artist: string;
  src: string;
  lrcUrl: string;
  cover?: string;
}

export const siteConfig = {
  ...rawSite,
  nav: [
    { label: 'HOME', zh: '首页', href: '/' },
    { label: 'POSTS', zh: '文章', href: '/posts' },
    { label: 'LOGS', zh: 'T的发癫纪录', href: '/logs' },
    { label: 'ARCHIVE', zh: '归档', href: '/archive' },
    { label: 'FRIENDS', zh: '友链', href: '/friends' },
    { label: 'ABOUT', zh: '关于', href: '/about' },
  ],
  bgmTracks: rawSite.bgmTracks as LocalTrack[],
  giscus: {
    ...rawSite.giscus,
    repoId: import.meta.env.PUBLIC_GISCUS_REPO_ID || rawSite.giscus.repoId || '',
    category: import.meta.env.PUBLIC_GISCUS_CATEGORY || rawSite.giscus.category || 'General',
    categoryId: import.meta.env.PUBLIC_GISCUS_CATEGORY_ID || rawSite.giscus.categoryId || '',
  },
};
