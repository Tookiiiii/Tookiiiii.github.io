# 千里山中 // Tooki Blog (Astro 7)  `tookiii.me`

黑绿迪客线条 × 二次元冷门小众作品搭建的个人博客：基于 **Astro 7 + Tailwind CSS 4 + React Island + Vercel**。

## 日常写作与一步上线（VS Code）

1. **写技术文章 / CTF 笔记**：在 `src/content/posts/` 新建 `.md` 文件：
   ```md
   ---
   title: "文章标题"
   date: "2026-12-01 20:00:00"
   category: "CTF / Crypto"
   tags: ["CTF", "Crypto"]
   description: "一句话简介"
   cover: "/media/cover-aes-des.webp"
   ---
   正文内容（支持 LaTeX 数学公式 `$...$` / `$$...$$`、代码高亮与标准表格）
   ```
2. **写「T的发癫纪录」**（碎碎念 / 日记 / 相册）：在 `src/content/logs/` 新建 `.md` 文件：
   ```md
   ---
   title: "今天发癫标题"
   date: "2026-12-01 22:30:00"
   kind: "rant"   # rant(碎碎念) | diary(日记) | album(相册)
   mood: "⚡ 灵光一闪"
   tags: ["日常", "二次元"]
   photos:
     - src: "/media/xxx.webp"
       caption: "图片说明"
   ---
   想说什么随便写～
   ```
3. **本地预览**：`npm run dev`（默认 `http://localhost:4321`）
4. **一步推送上线**：
   ```bash
   npm run pub "新增一篇密码学笔记"
   ```
   推送后 Vercel 自动构建部署，无需再折腾本地静态导出或多仓库同步。

## 环境变量（Vercel 项目后台配置）

- **五十铃怜 AI 聊天（`/api/chat`）**：
  - `AI_API_KEY`（或 `GEMINI_API_KEY` / `OPENAI_API_KEY`）
  - `AI_API_BASE_URL`（可选，默认 Google Gemini 官方接口）
  - `AI_MODEL_ID`（可选，默认 `gemini-3-flash-preview`）
- **Giscus 评论区**：
  - `PUBLIC_GISCUS_REPO_ID`
  - `PUBLIC_GISCUS_CATEGORY`（默认 `General`）
  - `PUBLIC_GISCUS_CATEGORY_ID`
