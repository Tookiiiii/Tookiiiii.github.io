#!/usr/bin/env node
/**
 * 一步推送脚本：在 VS Code 写完 Markdown 后运行
 *   npm run pub "新增一篇 CTF 密码学笔记"
 */
import { execSync } from 'node:child_process';

const msg =
  process.argv.slice(2).join(' ').trim() ||
  `chore(content): update blog ${new Date().toISOString().slice(0, 16).replace('T', ' ')}`;

const run = (cmd) => {
  console.log(`\n> ${cmd}`);
  execSync(cmd, { stdio: 'inherit' });
};

try {
  const status = execSync('git status --porcelain', { encoding: 'utf8' }).trim();
  if (!status) {
    console.log('✓ 工作区没有新改动，无需推送。');
    process.exit(0);
  }
  run('git add -A');
  run(`git commit -m ${JSON.stringify(msg)}`);
  run('git push');
  console.log('\n✓ 已推送至远程，Vercel 正在自动构建上线！');
} catch (err) {
  console.error('\n✗ 推送流程中断：', err?.message || err);
  process.exit(1);
}
