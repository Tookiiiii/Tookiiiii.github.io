#!/usr/bin/env node
/**
 * 一步推送脚本：在 VS Code 写完 Markdown 后运行
 *   npm run pub "新增一篇 CTF 密码学笔记"
 */
import { execFileSync } from 'node:child_process';

const formatLocalStamp = () => {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

const msg =
  process.argv.slice(2).join(' ').trim() ||
  `chore(content): update blog ${formatLocalStamp()}`;

const runGit = (args) => {
  console.log(`\n> git ${args.join(' ')}`);
  execFileSync('git', args, { stdio: 'inherit' });
};

try {
  console.log('> node scripts/lint-content.mjs');
  execFileSync(process.execPath, ['scripts/lint-content.mjs'], { stdio: 'inherit' });
  const status = execFileSync('git', ['status', '--porcelain'], { encoding: 'utf8' }).trim();
  if (!status) {
    console.log('✓ 工作区没有新改动，无需推送。');
    process.exit(0);
  }
  runGit(['add', '-A']);
  runGit(['commit', '-m', msg]);
  runGit(['push']);
  console.log('\n✓ 已推送至远程，Vercel 正在自动构建上线！');
} catch (err) {
  console.error('\n✗ 推送流程中断：', err?.message || err);
  process.exit(1);
}
