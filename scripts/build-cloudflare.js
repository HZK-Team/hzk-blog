/**
 * Cloudflare Pages 构建脚本
 *
 * 产出 dist/，只包含公开的静态文件：
 *   - 根目录白名单文件（HTML / Logo / robots.txt / rss / sitemap / posts.json）
 *   - blog/*.html
 *   - cloudflare/_redirects、cloudflare/_headers（Cloudflare Pages 专用配置）
 *
 * 不会复制 netlify/、scripts/、posts/、functions/、.workbuddy/ 等源码或内部目录，
 * 因此 Cloudflare 上不存在 Netlify 那种"publish 根目录把源码全暴露"的问题。
 *
 * Cloudflare Pages 项目配置（Git 部署）：
 *   构建命令：node scripts/generate-posts.js && node scripts/build-cloudflare.js
 *   构建输出目录：dist
 *   根目录：/（仓库根）
 *   Functions 目录：仓库根的 functions/（Cloudflare 自动识别，不在 dist 里）
 *
 * 运行方式：node scripts/build-cloudflare.js
 */

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const DIST = path.join(ROOT, 'dist');

/* 根目录需要公开的文件（白名单） */
const ROOT_FILES = [
    'index.html',
    'contact.html',
    'thanks.html',
    '404.html',
    'Logo.png',
    'robots.txt',
    'rss.xml',
    'sitemap.xml',
    'posts.json'
];

/* Cloudflare Pages 静态配置文件（放在仓库 cloudflare/ 目录，构建时复制到 dist） */
const CF_CONFIG = ['_redirects', '_headers'];

function fail(msg) {
    console.error('[build-cloudflare] ' + msg);
    process.exit(1);
}

if (!fs.existsSync(path.join(ROOT, 'blog'))) {
    fail('blog/ 目录不存在，请先运行 node scripts/generate-posts.js');
}

/* 重建 dist，避免上一次的旧文件残留 */
fs.rmSync(DIST, { recursive: true, force: true });
fs.mkdirSync(path.join(DIST, 'blog'), { recursive: true });

let count = 0;

ROOT_FILES.forEach(function (name) {
    const src = path.join(ROOT, name);
    if (!fs.existsSync(src)) {
        console.warn('[build-cloudflare] 跳过缺失文件: ' + name);
        return;
    }
    fs.copyFileSync(src, path.join(DIST, name));
    count++;
});

const blogSrc = path.join(ROOT, 'blog');
fs.readdirSync(blogSrc)
    .filter(function (f) { return f.endsWith('.html'); })
    .forEach(function (f) {
        fs.copyFileSync(path.join(blogSrc, f), path.join(DIST, 'blog', f));
        count++;
    });

const cfDir = path.join(ROOT, 'cloudflare');
CF_CONFIG.forEach(function (f) {
    const src = path.join(cfDir, f);
    if (!fs.existsSync(src)) {
        console.warn('[build-cloudflare] 缺少 Cloudflare 配置: cloudflare/' + f);
        return;
    }
    fs.copyFileSync(src, path.join(DIST, f));
});

console.log('[build-cloudflare] 输出目录: ' + DIST);
console.log('[build-cloudflare] 已复制 ' + count + ' 个静态文件 + Cloudflare 配置 (' + CF_CONFIG.join(', ') + ')');
