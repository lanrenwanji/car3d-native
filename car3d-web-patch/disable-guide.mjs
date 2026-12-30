import fs from 'node:fs';
import path from 'node:path';

const root = process.argv[2];
if (!root) {
  console.error('用法：node disable-guide.mjs <car3d-web 目录>');
  process.exit(1);
}
const file = path.join(root, 'index.html');
const src = fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
let lines = src.split('\n');

// 去掉「设置 → 新手引导 / 重新查看引导」这一项
const gi = lines.findIndex((l) => l.includes('重新查看引导') || l.includes('data-act="guide"'));
if (gi >= 0) {
  if (gi > 0 && lines[gi - 1].includes('新手引导')) lines.splice(gi - 1, 2);
  else lines.splice(gi, 1);
}

// 不加载新手引导脚本，首次打开不再弹出引导
if (lines.some((l) => l.trim() === '<!-- 新手引导已关闭 -->') && !lines.some((l) => l.includes('<script src="guide.js"></script>')) && !lines.some((l) => l.includes('data-act="guide"'))) {
  console.log('新手引导已经关闭');
  process.exit(0);
}
let scriptOff = false;
lines = lines.map((l) => {
  if (l.trim() === '<script src="guide.js"></script>') {
    scriptOff = true;
    return '<!-- 新手引导已关闭 -->';
  }
  return l;
});

const out = lines.join('\n');
if (!scriptOff || /<script\s+src="guide\.js"/.test(out) || /data-act="guide"/.test(out)) {
  console.error('关闭引导失败：index.html 中引导代码结构与预期不一致');
  process.exit(1);
}
fs.writeFileSync(file, out);
console.log('已关闭新手引导');
