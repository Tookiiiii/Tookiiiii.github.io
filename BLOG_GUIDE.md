# 「千里山中」整站核心思想、架构地图与维护总手册 (`tookiii.me`)

> **站点地址**：https://tookiii.me
> **唯一主仓库**：`D:\CTF\AAA study note\Tookiiiii.github.io`
> **技术栈**：Astro 7（`output: 'static'` + `@astrojs/vercel` 混合 `/api/chat` Serverless）+ React 19 + Tailwind CSS 4 + Pagefind + KaTeX + Sharp
> **当前内容体量**：**45 篇**技术文章（`src/content/posts/`，13 条多级分类路径）· **24 篇**「T的发癫纪录」（`src/content/logs/`：7 `diary` / 8 `rant` / 9 `album`）· **76 张** WebP 配图（`public/media/`）· **3 首**常驻本地 BGM（`public/audio/`）
> **更新日期**：2026-12-29（已合并原全局 `qianlishanzhong-blog` 技能中的全部模板与维护红线，本文为整站**唯一权威总纲**）
> **专项分工**：涉及五十铃怜骨骼、动作、物理、散件图集或状态机深改时，请配合查阅根目录 **[手册.md](./手册.md)**。

---

## 一、核心创作思想与设计哲学（全站灵魂，动仓前必读）

「千里山中」不是一套换皮博客模板，而是一台同时承载**系统化安全知识库**、**真实活人感日常**与**全栈极客互动玩具**的自研机器。后续任何新功能、美化或重构，都必须守住以下五条底层理念：

### 1. 视觉美学矩阵：晴空薄荷 × 极客终端 × 魔女紫联动
- **2×2 四套主题 CSS 变量矩阵**（`src/styles/global.css`）：默认首屏是通透轻快的 **「薄荷晴空」（浅色）**，可随系统深浅色自动或手动切换至 **「暗夜黑绿」（深色）**；当五十铃怜进入 Doppel 魔女化状态时，全站通过 `html[data-ren-doppel="true"]` 无缝切入 **「晨雾淡紫 / 暗夜魔女紫」**。
- **高对比度与克制终端语言**：4 套主题全部文本与按钮色 100% 通过 WCAG AA（≥ 4.5:1）对比度。保留 `>_` 终端符号、英文导航与自托管 `@fontsource-variable/inter` + `@fontsource-variable/jetbrains-mono` 等宽质感，但**拒绝糊眼压抑纯黑底、拒绝大面积 `backdrop-filter` 重型毛玻璃拖慢帧率，博主头像与相册照片坚持全彩展示**。

### 2. 高刷性能洁癖与桌面/移动设备分层
- **为 120Hz / 300Hz 桌面高刷而生**：全站仅保留 `src/layouts/BaseLayout.astro` `<head>` 里约 5 KB 的首帧防闪烁/遮罩脚本为 `<script is:inline>`；重型引擎全部抽离至 `src/scripts/` 由 Vite 打包压缩、哈希强缓存并按需懒加载（`terminal-engine.js`、`ascii-loader-engine.js`、`pagefind-client.ts` 的异步 `import()` 均在 `.catch` 中重置 Promise 缓存，保证网络抖动后可自动重试）。
- **零空转与尊重减弱动效**：`CyberCanvas` 全程零 `shadowBlur`、使用定长类型化数组缓冲、阅读页降频；`RenLiveCanvas` 与 `BgmPlayer` FFT 在隐藏标签页或静音归零时自动休眠到 0% CPU；全部动画层尊重 `prefers-reduced-motion: reduce`。
- **移动端专注阅读策略（`< 768px`）**：移动端通过 `hidden md:block` + `client:media="(min-width: 768px)"` **彻底不渲染、不水合五十铃怜，且已移除无条件 `r.atlas.webp` / `r.rig.json` `<link rel="preload">`**，避免 1.1 MB 骨骼资产抢占首屏 LCP 或白白消耗流量；移动端正文目录使用零 JS 原生 `<details>`，划词问怜自动转由模拟终端承接。

### 3. 跨组件事件闭环与极客浪漫
整站挂件不是各自为政的孤岛，而是通过浏览器原生自定义事件咬合成闭环：
- **`ren:mood`**：五十铃怜广播 `{ isDoppel, isDarkAura, purity }`，驱动 `CyberCanvas` 与全站 CSS 同步切紫并将首页几何阵列切为 `SOUL_GEM`（跨页 `astro:before-swap` 保留 `data-ren-doppel` 不闪绿）。
- **`bgm:state`**：`BgmPlayer`（32 柱真实 Web Audio FFT 频谱 + 双模式双语 LRC 自适应解析）播放/暂停时驱动小怜无缝进入或退出循环热舞 `music_vibe`。
- **`ren:ask` / `ren:celebrate`**：打通正文划词浮条 `SelectionAskBar`、模拟终端与右下角看板娘。
- **Senrizan Terminal v2（模拟终端）**：按 `/`（非输入态且灯箱未开）、`Ctrl/⌘ + K` 或顶栏 `>_ TERMINAL` 唤起，带 90° 正交比特数据流入场/退场转场；构建期通过 `/search-index.json` 挂载与 `taxonomy.ts` 同源的多级虚拟文件系统（VFS），配合 `/raw/posts/[...slug].md` 与 `/raw/logs/[...slug].md` 静态原文导出、Pagefind 全文搜索、`cat sm4.md | ren` 管道（自动拉全文、剥离 YAML Frontmatter 并附加 `##/###` 小节大纲）、`&&` 失败短路以及零剧透纯 JS `sha256HexSync` 校验的 `.ctf` 隐藏彩蛋。

### 4. 内容创作思想：四大博文体裁矩阵与伴生日常流

「千里山中」的内容严格分轨，且**每一类文章有自己独立的文风温度与审美标准，绝不能用同一套“跌宕破案腔”硬套所有题材**：

#### `src/content/posts/` 四大正式博文体裁

| 体裁 | 核心气质 | 写法要点与底线 | 代表作 / 标杆参考 |
| :--- | :--- | :--- | :--- |
| **1. 学习笔记与知识记录** | **轻松严谨** | 不端教科书架子，也不硬演戏剧冲突；保留亲手敲进终端试过的真实顿悟、一句话本质提炼与助记巧思，辅以横向对比表、决策速查表与最小可运行验证代码，方便自己与读者日后速查 | 《Python 学习：和 C 对比领悟到的一点小看法》《学完了汇编，觉得得重新认识一下调试器》《SM4 国密分组算法整理与逆向定位》 |
| **2. 事件处理与回顾** | **足够有用 · 有趣跌宕 · 余韵徐歇** | 硬前提是**底盘足够有用**（解决真痛点、全网无现成靠谱解法、思路可复用，绝非纯故事会）；过程按真实排查顺序剥洋葱，保留被证伪的合理猜想与烟雾弹，在真卡死/真破局处给足留白与文白鼓点，收尾退后半步余韵徐歇 | 《合盖醒来锁死 60Hz？九日控制变量法精彩追凶，应用层 1Hz 绝杀内核驱动》 |
| **3. 项目介绍与产品推荐** | **平实克制 · 简洁清晰易懂** | 收起骈句鼓点与破案悬念：① **10 秒定性与反误解开篇**（说清是什么、不是什么、配极简架构图）；② **用实测数据与对比表说话**；③ **坦诚交代局限、适用边界与取舍**（不画饼不藏拙）；④ **给出最短零门槛上手路径与避坑提示**，进阶配置折叠收纳 | 暂无站内成稿；标杆参考作者 GitHub 仓库 [Tookiiiii/win-mcp-guard](https://github.com/Tookiiiii/win-mcp-guard) 的 `README.md` |
| **4. 赛后 WP 与命题复盘** | **真实视角 · 发现顺序 · 简单完整** | 站在真实做题人第一视角，用合理自然的语言配合工具一步步探查解出（初见体检 → 定位校验 → 贴汇编/反编译/流量实证 → 推导脚本 → 原目标实测闭环）；**严禁开天眼、严禁“分析可得”跳步、严禁给爽题硬编伪坎坷** | 《初夏五道逆向实战 WP》《ZYPC-SEC 2026 招新/新生赛官解》 |

> [!TIP]
> **第 2 类 vs 第 3 类防跑偏原则（Colab 案例复盘）**：
> 写自研项目、工具或工作流时，最容易被“过程真难”的记忆吸进第 2 类的破案叙事里（比如原本构思里应该有一篇清爽介绍 Colab 云端翻唱工作室的第 3 类文章，写着写着滑成了跌宕起伏的《波形破案与跨代 PK 实录》）。今后动笔前先想清读者来要什么：**若两者都值得留，就拆成两篇——一篇第 3 类平实清爽的「使用与推荐指南」，一篇第 2 类「幕后捉虫实录」**，切忌混成一锅让想快速上手的读者在长篇悬念里迷路

#### 伴生日常流：`src/content/logs/`（「T的发癫纪录」）
- 与四大正式博文彻底分离，统一承载 **碎碎念（`rant`）**、**日记（`diary`）** 与 **相册图集（`album`）**；每条纪录拥有独立详情页 `/logs/[slug]` 与独立 Giscus 评论区，允许更轻盈随意的聊天感、晒图吐槽与日常鲜活瞬间

### 5. 写作人格、技能联动与排版铁律
- **文风技能联动**：代写、重写、润色或审稿中文文章时，**先加载全局技能 `tooki-writing-skills`**，并**按上方四大体裁选对火候**——第 1 类轻松严谨、第 2 类有用且跌宕余韵、第 3 类平实克制清晰易懂、第 4 类真实视角发现顺序禁天眼，绝不默认把每篇都写成第 2 类。
- **零中文句号铁律**：`src/content/posts/*.md` 与 `src/content/logs/*.md` 的正文 prose（代码块、数学公式、URL 外）**严禁出现中文句号 `。`**，由 `scripts/lint-content.mjs` 与 GitHub Actions CI 强制门禁（若撰写外部 GitHub 仓库的独立 `README.md`，则按常规文档习惯使用标准中文句号）。
- **保护作者原味玩梗**：绝不擅自“纠正”作者有意保留的玩梗或口语（例如 [2026-11-30-reboot-astro7.md](./src/content/logs/2026-11-30-reboot-astro7.md) 标题中的「黑绿迪克风」为作者确认玩梗，禁止改动）。

### 6. 单仓一步直推与同源渲染管线
- **100% 线上与写作资产收敛单仓**：仓库外 `D:\CTF\AAA study note\agent_work\` 仅作离线骨骼烘焙车间（不参与部署），`D:\CTF\AAA study note\博客\` 为已弃用历史归档。
- **单一事实来源 Markdown 管线**：Astro 构建、`scripts/lint-content.mjs` 自动审计与本地 Studio 预览共用同一套 unified / remark / rehype 管线（`remark-gfm` + `remark-cjk-friendly` + `remark-math` + `rehype-katex` + `scripts/rehype-terminal-callouts.mjs` + `scripts/shiki-senrizan-transformer.mjs`）。
- **零泄漏本地创作层**：`studio/`（`127.0.0.1:4322`）与开发态页内直编 `LocalLiveEditor.astro`（`127.0.0.1:4321`）均通过 `DEV` 条件严格隔离，零字节进入生产构建产物。

---

## 二、部署链路与整站系统模块全景

### 域名与四方部署链路
```text
Namecheap (域名注册商: tookiii.me)
   └─ NS 托管 ─▶ Cloudflare (DNS 解析 / 边缘代理)
                     └─ 路由指向 ─▶ Vercel (自动构建静态页 + /api/chat Serverless)
                                       ▲
                              git push origin main 自动部署
                                       │
                                  GitHub (Tookiiiii/Tookiiiii.github.io)
```

### 核心子系统与源码地图

| 系统模块 | 核心源码 | 关键能力与设计要点 |
| :--- | :--- | :--- |
| **Astro 与构建管线** | `astro.config.mjs` / `package.json` / `.github/workflows/deploy.yml` | `output: 'static'` + `@astrojs/vercel` 混合输出、Sitemap、`prefetchAll: true`；`build` 结束后执行 `scripts/build-pagefind.mjs` 生成分片全文索引并镜像至 `dist/client/pagefind/`；CI 强制跑 `npm run check && npm run build` |
| **四套配色矩阵** | `src/styles/global.css` | 浅色薄荷 / 暗夜黑绿 × `html[data-ren-doppel="true"]` 晨雾淡紫 / 暗夜魔女紫（暗夜魔女紫已独立覆盖面板与次要字色）；含 `.pf-match-mark` 高亮样式 |
| **布局、转场与 SEO** | `src/layouts/BaseLayout.astro` / `public/robots.txt` / `src/pages/rss.xml.ts` | `<head>` 保留 5 KB 首帧防闪烁脚本、OpenGraph、Canonical、`article:modified_time`、`JSON-LD`（`WebSite`/`Person`/`BlogPosting`）；`ClientRouter` 4 套终端切屏动画 + `cd` 回显；`hideBarTimer` 与 `resetBarTimer` 双句柄防竞态 |
| **四形态极客开屏** | `src/components/AsciiLoader.astro` + `src/scripts/ascii-loader-engine.js` | 0 字符总线 / 1 光纤字标 / 2 内存破译 / 3 电路同源随机轮换（`↻ BOOT` 绝不连抽）；`bootGen` 代数令牌与 `data-boot-active` 隐身锁防主体抢跑；异步 `import()` 失败自动重置重试 |
| **A+B 混合背景画布** | `src/components/CyberCanvas.astro` + `src/scripts/cyber-canvas.js` | 中央快闪矢量折线几何 + 四边 PCB 电路脉冲，随 `ren:mood` 切紫光与 `SOUL_GEM`；零 `shadowBlur` + TypedArray |
| **模拟终端 v2** | `src/components/CommandPalette.astro` + `src/scripts/terminal-engine.js` | 比特数据流转场、多级 VFS、Pagefind 全文 `search`/`grep`、`cat \| ren` 管道（剥 Frontmatter + 拼大纲）、`&&` 失败短路、`loadIndex()` 失败不锁死空 VFS、灯箱打开时禁用 `/` 与 `Ctrl+K`、零剧透 `sha256HexSync` 彩蛋 |
| **Pagefind 全文搜索** | `src/scripts/pagefind-client.ts` / `scripts/build-pagefind.mjs` / `scripts/vite-pagefind-dev.mjs` | 懒加载 `/pagefind/pagefind.js`（失败重置 `pfPromise = null`）、XSS 安全 `sanitizePagefindExcerpt`；支持 `/posts` 与终端双端全文正文检索 |
| **无限递归知识树** | `src/data/taxonomy.ts` / `src/components/KnowledgeTree.astro` / `src/components/KnowledgeTreeNode.astro` | 任意深度分类解析与 `<Astro.self>` 递归渲染，`getTreeNeighborsFromFlat()` 消除 $O(N^2)$ 重复建树；文章页支持可点击 `#tag`（同步 `?tag=` URL）与全局「学习顺序」排序 |
| **本地歌词 BGM** | `src/components/BgmPlayer.astro` + `src/scripts/bgm-player.js` | 32 柱真实 Web Audio FFT（歌词行点击开播同样初始化；区分 `LIVE FFT` / `SYNTH VIZ`）、双模式双语 LRC、MediaSession、进度/音量滑块完整键盘控制（方向键/`PageUp`/`PageDown`/`Home`/`End`）、跨页不断歌 |
| **划词问怜 & 原图灯箱** | `src/components/SelectionAskBar.astro` / `src/components/ImageLightbox.astro` | `#article-prose` / `#log-prose` 选中 4–420 字弹出「问怜解释 / 引用追问 / 复制」（移动端自动转终端）；全彩灯箱过滤后统一索引防错位，支持 `←/→` / `ESC` |
| **Markdown 与代码增强** | `scripts/shiki-senrizan-transformer.mjs` / `scripts/rehype-terminal-callouts.mjs` / `src/scripts/prose-enhance.ts` | 行高亮 `{2,4-6}`、diff `[!code ++/--/highlight]`、终端提示块 `> [!NOTE\|TIP\|IMPORTANT\|WARNING\|CAUTION]`、>30 行代码折叠、含嵌套表格在内的全表格横向滚动包裹 |
| **自动化格式门禁** | `scripts/lint-content.mjs` + `scripts/markdown-safety.mjs` | 同源 unified/remark 渲染后检查：正文中文句号 `。`、未闭合/无语言代码围栏、GFM 表格列数/转义、加粗标点边界、KaTeX 报错、断链本地资产与内部锚点 |
| **五十铃怜 v5.1** | `src/components/ren/` + `public/ren-live/` | 纯 TS 60/120fps 实时骨骼引擎（无 `framer-motion`，原生 Pointer Capture 拖拽）、25 动作、11 表情、双端 `isDoppelRef` 防逃逸状态机；详见 **[手册.md](./手册.md)** |
| **AI 后端接口** | `src/pages/api/chat.ts` | `prerender = false`，兼容 Gemini / OpenAI 协议（默认 `gemini-4-helium` 级联 `gemini-3.5-flash-lite` → `gemini-3.1-flash-lite`）；`purity` 0..100 校验、`selection` ≤1500 字净化、回复按句界限 ≤600 字、`VERCEL_URL`/`VERCEL_BRANCH_URL` 白名单、生产 `GET` 脱敏、IP 频控与 `AI_TRUST_CF_HEADERS=1` 开关 |
| **Giscus 评论区** | `src/components/GiscusComments.astro` | GitHub Discussions `Announcements`，`mapping="pathname"`、`strict="1"`，文章与单条日志独立评论区并随主题动态切换 |
| **本地双模创作工具** | `studio/server.mjs` + `studio/index.html`；`src/components/LocalLiveEditor.astro` + `scripts/local-live-edit-plugin.mjs` | Studio v2（`127.0.0.1:4322`）支持预览直编/分屏/纯源码、草稿防丢、409 重名保护、`isDirty` 切页/关页拦截；4321 开发态支持页内直接编辑与推送 |

---

## 三、路由地图、内容 Schema 与标准模板

### 整站路由速查

| 路由 | 源文件 | 数据来源 / 作用 |
| :--- | :--- | :--- |
| `/` | `src/pages/index.astro` | 首页 Hero 终端名片、顶部滚动信号条、最新文章与发癫纪录、`WebSite` + `Person` JSON-LD |
| `/posts` | `src/pages/posts/index.astro` | 知识树筛选、标签过滤（`?tag=` / `?cat=`）、Pagefind 全文搜索与片段高亮、「学习顺序」排序 |
| `/posts/[...slug]` | `src/pages/posts/[...slug].astro` | 技术文章详情（KaTeX、代码块终端框、相关推荐、`updated`、`BlogPosting` JSON-LD、`data-pagefind-body`） |
| `/logs` & `/logs/[...slug]` | `src/pages/logs/` | 「T的发癫纪录」信息流与单条独立详情页（含相册灯箱与独立评论区） |
| `/archive` | `src/pages/archive.astro` | 全站时间线归档 |
| `/friends` | `src/pages/friends.astro` | 友链与常用工具（`src/data/friends.json`） |
| `/about` | `src/pages/about.astro` | 博主名片、一键复制联系方式、项目展示（`src/data/projects.json`） |
| `/raw/posts/[...slug].md` & `/raw/logs/[...slug].md` | `src/pages/raw/` | 预渲染原始 Markdown 文本，供终端 `cat --raw` / `download` / `copy` / 管道读取 |
| `/search-index.json` | `src/pages/search-index.json.ts` | 构建期静态 VFS 目录树与元信息索引 |
| `/rss.xml` & `/robots.txt` | `src/pages/rss.xml.ts` / `public/robots.txt` | 无尾斜杠 RSS（含分类）与 Sitemap 声明 |
| `/api/chat` | `src/pages/api/chat.ts` | 五十铃怜 Serverless 对话后端 |

### 多级分类（`src/data/taxonomy.ts`）
`category` 支持任意 `"A / B / C / ..."` 斜杠层级，未知自定义路径也会自动生成树枝；常用预映射路径包括：
- `CTF / Basics`、`CTF / Reverse`、`CTF / Reverse / Practice`、`CTF / Crypto`、`CTF / Web & Misc`、`CTF / AI Security`、`CTF / Pwn`、`CTF / Writeup`、`CTF / Official`、`CTF / Appendix`
- `AI / Agent`、`AI / Audio`、`Debug / Windows`、`Dev / Blog`

### 标准 Frontmatter 模板（定义见 `src/content.config.ts`）

#### 1. 技术文章（`src/content/posts/<slug>.md`）
```yaml
---
title: "文章标题"
shortTitle: "侧栏短标题（可选）"
date: "2026-12-29 21:00:00"
updated: "2026-12-30 10:00:00" # 可选，页面与 SEO 会同步展示
category: "CTF / Reverse"      # 见上方 taxonomy.ts 多级分类
order: 1                       # 可选，决定同分类内学习顺序
tags: ["Reverse", "IDA"]
description: "一句话摘要，用于列表卡片与 OpenGraph 预览。"
cover: "/media/cover-example.webp"
coverPosition: "50% 20%"       # 焦点偏移，人像封面通常 Y 偏上（15%–25%）
pinned: false
draft: false
---
```

#### 2. 碎碎念 / 日记（`src/content/logs/<YYYY-MM-DD-slug>.md`）
```yaml
---
title: "简短标题"
date: "2026-12-29 22:00:00"
kind: "rant"                   # rant | diary | album
mood: "⚡ 发癫中"
tags: ["日常"]
summary: "列表页展示的简短摘要"
pinned: false
---
```

#### 3. 相册图集（`src/content/logs/<YYYY-MM-DD-slug>.md`）
```yaml
---
title: "相册标题"
date: "2026-12-29 22:00:00"
kind: "album"
mood: "满意"
tags: ["相册"]
summary: "图集简介"
pinned: false
photos:
  - src: "/media/example-1.webp"
    caption: "可选配文"
    position: "50% 15%"
  - src: "/media/example-2.webp"
---
```

### Markdown 增强语法与内嵌试听卡模板
- **代码块行高亮 / Diff**：围栏信息串支持 `{2,4-6}`，行内支持 `[!code ++]`、`[!code --]`、`[!code highlight]`；超过 30 行自动提供折叠开关。
- **终端风提示块**：`> [!NOTE]`、`> [!TIP]`、`> [!IMPORTANT]`、`> [!WARNING]`、`> [!CAUTION]`。
- **数学公式与中文加粗**：行内 `$...$`、块级 `$$...$$`（仅在含公式页面按需加载 KaTeX CSS）；`remark-cjk-friendly` 原生修复中文标点邻接加粗。
- **内嵌响应式音频试听卡片**（直接复用全站 CSS 变量，无缝适配全部 4 套配色）：

```html
<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(290px,1fr));gap:14px;margin:1.25rem 0;">
  <div style="padding:14px 16px;border-radius:12px;background:var(--bg-panel);border:1px solid var(--border-dim);box-shadow:var(--panel-shadow);">
    <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:4px;">
      <strong style="color:var(--text-heading);font-size:15px;">🎵 曲目标题</strong>
      <span style="font-family:var(--font-mono);font-size:11px;color:var(--accent);padding:2px 7px;border-radius:999px;border:1px solid var(--border-dim);">标签说明</span>
    </div>
    <p style="margin:0 0 10px;font-size:12.5px;color:var(--text-muted);line-height:1.5;">简短说明文字。</p>
    <audio controls preload="metadata" src="/audio/covers/example.mp3" style="width:100%;height:38px;"></audio>
  </div>
</div>
```

### 站点 JSON 数据文件
- `src/data/site.json`：站点标题/副标题、头像/图标、顶部滚动信号条 `signalLines`、`bgmTracks`（音频与 `.lrc` 放 `public/audio/`）、`giscus` 配置、以及五十铃怜 `aiConfig`（`modelId` 当前为 `gemini-4-helium`、`maxOutputTokens`、`temperature`、`systemPrompt`）。
- `src/data/friends.json`：友链卡片数据。
- `src/data/projects.json`：`/about` 页项目展示卡片数据。

---

## 四、日常创作与维护工作流（三种方式）

### 方式 A：可视化单仓直改控制台 Studio v2（日常推荐）
双击仓库根目录 **`启动博客控制台.bat`**（或运行 `node studio/server.mjs --with-dev`），同时打开 `http://127.0.0.1:4322`（控制台，纯本地不上线）与 `http://127.0.0.1:4321`（Astro 预览）：
- **文章编辑器三模式**：`✨ 预览直编` / `📐 分屏联动` / `📝 纯源码`；切模式、收起元信息或关闭推送日志由 `postEditorDraft` 完整保留未保存改动；
- **防误丢与防覆盖保护**：`POST /api/posts` 与 `/api/logs` 保存前检查 Slug 重名返回 `409` 并**先写新文件再删旧文件**；`savePost` / `saveLog` 即时同步内存状态，直推失败不再回滚编辑器；`confirmDiscardDirty()` + `beforeunload` 拦截切文章、切日志、切 Tab 与关闭标签页误操作；友链/项目 `Ctrl+S` 串行保存；
- **排版与媒体工具**：一键安全清理正文中文句号（跳过代码块）、`Ctrl+V` 粘截图自动压成轻量 WebP 插入、交互式十字准星选封面焦点、媒体库全站引用计数与冗余图片一键清理；
- **部署与预检**：内置 `lint-content` + `astro check` + `build` 预检并一键直推 `origin main`。

### 方式 B：4321 开发态页内直编
运行 `npm run dev` 后，页面仅在开发模式挂载 `LocalLiveEditor.astro` 与 `scripts/local-live-edit-plugin.mjs`（同样仅监听本机且零字节进入生产包），适合边看渲染效果边就地微调。

### 方式 C：VS Code + 命令行极速流
```powershell
npm run dev                  # 本地预览 http://127.0.0.1:4321
npm run check                # lint-content 全文格式门禁 + astro check 类型检查
npm run build                # Astro 生产构建 + Pagefind 全文索引
npm run pub "新增一篇逆向笔记" # 一键 add / commit / push（Vercel 自动上线）
```

---

## 五、七条绝对维护红线与上线前验收清单

### 七条维护红线
1. **严禁删除 `.astro/` 目录**：手动执行 `npm run build` 验证后，**只清理 `dist/` 与 `.vercel/`**；删掉 `.astro/` 会清掉运行中 `astro dev` / 控制台的内容集合缓存。
2. **不碰运行中的 `4321` 预览进程**：排障或跑 E2E 时使用独立临时静态服务端口（如 `4331`），不要强杀作者正在使用的 `4321` 开发服务。
3. **严禁任何密钥进入仓库**：API Key、Token 仅配置在 Vercel 后台或未入库的本地 `.env`，严禁写入 `site.json` 或任何源码。
4. **正文零中文句号 `。` & 尊重原味玩梗**：写作或编辑 `src/content/**/*.md` 必须通过 `npm run lint:content`；不要擅自修改作者故意留下的玩梗标题或口语。
5. **Windows 编码红线**：所有代码/JSON/Markdown/脚本必须为 **UTF-8 无 BOM**；所有 `.bat` / `.cmd` 文件内容必须为 **100% 纯 ASCII 英文 + CRLF 换行**。
6. **媒体与音频轻量洁癖**：封面、配图与相册统一压成 WebP 放 `public/media/`；试听音频放 `public/audio/covers/`，常驻 BGM 与歌词放 `public/audio/`；及时清理未引用冗余图。
7. **动态懒加载失败必重置缓存**：新增任何按需 `import()` 模块时，必须在 `.catch` 里把模块级 Promise 句柄重置为 `null`，避免一次网络抖动让功能整页永久失灵。

### Vercel 环境变量清单（仅在 Vercel 后台配置）

| 变量名 | 必填 | 用途说明 |
| :--- | :---: | :--- |
| `AI_API_KEY`（兼容 `GEMINI_API_KEY` / `GOOGLE_API_KEY` / `OPENAI_API_KEY`） | 是 | 五十铃怜 `/api/chat` 上游密钥（兼容 `AQ.` 与 `AIza...`） |
| `AI_API_BASE_URL`（兼容 `GEMINI_API_BASE_URL`） | 否 | 默认 `https://generativelanguage.googleapis.com`；非 Google 域名自动走 OpenAI 兼容协议 |
| `AI_MODEL_ID` | 否 | 覆盖 `src/data/site.json` 中的默认模型（当前 `gemini-4-helium`） |
| `AI_FALLBACK_MODEL_ID` | 否 | 逗号分隔的前置备选模型列表（内置末位兜底 `gemini-3.5-flash-lite`、`gemini-3.1-flash-lite`） |
| `AI_ALLOWED_ORIGINS` | 否 | 逗号分隔的额外允许来源域名 |
| `AI_TRUST_CF_HEADERS` | 否 | 设为 `1` 时才信任 `cf-connecting-ip` / `cf-ray`（仅 Cloudflare 橙云代理时开启） |
| `PUBLIC_GISCUS_*` | 否 | 可选覆盖 `src/data/site.json` 中已配置的 Giscus ID |

### 上线前强制验收与清理命令（Windows PowerShell / pwsh）
```powershell
# 1. 在 D:\CTF\AAA study note\Tookiiiii.github.io 下执行门禁与构建：
npm run check
npm run build
# 2. 验证 0 error 后，仅清理 dist 与 .vercel（严禁删除 .astro！）
pwsh -NoProfile -Command "Remove-Item -Recurse -Force -ErrorAction SilentlyContinue dist, .vercel"
# 3. 检查改动范围，确认无多余临时文件、无巨图、无密钥泄露后再提交推送：
git status -s
git diff --stat
```

> **历史回滚锚点**：v4 离线动态 WebP 版五十铃怜永久保存在 Git 远端标签 **`backup-ren-v4-webp`**（commit `61e4631`）。

---

## 六、最新目录结构速查

```text
Tookiiiii.github.io/
├── AGENTS.md                 # AI 新窗口仓库级入口与铁律速览
├── BLOG_GUIDE.md             # 本文：核心思想、整站架构、写作模板与运维总手册
├── 手册.md                   # 五十铃怜 v5.1 实时骨骼与状态机专项开发手册
├── README.md                 # 仓库首页简明介绍
├── 启动博客控制台.bat         # 纯 ASCII 启动脚本：控制台 (4322) + 实时预览 (4321)
├── astro.config.mjs          # Astro 7 + Remark/Rehype + Vite 开发插件配置
├── .github/workflows/deploy.yml # CI 门禁（npm run check && npm run build）
├── studio/                   # 本地可视化直改控制台（仅监听 127.0.0.1，不上线）
│   ├── server.mjs            # Node API 服务（MD/JSON 读写、sharp 压 WebP、409 防重名、Git 推送）
│   └── index.html            # 控制台单页前端（预览直编、分屏联动、草稿防丢、媒体审计）
├── scripts/
│   ├── build-pagefind.mjs    # 构建后生成 Pagefind 索引并镜像至 dist/client/pagefind
│   ├── lint-content.mjs      # 同源 unified/remark 渲染后格式与断链门禁
│   ├── local-live-edit-plugin.mjs # 开发态 4321 页内直编后端插件
│   ├── markdown-safety.mjs   # 零句号与 Markdown 安全扫描工具
│   ├── publish.mjs           # npm run pub 一键推送脚本
│   ├── rehype-terminal-callouts.mjs # 终端风提示块转换器
│   ├── shiki-senrizan-transformer.mjs # 代码行高亮与 diff 转换器
│   └── vite-pagefind-dev.mjs # 开发态 /pagefind/* 静态资源代理中间件
├── public/
│   ├── robots.txt            # Sitemap 声明
│   ├── audio/                # 常驻 BGM MP3/LRC + covers/ 试听音频
│   ├── img/                  # 博主头像与站点静态图
│   ├── media/                # 文章封面、配图与相册图片（76 张 WebP）
│   └── ren-live/             # 五十铃怜 v5.1 四套无损图集与 .rig.json（4.17 MB）
└── src/
    ├── config/site.ts        # 站点配置与导航导出
    ├── content.config.ts     # Astro 7 内容集合 Schema（posts / logs）
    ├── content/
    │   ├── posts/            # 45 篇技术文章与 CTF 笔记
    │   └── logs/             # 24 篇「T的发癫纪录」（diary / rant / album）
    ├── data/                 # site.json / friends.json / projects.json / taxonomy.ts
    ├── layouts/BaseLayout.astro # 公共布局、5KB 防闪烁脚本、切屏转场与 JSON-LD
    ├── pages/                # 全站页面、/raw/*.md、/search-index.json、/rss.xml、/api/chat
    ├── scripts/              # Vite 打包前端核心引擎（6 个模块）
    │   ├── ascii-loader-engine.js
    │   ├── bgm-player.js
    │   ├── cyber-canvas.js
    │   ├── pagefind-client.ts
    │   ├── prose-enhance.ts
    │   └── terminal-engine.js
    ├── styles/global.css     # 4 套主题 CSS 变量与全局样式
    ├── types/window.d.ts     # window.__SENRIZAN_* 全局类型声明
    └── components/           # 页面与交互组件（含 KnowledgeTreeNode、LocalLiveEditor、ren/）
```
