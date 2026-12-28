/**
 * Cloudflare Pages Function: 文章阅读量
 *
 * GET /api/views?slug=xxx → 每次访问 +1，返回当前总数
 *
 * 与 netlify/functions/views.mjs 行为一致；存储从 Netlify Blobs 换成 Cloudflare KV。
 * 前置条件：Pages 项目 Settings → Bindings 绑定 KV，变量名必须是 METRICS。
 * 未绑定时返回 503，前端对 /api/views 失败会静默隐藏阅读量，不影响页面。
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

export async function onRequestGet(context) {
    const { request, env } = context;
    const slug = (new URL(request.url).searchParams.get('slug') || '')
        .replace(/[^a-zA-Z0-9_-]/g, '')
        .slice(0, 120);

    if (!slug) return json({ error: 'missing slug' }, 400);
    if (!env.METRICS) return json({ error: 'KV binding METRICS is not configured' }, 503);

    try {
        const key = 'views:' + slug;
        const cur = parseInt((await env.METRICS.get(key)) || '0', 10) || 0;
        const next = cur + 1;
        await env.METRICS.put(key, String(next));
        return json({ views: next });
    } catch (e) {
        return json({ error: e.message }, 500);
    }
}
