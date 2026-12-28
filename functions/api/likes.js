/**
 * Cloudflare Pages Function: 文章点赞
 *
 * GET  /api/likes?slug=xxx                 → 读取当前点赞数（不改变数据）
 * POST /api/likes  body: { slug, action }  → action: "like" | "unlike"，返回最新总数
 *
 * 与 netlify/functions/likes.mjs 行为一致；存储换成 Cloudflare KV（绑定名 METRICS）。
 * 未绑定时返回 503，前端点赞徽章会保持隐藏、点击回滚，不影响页面。
 */

function json(obj, status) {
    return new Response(JSON.stringify(obj), {
        status: status || 200,
        headers: {
            'Content-Type': 'application/json; charset=utf-8',
            'Cache-Control': 'no-store',
            'Access-Control-Allow-Origin': '*'
        }
    });
}

function cleanSlug(raw) {
    return String(raw || '')
        .replace(/[^a-zA-Z0-9_-]/g, '')
        .slice(0, 120);
}

export async function onRequestGet(context) {
    const { request, env } = context;
    const slug = cleanSlug(new URL(request.url).searchParams.get('slug'));
    if (!slug) return json({ error: 'missing slug' }, 400);
    if (!env.METRICS) return json({ error: 'KV binding METRICS is not configured' }, 503);

    try {
        const cur = parseInt((await env.METRICS.get('likes:' + slug)) || '0', 10) || 0;
        return json({ likes: cur });
    } catch (e) {
        return json({ error: e.message }, 500);
    }
}

export async function onRequestPost(context) {
    const { request, env } = context;
    if (!env.METRICS) return json({ error: 'KV binding METRICS is not configured' }, 503);

    let body = {};
    try { body = await request.json(); } catch (e) { /* 空 body */ }

    const slug = cleanSlug(body.slug);
    if (!slug) return json({ error: 'missing slug' }, 400);

    try {
        const key = 'likes:' + slug;
        const cur = parseInt((await env.METRICS.get(key)) || '0', 10) || 0;
        const next = Math.max(0, cur + (body.action === 'unlike' ? -1 : 1));
        await env.METRICS.put(key, String(next));
        return json({ likes: next });
    } catch (e) {
        return json({ error: e.message }, 500);
    }
}
