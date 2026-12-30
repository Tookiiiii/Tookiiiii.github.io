# AGENTS.md — 「千里山中」博客仓库工作约定

本仓库是 Tooki 的个人 Astro 7 博客 **「千里山中」**（`https://tookiii.me`），以下规则适用于在此仓库内开展工作的任何 AI 会话。

## 必读入口（按任务按需读取）
1. **整站核心思想、架构地图、Frontmatter / 音频卡模板与运维工作流**：先读 [BLOG_GUIDE.md](./BLOG_GUIDE.md)（唯一权威总纲，已整合原全局 `qianlishanzhong-blog` 技能）。
2. **代写、重写、润色中文博文 / Writeup / 随笔**：先加载全局技能 **`tooki-writing-skills`**，并严格按 [BLOG_GUIDE.md](./BLOG_GUIDE.md) 的**四大博文体裁矩阵**定调（切勿把所有文章都写成跌宕破案腔）：
   - `1` **学习笔记与知识记录**：轻松严谨，保留实测顿悟、对照速查表与最小验证脚本
   - `2` **事件处理与回顾**：底盘足够有用 + 过程有趣跌宕、余韵徐歇
   - `3` **项目介绍与产品推荐**：平实克制、简洁清晰易懂（参考 `Tookiiiii/win-mcp-guard` README），切勿滑向第 2 类破案剧
   - `4` **赛后 WP 与命题复盘**：真实做题人第一视角、发现顺序、简单完整可复现，严禁开天眼或硬编伪坎坷
3. **修改五十铃怜 v5.1 看板娘**（`src/components/ren/`、`public/ren-live/`、`/api/chat` 或仓外 `agent_work/`）：再读 [手册.md](./手册.md)。

## 绝对红线
- **严禁删除 `.astro/` 目录**：手动跑完 `npm run build` 后只清理 `dist/` 与 `.vercel/`（删 `.astro/` 会破坏 `astro dev` / Studio 缓存）。
- **不要强杀 `4321` 开发服务**；自动化测试或 E2E 请使用独立临时端口。
- **严禁将密钥写入仓库或 `.env` 提交**；所有 AI Key 仅在 Vercel 环境变量或本地未入库 `.env` 配置。
- **正文零中文句号 `。`**：`src/content/posts/*.md` 与 `src/content/logs/*.md` 的 prose（代码块/公式/URL 外）严禁出现 `。`，由 `npm run lint:content` 与 CI 强门禁校验。
- **尊重作者有意保留的玩梗**：如 `src/content/logs/2026-11-30-reboot-astro7.md` 中的「黑绿迪克风」等，未经明确要求不要擅自改动。
- **Windows 编码规范**：代码、JSON、Markdown、脚本一律 **UTF-8 无 BOM**；`.bat` / `.cmd` 文件必须 **100% 纯 ASCII + CRLF**。
- **懒加载容错**：新增异步 `import()` 缓存必须在 `.catch` 中将 Promise 变量重置为 `null`，避免一次失败整页永久失灵。
- **媒体洁癖**：图片一律压 WebP 存 `public/media/`；常驻 BGM 与 LRC 存 `public/audio/`，试听 MP3 存 `public/audio/covers/`。

## 推送前必做检查
```powershell
npm run check                                                        # lint-content + astro check（必须 0 错 0 警告）
npm run build                                                        # 构建 + Pagefind 全文索引
pwsh -NoProfile -Command "Remove-Item -Recurse -Force -ErrorAction SilentlyContinue dist, .vercel"
```
检查 `git status -s` 与 `git diff --stat` 干净后再提交推送（或 `npm run pub "<提交说明>"`）。
