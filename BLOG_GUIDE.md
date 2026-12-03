# 「千里山中」个人博客整站介绍与维护说明文档 (`tookiii.me`)

> **站点地址**：https://tookiii.me  
> **唯一主仓库**：`D:\CTF\AAA study note\Tookiiiii.github.io`  
> **技术栈**：Astro 7 + React 19 + Tailwind CSS 4 + Framer Motion + KaTeX + Sharp + Vercel Edge/Serverless  
> **更新日期**：2026-12-01

---

## 一、仓库归属与外部目录说明（先吃定心丸）

**线上运行与日常写作所需的 100% 文件，现已全部收敛在 `D:\CTF\AAA study note\Tookiiiii.github.io` 单仓库内**：包含源码、文章、发癫纪录、图床、本地 MP3/LRC、五十铃怜 v5.1 实时骨骼资产、以及单仓直改本地控制台。

仓库外部仅有以下辅助/归档目录，**不参与站点运行与部署**：
- `D:\CTF\AAA study note\agent_work\`：**离线骨骼车间**（原始《魔法纪录》`skin/` 骨骼包 + `export_live_assets.py` / `render_ren.py`）。仅在未来需要从游戏原件重新烘焙图集或手绘新散件时才用到。
- `D:\CTF\AAA study note\博客\`：**旧版历史留档**，已彻底弃用，可按需归档或清理。

> 📘 五十铃怜看板娘专项开发手册（v5.1）已同步收纳在仓库根目录 **[手册.md](./手册.md)**，记录实时骨骼引擎、25 套动作、表情/散件索引与 AI 接口细节。

### 域名与四方部署链路
```
Namecheap (注册商: tookiii.me)
   └─ NS 托管 ─▶ Cloudflare (DNS 解析 / 边缘代理)
                     └─ 路由指向 ─▶ Vercel (自动构建 & 托管静态页 + /api/chat 服务端函数)
                                       ▲
                              推送即自动部署 (git push origin main)
                                       │
                                  GitHub (Tookiiiii/Tookiiiii.github.io)
```

---

## 二、整站视觉与交互系统全景

| 系统模块 | 核心源码 | 亮点特性 |
| :--- | :--- | :--- |
| **四套配色矩阵** | `src/styles/global.css` | 默认清透 **薄荷晴空（浅色）** + **暗夜黑绿（深色）**，自动跟随系统配色并支持手动切换；五十铃怜触发魔女化时，全站通过 `html[data-ren-doppel="true"]` 无缝切入 **晨雾淡紫 / 暗夜魔女紫** |
| **四形态随机极客开屏** | `src/components/AsciiLoader.astro` | 4 套纯极客终端开屏引擎随机轮换（**0 字符总线 / 1 光纤字标 / 2 内存破译 / 3 电路同源**），点击顶栏 `↻ BOOT` 绝不连续重复；自带 `data-boot-active` 严格防抢跑锁，确保 `T00k1` 散出粒子物理触达后再拼出真实页面卡片 |
| **A+B 混合背景画布** | `src/components/CyberCanvas.astro` | 画面中央不定时快闪矢量折线几何图形，屏幕四周流动 PCB 边缘电路脉冲，且随 `ren:mood` 事件同步切换为紫光与灵魂宝石阵列 |
| **四套终端切屏转场** | `src/layouts/BaseLayout.astro` | 依托 Astro `ClientRouter` 跨页切换，4 套极客终端动画轮播并回显 `cd /posts`、`cd /logs` 等路径指令；支持 BGM 与看板娘 `transition:persist` 跨页不中断 |
| **自托管字体 & SEO** | `BaseLayout.astro` / `package.json` | 引入 `@fontsource-variable/inter` 与 `jetbrains-mono` 本地字体包（零外部字体卡顿）；全站补齐 OpenGraph、Canonical URL、`sitemap-index.xml` 与 `/rss.xml` |
| **本地歌词 BGM 播放器** | `src/components/BgmPlayer.astro` | 左下角常驻，直读 `public/audio/*.mp3` 与 `.lrc` 同步滚动歌词，播放状态通过 `bgm:state` 事件实时驱动五十铃怜持续跟拍热舞 |
| **Giscus 评论系统** | `src/components/GiscusComments.astro` | 基于 GitHub Discussions（`Announcements` 分类、`strict=1`、`pathname` 严格映射），文章详情页与每条独立日志详情页均拥有独立评论区 |

---

## 三、内容架构与页面地图

| 路由 | 对应文件 | 内容来源 | 说明 |
| :--- | :--- | :--- | :--- |
| `/` | `src/pages/index.astro` | `posts` + `logs` + `site.json` | 首页：Hero 终端名片、顶部滚动信号条、最新文章与最新发癫纪录 |
| `/posts` & `/posts/[slug]` | `src/pages/posts/` | `src/content/posts/*.md` | 技术文章 / CTF 笔记，支持 `$LaTeX$` 数学公式、代码高亮、表格、自定义封面焦点 `coverPosition` |
| `/logs` & `/logs/[slug]` | `src/pages/logs/` | `src/content/logs/*.md` | **「T的发癫纪录」**：统一承载碎碎念（`rant`）、日记（`diary`）、相册（`album`），支持多图瀑布网格、单图焦点与独立详情页分享 |
| `/archive` | `src/pages/archive.astro` | `posts` + `logs` | 全站时间线归档 |
| `/friends` | `src/pages/friends.astro` | `src/data/friends.json` | 友链与常用安全/工具传送门 |
| `/about` | `src/pages/about.astro` | `site.json` + `projects.json` | 博主名片、一键复制联系方式、ACG Profile 与项目展示 |
| `/api/chat` | `src/pages/api/chat.ts` | Vercel Serverless | 五十铃怜 AI 对话后端（`prerender = false`），兼容 Gemini / OpenAI 协议，带 `[mood:xxx]` 情绪标签与离线兜底 |

---

## 四、五十铃怜 v5.1 实时骨骼看板娘速览

详细骨骼开发文档见 **[手册.md](./手册.md)**，整站视角的核心能力如下：
- **纯 TS 60/120fps 实时渲染**：位于 `src/components/ren/live/`，4 套无损散件图集（`r/s/m` 2× + `d` 1×）与 `.rig.json` 存放在 `public/ren-live/`，总计仅 **4.17 MB**（较 v4 动图瘦身 88%），首屏 `<link rel="preload">` + `client:load` 极速显现。
- **活人感交互细节**：185ms 跨动作真实骨骼插值、鼠标悬停进入 `stance` 待战（不打扰小憩与听歌）、轻柔视线追踪、临界阻尼克制物理（防甩飞/防裂冠）、自然平眉随机眨眼、11 套原生画风表情（含自研安详浅笑睡颜/平眉眨眼/侧颜祈愿）。
- **招牌动作库**：5 套自动收杖空手动作（Magia 四叶草祈愿、优雅伸懒腰、双手捧薄荷茶、双手捧笔记顶头顶小灯泡、以及亲手补造「重力下垂宽振袖 + 掌心向上小手」实现的 **🌸 落花接瓣**），加上 Doppel 魔女化身（心电图电视、骨肋与触电骷髅净化）和全站魔女紫联动。

---

## 五、日常写作与管理指南（两条极简工作流）

### 方式 A：可视化单仓直改控制台（推荐日常使用）
1. 双击仓库根目录的 **`启动博客控制台.bat`**（或在终端运行 `node studio/server.mjs --with-dev`）：
   - 自动启动本地控制台 `http://127.0.0.1:4322` 与 Astro 实时预览 `http://127.0.0.1:4321`。
   - 控制台**仅监听本机 `127.0.0.1`**，绝不会被打包到 Vercel 线上站点。
2. **v2 精修控制台亮点功能**：
   - **浅色薄荷 / 暗夜黑绿** 一键切换；全站支持 **`Ctrl+S` 快捷保存** 与未保存红点提醒。
   - **文章与发癫纪录编辑器**：支持侧栏关键词/类型筛选、Markdown 快捷工具栏、**分屏实时预览**、字数/阅读时长统计、**剪贴板 `Ctrl+V` 直接把截图压缩为轻量 WebP 插入正文**、交互式十字准星拖动调整封面焦点、相册图片左右调序、单篇直达 4321 预览。
   - **🖼️ 媒体库**：自动扫描 `public/media/` 全部图片在全站的引用情况，清晰标出「已引用 ×N」与「未引用冗余」，支持复制 Markdown 语法或一键清理冗余图片省空间。
   - **⚙️ 站点与小人 AI / 🎧 BGM / 🔗 友链与项目**：可视化修改站点标题/副标题/头像/图标/滚动梗条/Giscus/怜的 System Prompt、上传 MP3/LRC 并在线试听排序、友链头像预览与拖拽感上下调序。
   - **🚀 推送 GitHub**：展示待改动文件、`git diff --stat` 与最近 8 条提交；支持先点 **本地预检（`astro check` + `npm run build` 并自动清理 `dist/.vercel`）**，再一键直推 `origin main` 自动更新 `tookiii.me`。

### 方式 B：VS Code 纯命令极速流
1. 在 `src/content/posts/` 或 `src/content/logs/` 新建或编辑 `.md` 文件。
2. 需要预览时运行 `npm run dev`（打开 `http://localhost:4321`）。
3. 写完直接一步上线：
   ```bash
   npm run pub "新增一篇逆向笔记"
   ```

---

## 六、关键维护守则、环境变量与回滚锚点

1. **严禁删除 `.astro/` 目录**：如手动跑过 `npm run build`，只清理 `dist/` 与 `.vercel/`（控制台预检已自动如此处理）。删除 `.astro/` 会清掉运行中 `astro dev` 的内容集合缓存。
2. **Vercel 环境变量清单**（仅在 Vercel 后台配置，绝不写入仓库）：
   - `AI_API_KEY`（或 `GEMINI_API_KEY` / `OPENAI_API_KEY`）：五十铃怜 AI 聊天密钥
   - `AI_API_BASE_URL`（可选）：自定义 OpenAI/Gemini 兼容反代地址
   - `AI_MODEL_ID`（可选）：覆盖 `site.json` 默认模型名
   - `PUBLIC_GISCUS_REPO_ID` / `PUBLIC_GISCUS_CATEGORY` / `PUBLIC_GISCUS_CATEGORY_ID`（可选，已在 `site.json` 内置正式值）
3. **版本回滚安全锚点**：
   - 若未来想对比或回退到 v4 离线 WebP 版五十铃怜，Git 已永久保留分支 **`backup/ren-v4-webp`** 与远端标签 **`backup-ren-v4-webp`**（commit `61e4631`）。

---

## 七、目录结构速查

```text
Tookiiiii.github.io/
├── BLOG_GUIDE.md             # 本说明文档
├── README.md                 # 仓库首页简明指南
├── 手册.md                   # 五十铃怜 v5.1 实时骨骼看板娘全栈开发手册
├── 启动博客控制台.bat         # 双击启动本地控制台 (4322) + 实时预览 (4321)
├── studio/                   # 本地直改博客控制台（纯本地，不上线）
│   ├── server.mjs            # Node API 服务（读写 MD/JSON、sharp 压 WebP、媒体引用扫描、Git 推送）
│   └── index.html            # 控制台单页前端
├── scripts/publish.mjs       # npm run pub 一步推送脚本
├── public/
│   ├── audio/                # 本地 BGM MP3 + LRC 歌词
│   ├── img/                  # 博主头像与站点静态图
│   ├── media/                # 文章封面、正文配图与相册图片（WebP）
│   └── ren-live/             # 五十铃怜 v5.1 实时骨骼图集与 .rig.json（4.17 MB）
└── src/
    ├── config/site.ts        # 站点配置与导航导出
    ├── content.config.ts     # Astro 7 内容集合 Schema（posts / logs）
    ├── content/
    │   ├── posts/            # 技术文章 Markdown
    │   └── logs/             # T的发癫纪录 Markdown
    ├── data/                 # site.json / friends.json / projects.json
    ├── layouts/BaseLayout.astro
    ├── pages/                # 全站页面与 /api/chat 接口
    ├── styles/global.css     # 4 套主题 CSS 变量与全局样式
    └── components/
        ├── AsciiLoader.astro # 4 套随机极客开屏引擎
        ├── CyberCanvas.astro # A+B 混合背景画布
        ├── BgmPlayer.astro   # 本地歌词 BGM 播放器
        ├── GiscusComments.astro
        └── ren/              # 五十铃怜 v5.1 交互状态机与 live/ 实时骨骼引擎
```
