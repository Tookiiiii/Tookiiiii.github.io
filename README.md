# 千里山中 // Tooki Blog (Astro 7) · `tookiii.me`

极客终端线条 × 二次元冷门小众作品打造的个人博客：基于 **Astro 7 + React 19 + Tailwind CSS 4 + Vercel**。

> 📘 完整架构说明、目录地图与日常运维指南请查阅 **[BLOG_GUIDE.md](./BLOG_GUIDE.md)**；看板娘骨骼引擎专项手册位于 `C:\Users\lTOOKI\Desktop\手册.md`。

## 核心特性

- **四形态随机极客开屏**：字符总线 / 光纤字标 / 内存破译 / 电路同源 4 套引擎随机轮换，粒子物理触达后再拼装出页面主体。
- **四套配色矩阵**：明快薄荷晴空 / 暗夜黑绿（跟随系统可切换）× 五十铃怜 Doppel 魔女紫全站联动。
- **五十铃怜 v5.1 实时骨骼 AI 看板娘**：浏览器端纯 TS 60/120fps 实时渲染（4.17 MB 2× 无损图集），支持视线追踪、克制弹簧物理、185ms 骨骼插值、自制落花接瓣与 AI 情绪对话。
- **「T的发癫纪录」**：统一管理碎碎念 / 日记 / 相册，支持独立详情页与 Giscus 评论区。
- **单仓直改控制台 (`studio/`)**：双击 `启动博客控制台.bat` 即可本地可视化写作、剪贴板粘贴传图压缩 WebP、清理冗余媒体、预检并一键推上 GitHub。

## 日常写作与一步上线

### 方式 1：本地可视化控制台（推荐）
双击根目录 **`启动博客控制台.bat`**（打开控制台 `http://127.0.0.1:4322` 与实时预览 `http://127.0.0.1:4321`），支持 `Ctrl+S` 保存、`Ctrl+V` 粘截图自动压 WebP、封面十字准星选焦点、媒体库清理与一键推送上线。

### 方式 2：VS Code + 命令行
```bash
npm run dev                     # 本地实时预览 (http://localhost:4321)
npm run check                   # Astro + TypeScript 静态类型检查
npm run pub "更新一篇笔记"       # 一键 add / commit / push，Vercel 自动构建部署
```

## 环境变量（Vercel 项目后台配置）

- `AI_API_KEY`（或 `GEMINI_API_KEY` / `OPENAI_API_KEY`）：五十铃怜 `/api/chat` 密钥
- `AI_API_BASE_URL`（可选）：自定义兼容接口地址
- `AI_MODEL_ID`（可选）：覆盖 `src/data/site.json` 默认模型名
