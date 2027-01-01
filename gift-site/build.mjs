// Turns ../photo-gift.html into the public site's page. Run after every change to it.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
const at = p => new URL(p, import.meta.url);
let html = readFileSync(at('../photo-gift.html'), 'utf8');
const swap = (from, to) => { const n = html.split(from).length - 1; if (n !== 1) throw new Error(`${n} matches: ${from}`); html = html.replace(from, () => to); };
const app = html.match(/<script id="app">([\s\S]*?)<\/script>/)[1];
const sha = createHash('sha256').update(app).digest('base64');
const csp = `default-src 'none'; script-src 'self' 'sha256-${sha}'; style-src 'unsafe-inline'; img-src data: blob:; connect-src 'self'; base-uri 'none'; form-action 'none'`;
html = html.replace(/<meta name="claude:search"[^>]*>\n/, '');
swap('<title>包一张照片送你</title>', `<title>包一张照片送你</title>
<meta http-equiv="Content-Security-Policy" content="${csp}">
<meta name="gift-api" content="/api/gift">
<meta name="description" content="挑张好看的纸，把照片包成礼物，发一个链接给朋友拆。">
<meta property="og:type" content="website">
<meta property="og:title" content="Wrap a photo as a gift · 把照片包成礼物">
<meta property="og:description" content="Pick the paper, tie the ribbon, write on the back. Your friend tears it open.">
<meta property="og:image" content="https://gift.brooke19.xyz/share.jpg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="data:,">
<script defer src="/_vercel/insights/script.js" data-disable-auto-track="1"></script>`);
swap('这里只能预览。请在电脑上用浏览器打开这个文件，就能拆礼物了。', '这个页面需要打开 JavaScript 才能拆礼物。');
mkdirSync(at('public/'), { recursive: true });
writeFileSync(at('public/index.html'), html);
writeFileSync(at('lib/page.js'), `// made by build.mjs, do not edit\nexport default ${JSON.stringify(html)};\n`);
writeFileSync(at('lib/stats-page.js'), `// made by build.mjs from stats.html, do not edit\nexport default ${JSON.stringify(readFileSync(at('stats.html'), 'utf8'))};\n`);
console.log('page', html.length);
