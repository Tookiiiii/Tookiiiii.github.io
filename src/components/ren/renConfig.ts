export type RenMood =
  | "normal"
  | "happy"
  | "shy"
  | "battle"
  | "doppel"
  | "shock"
  | "sleepy";

export type RenAnimKey =
  | "wait"
  | "app"
  | "stance"
  | "stance_con"
  | "reaction"
  | "pet_blush"
  | "clover_blessing"
  | "activate_cheer"
  | "idle_look"
  | "music_vibe"
  | "shy_peek"
  | "twirl_happy"
  | "sleepy_yawn"
  | "flatline"
  | "dizzy"
  | "shadow_wait"
  | "attackv_full"
  | "doppel_intro"
  | "doppel_hover"
  | "doppel_shock";

export interface RenSpriteMeta {
  key: RenAnimKey;
  src: string;
  width: number;
  height: number;
  offsetX: number;
  offsetY: number;
  durationMs: number;
  loop: boolean;
}

/** Display scale for regular/shadow/slash animations relative to native WebP size */
export const STAND_DISPLAY_SCALE = 0.64;

/** Expanded zero-clip standing box (328x300 native -> 210x192 CSS, keeping character exact same size) */
export const STAGE_WIDTH = Math.round(328 * STAND_DISPLAY_SCALE); // 210px
export const STAGE_HEIGHT = Math.round(300 * STAND_DISPLAY_SCALE); // 192px

const STAND_SIZE = {
  width: STAGE_WIDTH,
  height: STAGE_HEIGHT,
  offsetX: 0,
  offsetY: 0,
};

/** attackv_full (465x522 native, anchorOffsetPx=[-117.78, -85.8]) -> 0.0px boot alignment */
const SLASH_SIZE = {
  width: Math.round(465 * STAND_DISPLAY_SCALE), // 298px
  height: Math.round(522 * STAND_DISPLAY_SCALE), // 334px
  offsetX: Math.round(-117.78 * STAND_DISPLAY_SCALE), // -75px
  offsetY: Math.round(-85.8 * STAND_DISPLAY_SCALE), // -55px
};

/** Uniform Doppel display scale: doppel_intro (396x456) embeds doppel_hover (239x399) at (92, 6) for 0.0px handoff */
const DOPPEL_DISPLAY_SCALE = 0.66;
const DOPPEL_HOVER_W = Math.round(239 * DOPPEL_DISPLAY_SCALE); // 158px
const DOPPEL_HOVER_H = Math.round(399 * DOPPEL_DISPLAY_SCALE); // 263px
const DOPPEL_HOVER_OX = Math.round((STAGE_WIDTH - DOPPEL_HOVER_W) / 2); // 26px
const DOPPEL_HOVER_OY = STAGE_HEIGHT - DOPPEL_HOVER_H; // -71px

export const REN_SPRITES: Record<RenAnimKey, RenSpriteMeta> = {
  wait: {
    key: "wait",
    src: "/ren/wait.webp",
    ...STAND_SIZE,
    durationMs: 1700,
    loop: true,
  },
  app: {
    key: "app",
    src: "/ren/app.webp",
    ...STAND_SIZE,
    durationMs: 2500,
    loop: false,
  },
  stance: {
    key: "stance",
    src: "/ren/stance.webp",
    ...STAND_SIZE,
    durationMs: 1700,
    loop: true,
  },
  stance_con: {
    key: "stance_con",
    src: "/ren/stance_con.webp",
    ...STAND_SIZE,
    durationMs: 1700,
    loop: true,
  },
  reaction: {
    key: "reaction",
    src: "/ren/reaction.webp",
    ...STAND_SIZE,
    durationMs: 2000,
    loop: false,
  },
  pet_blush: {
    key: "pet_blush",
    src: "/ren/pet_blush.webp",
    ...STAND_SIZE,
    durationMs: 2200,
    loop: false,
  },
  clover_blessing: {
    key: "clover_blessing",
    src: "/ren/clover_blessing.webp",
    ...STAND_SIZE,
    durationMs: 3000,
    loop: false,
  },
  activate_cheer: {
    key: "activate_cheer",
    src: "/ren/activate_cheer.webp",
    ...STAND_SIZE,
    durationMs: 2400,
    loop: false,
  },
  idle_look: {
    key: "idle_look",
    src: "/ren/idle_look.webp",
    ...STAND_SIZE,
    durationMs: 2200,
    loop: false,
  },
  music_vibe: {
    key: "music_vibe",
    src: "/ren/music_vibe.webp",
    ...STAND_SIZE,
    durationMs: 3000,
    loop: false,
  },
  shy_peek: {
    key: "shy_peek",
    src: "/ren/shy_peek.webp",
    ...STAND_SIZE,
    durationMs: 2700,
    loop: false,
  },
  twirl_happy: {
    key: "twirl_happy",
    src: "/ren/twirl_happy.webp",
    ...STAND_SIZE,
    durationMs: 2800,
    loop: false,
  },
  sleepy_yawn: {
    key: "sleepy_yawn",
    src: "/ren/sleepy_yawn.webp",
    ...STAND_SIZE,
    durationMs: 3300,
    loop: false,
  },
  flatline: {
    key: "flatline",
    src: "/ren/flatline.webp",
    ...STAND_SIZE,
    durationMs: 1700,
    loop: true,
  },
  dizzy: {
    key: "dizzy",
    src: "/ren/dizzy.webp",
    ...STAND_SIZE,
    durationMs: 3300,
    loop: false,
  },
  shadow_wait: {
    key: "shadow_wait",
    src: "/ren/shadow_wait.webp",
    ...STAND_SIZE,
    durationMs: 1700,
    loop: true,
  },
  attackv_full: {
    key: "attackv_full",
    src: "/ren/attackv_full.webp",
    ...SLASH_SIZE,
    durationMs: 4066,
    loop: false,
  },
  doppel_intro: {
    key: "doppel_intro",
    src: "/ren/doppel_intro.webp",
    width: Math.round(396 * DOPPEL_DISPLAY_SCALE), // 261px
    height: Math.round(456 * DOPPEL_DISPLAY_SCALE), // 301px
    offsetX: DOPPEL_HOVER_OX - Math.round(92 * DOPPEL_DISPLAY_SCALE), // -35px
    offsetY: DOPPEL_HOVER_OY - Math.round(6 * DOPPEL_DISPLAY_SCALE), // -75px
    durationMs: 2880,
    loop: false,
  },
  doppel_hover: {
    key: "doppel_hover",
    src: "/ren/doppel_hover.webp",
    width: DOPPEL_HOVER_W,
    height: DOPPEL_HOVER_H,
    offsetX: DOPPEL_HOVER_OX,
    offsetY: DOPPEL_HOVER_OY,
    durationMs: 2880,
    loop: true,
  },
  doppel_shock: {
    key: "doppel_shock",
    src: "/ren/doppel_shock.webp",
    width: 146,
    height: 294,
    offsetX: Math.round((STAGE_WIDTH - 146) / 2),
    offsetY: STAGE_HEIGHT - 294 + 8,
    durationMs: 1540,
    loop: false,
  },
};

export const SECONDARY_PRELOAD_KEYS: RenAnimKey[] = [
  "stance",
  "pet_blush",
  "reaction",
  "clover_blessing",
  "activate_cheer",
  "idle_look",
  "music_vibe",
  "shy_peek",
  "twirl_happy",
  "sleepy_yawn",
  "stance_con",
  "dizzy",
  "flatline",
  "shadow_wait",
  "attackv_full",
  "app",
  "doppel_intro",
  "doppel_hover",
  "doppel_shock",
];

export const pickRandom = <T,>(list: T[]): T =>
  list[Math.floor(Math.random() * list.length)];

export const isNightHours = (): boolean => {
  const h = new Date().getHours();
  return h >= 0 && h < 5;
};

export const getGreetingLine = (): string => {
  const h = new Date().getHours();
  if (h >= 0 && h < 5) {
    return "……已经很晚了呢，Tooki。如果写代码写累了，记得先休息哦……";
  }
  if (h < 11) {
    return "早、早上好……今天也请多关照，一起在博客里记下新发现吧 🍀";
  }
  if (h < 18) {
    return "……那个、欢迎来到 Tooki 的博客。需要我陪你一起看笔记吗？";
  }
  return "晚上好呀……安静的夜晚很适合慢慢整理思绪呢 ✨";
};

export const PET_BLUSH_LINES = [
  "呜……被这样温柔地摸摸头，感觉好安心……💕",
  "那个……手心暖暖的，头顶都不由自主蹭过去了……",
  "嘿嘿……灵魂宝石好像变得更清澈了一点呢 ✨",
];

export const PET_HOP_LINES = [
  "嗯！收到你的鼓励啦，今天也一起加油吧 🍀",
  "有 Tooki 在身边陪着我，再难的题目也能鼓起勇气！",
];

export const DIZZY_LINES = [
  "呜哇、转得头好晕……眼前全都是金黄色的小星星……💫",
  "呀……一直戳我的话，法杖和脑袋都要转晕啦……！",
];

export const DIZZY_LOCK_PROTEST_LINES = [
  "呜呜……先别戳啦，头顶的星星还在转圈圈呢……💫",
  "等、等我先摇摇脑袋清醒一下……！",
];

export const CLOVER_LINES = [
  "这是……四叶草吗？谢谢你！愿这份幸运一直伴随 Tooki 🍀",
  "收到这么温柔的心意……我会把它好好捧在心口珍藏的 ✨",
  "四叶草在发光呢……我感觉力量又一点点涌上来了！🍀",
];

export const MUSIC_VIBE_LINES = [
  "嗯哼～♪ 这段旋律听起来好舒服，脚尖都不自觉跟着打拍子了……🎵",
  "一边听歌一边翻博客，时间好像都变得软绵绵的呢～🎶",
];

export const SHY_PEEK_LINES = [
  "……呜、躲在法杖后面偷偷看一眼……不会被发现吧？🫣",
  "那个……突然一直盯着我看的话，我会不好意思的啦……",
];

export const TWIRL_HAPPY_LINES = [
  "嘿嘿～转个小圈抖抖裙摆，感觉今天会有好事情发生呢 🌸",
  "风吹过四叶花发饰的声音，听起来像小小的风铃一样～✨",
];

export const SLEEPY_YAWN_LINES = [
  "……呼……唔呀？！我、我刚刚没有在打瞌睡哦……真的没有……！😳",
  "呜……一不小心眼皮就垂下来了……Tooki 写累了也记得歇一会儿哦 💤",
];

export const IDLE_LOOK_LINES = [
  "……嗯？刚才好像看到了什么亮晶晶的东西……",
  "……博客里记下来的每一篇笔记，我都有悄悄看哦 🍀",
  "……如果累了的话，稍微发一会儿呆也没关系的。",
];

export const IDLE_WHISPERS = [
  "……那个，如果卡在某道题里太久，记得先深呼吸一口气。",
  "写下来的笔记就像四叶草标本一样，以后翻看一定会帮上忙的 🍀",
  "我一直有在认真听 Tooki 听歌呢……旋律很温柔。",
  "……哪怕是很小的一点进展，也已经非常棒了哦。",
];

export const SLEEPY_WHISPERS = [
  "……呼……稍微有点困了呢……Tooki 也要注意休息哦……",
  "……再这样熬夜下去，连心电图都会变成直线啦……",
  "……闭上眼睛听听背景音乐，稍微歇一会儿吧……",
];

export const THINKING_LINES = [
  "嗯……让我仔细想一想，马上回答你……",
  "……那个、请给我几秒钟整理一下思路……",
];

export const DOPPEL_INTRO_LINES = [
  "……唔、灵魂宝石彻底浑浊了……『Renata』，启动中……",
  "……怎么会这么棘手……既然这样，就让另一个我出来吧……",
];

export const DOPPEL_LINES = [
  "……『Renata』已展开……这么难的问题，就由我和心电图陪你一起死磕吧……",
  "……哪怕身体睡着了，魔女化身也会继续替你思考的哦（点我就可以触电净化回来）",
];

export const SHOCK_PURIFY_LINES = [
  "哔——！！呀啊啊！……呼、呼……谢谢你帮我净化回来……！⚡",
  "呜哇被电醒了——！！灵魂宝石恢复清澈啦，真是帮大忙了 ✨",
];

export const BATTLE_SLASH_LINES = [
  "把这些烦人的 Bug……一口气全部斩断！✨",
  "Soul Salvation——！这样问题应该就能迎刃而解了吧！",
];

/** Curated Theater menu: no duplicates of click/4x-poke/🍀 triggers; rich lifelike moves + signature forms */
export const THEATER_ACTIONS: {
  id: string;
  label: string;
  hint: string;
  anim: RenAnimKey;
}[] = [
  { id: "music_vibe", label: "🎵 跟着节拍晃", hint: "轻快打拍", anim: "music_vibe" },
  { id: "shy_peek", label: "🫣 躲法杖偷看", hint: "害羞探头", anim: "shy_peek" },
  { id: "twirl_happy", label: "🌸 抖裙摆飘花", hint: "轻跃撒花", anim: "twirl_happy" },
  { id: "sleepy_yawn", label: "😴 偷懒打瞌睡", hint: "打盹惊醒", anim: "sleepy_yawn" },
  { id: "activate_cheer", label: "✨ 举杖祝福", hint: "应援魔力", anim: "activate_cheer" },
  { id: "attackv_full", label: "⚔️ 跳劈斩 Bug", hint: "含落地回站", anim: "attackv_full" },
  { id: "shadow_wait", label: "🌑 暗影形态", hint: "黑化预警", anim: "shadow_wait" },
  { id: "doppel_intro", label: "📺 魔女化变身", hint: "完整前置演出", anim: "doppel_intro" },
];

export const isHardOrDoppelPrompt = (text: string): boolean =>
  /(魔女|doppel|黑化|浑浊|好难|太难|做不出|崩溃|救命|绝望|不会做|卡住|脑壳疼|头大|pwn|逆向|内核|堆溢出|rop|密码题|算法题)/i.test(
    text
  );

export const isBattlePrompt = (text: string): boolean =>
  /(bug|报错|修好|解决|斩|攻击|出招|镰刀|flag|冲|加油|fighting)/i.test(text);

export const isMusicPrompt = (text: string): boolean =>
  /(音乐|听歌|唱歌|歌单|旋律|节拍|bgm|节奏|好听)/i.test(text);

export const getOfflineFallbackReply = (
  userMessage: string,
  night: boolean
): { reply: string; mood: RenMood } => {
  if (isHardOrDoppelPrompt(userMessage)) {
    return {
      reply:
        "……呜、这个问题听起来真的超级棘手……连我的灵魂宝石都一下暗下来了！不过别怕，先把难点拆成小块，我用魔女化身陪你一起死磕！",
      mood: "doppel",
    };
  }
  if (isBattlePrompt(userMessage)) {
    return {
      reply:
        "嗯！让我挥起镰刀帮你把卡住的地方斩开吧——把问题一点点定位清楚，一定能顺利拿下的！✨",
      mood: "battle",
    };
  }
  if (isMusicPrompt(userMessage)) {
    return {
      reply: "嗯哼～♪ 这首歌的旋律我也超喜欢，让我陪你一起跟着节拍轻轻晃吧 🎵",
      mood: "happy",
    };
  }
  if (/(可爱|喜欢|贴贴|摸|抱|好棒|厉害)/i.test(userMessage)) {
    return {
      reply: "呜……突然这么夸我的话会不好意思的……但我真的很开心，谢谢你 🍀",
      mood: "shy",
    };
  }
  if (night || /(困|睡|晚安)/i.test(userMessage)) {
    return {
      reply: "……已经很晚啦，工作和学习明天再继续也可以的，先好好休息吧……",
      mood: "sleepy",
    };
  }
  return {
    reply:
      "……那个、现在页面处于离线展示模式，不过我还是有认真听你说话哦！去本地管理端或配好 API Key 后就能和我自由长聊啦 🍀",
    mood: "normal",
  };
};
