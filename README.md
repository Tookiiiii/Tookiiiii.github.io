# 千里山中 // Tooki Blog (Astro 7) · `tookiii.me`

极客终端线条 × 二次元冷门小众作品打造的个人博客：基于 **Astro 7 + React 19 + Tailwind CSS 4 + Pagefind + Vercel**。

> 📘 **唯一权威整站文档**（核心创作思想、架构地图、写作模板与运维规范）请查阅 **[BLOG_GUIDE.md](./BLOG_GUIDE.md)**；五十铃怜实时骨骼引擎专项手册请查阅 **[手册.md](./手册.md)**；新 AI 会话入口约定见 **[AGENTS.md](./AGENTS.md)**。

## 核心特性

- **四套配色矩阵**：默认清透薄荷晴空 / 暗夜黑绿（跟随系统可切换）× 五十铃怜 Doppel 魔女紫全站联动，全部文本与按钮 100% 过 WCAG AA 对比度。
- **四形态随机极客开屏**：字符总线 / 光纤字标 / 内存破译 / 电路同源 4 套引擎随机轮换，粒子物理触达后再拼装出页面主体。
- **极客模拟终端 v2（Senrizan Terminal）**：按 `/`、`Ctrl/⌘ + K` 或点击 `>_ TERMINAL` 唤起，带 90° 比特数据流转场、多级 VFS、`/raw/*.md` 原文读取、`cat sm4.md | ren` 管道（自动剥 Frontmatter 拼大纲）、`&&` 短路与零剧透 SHA-256 隐藏 CTF 彩蛋。
- **Pagefind 全文搜索 & 无限递归知识树**：全站 45 篇技术文章支持正文全文检索与片段高亮、多级分类树、`?tag=` 标签联动与全局「学习顺序」排序；重型引擎全部 Vite 打包按需懒加载。
- **32 柱 Web Audio FFT BGM 播放器**：本地 MP3 + 双模式双语 LRC 同步滚动、键盘无障碍滑块、跨页不断歌，联动五十铃怜持续跟拍热舞。
- **五十铃怜 v5.1 实时骨骼 AI 看板娘**：桌面端纯 TS 60/120fps 实时渲染（4.17 MB 无损图集、原生 Pointer Capture 拖拽、视线追踪、克制弹簧物理、185ms 骨骼插值、落花接瓣与加固 Doppel 状态机）；移动端 `< 768px` 零水合专注阅读。
- **「T的发癫纪录」**：24 篇碎碎念 / 日记 / 相册（`rant` / `diary` / `album`），独立详情页、全彩灯箱与独立 Giscus 评论区。
- **双模本地创作流 & 格式门禁**：`studio/` 可视化控制台（预览直编 / 草稿防丢 / 409 重名保护 / WebP 压图 / 媒体审计）+ 4321 页内直编 + `scripts/lint-content.mjs` 同源 Markdown 与零中文句号 CI 门禁。

## 日常写作与一步上线

### 方式 1：本地可视化控制台（推荐）
双击根目录 **`启动博客控制台.bat`**（同时启动控制台 `http://127.0.0.1:4322` 与实时预览 `http://127.0.0.1:4321`），支持 `Ctrl+S` 保存、`Ctrl+V` 粘截图自动压 WebP、封面十字准星选焦点、冗余媒体清理与一键推送上线。

### 方式 2：VS Code + 命令行
```bash
npm run dev                     # 本地实时预览 (http://127.0.0.1:4321)
npm run check                   # lint-content 格式门禁 + astro check 类型检查
npm run build                   # 生产构建 + Pagefind 全文索引
npm run pub "更新一篇笔记"       # 一键 add / commit / push，Vercel 自动构建部署
```

## 环境变量（Vercel 项目后台配置）

- `AI_API_KEY`（兼容 `GEMINI_API_KEY` / `GOOGLE_API_KEY` / `OPENAI_API_KEY`）：五十铃怜 `/api/chat` 密钥
- `AI_API_BASE_URL` / `AI_MODEL_ID` / `AI_FALLBACK_MODEL_ID` / `AI_ALLOWED_ORIGINS` / `AI_TRUST_CF_HEADERS`（均可选，详见 [BLOG_GUIDE.md](./BLOG_GUIDE.md)）
