export {};

declare global {
  interface Window {
    __SENRIZAN_ROUTER_HUD__?: boolean;
    __SENRIZAN_NAV_IN_FLIGHT__?: boolean;
    __SENRIZAN_BOOT_HIDE_MORPH__?: boolean;
    __SENRIZAN_VEIL_TIMER__?: number;
    __SENRIZAN_HEADER_BOOTED__?: boolean;
    __SENRIZAN_RESET_HEADER_LOCK__?: () => void;
    __SENRIZAN_LB_BOOTED__?: boolean;
    __SENRIZAN_SEL_ASK_BOOTED__?: boolean;
    __SENRIZAN_KT_BOUND__?: boolean;
    __SENRIZAN_GISCUS_BOOTED__?: boolean;
    __SENRIZAN_CANVAS_BOOTED__?: boolean;
    __SENRIZAN_BGM_BOOTED__?: boolean;
    __SENRIZAN_BGM__?: {
      list: () => Array<{ index: number; title: string; artist: string; src: string }>;
      current: () => { index: number; playing: boolean; track: unknown };
      playIndex: (i: number) => void;
      play: () => void;
      pause: () => void;
      toggle: () => void;
      next: () => void;
      prev: () => void;
    };
    __SENRIZAN_CMD_BOOTED__?: boolean;
    __SENRIZAN_POST_DETAIL_BOOTED__?: boolean;
    __SENRIZAN_LOG_DETAIL_BOOTED__?: boolean;
    __SENRIZAN_POSTS_LIST_BOOTED__?: boolean;
    __SENRIZAN_POSTS_KT_HANDLER__?: (e: Event) => void;
    __SENRIZAN_LOGS_LIST_BOOTED__?: boolean;
    __SENRIZAN_HOME_BOOTED__?: boolean;
    __SENRIZAN_ABOUT_BOOTED__?: boolean;
    __SENRIZAN_FRIENDS_BOOTED__?: boolean;
    __SENRIZAN_TOC_SCROLL__?: (() => void) | null;
    __SENRIZAN_TOC_RESIZE__?: (() => void) | null;
    __syncSenrizanThemeColor?: () => void;
    __applySenrizanTheme?: (
      nextPref: 'auto' | 'light' | 'dark',
      originPt?: { x: number; y: number },
    ) => { pref: string; resolved: string };
    replaySenrizanLoader?: (modeIdx?: number) => void;
    triggerSenrizanMorph?: (targetIdx?: number) => void;
    openSenrizanCmdPalette?: (originPt?: { x: number; y: number }) => void;
    closeSenrizanCmdPalette?: () => void;
    preloadSenrizanCmdIndex?: () => void;
    openSenrizanRenInTerm?: (opts?: {
      selection?: string;
      pageTitle?: string;
      prompt?: string;
      autoSend?: boolean;
    }) => void;
  }
}
